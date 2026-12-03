import assert from 'node:assert/strict';
import test from 'node:test';
import { calculateGdd } from '../dist/modules/agronomy/providers/weather.gdd.js';
import { validatePolicy, dates, localDate } from '../dist/modules/agronomy/providers/weather.validation.js';
const field='019b0000-0000-7000-8000-000000000001';
export const policy={id:'fixture-policy',version:'1',approvalRef:'test-only-approved-policy',fieldSeasonId:field,crop:{id:field,revisionId:field},formula:'daily-minmax-positive-excess/1',base:10,caps:null,temperatureUnit:'degC',resultUnit:'degC.d',tmin:'temperature_min',tmax:'temperature_max',profileId:'fixture-profile',provider:'fixture-only',apiVersion:'1',model:'fixture-model',resolution:'daily',dailyTimezone:'Europe/Moscow',conversions:[{unit:'degC',scale:1,offset:0,approvalRef:'fixture-identity'},{unit:'fixture-kelvin',scale:1,offset:-273.15,approvalRef:'fixture-explicit-conversion'}],maxAgeMs:864000000,timeoutMs:50};
const now='2026-11-04T12:00:00.000Z';
function input(day,min,max,unit='degC'){return {id:field.slice(0,-2)+day.slice(-2),sourcePolicy:structuredClone(policy),context:{calendar:{timezone:'Europe/Moscow'}},snapshot:{kind:'weather',provider:'fixture-only',apiVersion:'1',data:{mode:'HISTORY',model:'fixture-model',resolution:'daily',runAt:'2026-11-04T00:00:00.000Z',variables:[{name:policy.tmin,unit,at:day+'T00:00:00.000Z',value:min},{name:policy.tmax,unit,at:day+'T00:00:00.000Z',value:max}]}}};}
test('approved DOC34 daily profile uses exact min/max, zero floor, explicit conversion and retains inputs',()=>{
 const r=calculateGdd([input('2026-11-01',0,10),input('2026-11-02',10,10),input('2026-11-03',283.15,303.15,'fixture-kelvin')],policy,'2026-11-01','2026-11-03',now);
 assert.deepEqual(r.days.map(x=>x.value),[0,0,10]);assert.equal(r.total,10);assert.equal(r.policy.base,10);assert.equal(r.formula,policy.formula);assert.equal(r.inputs.length,3);assert.deepEqual(calculateGdd(r.inputs,r.policy,r.from,r.to,r.evaluatedAt),r);
});
test('daily calendar handles timezone midnight, DST and leap boundaries without fixed 24-hour assumption',()=>{assert.equal(localDate('2026-11-01T21:30:00Z','Europe/Moscow'),'2026-11-02');assert.equal(localDate('2026-11-01T03:30:00Z','America/New_York'),'2026-10-31');assert.deepEqual(dates('2024-02-28','2024-03-01'),['2024-02-28','2024-02-29','2024-03-01']);assert.equal(dates('2026-03-07','2026-03-09').length,3);assert.throws(()=>dates('2026-02-30','2026-03-01'));});
test('no silent policy, cap, units, missing/stale/forecast or conflicting extrema',()=>{
 for(const p of [undefined,{...policy,base:undefined},{...policy,caps:30},{...policy,conversions:[]},{...policy,approvalRef:''}])assert.throws(()=>validatePolicy(p,field));
 const good=input('2026-11-01',8,20);assert.throws(()=>calculateGdd([],policy,'2026-11-01','2026-11-01',now));
 for(const mutate of [r=>r.snapshot.data.variables[0].value=null,r=>r.snapshot.data.mode='FORECAST',r=>r.snapshot.data.runAt='2020-01-01T00:00:00Z',r=>r.snapshot.data.variables[0].unit='unknown',r=>r.snapshot.data.variables[0].value=30,r=>r.snapshot.data.variables.push({...r.snapshot.data.variables[0]})]){const r=structuredClone(good);mutate(r);assert.throws(()=>calculateGdd([r],policy,'2026-11-01','2026-11-01',now));}
 assert.throws(()=>calculateGdd([good,good],policy,'2026-11-01','2026-11-01',now));
 const changed=calculateGdd([good],{...policy,base:0,version:'2'},'2026-11-01','2026-11-01',now);assert.equal(changed.total,14);
});
test('calculation honors source calendar through DST repeated and skipped hours',()=>{
 for(const [day,minAt,maxAt,evaluated] of [['2026-11-01','2026-11-01T05:30:00Z','2026-11-01T06:30:00Z','2026-11-04T12:00:00Z'],['2026-03-08','2026-03-08T06:30:00Z','2026-03-08T07:30:00Z','2026-03-09T12:00:00Z']]){
  const p={...policy,dailyTimezone:'America/New_York'},r=input(day,8,20);r.sourcePolicy=p;r.context.calendar.timezone=p.dailyTimezone;r.snapshot.data.runAt=evaluated;r.snapshot.data.variables[0].at=minAt;r.snapshot.data.variables[1].at=maxAt;
  const result=calculateGdd([r],p,day,day,evaluated);assert.equal(result.total,4);assert.equal(result.days[0].date,day);assert.equal(result.days[0].minAt,minAt);
 }
});
test('future run, unknown source calendar/profile, duplicate and unused inputs fail closed',()=>{
 const r=input('2026-11-01',8,20);
 for(const mutate of [x=>x.snapshot.data.runAt='2026-11-05T00:00:00Z',x=>x.sourcePolicy.dailyTimezone='UTC',x=>x.sourcePolicy.profileId='other',x=>x.snapshot.provider='other',x=>x.snapshot.data.resolution='hourly',x=>x.snapshot.data.variables[0].value=NaN]){const x=structuredClone(r);mutate(x);assert.throws(()=>calculateGdd([x],policy,'2026-11-01','2026-11-01',now));}
 assert.throws(()=>calculateGdd([r,input('2026-11-02',8,20)],policy,'2026-11-01','2026-11-01',now),/UNUSED_INPUT/);
 const full=structuredClone(r);full.snapshot.data.variables.push(...input('2026-11-02',2,8).snapshot.data.variables);assert.deepEqual(calculateGdd([full],policy,'2026-11-01','2026-11-02',now).days.map(d=>d.value),[4,0]);
});
