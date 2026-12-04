import { Injectable, BadRequestException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { fingerprint } from '../../../../../packages/connectors/src/index.cjs';
import { uuidv7 } from '../gis/gis.validation';
import { FarmService } from '../farm/farm.service';
import { GisService } from '../gis/gis.service';
import { freshness, immutable } from '../providers/providers.validation';
import type { ProviderSnapshot } from '../providers/providers.contracts.v1';
import { executeCommandEffect } from '../../common/command-boundary';
import { RemoteSensingRepository } from './remote-sensing.repository';
import { RemoteSensingProvider } from './remote-sensing.provider';
import { prepareProcessing } from './remote-sensing.processor';
import { temporalBaseline } from './remote-sensing.anomaly';
import { fail, id, keys, license, opaque, text, time } from './remote-sensing.validation';
import type { RsActor, RsBase, RsCommand, RsContext, RsMetric, RsProfile } from './remote-sensing.types';
interface Search extends RsBase {from:string;to:string;}
interface Process extends RsBase {sceneId:string;baselineResultId:string|null;}
interface Correct extends RsBase {oldId:string;newId:string;}
@Injectable()
export class RemoteSensingService {
 constructor(readonly repository:RemoteSensingRepository,readonly provider:RemoteSensingProvider,private readonly farm:FarmService,private readonly gis:GisService){}
 private async reference(tx:PoolClient,a:RsActor,d:RsBase,active=true):Promise<RsContext>{
  const fieldSeason=active?await this.farm.remoteSensingReferenceInTransaction(tx,a,d.fieldSeasonId):await this.farm.weatherReferenceInTransaction(tx,a,d.fieldSeasonId);
  if(fieldSeason.organizationId!==d.organizationId)fail('CONTEXT_SCOPE');
  const g=fieldSeason.geometryProvenance as Record<string,unknown>|null;id(g?.id);
  const geometry=await this.gis.remoteSensingVersionInTransaction(tx,a,g.id);return {fieldSeason,geometry};
 }
 private async command<T extends RsBase>(actor:RsActor,action:string,input:T,command:RsCommand,effect:(tx:PoolClient,a:RsActor,d:T,c:RsCommand,context:RsContext,p:RsProfile)=>Promise<Record<string,unknown>>){
  const a=Object.freeze({...actor}),d=immutable(structuredClone(input)),c=Object.freeze({...command});
  if(!d||typeof d!=='object')fail();id(a.tenantId);id(a.subjectId);id(d.organizationId);id(d.fieldSeasonId);text(d.reason);keys(c,['idempotencyKey','correlationId','causationId']);for(const value of Object.values(c))text(value);
  if(Buffer.byteLength(JSON.stringify(d))>1048576)fail('SIZE');await this.provider.authorize(a,action,d.organizationId);
  if(process.env.AGRO_DEPLOYMENT_MODE!=='LOCAL_PRIMARY')fail('LOCAL_PRIMARY_REQUIRED');
  const hash=fingerprint({a,action,d}),tx=await this.repository.pool.connect();
  try{
   await tx.query('BEGIN');await tx.query("SET LOCAL lock_timeout='5s'");await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('remote-sensing/'||$1,0))",[a.tenantId]);
   await this.provider.authorize(a,action,d.organizationId);const context=await this.reference(tx,a,d),p=await this.provider.profile(tx,a,d.fieldSeasonId);license(p,this.provider.now());
   const old=(await tx.query('SELECT * FROM remote_sensing.command_idempotency WHERE tenant_id=$1 AND idempotency_key=$2',[a.tenantId,c.idempotencyKey])).rows[0];
   let result:Record<string,unknown>;
   if(old){if(old.fingerprint!==hash||old.action!==action)fail('IDEMPOTENCY_CONFLICT');result=old.response;}
   else{await this.repository.profile(tx,a,p);result=await executeCommandEffect({transaction:tx,effect:()=>effect(tx,a,d,c,context,p)});await tx.query('INSERT INTO remote_sensing.command_idempotency VALUES($1,$2,$3,$4,$5)',[a.tenantId,c.idempotencyKey,action,hash,result]);}
   await this.provider.authorize(a,action,d.organizationId);const currentProfile=await this.provider.profile(tx,a,d.fieldSeasonId);license(currentProfile,this.provider.now());if(fingerprint(currentProfile)!==fingerprint(p))fail('PROFILE_CHANGED');
   if(fingerprint(context)!==fingerprint(await this.reference(tx,a,d)))fail('CONTEXT_CHANGED');
   await tx.query('COMMIT');return immutable(structuredClone(result));
  }catch(e){await tx.query('ROLLBACK').catch(()=>undefined);throw e;}finally{tx.release();}
 }
 search(a:RsActor,input:Search,c:RsCommand){return this.command(a,'remote_sensing.process',input,c,async(tx,actor,d,ctx,context,p)=>{
  keys(d,['organizationId','fieldSeasonId','reason','from','to']);time(d.from);time(d.to);if(Date.parse(d.from)>Date.parse(d.to)||Date.parse(d.to)>Date.parse(this.provider.now()))fail('PERIOD');
  const bbox=context.geometry.bounds as [number,number,number,number];
  const response=await this.provider.search(actor,p,{kind:'satellite',bbox,from:d.from,to:d.to,maxCloudPercent:p.maxSceneCloudPercent},ctx.correlationId);
  if(response.status==='ERROR')throw new BadRequestException('RS_PROVIDER_'+response.error?.code);
  const scenes=[];
  for(const value of response.records){
   const s=structuredClone(value.snapshot) as ProviderSnapshot<'satellite'>;
   if(s.kind!=='satellite'||s.provider!==p.provider||s.apiVersion!==p.apiVersion||s.data.collection!==p.collection||!s.capturedAt||!s.processedAt||!s.data.processingVersion)fail('PROVIDER_BINDING');
   if(Date.parse(s.capturedAt)>Date.parse(this.provider.now())||Date.parse(s.processedAt)>Date.parse(s.retrievedAt)||Date.parse(s.retrievedAt)>Date.parse(this.provider.now()))fail('PROVIDER_TIME');
   opaque(s.data.footprintRef);for(const asset of s.data.assets){opaque(asset.band);opaque(asset.ref);}
   const detail=await this.provider.describe(s,p);if(!detail)fail('SCENE_DETAILS_UNAVAILABLE');
   if(detail.processingBaseline!==s.data.processingVersion||detail.bands.some(b=>!s.data.assets.some(x=>x.band===b.band)))fail('SOURCE_DETAILS_BINDING');
   const shape=JSON.stringify(detail.footprint),field=JSON.stringify(context.geometry.geometry);
   const valid=(await tx.query("SELECT ST_IsValid(g) AND NOT ST_IsEmpty(g) AND ST_NDims(g)=2 AND GeometryType(g) IN ('POLYGON','MULTIPOLYGON') AND ST_CoveredBy(g,ST_MakeEnvelope(-180,-90,180,90,4326)) AND ST_Intersects(g,ST_SetSRID(ST_GeomFromGeoJSON($2),4326)) AS valid FROM (SELECT ST_SetSRID(ST_GeomFromGeoJSON($1),4326) g) x",[shape,field])).rows[0];if(!valid?.valid)fail('FOOTPRINT');
   const comparable={...s,capturedAt:new Date(s.capturedAt).toISOString(),processedAt:new Date(s.processedAt).toISOString(),retrievedAt:null};
   const sourceKey=fingerprint([p.providerProfileId,s.provider,s.apiVersion,s.externalId,s.sourceVersion,comparable.capturedAt,comparable.processedAt,s.data.collection,s.data.processingVersion,context]);
   const content=fingerprint({snapshot:comparable,details:detail});
   let row=(await tx.query('SELECT id,content_hash FROM remote_sensing.scene WHERE tenant_id=$1 AND field_season_id=$2 AND source_key=$3',[actor.tenantId,d.fieldSeasonId,sourceKey])).rows[0];
   if(row&&row.content_hash!==content)fail('DUPLICATE_CONFLICT');
   if(!row){const key=uuidv7();await tx.query('INSERT INTO remote_sensing.scene(tenant_id,id,organization_id,field_season_id,source_key,content_hash,snapshot,details,context,profile,footprint) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($11),4326)))',[actor.tenantId,key,d.organizationId,d.fieldSeasonId,sourceKey,content,s,detail,context,p,shape]);row={id:key};await this.repository.effect(tx,actor,d,ctx,key,'remote_sensing.scene.registered',{snapshot:s,details:detail,context,profile:p},this.provider.now());}
   scenes.push({id:row.id,capturedAt:s.capturedAt,freshness:freshness(s,this.provider.now(),p.maxAgeMs)});
  }
  return {status:response.status,scenes};
 });}
 createJob(a:RsActor,input:Process,c:RsCommand){return this.command(a,'remote_sensing.process',input,c,async(tx,actor,d,ctx,context,p)=>{
  keys(d,['organizationId','fieldSeasonId','reason','sceneId','baselineResultId']);id(d.sceneId);if(d.baselineResultId!==null)id(d.baselineResultId);license(p,this.provider.now(),true);
  const scene=await this.repository.scene(tx,actor,d,d.sceneId);if(await this.repository.superseded(tx,actor,d.sceneId))fail('SUPERSEDED_SCENE');
  if(fingerprint(scene.context)!==fingerprint(context)||scene.snapshot.provider!==p.provider||scene.snapshot.apiVersion!==p.apiVersion||scene.snapshot.data.collection!==p.collection)fail('SCENE_CONTEXT');
  time(context.geometry.effectiveAt);if(Date.parse(context.geometry.effectiveAt)>Date.parse(scene.snapshot.capturedAt))fail('GEOMETRY_NOT_EFFECTIVE_AT_ACQUISITION');
  const state=freshness(scene.snapshot,this.provider.now(),p.maxAgeMs),ready=prepareProcessing(p,scene.details),now=this.provider.now();
  const basis=fingerprint({processing:p.processing,geometry:context.geometry,fieldSeasonId:d.fieldSeasonId,source:[scene.snapshot.provider,scene.snapshot.apiVersion,scene.snapshot.data.collection,scene.details.processingBaseline]});
  let baseline:RsMetric|null=null;
  if(d.baselineResultId){const row=(await tx.query('SELECT r.data,r.scene_id FROM remote_sensing.result r WHERE r.tenant_id=$1 AND r.organization_id=$2 AND r.field_season_id=$3 AND r.id=$4',[actor.tenantId,d.organizationId,d.fieldSeasonId,d.baselineResultId])).rows[0];if(!row||await this.repository.superseded(tx,actor,row.scene_id))fail('BASELINE_UNAVAILABLE');baseline=temporalBaseline(row.data,basis,scene.snapshot.capturedAt,p);}
  const key=uuidv7(),request={id:key,actor,base:d,command:ctx,context,profile:p,scene:{id:scene.id,snapshot:scene.snapshot,details:scene.details},basis,baseline,queuedAt:now};
  const code=state.state!=='FRESH'?'STALE_OR_UNKNOWN_SCENE':ready.code;
  const status=code?'UNCALCULATED':'QUEUED';
  await tx.query('INSERT INTO remote_sensing.job(tenant_id,id,organization_id,field_season_id,scene_id,actor_id,request) VALUES($1,$2,$3,$4,$5,$6,$7)',[actor.tenantId,key,d.organizationId,d.fieldSeasonId,d.sceneId,actor.subjectId,request]);
  await tx.query('INSERT INTO remote_sensing.job_state VALUES($1,$2,$3,0,$4,$5)',[actor.tenantId,key,status,now,code??null]);
  await this.repository.effect(tx,actor,d,ctx,key,'remote_sensing.job.created',{...request,status,code:code??null},now);return {id:key,status,code:code??null};
 });}
 correct(a:RsActor,input:Correct,c:RsCommand){return this.command(a,'remote_sensing.correct',input,c,async(tx,actor,d,ctx,_context,_p)=>{
  keys(d,['organizationId','fieldSeasonId','reason','oldId','newId']);id(d.oldId);id(d.newId);if(d.oldId===d.newId)fail('CORRECTION');
  const old=await this.repository.scene(tx,actor,d,d.oldId),next=await this.repository.scene(tx,actor,d,d.newId);
  const bind=(s:typeof old)=>fingerprint([s.context,s.snapshot.provider,s.snapshot.apiVersion,s.snapshot.externalId,s.snapshot.data.collection,new Date(s.snapshot.capturedAt).toISOString()]);
  if(bind(old)!==bind(next))fail('CORRECTION_CONTEXT');
  // Only an unsuperseded leaf can advance to an unused replacement: no cycles or branches.
  const exists=await tx.query('SELECT id FROM remote_sensing.correction WHERE tenant_id=$1 AND (old_id=ANY($2::uuid[]) OR new_id=$3)',[actor.tenantId,[d.oldId,d.newId],d.newId]);if(exists.rowCount)fail('CORRECTION_CONFLICT');
  const key=uuidv7(),result={id:key,oldId:d.oldId,newId:d.newId,reason:d.reason};
  await tx.query('INSERT INTO remote_sensing.correction(tenant_id,id,organization_id,field_season_id,old_id,new_id,reason) VALUES($1,$2,$3,$4,$5,$6,$7)',[actor.tenantId,key,d.organizationId,d.fieldSeasonId,d.oldId,d.newId,d.reason]);await this.repository.effect(tx,actor,d,ctx,key,'remote_sensing.scene.superseded',{...result,before:old,after:next},this.provider.now());return result;
 });}
 /** Trusted worker authorization port; deployment transport is explicit and default-deny. */
 async authorizeWorkerRequest(job:Record<string,any>):Promise<boolean>{
  const j=immutable(structuredClone(job));let tx:PoolClient|undefined;
  try{
   if(process.env.AGRO_DEPLOYMENT_MODE!=='LOCAL_PRIMARY')return false;
   id(j.id);id(j.actor?.tenantId);id(j.actor?.subjectId);id(j.base?.organizationId);id(j.base?.fieldSeasonId);
   await this.provider.authorize(j.actor,'remote_sensing.process',j.base.organizationId);
   tx=await this.repository.pool.connect();await tx.query('BEGIN');
   const stored=(await tx.query('SELECT request FROM remote_sensing.job WHERE tenant_id=$1 AND id=$2',[j.actor.tenantId,j.id])).rows[0];
   if(!stored||fingerprint(stored.request)!==fingerprint(j))return false;
   const context=await this.reference(tx,j.actor,j.base),p=await this.provider.profile(tx,j.actor,j.base.fieldSeasonId);
   license(p,this.provider.now(),true);
   if(fingerprint(context)!==fingerprint(j.context)||fingerprint(p)!==fingerprint(j.profile))return false;
   await this.provider.authorize(j.actor,'remote_sensing.process',j.base.organizationId);await tx.query('COMMIT');return true;
  }catch{return false;}finally{if(tx){await tx.query('ROLLBACK').catch(()=>undefined);tx.release();}}
 }
 async read(actor:RsActor,organizationId:string,fieldSeasonId:string,kind:'scenes'|'jobs'|'series'|'anomalies',key?:string){
  const a=Object.freeze({...actor});id(organizationId);id(fieldSeasonId);if(key!==undefined)id(key);if(!['scenes','jobs','series','anomalies'].includes(kind))fail('READ_KIND');
  await this.provider.authorize(a,'remote_sensing.view',organizationId);const tx=await this.repository.pool.connect();
  try{await tx.query('BEGIN');await this.reference(tx,a,{organizationId,fieldSeasonId,reason:'read'},false);let items:Record<string,unknown>[];
   if(kind==='scenes'){items=(await tx.query('SELECT s.id,s.snapshot,s.details,s.context,s.profile,s.recorded_at,c.new_id AS superseded_by FROM remote_sensing.scene s LEFT JOIN remote_sensing.correction c ON c.tenant_id=s.tenant_id AND c.old_id=s.id WHERE s.tenant_id=$1 AND s.organization_id=$2 AND s.field_season_id=$3 ORDER BY (s.snapshot->>\'capturedAt\')::timestamptz,s.id LIMIT 1001',[a.tenantId,organizationId,fieldSeasonId])).rows;for(const row of items)row.currentFreshness=freshness(row.snapshot as ProviderSnapshot<'satellite'>,this.provider.now(),(row.profile as RsProfile).maxAgeMs);}
   else if(kind==='jobs'){if(!key)fail('JOB_ID_REQUIRED');items=(await tx.query('SELECT j.id,j.scene_id,j.request,s.status,s.attempts,s.code,r.id AS result_id FROM remote_sensing.job j JOIN remote_sensing.job_state s ON s.tenant_id=j.tenant_id AND s.job_id=j.id LEFT JOIN remote_sensing.result r ON r.tenant_id=j.tenant_id AND r.job_id=j.id WHERE j.tenant_id=$1 AND j.organization_id=$2 AND j.field_season_id=$3 AND j.id=$4',[a.tenantId,organizationId,fieldSeasonId,key])).rows;if(!items.length)fail('NOT_AVAILABLE');}
   else if(kind==='series')items=(await tx.query('SELECT r.id,r.data,r.processed_at,c.new_id AS superseded_by FROM remote_sensing.result r LEFT JOIN remote_sensing.correction c ON c.tenant_id=r.tenant_id AND c.old_id=r.scene_id WHERE r.tenant_id=$1 AND r.organization_id=$2 AND r.field_season_id=$3 ORDER BY (r.data->>\'capturedAt\')::timestamptz,r.id LIMIT 1001',[a.tenantId,organizationId,fieldSeasonId])).rows;
   else items=(await tx.query('SELECT z.id,z.result_id,z.data,ST_AsGeoJSON(z.geometry,17,0)::json AS geometry,c.new_id AS superseded_by FROM remote_sensing.anomaly z JOIN remote_sensing.result r ON r.tenant_id=z.tenant_id AND r.id=z.result_id LEFT JOIN remote_sensing.correction c ON c.tenant_id=r.tenant_id AND c.old_id=r.scene_id WHERE z.tenant_id=$1 AND z.organization_id=$2 AND z.field_season_id=$3 ORDER BY z.id LIMIT 1001',[a.tenantId,organizationId,fieldSeasonId])).rows;
   if(Buffer.byteLength(JSON.stringify(items))>8388608)fail('RESULT_SIZE');await this.provider.authorize(a,'remote_sensing.view',organizationId);await tx.query('COMMIT');return immutable({items:items.slice(0,1000),truncated:items.length>1000});
  }catch(e){await tx.query('ROLLBACK').catch(()=>undefined);throw e;}finally{tx.release();}
 }
}
