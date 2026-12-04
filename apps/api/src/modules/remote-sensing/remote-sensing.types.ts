import type { PoolClient } from 'pg';
import type { ProviderSnapshot } from '../providers/providers.contracts.v1';
export const RS_ACTIONS = new Set(['remote_sensing.view','remote_sensing.process','remote_sensing.correct']);
export interface RsActor { tenantId:string; subjectId:string; }
export interface RsCommand { idempotencyKey:string; correlationId:string; causationId:string; }
export interface RsBase { organizationId:string; fieldSeasonId:string; reason:string; }
export type RsFormula = 'NDVI'|'GNDVI'|'NDRE'|'EVI'|'SAVI'|'MSAVI2'|'NDMI'|'NDWI_GREEN_NIR'|'NBR'|'TRUE_COLOR';
export interface RsProfile {
 contractVersion:'remote-sensing-profile/1'; dataset:'SENTINEL2_L2A'; id:string; version:string; approvalRef:string; fieldSeasonId:string;
 providerProfileId:string; provider:string; apiVersion:string; collection:string; processingLevel:'L2A';
 license:{id:string;version:string;approvalRef:string;termsRef:string;attribution:string;validUntil:string;metadataStorage:boolean;numericDerivedStorage:boolean;transientProcessing:boolean;perpetualMetadataAndNumericRetention:boolean;retention:'IMMUTABLE_METADATA_NUMERIC_NO_RASTERS';};
 maxAgeMs:number; timeoutMs:number; maxSceneCloudPercent:number; windowAccess:'CONFIGURED'|'UNAVAILABLE';
 processing:{
  algorithmVersion:'raster-indices/1'; formula:RsFormula; formulaVersion:string;
  bands:Record<string,{band:string;sourceResolutionM:number;sourceCrs:string;scale:number;offset:number;resampling:string}>;
  reflectanceRange:[number,number]; expectedRange:[number,number]; soilL:number|null; rounding:number;
  crs:string; resolutionM:number; gridOrigin:[number,number]; sampling:'CENTER'; maxPixels:number;
  mask:{version:string;band:string;sourceResolutionM:number;sourceCrs:string;resampling:string;validClasses:number[];excluded:Record<'CLOUD'|'SHADOW'|'CIRRUS'|'SNOW'|'NODATA'|'SATURATED',number[]>;};
  minValidPixelPercent:number;
  anomaly:null|{algorithmVersion:'FIELD_MEAN_TEMPORAL_DELTA/1';formulaVersion:'KPI-RS-019/1';windowMs:number;dropThreshold:number;zone:'VALID_OBSERVATION_FOOTPRINT';confidence:number;confidenceRef:string;};
 };
 retry:{maxAttempts:number;delayMs:number;};
}
export interface SceneDetails {
 contractVersion:'remote-scene-details/1';dataset:'SENTINEL2_L2A';sourceHash:string;licenseId:string;licenseVersion:string;
 processingLevel:'L2A';processingBaseline:string;footprint:Record<string,unknown>;
 bands:{band:string;resolutionM:number;crs:string}[];
}
export interface RsPolicy {
 authorize(actor:Readonly<RsActor>,action:string,organizationId:string):Promise<boolean>;
 configuration(tx:PoolClient,actor:Readonly<RsActor>,fieldSeasonId:string):Promise<RsProfile|undefined>;
 now():string;
 describe?(snapshot:Readonly<ProviderSnapshot<'satellite'>>,signal:AbortSignal):Promise<SceneDetails>;
}
export interface RsContext {fieldSeason:Record<string,unknown>;geometry:Record<string,unknown>;}
export interface RsScene { id:string; snapshot:ProviderSnapshot<'satellite'>; details:SceneDetails; context:RsContext; profile:RsProfile; }
export interface RsMetric {status:string;mean:number|null;median:number|null;validPixelPercent:number;basis:string;capturedAt:string;sceneId:string;resultId:string;}
