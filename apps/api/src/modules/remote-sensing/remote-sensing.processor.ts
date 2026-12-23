import { validateProfile } from './remote-sensing.validation';
import type { RsProfile, SceneDetails } from './remote-sensing.types';
/** Preparation only: no raster or full-scene computation runs in the HTTP process. */
export function prepareProcessing(p:RsProfile|undefined,d?:SceneDetails):{status:'READY'|'UNCALCULATED';code?:string}{
 if(!p)return {status:'UNCALCULATED',code:'PROFILE_UNAVAILABLE'};validateProfile(p);
 if(p.processing.formula==='TRUE_COLOR')return {status:'UNCALCULATED',code:'PREVIEW_PORT_UNAVAILABLE'};
 if(p.windowAccess!=='CONFIGURED')return {status:'UNCALCULATED',code:'WINDOW_PROVIDER_UNAVAILABLE'};
 if(d&&[...Object.values(p.processing.bands),{band:p.processing.mask.band,sourceResolutionM:p.processing.mask.sourceResolutionM,sourceCrs:p.processing.mask.sourceCrs}].some(b=>!d.bands.some(x=>x.band===b.band&&x.resolutionM===b.sourceResolutionM&&x.crs===b.sourceCrs)))return {status:'UNCALCULATED',code:'MISSING_BANDS'};
 return {status:'READY'};
}
