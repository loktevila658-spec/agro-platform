import {BadRequestException,ConflictException,ForbiddenException,Injectable,NotFoundException} from '@nestjs/common';
import {createHash,randomUUID} from 'node:crypto';
import type {PoolClient} from 'pg';
import {FarmService} from '../farm/farm.service';
import {GisService} from '../gis/gis.service';
import {MasterDataService} from '../master-data/master-data.service';
import {stableJson} from '../sync/sync.crypto';
import {validateAttachment} from '../sync/sync.service';
import {SyncConflict,type SyncActor,type SyncCommand} from '../sync/sync.types';
import type {QualitySamplingContract} from './quality-sampling.contract';
import {QUALITY_COMMANDS,type QualityAction,type QualityEffect,type SampleRow,type SampleState,type SampleData,type QualityParty} from './quality-sampling.types';
import {QualitySamplingRegistry} from './quality-sampling.registry';
import {QualitySamplingRepository} from './quality-sampling.repository';
import {fail,id,keys,text,time,transition,uuidv7,validateCustody,validateSample,verifyOfflineSampleGrant,V7} from './quality-sampling.validation';
const actions={CreateSample:'quality.sample.collect',RecordCustodyEvent:'quality.sample.custody',ReceiveSample:'quality.sample.receive'};
export function sampleProjection(r:SampleRow):Record<string,unknown>{return {id:r.id,organizationId:r.organization_id,fieldSeasonId:r.field_season_id,version:Number(r.version),data:r.data,sourceReferences:r.source_refs,profile:r.profile,state:r.state,lastEventId:r.last_event_id,recordedAt:new Date(r.recorded_at).toISOString()};}
@Injectable()
export class QualitySamplingService implements QualitySamplingContract {
 constructor(readonly repository:QualitySamplingRepository,readonly registry:QualitySamplingRegistry,private readonly farm:FarmService,private readonly gis:GisService,private readonly master:MasterDataService){}
 action(c:SyncCommand):QualityAction{const action=c.type.slice('QualitySample.'.length) as QualityAction;if(!QUALITY_COMMANDS.includes(action)||c.type!==`QualitySample.${action}`||c.commandVersion!==1||c.aggregate?.type!=='QualitySample'||!V7.test(c.aggregate.id)||!V7.test(c.localCommandId)||c.idempotencyKey!==c.localCommandId)fail();return action;}
 async authorize(tx:PoolClient,a:SyncActor,c:SyncCommand):Promise<boolean>{
 const action=this.action(c),row=action==='CreateSample'?undefined:await this.repository.row(tx,a.tenantId,c.aggregate.id);
 const d=action==='CreateSample'?validateSample(c.payload.data):row?.data;if(!d||!await this.registry.can(a,actions[action],d.organizationId))return false;
 if(action==='CreateSample'&&!(await this.registry.scopes(a)).some(s=>s.fieldSeasonId===d.fieldSeasonId&&s.organizationId===d.organizationId))return false;
 try{await this.offlinePlan(tx,a,c,d);return true;}catch(error){if(error instanceof ForbiddenException||error instanceof ConflictException||error instanceof Error&&/^(GIS_|FARM_)/.test(error.message))return false;throw error;}
 }
 async assertVersion(tx:PoolClient,a:SyncActor,c:SyncCommand){const row=await this.repository.row(tx,a.tenantId,c.aggregate.id,true);return this.action(c)==='CreateSample'?!row&&c.baseVersion===0:!!row&&Number(row.version)===c.baseVersion;}
 async current(tx:PoolClient,a:SyncActor,c:SyncCommand){const row=await this.repository.row(tx,a.tenantId,c.aggregate.id);return row?sampleProjection(row):{};}
 private async field(tx:PoolClient,a:SyncActor,d:SampleData){const actor={tenantId:a.tenantId,subjectId:a.userId};await this.farm.planningReferenceInTransaction(tx,actor,d.fieldSeasonId,'FIELD_SEASON');const field=await this.farm.scoutingReferenceInTransaction(tx,actor,d.fieldSeasonId);if(field.organizationId!==d.organizationId)fail();const geometry=field.geometryProvenance as Record<string,unknown>|null;
 if(d.planned&&!geometry)throw new BadRequestException('QUALITY_GEOMETRY_REQUIRED');
 const g=geometry?await this.gis.remoteSensingVersionInTransaction(tx,actor,String(geometry.id)):undefined;
 return {fieldSeason:field,...(g?{geometry:{id:g.id,revision:g.revision,source:g.source,effectiveAt:g.effectiveAt}}:{})};}
 private async unit(tx:PoolClient,a:SyncActor,d:SampleData,key:'quantity'|'depth',units:string[]){const value=d[key];if(!value)return undefined;if(!units.includes(value.uom))fail();const ref=await this.master.planningReferenceInTransaction(tx,{tenantId:a.tenantId,subjectId:a.userId},'UnitOfMeasure',value.uom,d.organizationId);if((value.value.split('.')[1]?.length??0)>Number(ref.precision))fail();return ref;}
 private async offlinePlan(tx:PoolClient,a:SyncActor,c:SyncCommand,d:SampleData){
 if(c.offlineAuthId==='online')return undefined;
 if(this.action(c)==='ReceiveSample')throw new ForbiddenException('QUALITY_RECEIPT_REQUIRES_LOCAL_ONLINE');
 const p=(await this.registry.plannedSamples(tx,a)).find(x=>x.sampleId===c.aggregate.id);
 if(!p)throw new ForbiddenException('QUALITY_SAMPLE_NOT_PLANNED');
 verifyOfflineSampleGrant(a,c,p,this.registry.now());
 const actor={tenantId:a.tenantId,subjectId:a.userId};
 const ref=await this.farm.planningReferenceInTransaction(tx,actor,d.fieldSeasonId,'FIELD_SEASON');
 const pinned=await this.farm.scoutingReferenceInTransaction(tx,actor,d.fieldSeasonId);
 const geometry=pinned.geometryProvenance as Record<string,unknown>|null;
 if(p.organizationId!==d.organizationId||p.fieldSeasonId!==d.fieldSeasonId||p.fieldId!==pinned.fieldId||p.fieldRevisionId!==ref.fieldRevisionId||p.fieldSeasonRevisionId!==ref.revisionId||p.geometryVersionId!==geometry?.id||stableJson(p.planned??null)!==stableJson(d.planned??null))throw new ConflictException('QUALITY_PLANNED_CONTEXT_CHANGED');
 await this.gis.approvedVersionInTransaction(tx,actor,p.geometryVersionId,new Date(this.registry.now()).toISOString());
 const expected=c.provenance.qualitySamplePlan;
 if(!expected||stableJson(expected)!==stableJson(p))throw new ConflictException('QUALITY_SURVEY_OR_PLAN_CHANGED');
 return p;
 }
 async offlineOwners(a:SyncActor,action:QualityAction){return this.repository.transaction(async tx=>{
 const now=this.registry.now(),ttl=this.registry.ttl;if(!ttl||action==='ReceiveSample')return undefined;
 const scopes=await this.registry.scopes(a),plans=await this.registry.plannedSamples(tx,a),active=[];
 for(const p of plans){if(p.revoked||Date.parse(p.validFrom)>now||Date.parse(p.expiresAt)<=now||!scopes.some(x=>x.fieldSeasonId===p.fieldSeasonId&&x.organizationId===p.organizationId)||!await this.registry.can(a,actions[action],p.organizationId))continue;
 const ref=await this.farm.planningReferenceInTransaction(tx,{tenantId:a.tenantId,subjectId:a.userId},p.fieldSeasonId,'FIELD_SEASON');
 const pinned=await this.farm.scoutingReferenceInTransaction(tx,{tenantId:a.tenantId,subjectId:a.userId},p.fieldSeasonId);
 if(ref.organizationId!==p.organizationId||ref.revisionId!==p.fieldSeasonRevisionId||ref.fieldRevisionId!==p.fieldRevisionId||pinned.fieldId!==p.fieldId||(pinned.geometryProvenance as Record<string,unknown>|null)?.id!==p.geometryVersionId)continue;
 await this.gis.approvedVersionInTransaction(tx,{tenantId:a.tenantId,subjectId:a.userId},p.geometryVersionId,new Date(now).toISOString());active.push(p);
 }
 if(!active.length)return undefined;
 const seconds=Math.min(ttl,...active.map(p=>Math.floor((Date.parse(p.expiresAt)-now)/1000)));
 return seconds>0?{owners:active.map(p=>`QualitySample:${p.sampleId}`),risk:'O1' as const,ttlSeconds:seconds}:undefined;
 });}
 async apply(tx:PoolClient,actor:SyncActor,command:SyncCommand):Promise<QualityEffect>{
 if(process.env.AGRO_DEPLOYMENT_MODE!=='LOCAL_PRIMARY')throw new ForbiddenException('LOCAL_PRIMARY_REQUIRED');
 const a=Object.freeze({...actor}),c=structuredClone(command),action=this.action(c);id(a.tenantId);id(a.userId);keys(c.payload,['reason','data']);text(c.payload.reason);time(c.observedAt);
 if(!Number.isSafeInteger(c.baseVersion)||Number(c.baseVersion)<0)fail();
 if(!await this.authorize(tx,a,c))throw new ForbiddenException('QUALITY_FORBIDDEN');
 await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,39))',[`${a.tenantId}:${c.idempotencyKey}`]);
 const hash=createHash('sha256').update(stableJson({command:c,deviceId:a.deviceId})).digest('hex');
 const replayData=this.action(c)==='CreateSample'?validateSample(c.payload.data):(await this.repository.row(tx,a.tenantId,c.aggregate.id))?.data;
 if(!replayData)throw new NotFoundException('QUALITY_SAMPLE_UNAVAILABLE');await this.offlinePlan(tx,a,c,replayData);
 const previous=(await tx.query('SELECT * FROM quality.command_receipt WHERE tenant_id=$1 AND idempotency_key=$2',[a.tenantId,c.idempotencyKey])).rows[0];
 if(previous){if(previous.actor_id!==a.userId||previous.command_id!==c.localCommandId||previous.payload_hash!==hash)throw new ConflictException('QUALITY_IDEMPOTENCY_CONFLICT');const data=c.payload.data as Record<string,unknown>;const acting=action==='CreateSample'?data.collectorId:data.eventType==='RECEIVED'?data.toCustodianId:data.fromCustodianId;await this.registry.party(tx,a,String(acting),String(previous.result.canonical.organizationId),true);await this.registry.authorize(a,actions[action],String(previous.result.canonical.organizationId));return {...previous.result,changes:[]};}
 // Serialize distinct create command UUIDs targeting one client-generated sample identity.
 await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,40))',[`${a.tenantId}:${c.aggregate.id}`]);
 const before=await this.repository.row(tx,a.tenantId,c.aggregate.id,true);
 if(action==='CreateSample'?!!before||c.baseVersion!==0:!before||Number(before.version)!==c.baseVersion)throw new SyncConflict('VERSION_CONFLICT',before?sampleProjection(before):{});
 const d=before?.data??validateSample(c.payload.data),profile=await this.registry.profile(tx,a,d.fieldSeasonId);
 if(before&&stableJson(profile)!==stableJson(before.profile))throw new ConflictException('QUALITY_PROFILE_CHANGED');
 const plan=await this.offlinePlan(tx,a,c,d);
 const refs:Record<string,unknown>=before?.source_refs??{...await this.field(tx,a,d),...(plan?{samplePlan:plan}:{})};
 if(!before){if(profile.quantityRequired&&!d.quantity)fail();refs.quantityUnit=await this.unit(tx,a,d,'quantity',profile.quantityUnits)??null;refs.depthUnit=await this.unit(tx,a,d,'depth',profile.depthUnits)??null;
 await tx.query('INSERT INTO quality.sampling_profile(tenant_id,field_season_id,version,body) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[a.tenantId,d.fieldSeasonId,profile.version,profile]);
 const pinned=(await tx.query('SELECT body FROM quality.sampling_profile WHERE tenant_id=$1 AND field_season_id=$2 AND version=$3',[a.tenantId,d.fieldSeasonId,profile.version])).rows[0];if(stableJson(pinned.body)!==stableJson(profile))throw new ConflictException('QUALITY_PROFILE_VERSION_REUSED');}
 let next:SampleState,from:QualityParty,to:QualityParty|undefined,eventType:string;
 if(action==='CreateSample'){
 from=await this.registry.party(tx,a,d.collectorId,d.organizationId,true);if(from.kind!=='PERSON')fail();
 next={stage:'COLLECTED',condition:'NORMAL',custodianId:d.collectorId,pendingCustodianId:null};eventType='COLLECTED';
 }else{
 const custody=validateCustody(c.payload.data);if(action==='ReceiveSample'&&custody.eventType!=='RECEIVED')fail();
 const actingRecipient=custody.eventType==='RECEIVED';from=await this.registry.party(tx,a,custody.fromCustodianId,d.organizationId,!actingRecipient);
 if(custody.toCustodianId)to=await this.registry.party(tx,a,custody.toCustodianId,d.organizationId,actingRecipient);
 if(actingRecipient&&(action==='ReceiveSample'?to?.kind!=='LAB':to?.kind!=='PERSON'))throw new ForbiddenException('QUALITY_RECEIVER_KIND');
 next=transition(before!.state,custody,profile);if(action==='ReceiveSample')next.stage='RECEIVED_BY_LAB';eventType=action==='ReceiveSample'?'RECEIVED_BY_LAB':custody.eventType;
 }
 const attachments=c.attachments.map(x=>{validateAttachment(x);if(x.required||x.ownerRef!==`QualitySample:${c.aggregate.id}`||x.evidenceType!=='PHOTO'||!['image/jpeg','image/png'].includes(x.mime))fail();return structuredClone(x);});
 const eventId=uuidv7(),version=Number(before?.version??0)+1;
 if(!Number.isSafeInteger(version))fail();
 if(!before){await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,41))',[`${a.tenantId}:${d.humanIdentifier}`]);if((await tx.query('SELECT 1 FROM quality.sample WHERE tenant_id=$1 AND human_identifier=$2',[a.tenantId,d.humanIdentifier])).rowCount)throw new ConflictException('QUALITY_DUPLICATE_LABEL');}
 if(!before)await tx.query('INSERT INTO quality.sample(tenant_id,id,organization_id,field_season_id,human_identifier,sample_type,data,source_refs,profile,actor_id,collected_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[a.tenantId,c.aggregate.id,d.organizationId,d.fieldSeasonId,d.humanIdentifier,d.sampleType,d,refs,profile,a.userId,d.collectedAt]);
 const provenance={deviceId:a.deviceId,sessionId:a.sessionId,offlineAuthId:c.offlineAuthId,intent:c.provenance,attachments,policy:profile,from:{id:from.id,kind:from.kind,version:from.version},...(to?{to:{id:to.id,kind:to.kind,version:to.version}}:{})};
 const event=(await tx.query('INSERT INTO quality.custody_event(tenant_id,sample_id,id,version,event_type,command_id,actor_id,occurred_at,data,before_state,after_state,provenance,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING recorded_at',[a.tenantId,c.aggregate.id,eventId,version,eventType,c.localCommandId,a.userId,c.observedAt,c.payload.data,before?.state??null,next,provenance,c.payload.reason])).rows[0];
 if(before)await tx.query('UPDATE quality.sample_head SET version=$3,state=$4,last_event_id=$5 WHERE tenant_id=$1 AND sample_id=$2',[a.tenantId,c.aggregate.id,version,next,eventId]);
 else await tx.query('INSERT INTO quality.sample_head(tenant_id,sample_id,version,state,last_event_id) VALUES($1,$2,$3,$4,$5)',[a.tenantId,c.aggregate.id,version,next,eventId]);
 const row=(await this.repository.row(tx,a.tenantId,c.aggregate.id))!,canonical=sampleProjection(row),correlation=c.provenance.correlationId??c.localCommandId;text(correlation,128);
 await tx.query('INSERT INTO quality.audit(id,tenant_id,sample_id,event_id,actor_id,action,before_value,after_value,reason,command_id,correlation_id,causation_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)',[randomUUID(),a.tenantId,row.id,eventId,a.userId,action,before?sampleProjection(before):null,canonical,c.payload.reason,c.localCommandId,correlation,c.localCommandId]);
 const outboxId=randomUUID(),eventName=action==='CreateSample'?'quality.sample.created':action==='ReceiveSample'?'quality.sample.received':'quality.sample.custody.recorded';
 const payload={eventId:outboxId,entityId:row.id,custodyEventId:eventId,revision:String(version),tenantId:a.tenantId,actorId:a.userId,correlationId:correlation,causationId:c.localCommandId,occurredAt:new Date(event.recorded_at).toISOString()};
 await tx.query('INSERT INTO quality.outbox_event(id,tenant_id,event_name,event_version,producer,entity_id,actor_id,correlation_id,causation_id,occurred_at,payload) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[outboxId,a.tenantId,eventName,'1.0.0','quality',row.id,a.userId,correlation,c.localCommandId,event.recorded_at,payload]);
 if(!await this.authorize(tx,a,c))throw new ForbiddenException('QUALITY_PERMISSION_CHANGED');
 const finalProfile=await this.registry.profile(tx,a,d.fieldSeasonId);if(stableJson(finalProfile)!==stableJson(profile))throw new ConflictException('QUALITY_PROFILE_CHANGED');
 // Re-resolve the acting custody party after all awaited owner checks before commit.
 const actingParty=to&&eventType.startsWith('RECEIVED')?to:from;
 const finalParty=await this.registry.party(tx,a,actingParty.id,d.organizationId,true);if(stableJson(finalParty)!==stableJson(actingParty))throw new ForbiddenException('QUALITY_PARTY_CHANGED');
 const result:QualityEffect={canonical,aggregateVersion:version,changes:[{entityType:'QualitySample',entityId:row.id,entityVersion:version,op:'UPSERT',projection:canonical,visibleUserIds:[...new Set([a.userId,...from.authorizedActorIds,...(to?.authorizedActorIds??[])])]}]};
 await tx.query('INSERT INTO quality.command_receipt(tenant_id,idempotency_key,command_id,actor_id,payload_hash,result) VALUES($1,$2,$3,$4,$5,$6)',[a.tenantId,c.idempotencyKey,c.localCommandId,a.userId,hash,{canonical,aggregateVersion:version,changes:[]}]);
 const finalPlan=await this.offlinePlan(tx,a,c,d);if(stableJson(finalPlan??null)!==stableJson(plan??null))throw new ConflictException('QUALITY_PLAN_CHANGED');
 await this.registry.authorize(a,actions[action],d.organizationId);return result;
 }
 async referenceInTransaction(tx:PoolClient,a:SyncActor,key:string){const row=await this.repository.row(tx,a.tenantId,key);if(!row||!await this.registry.can(a,'quality.sample.read',row.organization_id))throw new NotFoundException('QUALITY_SAMPLE_UNAVAILABLE');return sampleProjection(row);}
 async read(a:SyncActor,key:string){return this.repository.transaction(tx=>this.referenceInTransaction(tx,a,key));}
 async history(a:SyncActor,key:string){return this.repository.transaction(async tx=>{await this.referenceInTransaction(tx,a,key);return(await tx.query('SELECT id,version,event_type AS "eventType",actor_id AS "actorId",occurred_at AS "occurredAt",recorded_at AS "recordedAt",data,before_state AS "beforeState",after_state AS "afterState",provenance,reason,command_id AS "commandId" FROM quality.custody_event WHERE tenant_id=$1 AND sample_id=$2 ORDER BY version',[a.tenantId,key])).rows.map(r=>{if(r.beforeState===null)delete r.beforeState;return r;});});}
 async contexts(a:SyncActor){return this.repository.transaction(async tx=>{const contexts=[];for(const s of await this.registry.scopes(a)){if(!await this.registry.can(a,'quality.sample.collect',s.organizationId))continue;const ref=await this.farm.planningReferenceInTransaction(tx,{tenantId:a.tenantId,subjectId:a.userId},s.fieldSeasonId,'FIELD_SEASON');if(ref.organizationId!==s.organizationId)fail();contexts.push({...s,sourceReference:ref,profile:await this.registry.profile(tx,a,s.fieldSeasonId),plannedSamples:(await this.registry.plannedSamples(tx,a)).filter(p=>p.fieldSeasonId===s.fieldSeasonId&&!p.revoked&&Date.parse(p.validFrom)<=this.registry.now()&&Date.parse(p.expiresAt)>this.registry.now())});}return contexts;});}
}
