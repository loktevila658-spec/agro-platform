import { GDD_FORMULA, type GddPolicy } from './weather.types';
import { instant } from '../../providers/providers.validation';
export const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function fail(code='INVALID'):never{throw Error(`WEATHER_${code}`);}
export function object(v:unknown):asserts v is Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v))fail();}
export function keys(v:unknown,required:string[],optional:string[]=[]):void{object(v);if(required.some(k=>!Object.hasOwn(v,k))||Object.keys(v).some(k=>!required.includes(k)&&!optional.includes(k)))fail();}
export function text(v:unknown):asserts v is string{if(typeof v!=='string'||!v.trim()||v.length>500)fail();}
export function id(v:unknown):asserts v is string{if(typeof v!=='string'||!UUID.test(v))fail();}
export function time(v:unknown):asserts v is string{if(!instant(v))fail('TIME');}
export function timezone(v:unknown):asserts v is string{text(v);try{new Intl.DateTimeFormat('en',{timeZone:v}).format(0);}catch{fail('TIMEZONE');}}
export function date(v:unknown):asserts v is string{if(typeof v!=='string'||!/^\d{4}-\d\d-\d\d$/.test(v)||!Number.isFinite(Date.parse(v+'T00:00:00Z'))||new Date(v+'T00:00:00Z').toISOString().slice(0,10)!==v)fail('DATE');}
export function dates(from:string,to:string):string[]{date(from);date(to);if(from>to)fail('PERIOD');const days=[];for(let t=Date.parse(from+'T00:00:00Z');t<=Date.parse(to+'T00:00:00Z');t+=86400000){if(days.length>=3660)fail('PERIOD_LIMIT');days.push(new Date(t).toISOString().slice(0,10));}return days;}
export function localDate(at:string,zone:string):string{time(at);timezone(zone);const p=new Intl.DateTimeFormat('en-US',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(at));return ['year','month','day'].map(k=>p.find(x=>x.type===k)!.value).join('-');}
export function validatePolicy(v:unknown,field:string):asserts v is GddPolicy{
 keys(v,['id','version','approvalRef','fieldSeasonId','crop','formula','base','caps','temperatureUnit','resultUnit','tmin','tmax','profileId','provider','apiVersion','model','resolution','dailyTimezone','conversions','maxAgeMs','timeoutMs']);
 const p=v as unknown as GddPolicy;
 for(const x of [p.id,p.version,p.approvalRef,p.temperatureUnit,p.resultUnit,p.tmin,p.tmax,p.profileId,p.provider,p.apiVersion,p.model,p.resolution])text(x);
 id(p.fieldSeasonId);if(p.fieldSeasonId!==field||p.formula!==GDD_FORMULA||!Number.isFinite(p.base)||p.caps!==null||p.tmin===p.tmax)fail('POLICY');
 keys(p.crop,['id','revisionId']);id(p.crop.id);id(p.crop.revisionId);timezone(p.dailyTimezone);
 if(!Number.isSafeInteger(p.maxAgeMs)||p.maxAgeMs<0||!Number.isSafeInteger(p.timeoutMs)||p.timeoutMs<1||p.timeoutMs>30000||!Array.isArray(p.conversions)||!p.conversions.length||p.conversions.length>30)fail('POLICY');
 const units=new Set();for(const c of p.conversions){keys(c,['unit','scale','offset','approvalRef']);text(c.unit);text(c.approvalRef);if(!Number.isFinite(c.scale)||c.scale<=0||!Number.isFinite(c.offset)||units.has(c.unit))fail('UNIT_POLICY');units.add(c.unit);}
 if(!p.conversions.some(c=>c.unit===p.temperatureUnit&&c.scale===1&&c.offset===0))fail('UNIT_POLICY');
}
