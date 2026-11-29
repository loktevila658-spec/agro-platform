import { freshness, immutable } from '../../providers/providers.validation';
import { type GddPolicy, type StoredWeather } from './weather.types';
import { dates, fail, localDate, time, validatePolicy } from './weather.validation';
/** DOC34 §14 only. Explicit daily-extrema bindings; no inferred hourly aggregation/caps/crop defaults. */
export function calculateGdd(inputs:StoredWeather[],policy:GddPolicy,from:string,to:string,evaluatedAt:string){
 validatePolicy(policy,policy.fieldSeasonId);time(evaluatedAt);const period=dates(from,to);
 if(!Array.isArray(inputs)||!inputs.length||inputs.length>1000||new Set(inputs.map(r=>r.id)).size!==inputs.length)fail('MISSING_INPUT');
 if(Buffer.byteLength(JSON.stringify(inputs))>1048576)fail('INPUT_SIZE');
 const byDay=new Map<string,{min:number;max:number;snapshotId:string;runAt:string;minAt:string;maxAt:string}>();
 for(const r of inputs){
  const s=r.snapshot,d=s.data;
  if(!r.sourcePolicy||r.sourcePolicy.fieldSeasonId!==policy.fieldSeasonId||r.sourcePolicy.dailyTimezone!==policy.dailyTimezone||r.sourcePolicy.profileId!==policy.profileId)fail('SOURCE_POLICY');
  if(s.kind!=='weather'||s.provider!==policy.provider||s.apiVersion!==policy.apiVersion||d.mode!=='HISTORY'||d.model!==policy.model||d.resolution!==policy.resolution||r.context.calendar.timezone!==policy.dailyTimezone)fail('DAILY_BINDING');
  if(freshness(s,evaluatedAt,policy.maxAgeMs).state!=='FRESH')fail('STALE_INPUT');
  const extrema=new Map<string,{min?:{value:number;at:string};max?:{value:number;at:string}}>();
  for(const v of d.variables){
   if(v.name!==policy.tmin&&v.name!==policy.tmax)continue;
   const day=localDate(v.at,policy.dailyTimezone);if(day<from||day>to)continue;
   const conversion=policy.conversions.find(c=>c.unit===v.unit);if(!conversion||v.value===null||!Number.isFinite(v.value))fail('MISSING_OR_UNIT');
   const value=v.value*conversion.scale+conversion.offset;if(!Number.isFinite(value))fail('OVERFLOW');
   const e=extrema.get(day)??{},k=v.name===policy.tmin?'min':'max';if(e[k])fail('DUPLICATE_DAY');e[k]={value,at:v.at};extrema.set(day,e);
  }
  if(!extrema.size)fail('UNUSED_INPUT');
  for(const [day,e] of extrema){if(!e.min||!e.max||e.min.value>e.max.value)fail('EXTREMA');if(byDay.has(day))fail('AMBIGUOUS_DAY');byDay.set(day,{min:e.min.value,max:e.max.value,snapshotId:r.id,runAt:d.runAt,minAt:e.min.at,maxAt:e.max.at});}
 }
 const days=period.map(day=>{const e=byDay.get(day);if(!e)fail('MISSING_DAY');const value=Math.max(0,e.min/2+e.max/2-policy.base);if(!Number.isFinite(value))fail('OVERFLOW');return {date:day,...e,value};});
 const total=days.reduce((sum,d)=>sum+d.value,0);if(!Number.isFinite(total))fail('OVERFLOW');
 return immutable(structuredClone({formula:policy.formula,policy,from,to,evaluatedAt,timezone:policy.dailyTimezone,unit:policy.resultUnit,inputs,days,total}));
}
