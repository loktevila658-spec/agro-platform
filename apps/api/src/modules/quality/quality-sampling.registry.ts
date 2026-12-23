import {ForbiddenException,Injectable} from '@nestjs/common';
import type {PoolClient} from 'pg';
import type {SyncActor} from '../sync/sync.types';
import {QUALITY_ACTIONS,type QualityParty,type QualityPolicy,type PlannedSampleAuthorization} from './quality-sampling.types';
import {id,text,validateProfile} from './quality-sampling.validation';
@Injectable()
export class QualitySamplingRegistry {
 private policy?:Readonly<QualityPolicy>;
 install(policy:QualityPolicy){if(this.policy)throw Error('QUALITY_POLICY_IMMUTABLE');if(!policy||['authorize','captureScopes','profile','party'].some(k=>typeof policy[k as keyof QualityPolicy]!=='function')||policy.offlineTtlSeconds!==undefined&&(!Number.isSafeInteger(policy.offlineTtlSeconds)||policy.offlineTtlSeconds<1||policy.offlineTtlSeconds>604800))throw Error('QUALITY_POLICY_INVALID');this.policy=Object.freeze({...policy});}
 now(){const value=this.policy?.now?.()??Date.now();if(!Number.isFinite(value))throw Error('QUALITY_CLOCK_INVALID');return value;}
 async plannedSamples(tx:PoolClient,a:SyncActor):Promise<PlannedSampleAuthorization[]>{
 const plans=await this.policy?.plannedSamples?.(tx,Object.freeze({...a}))??[];
 if(!Array.isArray(plans)||plans.length>1000)throw new ForbiddenException('QUALITY_PLANS_UNAVAILABLE');
 const seen=new Set<string>();
 for(const p of plans){for(const k of ['sampleId','tenantId','actorId','deviceId','organizationId','fieldSeasonId','fieldId','fieldRevisionId','fieldSeasonRevisionId','geometryVersionId','surveyId'] as const)id(p[k]);
 for(const k of ['surveyVersion','planVersion','validFrom','expiresAt'] as const)text(p[k],128);
 if(p.tenantId!==a.tenantId||p.actorId!==a.userId||p.deviceId!==a.deviceId||!Number.isSafeInteger(p.scopeVersion)||p.scopeVersion<1||typeof p.revoked!=='boolean'||seen.has(p.sampleId)||!Number.isFinite(Date.parse(p.validFrom))||!Number.isFinite(Date.parse(p.expiresAt))||Date.parse(p.expiresAt)<=Date.parse(p.validFrom))throw new ForbiddenException('QUALITY_PLAN_INVALID');seen.add(p.sampleId);
 }
 return structuredClone(plans);
 }
 get ttl(){return this.policy?.offlineTtlSeconds;}
 async can(a:SyncActor,action:string,org:string){try{id(a.tenantId);id(a.userId);id(org);return QUALITY_ACTIONS.has(action)&&!!await this.policy?.authorize(Object.freeze({...a}),action,org);}catch{return false;}}
 async authorize(a:SyncActor,action:string,org:string){if(!await this.can(a,action,org))throw new ForbiddenException('QUALITY_FORBIDDEN');}
 async scopes(a:SyncActor){const scopes=await this.policy?.captureScopes(Object.freeze({...a}));if(!Array.isArray(scopes)||scopes.length>1000)throw new ForbiddenException('QUALITY_SCOPES_UNAVAILABLE');const seen=new Set<string>();for(const s of scopes){id(s.organizationId);id(s.fieldSeasonId);if(seen.has(s.fieldSeasonId))throw Error('QUALITY_DUPLICATE_SCOPE');seen.add(s.fieldSeasonId);}return structuredClone(scopes);}
 async profile(tx:PoolClient,a:SyncActor,field:string){const p=await this.policy?.profile(tx,Object.freeze({...a}),field);if(!p)throw new ForbiddenException('QUALITY_PROFILE_UNAVAILABLE');return validateProfile(p);}
 async party(tx:PoolClient,a:SyncActor,partyId:string,org:string,acting=false):Promise<QualityParty>{
 id(partyId);const p=await this.policy?.party(tx,Object.freeze({...a}),partyId,org);
 if(!p||p.id!==partyId||p.tenantId!==a.tenantId||p.organizationId!==org||!['PERSON','LAB'].includes(p.kind)||!Array.isArray(p.authorizedActorIds))throw new ForbiddenException('QUALITY_PARTY_UNAVAILABLE');
 text(p.version,128);for(const x of p.authorizedActorIds)id(x);if(acting&&!p.authorizedActorIds.includes(a.userId))throw new ForbiddenException('QUALITY_CUSTODIAN_FORBIDDEN');return structuredClone(p);
 }
}
