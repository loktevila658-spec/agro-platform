import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { RemoteSensingProvider } from '../dist/modules/remote-sensing/remote-sensing.provider.js';
import { RemoteSensingService } from '../dist/modules/remote-sensing/remote-sensing.service.js';
import { profileFixture,snapshotFixture,detailsFixture,ids } from './remote-sensing.unit.test.mjs';
import { opaque,validateProfile,license } from '../dist/modules/remote-sensing/remote-sensing.validation.js';
const actor={tenantId:ids.tenantId,subjectId:ids.subjectId};
test('current policy defaults deny and never calls provider/database without permission',async()=>{
 let calls=0;const p=new RemoteSensingProvider({read(){calls++;throw Error('must not read');}}),s=new RemoteSensingService({pool:{connect(){calls++;throw Error('must not connect');}}},p,{},{});
 await assert.rejects(s.read(actor,ids.organizationId,ids.fieldSeasonId,'scenes'),/RS_FORBIDDEN/);await assert.rejects(s.createJob(actor,{organizationId:ids.organizationId,fieldSeasonId:ids.fieldSeasonId,reason:'x',sceneId:ids.subjectId,baselineResultId:null},{idempotencyKey:'x',correlationId:'x',causationId:'x'}),/RS_FORBIDDEN/);assert.equal(calls,0);
});
test('policy installation is immutable, actor intent pinned and tenant/org/action checked on every authorization',async()=>{
 const p=new RemoteSensingProvider({}),a={...actor};let allowed=true;const settings={authorize:async(x,action,org)=>{assert.ok(Object.isFrozen(x));return allowed&&x.tenantId===ids.tenantId&&x.subjectId===ids.subjectId&&org===ids.organizationId;},configuration:async()=>profileFixture(),now:()=> '2026-12-04T00:00:00Z'};p.install(settings);assert.throws(()=>p.install(settings),/IMMUTABLE/);await p.authorize(a,'remote_sensing.view',ids.organizationId);for(const q of [{...a,subjectId:'invalid'},{...a,tenantId:ids.subjectId}])await assert.rejects(p.authorize(q,'remote_sensing.view',ids.organizationId),/FORBIDDEN/);await assert.rejects(p.authorize(a,'remote_sensing.unregistered',ids.organizationId),/FORBIDDEN/);allowed=false;await assert.rejects(p.authorize(a,'remote_sensing.view',ids.organizationId),/FORBIDDEN/);
});
test('unsafe asset refs, unknown rights, invalid profile and future/expired rights fail closed',()=>{
 for(const value of ['https://provider.invalid/a','file:///etc/passwd','../relative','s3://bucket/key','foo?token=x','user:password@host','/tmp/raster','a\\b',''])assert.throws(()=>opaque(value),/RS_UNSAFE/);opaque('opaque-band_1.v2');
 const p=profileFixture();for(const key of ['termsRef','attribution','approvalRef']){const q=structuredClone(p);delete q.license[key];assert.throws(()=>validateProfile(q),/RS_/);}p.license.metadataStorage=false;assert.throws(()=>license(p,'2026-12-04T00:00:00Z'),/LICENSE/);
});
test('describer timeout aborts, late completion cannot release metadata and private errors are sanitized',async()=>{
 let aborted=false;const p=new RemoteSensingProvider({}),q=profileFixture();q.timeoutMs=5;
 p.install({authorize:async()=>true,configuration:async()=>q,now:()=> '2026-12-04T00:00:00Z',describe:async(s,signal)=>{signal.addEventListener('abort',()=>aborted=true,{once:true});await new Promise(r=>setTimeout(r,25));return detailsFixture(s,q);}});
 await assert.rejects(p.describe(snapshotFixture(),q),e=>{assert.equal(e.message,'RS_SCENE_DETAILS_UNAVAILABLE');return true;});assert.equal(aborted,true);
 const other=new RemoteSensingProvider({});other.install({authorize:async()=>true,configuration:async()=>q,now:()=> '2026-12-04T00:00:00Z',describe:async()=>{throw Error('credential/private raw body');}});await assert.rejects(other.describe(snapshotFixture(),q),e=>!e.message.includes('credential'));
});
test('module has no foreign-table access, network endpoint, raster storage or agronomic command capability',()=>{
 for(const f of ['remote-sensing.service.ts','remote-sensing.repository.ts','remote-sensing.provider.ts','remote-sensing.processor.ts','remote-sensing.anomaly.ts']){const s=readFileSync(new URL('../src/modules/remote-sensing/'+f,import.meta.url),'utf8');assert.doesNotMatch(s,/(?:FROM|JOIN|INSERT INTO|UPDATE|DELETE FROM)\s+(?:farm|gis|weather|tasks|scouting|org)\./i);assert.doesNotMatch(s,/\bfetch\(|https?:\/\/|putObject|writeFile|createTask|createWork|scouting\.capture/);}
});
