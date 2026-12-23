import assert from 'node:assert/strict';
import test from 'node:test';
import {generateKeyPairSync,sign} from 'node:crypto';
import {verifyOfflineSampleGrant} from '../dist/modules/quality/quality-sampling.validation.js';
const ids=Array.from({length:5},(_,i)=>`019b5000-0000-7000-8000-${String(i+1).padStart(12,'0')}`);
const now=Date.parse('2026-12-23T09:00:00Z');
const actor={tenantId:ids[0],userId:ids[1],deviceId:ids[2],sessionId:ids[3]};
const plan={sampleId:ids[4],tenantId:actor.tenantId,actorId:actor.userId,deviceId:actor.deviceId,scopeVersion:1,validFrom:'2026-12-23T08:00:00Z',expiresAt:'2026-12-23T10:00:00Z',revoked:false};
const keys=generateKeyPairSync('ed25519');
const grant={id:ids[3],tenant:actor.tenantId,user:actor.userId,deviceId:actor.deviceId,scopeVersion:1,issuedAt:plan.validFrom,expiresAt:plan.expiresAt,commands:['QualitySample.CreateSample'],owners:[`QualitySample:${plan.sampleId}`],risk:'O1'};
function envelope(value){const body=Buffer.from(JSON.stringify(value)).toString('base64url');return `${body}.${sign(null,Buffer.from(body),keys.privateKey).toString('base64url')}`;}
const command={type:'QualitySample.CreateSample',aggregate:{type:'QualitySample',id:plan.sampleId},offlineAuthId:grant.id,provenance:{qualityOfflineGrant:envelope(grant)}};
test('finite exact sample owner uses the actual platform envelope; unknown sample/device/tenant, expired/revoked/stale grants deny',()=>{
 const old=process.env.SYNC_GRANT_PUBLIC_KEY;process.env.SYNC_GRANT_PUBLIC_KEY=keys.publicKey.export({type:'spki',format:'pem'});
 try{
 assert.doesNotThrow(()=>verifyOfflineSampleGrant(actor,command,plan,now));
 assert.throws(()=>verifyOfflineSampleGrant(actor,{...command,aggregate:{...command.aggregate,id:ids[0]}},plan,now));
 assert.throws(()=>verifyOfflineSampleGrant({...actor,tenantId:ids[4]},command,plan,now));
 assert.throws(()=>verifyOfflineSampleGrant({...actor,deviceId:ids[4]},command,plan,now));
 for(const patch of [{revoked:true},{scopeVersion:2},{expiresAt:'2026-12-23T08:30:00Z'}])assert.throws(()=>verifyOfflineSampleGrant(actor,command,{...plan,...patch},now));
 for(const patch of [{expiresAt:'2026-12-23T08:30:00Z'},{owners:[`QualitySample:${ids[0]}`]},{owners:['QualitySample:*']},{commands:['QualitySample.ReceiveSample']},{scopeVersion:2}])assert.throws(()=>verifyOfflineSampleGrant(actor,{...command,provenance:{qualityOfflineGrant:envelope({...grant,...patch})}},plan,now));
 assert.throws(()=>verifyOfflineSampleGrant(actor,{...command,provenance:{qualityOfflineGrant:command.provenance.qualityOfflineGrant.slice(0,-5)+'xxxxx'}},plan,now));
 }finally{if(old===undefined)delete process.env.SYNC_GRANT_PUBLIC_KEY;else process.env.SYNC_GRANT_PUBLIC_KEY=old;}
});
