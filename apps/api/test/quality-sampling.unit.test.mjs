import assert from 'node:assert/strict';
import test from 'node:test';
import {validateSample,validateCustody,transition,validateProfile} from '../dist/modules/quality/quality-sampling.validation.js';
const id='019b5000-0000-7000-8000-000000000001';
const input={organizationId:id,fieldSeasonId:id,sampleType:'SOIL',humanIdentifier:'isolated-test-label',collectorId:id,collectedAt:'2026-12-23T09:00:00Z'};
const profile={version:'isolated-policy/1',requireSeal:false,quantityRequired:false,quantityUnits:[],depthUnits:[],receiptConditions:['NORMAL']};
test('manual SOIL and PLANT samples retain identity without inventing GPS, quantity or seals',()=>{
 for(const sampleType of ['SOIL','PLANT'])assert.deepEqual(validateSample({...input,sampleType}),{...input,sampleType});
 for(const patch of [{sampleType:'GRAIN'},{humanIdentifier:''},{collectedAt:'invalid'},{collectorId:'x'},{composite:[]},{quantity:{value:'NaN',uom:'kg'}},{actual:{latitude:0,longitude:0,accuracyMetres:-1,provider:'GPS',observedAt:input.collectedAt}}])assert.throws(()=>validateSample({...input,...patch}));
});
test('planned and actual coordinates remain separate immutable evidence',()=>{
 const v={...input,planned:{pointId:id,latitude:1,longitude:2,plannedAt:input.collectedAt},actual:{latitude:3,longitude:4,accuracyMetres:2,provider:'GPS',observedAt:input.collectedAt}};
 const result=validateSample(v);v.actual.latitude=9;assert.equal(result.actual.latitude,3);assert.equal(result.planned.latitude,1);
});
test('sampling policy is explicit and versioned, never defaulted',()=>{
 assert.deepEqual(validateProfile(profile),profile);
 for(const v of [{...profile,version:''},{...profile,requireSeal:undefined},{...profile,receiptConditions:[]},{...profile,receiptConditions:['ACCEPTED']}])assert.throws(()=>validateProfile(v));
});
test('custody refuses unsupported states, context rebinding and incomplete transfer',()=>{
 for(const v of [{eventType:'DISPOSED',fromCustodianId:id},{eventType:'HANDED_OVER',fromCustodianId:id},{eventType:'DAMAGED',fromCustodianId:id,fieldSeasonId:id}])assert.throws(()=>validateCustody(v));
 assert.equal(validateCustody({eventType:'DAMAGED',fromCustodianId:id}).eventType,'DAMAGED');
});
test('seal policy, transport, explicit reception and append-only exceptions have deterministic transitions',()=>{
 const head={stage:'COLLECTED',condition:'NORMAL',custodianId:id,pendingCustodianId:null};
 const to='019b5000-0000-7000-8000-000000000002';
 assert.throws(()=>transition(head,{eventType:'HANDED_OVER',fromCustodianId:id,toCustodianId:to},{...profile,requireSeal:true}));
 assert.deepEqual(transition(head,{eventType:'HANDED_OVER',fromCustodianId:id,toCustodianId:to},profile),{...head,stage:'IN_TRANSIT',pendingCustodianId:to});
 assert.equal(transition(head,{eventType:'DAMAGED',fromCustodianId:id},profile).condition,'DAMAGED');
 assert.throws(()=>transition({...head,stage:'RECEIVED_BY_LAB'},{eventType:'HANDED_OVER',fromCustodianId:id,toCustodianId:to},profile));
 assert.throws(()=>transition(head,{eventType:'RECEIVED',fromCustodianId:id,toCustodianId:to},profile));
});
