import { Inject, Injectable, OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Pool, type PoolClient } from 'pg';
import { fingerprint } from '../../../../../../packages/connectors/src/index.cjs';
import { executeCommandEffect } from '../../../common/command-boundary';
import { FarmService } from '../../farm/farm.service';
import { GisService } from '../../gis/gis.service';
import { OrgService } from '../../org/org.service';
import { ProvidersService } from '../../providers/providers.service';
import type { ProviderSnapshot } from '../../providers/providers.contracts.v1';
import { freshness, immutable } from '../../providers/providers.validation';
import { uuidv7 } from '../../gis/gis.validation';
import { WeatherRegistry } from './weather.registry';
import { calculateGdd } from './weather.gdd';
import { date, fail, id, keys, text, time, timezone } from './weather.validation';
import type { GddPolicy, StoredWeather, WeatherActor, WeatherCommand, WeatherContext } from './weather.types';
export const WEATHER_POOL=Symbol('WEATHER_POOL');
interface Base {organizationId:string;fieldSeasonId:string;reason:string;}
interface Ingest extends Base {profileId:string;mode:'HISTORY'|'FORECAST';from:string;to:string;}
interface Calculate extends Base {snapshotIds:string[];from:string;to:string;}
interface Correct extends Base {oldId:string;newId:string;}
type TxEffect<T extends Base>=(tx:PoolClient,a:WeatherActor,d:T,c:WeatherCommand,context:WeatherContext,p:GddPolicy,now:string)=>Promise<Record<string,unknown>>;
/** Source identities deliberately mirror external-provider/1; opaque versions never imply recency. */
function sourceKey(s:ProviderSnapshot<'weather'>){const d=s.data;return fingerprint([s.provider,s.apiVersion,s.externalId,s.sourceVersion,s.capturedAt,s.processedAt,[d.mode,d.model,d.runAt,d.spatialMethod,d.point,d.resolution]]);}
@Injectable()
export class WeatherService implements OnModuleDestroy {
 constructor(@Inject(WEATHER_POOL)readonly pool:Pool,readonly registry:WeatherRegistry,private readonly providers:ProvidersService,private readonly farm:FarmService,private readonly gis:GisService,private readonly org:OrgService){}
 async onModuleDestroy(){await this.pool.end();}
 private async reference(tx:PoolClient,a:WeatherActor,organizationId:string,fieldSeasonId:string):Promise<WeatherContext>{
  const f=await this.farm.weatherReferenceInTransaction(tx,a,fieldSeasonId);if(f.organizationId!==organizationId)fail('CONTEXT_SCOPE');
  const geometry=f.geometryProvenance as Record<string,unknown>|null;id(geometry?.id);date(f.startDate);date(f.endDate);
  const calendar=await this.org.calendarReferenceInTransaction(tx,a.tenantId,organizationId,typeof f.siteId==='string'?f.siteId:undefined,await this.registry.orgContext(a));timezone(calendar.timezone);
  const location=await this.gis.weatherCentroidInTransaction(tx,a,geometry.id);
  return {fieldSeason:f,calendar,location,startDate:f.startDate,endDate:f.endDate};
 }
 private async command<T extends Base>(actor:WeatherActor,action:string,input:T,command:WeatherCommand,effect:TxEffect<T>){
  const a=Object.freeze({...actor}),d=immutable(structuredClone(input)),c=Object.freeze({...command});
  id(a.tenantId);id(a.subjectId);id(d.organizationId);id(d.fieldSeasonId);text(d.reason);keys(c,['idempotencyKey','correlationId','causationId']);for(const v of Object.values(c))text(v);
  if(Buffer.byteLength(JSON.stringify(d))>1048576)fail('SIZE');
  await this.registry.authorize(a,action,d.organizationId);if(process.env.AGRO_DEPLOYMENT_MODE!=='LOCAL_PRIMARY')fail('LOCAL_PRIMARY_REQUIRED');
  const hash=fingerprint({a,action,d}),tx=await this.pool.connect();
  try{
   await tx.query('BEGIN');await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('weather/'||$1,0))",[a.tenantId]);
   await this.registry.authorize(a,action,d.organizationId);
   const context=await this.reference(tx,a,d.organizationId,d.fieldSeasonId),p=await this.registry.configuration(tx,a,d.fieldSeasonId),now=this.registry.now();
   if(p.dailyTimezone!==context.calendar.timezone)fail('CALENDAR_POLICY');
   const old=(await tx.query('SELECT * FROM weather.command_idempotency WHERE tenant_id=$1 AND idempotency_key=$2',[a.tenantId,c.idempotencyKey])).rows[0];
   let result:Record<string,unknown>;
   if(old){if(old.fingerprint!==hash||old.action!==action)fail('IDEMPOTENCY_CONFLICT');result=old.response;}
   else{
   await tx.query('INSERT INTO weather.policy(tenant_id,id,version,hash,data) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',[a.tenantId,p.id,p.version,fingerprint(p),p]);
   const storedPolicy=(await tx.query('SELECT hash FROM weather.policy WHERE tenant_id=$1 AND id=$2 AND version=$3',[a.tenantId,p.id,p.version])).rows[0];if(storedPolicy.hash!==fingerprint(p))fail('POLICY_VERSION_CONFLICT');
    result=await executeCommandEffect({transaction:tx,effect:()=>effect(tx,a,d,c,context,p,now)});
    await tx.query('INSERT INTO weather.command_idempotency(tenant_id,idempotency_key,action,fingerprint,response) VALUES($1,$2,$3,$4,$5)',[a.tenantId,c.idempotencyKey,action,hash,result]);
   }
   // Awaited providers/owner callbacks cannot publish after a permission revocation.
   await this.registry.authorize(a,action,d.organizationId);
   if(fingerprint(await this.reference(tx,a,d.organizationId,d.fieldSeasonId))!==fingerprint(context))fail('CONTEXT_CHANGED');
   await tx.query('COMMIT');return immutable(structuredClone(result));
  }catch(e){await tx.query('ROLLBACK').catch(()=>undefined);throw e;}finally{tx.release();}
 }
 private async evidence(tx:PoolClient,a:WeatherActor,d:Base,c:WeatherCommand,entityId:string,action:string,eventName:string,data:Record<string,unknown>,now:string){
  await tx.query('INSERT INTO weather.audit(id,tenant_id,entity_id,action,actor_id,reason,data,correlation_id,causation_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[randomUUID(),a.tenantId,entityId,action,a.subjectId,d.reason,data,c.correlationId,c.causationId]);
  const eventId=randomUUID(),payload={eventId,entityId,revisionId:entityId,revision:'1',tenantId:a.tenantId,actorId:a.subjectId,correlationId:c.correlationId,causationId:c.causationId,occurredAt:now};
  await tx.query("INSERT INTO weather.outbox_event(id,tenant_id,event_name,event_version,producer,entity_id,actor_id,correlation_id,causation_id,occurred_at,payload) VALUES($1,$2,$3,'1.0.0','weather',$4,$5,$6,$7,$8,$9)",[eventId,a.tenantId,eventName,entityId,a.subjectId,c.correlationId,c.causationId,now,payload]);
 }
 ingest(actor:WeatherActor,input:Ingest,c:WeatherCommand){return this.command(actor,'weather.ingest',input,c,async(tx,a,d,ctx,context,p,now)=>{
  keys(d,['organizationId','fieldSeasonId','reason','profileId','mode','from','to']);text(d.profileId);time(d.from);time(d.to);if(!['HISTORY','FORECAST'].includes(d.mode)||Date.parse(d.from)>Date.parse(d.to)||d.profileId!==p.profileId)fail('QUERY');
  const query={kind:'weather' as const,mode:d.mode,point:context.location.point,from:d.from,to:d.to};
  const response=await this.providers.read(a,d.profileId,query,{correlationId:ctx.correlationId,timeoutMs:p.timeoutMs,maxAgeMs:p.maxAgeMs,now});
  const receivedAt=this.registry.now();
  const records=[];
  for(const record of response.records){
   const s=structuredClone(record.snapshot) as ProviderSnapshot<'weather'>;
   if(s.kind!=='weather'||s.provider!==p.provider||s.apiVersion!==p.apiVersion||s.data.model!==p.model||s.data.resolution!==p.resolution||Date.parse(s.retrievedAt)>Date.parse(receivedAt)||(d.mode==='HISTORY'&&s.data.variables.some(v=>Date.parse(v.at)>Date.parse(s.retrievedAt))))fail('PROVIDER_BINDING');
   const sk=sourceKey(s),hash=fingerprint({...s,retrievedAt:null});
   let row=(await tx.query('SELECT * FROM weather.snapshot WHERE tenant_id=$1 AND field_season_id=$2 AND profile_id=$3 AND source_key=$4',[a.tenantId,d.fieldSeasonId,d.profileId,sk])).rows[0];
   if(row&&row.content_hash!==hash)fail('DUPLICATE_CONFLICT');
   if(!row){const key=uuidv7();await tx.query('INSERT INTO weather.snapshot(tenant_id,id,organization_id,field_season_id,profile_id,source_key,content_hash,snapshot,context,source_policy,initial_freshness) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[a.tenantId,key,d.organizationId,d.fieldSeasonId,d.profileId,sk,hash,s,context,p,freshness(s,receivedAt,p.maxAgeMs)]);row={id:key};}
   records.push({snapshotId:row.id,freshness:freshness(s,receivedAt,p.maxAgeMs),retrievedAt:s.retrievedAt});
  }
  const key=uuidv7(),data={id:key,status:response.status,query,context,policy:p,records,...(response.error?{error:response.error}:{}),receivedAt};
  await tx.query('INSERT INTO weather.ingestion(tenant_id,id,organization_id,field_season_id,data) VALUES($1,$2,$3,$4,$5)',[a.tenantId,key,d.organizationId,d.fieldSeasonId,data]);
  await this.evidence(tx,a,d,ctx,key,'weather.ingest','weather.ingestion.completed',data,receivedAt);return data;
 });}
 calculate(actor:WeatherActor,input:Calculate,c:WeatherCommand){return this.command(actor,'weather.calculate',input,c,async(tx,a,d,ctx,context,p,now)=>{
  keys(d,['organizationId','fieldSeasonId','reason','snapshotIds','from','to']);date(d.from);date(d.to);if(d.from<context.startDate||d.to>context.endDate||!Array.isArray(d.snapshotIds)||!d.snapshotIds.length||d.snapshotIds.length>1000||new Set(d.snapshotIds).size!==d.snapshotIds.length)fail('INPUT');
  const inputs=[];let bytes=0;for(const key of d.snapshotIds){id(key);const row=await this.snapshotInTransaction(tx,a,d.organizationId,d.fieldSeasonId,key);bytes+=Buffer.byteLength(JSON.stringify(row));if(bytes>1048576)fail('INPUT_SIZE');if((await tx.query('SELECT id FROM weather.correction WHERE tenant_id=$1 AND old_id=$2',[a.tenantId,key])).rowCount)fail('SUPERSEDED_INPUT');inputs.push(row);}
  const result=calculateGdd(inputs,p,d.from,d.to,now),key=uuidv7(),data={id:key,fieldSeasonId:d.fieldSeasonId,context,...result};
  await tx.query('INSERT INTO weather.calculation(tenant_id,id,organization_id,field_season_id,policy_id,policy_version,policy_hash,result) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[a.tenantId,key,d.organizationId,d.fieldSeasonId,p.id,p.version,fingerprint(p),data]);
  for(const r of inputs)await tx.query('INSERT INTO weather.calculation_input(tenant_id,calculation_id,snapshot_id) VALUES($1,$2,$3)',[a.tenantId,key,r.id]);
  await this.evidence(tx,a,d,ctx,key,'weather.calculate','weather.gdd.calculated',data,now);return data;
 });}
 supersede(actor:WeatherActor,input:Correct,c:WeatherCommand){return this.command(actor,'weather.correct',input,c,async(tx,a,d,ctx,_context,_p,now)=>{
  keys(d,['organizationId','fieldSeasonId','reason','oldId','newId']);id(d.oldId);id(d.newId);if(d.oldId===d.newId)fail('CORRECTION');
  const old=await this.snapshotInTransaction(tx,a,d.organizationId,d.fieldSeasonId,d.oldId),replacement=await this.snapshotInTransaction(tx,a,d.organizationId,d.fieldSeasonId,d.newId);
  const x=old.snapshot,y=replacement.snapshot;if(old.sourcePolicy.profileId!==replacement.sourcePolicy.profileId||x.provider!==y.provider||x.apiVersion!==y.apiVersion||x.externalId!==y.externalId||x.data.mode!==y.data.mode||x.data.model!==y.data.model||fingerprint(x.data.point)!==fingerprint(y.data.point)||fingerprint(old.context)!==fingerprint(replacement.context))fail('CORRECTION_CONTEXT');
  const existing=await tx.query('SELECT old_id,new_id FROM weather.correction WHERE tenant_id=$1 AND (old_id=ANY($2::uuid[]) OR new_id=$3)',[a.tenantId,[d.oldId,d.newId],d.oldId]);
  // A retained chain can advance at its current leaf only; this forbids cycles and ambiguous branches.
  if(existing.rows.some(r=>r.old_id===d.oldId||r.old_id===d.newId||r.new_id===d.oldId&&r.old_id===d.newId))fail('CORRECTION_CONFLICT');
  const key=uuidv7(),data={id:key,oldId:d.oldId,newId:d.newId,reason:d.reason};
  await tx.query('INSERT INTO weather.correction(tenant_id,id,organization_id,field_season_id,old_id,new_id,reason) VALUES($1,$2,$3,$4,$5,$6,$7)',[a.tenantId,key,d.organizationId,d.fieldSeasonId,d.oldId,d.newId,d.reason]);
  await this.evidence(tx,a,d,ctx,key,'weather.correct','weather.snapshot.superseded',{...data,before:old,after:replacement},now);return data;
 });}
 private async snapshotInTransaction(tx:PoolClient,a:WeatherActor,org:string,field:string,key:string):Promise<StoredWeather>{
  const r=(await tx.query('SELECT id,snapshot,context,source_policy AS "sourcePolicy" FROM weather.snapshot WHERE tenant_id=$1 AND organization_id=$2 AND field_season_id=$3 AND id=$4',[a.tenantId,org,field,key])).rows[0];if(!r)fail('NOT_AVAILABLE');return r;
 }
 async read(actor:WeatherActor,organizationId:string,fieldSeasonId:string,kind:'snapshot'|'ingestion'|'calculation'|'correction',key:string){
  const a=Object.freeze({...actor});id(organizationId);id(fieldSeasonId);id(key);if(!['snapshot','ingestion','calculation','correction'].includes(kind))fail();
  await this.registry.authorize(a,'weather.view',organizationId);const tx=await this.pool.connect();try{
   await tx.query('BEGIN');const f=await this.farm.weatherReferenceInTransaction(tx,a,fieldSeasonId);if(f.organizationId!==organizationId)fail('CONTEXT_SCOPE');
   const r=(await tx.query(`SELECT * FROM weather.${kind} WHERE tenant_id=$1 AND organization_id=$2 AND field_season_id=$3 AND id=$4`,[a.tenantId,organizationId,fieldSeasonId,key])).rows[0];if(!r)fail('NOT_AVAILABLE');
   if(kind==='snapshot'){r.currentFreshness=freshness(r.snapshot,this.registry.now(),r.source_policy.maxAgeMs);r.supersession=(await tx.query('SELECT id,old_id,new_id,reason,recorded_at FROM weather.correction WHERE tenant_id=$1 AND (old_id=$2 OR new_id=$2)',[a.tenantId,key])).rows;}
   await this.registry.authorize(a,'weather.view',organizationId);await tx.query('COMMIT');return immutable(r);
  }catch(e){await tx.query('ROLLBACK').catch(()=>undefined);throw e;}finally{tx.release();}
 }
}
