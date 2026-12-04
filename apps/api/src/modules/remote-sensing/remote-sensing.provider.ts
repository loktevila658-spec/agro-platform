import { ForbiddenException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { ProvidersService } from '../providers/providers.service';
import { immutable } from '../providers/providers.validation';
import type { ProviderSnapshot, SatelliteQuery } from '../providers/providers.contracts.v1';
import type { RsActor, RsPolicy, RsProfile } from './remote-sensing.types';
import { RS_ACTIONS } from './remote-sensing.types';
import { details, id, license, time, validateProfile } from './remote-sensing.validation';
@Injectable()
export class RemoteSensingProvider {
 private policy?:Readonly<RsPolicy>;
 constructor(private readonly providers:ProvidersService){}
 /** Trusted composition only, never HTTP input. No vendor or real license grant is installed. */
 install(p:RsPolicy){if(this.policy||!p||['authorize','configuration','now'].some(k=>typeof p[k as keyof RsPolicy]!=='function'))throw Error('RS_POLICY_IMMUTABLE');this.policy=Object.freeze({...p});}
 async authorize(actor:RsActor,action:string,org:string){let allowed=false;try{id(actor.tenantId);id(actor.subjectId);id(org);allowed=RS_ACTIONS.has(action)&&!!await this.policy?.authorize(Object.freeze({...actor}),action,org);}catch{}if(!allowed)throw new ForbiddenException('RS_FORBIDDEN');}
 now(){if(!this.policy)throw new ServiceUnavailableException('RS_POLICY_UNAVAILABLE');const n=this.policy.now();time(n);return n;}
 async profile(tx:PoolClient,a:RsActor,field:string){const p=structuredClone(await this.policy?.configuration(tx,Object.freeze({...a}),field));if(p===undefined)throw new ServiceUnavailableException('RS_PROFILE_UNAVAILABLE');validateProfile(p);if(p.fieldSeasonId!==field)throw new ServiceUnavailableException('RS_PROFILE_SCOPE');return immutable(p);}
 async search(a:RsActor,p:RsProfile,q:SatelliteQuery,correlationId:string){license(p,this.now());return this.providers.read(a,p.providerProfileId,q,{correlationId,timeoutMs:p.timeoutMs,maxAgeMs:p.maxAgeMs,now:this.now()});}
 async describe(s:ProviderSnapshot<'satellite'>,p:RsProfile){
  if(!this.policy?.describe)return null;const controller=new AbortController();let timer:NodeJS.Timeout|undefined;
  try{const value=await Promise.race([this.policy.describe(immutable(structuredClone(s)),controller.signal),new Promise<never>((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(Error('RS_PROVIDER_TIMEOUT'));},p.timeoutMs);})]);const d=structuredClone(value);details(d,s.sourceHash,p);license(p,this.now());return immutable(d);}
  catch{throw new ServiceUnavailableException('RS_SCENE_DETAILS_UNAVAILABLE');}finally{if(timer)clearTimeout(timer);}
 }
}
