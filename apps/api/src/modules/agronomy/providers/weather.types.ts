import type { PoolClient } from 'pg';
import type { OrgRequestContext } from '../../org/org.service';
import type { ProviderSnapshot } from '../../providers/providers.contracts.v1';
export const WEATHER_ACTIONS = new Set(['weather.view','weather.ingest','weather.correct','weather.calculate']);
export const GDD_FORMULA = 'daily-minmax-positive-excess/1' as const;
export interface WeatherActor {tenantId:string;subjectId:string;}
export interface WeatherCommand {idempotencyKey:string;correlationId:string;causationId:string;}
export interface GddPolicy {
 id:string;version:string;approvalRef:string;fieldSeasonId:string;crop:{id:string;revisionId:string};
 formula:typeof GDD_FORMULA;base:number;caps:null;temperatureUnit:string;resultUnit:string;
 tmin:string;tmax:string;profileId:string;provider:string;apiVersion:string;model:string;resolution:string;dailyTimezone:string;
 conversions:{unit:string;scale:number;offset:number;approvalRef:string}[];maxAgeMs:number;timeoutMs:number;
}
export interface WeatherContext {fieldSeason:Record<string,unknown>;calendar:{timezone:string;source:string;sourceId:string;fingerprint:string};location:{point:[number,number];geometryVersionId:string;method:string};startDate:string;endDate:string;}
export interface StoredWeather {id:string;context:WeatherContext;sourcePolicy:GddPolicy;snapshot:ProviderSnapshot<'weather'>;}
export interface WeatherPolicy {
 authorize(actor:Readonly<WeatherActor>,action:string,organizationId:string):Promise<boolean>;
 configuration(tx:PoolClient,actor:Readonly<WeatherActor>,fieldSeasonId:string):Promise<GddPolicy|undefined>;
 orgContext(actor:Readonly<WeatherActor>):Promise<OrgRequestContext>;
 now():string;
}
