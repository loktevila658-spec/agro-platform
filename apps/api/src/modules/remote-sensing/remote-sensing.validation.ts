import { BadRequestException } from '@nestjs/common';
import { instant } from '../providers/providers.validation';
import type { RsProfile, SceneDetails } from './remote-sensing.types';
export function fail(code='INVALID'):never { throw new BadRequestException('RS_'+code); }
export function keys(v:unknown,required:string[],optional:string[]=[]):asserts v is Record<string,unknown>{
 if(!v||typeof v!=='object'||Array.isArray(v)||required.some(k=>!Object.hasOwn(v,k))||Object.keys(v).some(k=>!required.includes(k)&&!optional.includes(k)))fail();
}
export function text(v:unknown):asserts v is string{if(typeof v!=='string'||!v.trim()||v.length>500)fail();}
export function id(v:unknown):asserts v is string{if(typeof v!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v))fail('ID');}
export function time(v:unknown):asserts v is string{if(!instant(v))fail('TIME');}
export function opaque(v:unknown):asserts v is string{if(typeof v!=='string'||!/^[-A-Za-z0-9_.]{1,200}$/.test(v))fail('UNSAFE_ASSET_REFERENCE');}
export function number(v:unknown,min:number,max:number):asserts v is number{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)fail('NUMBER');}
function integer(v:unknown,min:number,max:number){number(v,min,max);if(!Number.isSafeInteger(v))fail('INTEGER');}
export const FORMULAS:Record<string,{id:string;roles:string[]}>=Object.freeze({
 NDVI:{id:'KPI-RS-001/1',roles:['NIR','RED']},GNDVI:{id:'KPI-RS-002/1',roles:['NIR','GREEN']},NDRE:{id:'KPI-RS-003/1',roles:['NIR','RED_EDGE']},
 EVI:{id:'KPI-RS-004/1',roles:['NIR','RED','BLUE']},SAVI:{id:'KPI-RS-005/1',roles:['NIR','RED']},MSAVI2:{id:'KPI-RS-006/1',roles:['NIR','RED']},
 NDMI:{id:'KPI-RS-007/1',roles:['NIR','SWIR1']},NDWI_GREEN_NIR:{id:'KPI-RS-008/1',roles:['GREEN','NIR']},NBR:{id:'KPI-RS-009/1',roles:['NIR','SWIR2']},
 TRUE_COLOR:{id:'RGB/1',roles:['RED','GREEN','BLUE']},
});
export function validateProfile(v:unknown):asserts v is RsProfile{
 keys(v,['contractVersion','dataset','id','version','approvalRef','fieldSeasonId','providerProfileId','provider','apiVersion','collection','processingLevel','license','maxAgeMs','timeoutMs','maxSceneCloudPercent','windowAccess','processing','retry']);
 const p=v as unknown as RsProfile;
 if(p.contractVersion!=='remote-sensing-profile/1'||p.dataset!=='SENTINEL2_L2A'||p.processingLevel!=='L2A'||!['CONFIGURED','UNAVAILABLE'].includes(p.windowAccess))fail('PROFILE_VERSION');
 for(const t of [p.id,p.version,p.approvalRef,p.providerProfileId,p.provider,p.apiVersion,p.collection])text(t);id(p.fieldSeasonId);
 integer(p.maxAgeMs,0,Number.MAX_SAFE_INTEGER);integer(p.timeoutMs,1,30000);number(p.maxSceneCloudPercent,0,100);
 keys(p.license,['id','version','approvalRef','termsRef','attribution','validUntil','metadataStorage','numericDerivedStorage','transientProcessing','perpetualMetadataAndNumericRetention','retention']);
 const l=p.license;for(const t of [l.id,l.version,l.approvalRef,l.termsRef,l.attribution])text(t);time(l.validUntil);
 if(['metadataStorage','numericDerivedStorage','transientProcessing','perpetualMetadataAndNumericRetention'].some(k=>typeof l[k as keyof typeof l]!=='boolean')||l.retention!=='IMMUTABLE_METADATA_NUMERIC_NO_RASTERS')fail('LICENSE_POLICY');
 keys(p.processing,['algorithmVersion','formula','formulaVersion','bands','reflectanceRange','expectedRange','soilL','rounding','crs','resolutionM','gridOrigin','sampling','maxPixels','mask','minValidPixelPercent','anomaly']);
 const q=p.processing,f=FORMULAS[q.formula];
 if(q.algorithmVersion!=='raster-indices/1'||!f||q.formulaVersion!==f.id||q.sampling!=='CENTER'||!/^EPSG:[1-9][0-9]{2,5}$/.test(q.crs))fail('ALGORITHM_PROFILE');
 keys(q.bands,f.roles);const mapped=[];
 for(const b of Object.values(q.bands)){
  keys(b,['band','sourceResolutionM','sourceCrs','scale','offset','resampling']);opaque(b.band);number(b.sourceResolutionM,0.01,10000);number(b.scale,Number.MIN_VALUE,1e9);number(b.offset,-1e9,1e9);
  if(!['NONE','NEAREST','BILINEAR','CUBIC','AVERAGE'].includes(b.resampling))fail('RESAMPLING');mapped.push(b.band);
  if(!/^EPSG:[1-9][0-9]{2,5}$/.test(b.sourceCrs)||(b.resampling==='NONE'&&(b.sourceResolutionM!==q.resolutionM||b.sourceCrs!==q.crs)))fail('RESAMPLING');
 }
 if(new Set(mapped).size!==mapped.length)fail('BAND_MAPPING');
 for(const r of [q.reflectanceRange,q.expectedRange]){if(!Array.isArray(r)||r.length!==2)fail('RANGE');number(r[0],-1e9,1e9);number(r[1],-1e9,1e9);if(r[0]>=r[1])fail('RANGE');}
 if(q.formula==='SAVI')number(q.soilL,0,1e9);else if(q.soilL!==null)fail('SOIL_PARAMETER');
 if(q.rounding!==0.001)fail('ROUNDING_VERSION');number(q.resolutionM,0.01,10000);integer(q.maxPixels,1,65536);number(q.minValidPixelPercent,0,100);
 if(!Array.isArray(q.gridOrigin)||q.gridOrigin.length!==2)fail('GRID_ORIGIN');for(const c of q.gridOrigin)number(c,-1e9,1e9);
 if(q.formula==='NDVI'&&(q.bands.NIR?.band!=='B08'||q.bands.RED?.band!=='B04'||q.resolutionM!==10))fail('SENTINEL_NDVI_PROFILE');
 keys(q.mask,['version','band','sourceResolutionM','sourceCrs','resampling','validClasses','excluded']);text(q.mask.version);opaque(q.mask.band);number(q.mask.sourceResolutionM,0.01,10000);
 if(!/^EPSG:[1-9][0-9]{2,5}$/.test(q.mask.sourceCrs)||!['NONE','NEAREST'].includes(q.mask.resampling)||(q.mask.resampling==='NONE'&&(q.mask.sourceResolutionM!==q.resolutionM||q.mask.sourceCrs!==q.crs)))fail('MASK_RESAMPLING');
 keys(q.mask.excluded,['CLOUD','SHADOW','CIRRUS','SNOW','NODATA','SATURATED']);
 for(const a of Object.values(q.mask.excluded)){if(!Array.isArray(a)||!a.length||a.length>256||new Set(a).size!==a.length)fail('MASK_CLASSES');for(const c of a)integer(c,0,255);}
 if(!Array.isArray(q.mask.validClasses)||!q.mask.validClasses.length||q.mask.validClasses.length>256||new Set(q.mask.validClasses).size!==q.mask.validClasses.length)fail('MASK_CLASSES');
 const excluded=Object.values(q.mask.excluded).flat();for(const c of q.mask.validClasses){integer(c,0,255);if(excluded.includes(c))fail('MASK_CLASSES');}
 if(q.anomaly!==null){const a=q.anomaly;keys(a,['algorithmVersion','formulaVersion','windowMs','dropThreshold','zone','confidence','confidenceRef']);if(a.algorithmVersion!=='FIELD_MEAN_TEMPORAL_DELTA/1'||a.formulaVersion!=='KPI-RS-019/1'||a.zone!=='VALID_OBSERVATION_FOOTPRINT')fail('ANOMALY_PROFILE');integer(a.windowMs,1,Number.MAX_SAFE_INTEGER);number(a.dropThreshold,Number.MIN_VALUE,1e9);number(a.confidence,0,1);text(a.confidenceRef);}
 keys(p.retry,['maxAttempts','delayMs']);integer(p.retry.maxAttempts,1,10);integer(p.retry.delayMs,1,86400000);
}
export function license(p:RsProfile,now:string,derived=false){time(now);if(!p.license.metadataStorage||!p.license.perpetualMetadataAndNumericRetention||(derived&&(!p.license.transientProcessing||!p.license.numericDerivedStorage))||Date.parse(now)>Date.parse(p.license.validUntil))fail('LICENSE_UNAVAILABLE');}
export function details(v:unknown,hash:string,p:RsProfile):asserts v is SceneDetails{
 keys(v,['contractVersion','dataset','sourceHash','licenseId','licenseVersion','processingLevel','processingBaseline','footprint','bands']);const d=v as unknown as SceneDetails;
 if(d.contractVersion!=='remote-scene-details/1'||d.dataset!==p.dataset||d.sourceHash!==hash||d.licenseId!==p.license.id||d.licenseVersion!==p.license.version||d.processingLevel!==p.processingLevel)fail('SCENE_BINDING');text(d.processingBaseline);
 if(!d.footprint||!['Polygon','MultiPolygon'].includes(String(d.footprint.type))||!Array.isArray(d.bands)||!d.bands.length||d.bands.length>30)fail('SCENE_DETAILS');
 const names=new Set();for(const b of d.bands){keys(b,['band','resolutionM','crs']);if(!/^EPSG:[1-9][0-9]{2,5}$/.test(b.crs))fail('SOURCE_CRS');opaque(b.band);number(b.resolutionM,0.01,10000);if(names.has(b.band))fail('DUPLICATE_BAND');names.add(b.band);}
 if(Buffer.byteLength(JSON.stringify(d))>1048576)fail('SIZE');
}
