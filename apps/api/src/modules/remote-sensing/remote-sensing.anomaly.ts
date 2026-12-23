import type { RsMetric, RsProfile } from './remote-sensing.types';
import { fail, time } from './remote-sensing.validation';
/** Source KPI-RS-019, explicit positive drop threshold. Candidate only, no command dispatch. */
export function temporalBaseline(previous:RsMetric|undefined,basis:string,capturedAt:string,p:RsProfile){
 if(!previous)return null;time(previous.capturedAt);time(capturedAt);
 const a=p.processing.anomaly;if(!a)fail('ANOMALY_POLICY_UNAVAILABLE');
 const gap=Date.parse(capturedAt)-Date.parse(previous.capturedAt);
 if(previous.status!=='CALCULATED'||previous.mean===null||previous.basis!==basis||gap<=0||gap>a.windowMs||previous.validPixelPercent<p.processing.minValidPixelPercent)fail('INCOMPATIBLE_BASELINE');
 return {resultId:previous.resultId,sceneId:previous.sceneId,status:previous.status,mean:previous.mean,median:previous.median,validPixelPercent:previous.validPixelPercent,basis:previous.basis,capturedAt:previous.capturedAt};
}
