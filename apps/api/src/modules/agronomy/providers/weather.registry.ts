import { ForbiddenException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { fingerprint } from '../../../../../../packages/connectors/src/index.cjs';
import { immutable } from '../../providers/providers.validation';
import { WEATHER_ACTIONS, type WeatherActor, type WeatherPolicy } from './weather.types';
import { id, time, validatePolicy } from './weather.validation';
@Injectable()
export class WeatherRegistry {
 private policy?:WeatherPolicy;private readonly versions=new Map<string,string>();
 install(p:WeatherPolicy){if(this.policy)throw Error('WEATHER_POLICY_IMMUTABLE');if(!p||['authorize','configuration','orgContext','now'].some(k=>typeof p[k as keyof WeatherPolicy]!=='function'))throw Error('WEATHER_POLICY_INVALID');this.policy=Object.freeze({...p});}
 async authorize(a:WeatherActor,action:string,org:string){let ok=false;try{id(a.tenantId);id(a.subjectId);id(org);ok=WEATHER_ACTIONS.has(action)&&!!await this.policy?.authorize(Object.freeze({...a}),action,org);}catch{}if(!ok)throw new ForbiddenException('WEATHER_FORBIDDEN');}
 now(){if(!this.policy)throw new ServiceUnavailableException('WEATHER_POLICY_UNAVAILABLE');const now=this.policy.now();time(now);return now;}
 async configuration(tx:PoolClient,a:WeatherActor,field:string){const raw=await this.policy?.configuration(tx,Object.freeze({...a}),field);const p=structuredClone(raw);validatePolicy(p,field);const key=JSON.stringify([a.tenantId,p.id,p.version]),hash=fingerprint(p);if(this.versions.has(key)&&this.versions.get(key)!==hash)throw Error('WEATHER_POLICY_VERSION_CONFLICT');this.versions.set(key,hash);return immutable(p);}
 async orgContext(a:WeatherActor){const c=await this.policy?.orgContext(Object.freeze({...a}));if(!c)throw new ForbiddenException('WEATHER_CALENDAR_UNAVAILABLE');return Object.freeze({...c});}
}
