import test from 'node:test';
import assert from 'node:assert/strict';
import { NestFactory } from '@nestjs/core';
import { Module,UnauthorizedException } from '@nestjs/common';
import { IdentityService } from '../dist/modules/identity/identity.service.js';
import { RemoteSensingController } from '../dist/modules/remote-sensing/remote-sensing.controller.js';
import { RemoteSensingService } from '../dist/modules/remote-sensing/remote-sensing.service.js';
import { RemoteSensingModule } from '../dist/modules/remote-sensing/remote-sensing.module.js';
import { RemoteSensingProvider } from '../dist/modules/remote-sensing/remote-sensing.provider.js';
import { AppModule } from '../dist/app.module.js';
import { loadAndValidateContracts } from '../../../packages/contracts/scripts/lib/contracts.mjs';
import { ids } from './remote-sensing.unit.test.mjs';
test('compiled Nest module wiring and explicit canonical endpoint permission/command contracts',async()=>{
 assert.ok(Reflect.getMetadata('imports',AppModule).includes(RemoteSensingModule));const c=await loadAndValidateContracts();const ops=c.openapi.operations.filter(x=>x.path.startsWith('/v1/remote-sensing/'));assert.equal(ops.length,7);assert.equal(new Set(ops.map(x=>x.operationId)).size,7);
 for(const op of ops){assert.ok(op.inputs.header.some(x=>x.name==='Authorization'&&x.required));const d=c.openapi.document.paths[op.path][op.method.toLowerCase()];assert.match(d.description,/remote_sensing\.(view|process|correct)/);for(const status of ['400','401','403','503'])assert.ok(d.responses[status]);}
 const input=c.openapi.document.components.schemas.RemoteSensingProcessRequest.properties.input;assert.deepEqual(input.properties.baselineResultId.type,['string','null']);assert.equal(input.additionalProperties,false);
});
test('real HTTP controller authenticates before invoking application, pins identity and rejects malformed envelopes',async()=>{
 let calls=0,seen;const fake={async search(a,i,c){calls++;seen={a,i,c};return {status:'MISSING',scenes:[]};},async createJob(){calls++;return {id:ids.organizationId,status:'UNCALCULATED',code:'WINDOW_PROVIDER_UNAVAILABLE'};},async read(a,o,f,k){calls++;seen={a,o,f,k};return {items:[],truncated:false};}};
 const identity={async authenticate(token){if(token!=='Bearer synthetic-fixture')throw new UnauthorizedException();return {userId:ids.subjectId,tenantId:ids.tenantId};}};
 class Harness{}Module({controllers:[RemoteSensingController],providers:[{provide:RemoteSensingService,useValue:fake},{provide:IdentityService,useValue:identity}]})(Harness);
 const app=await NestFactory.create(Harness,{logger:false});await app.listen(0,'127.0.0.1');const url=await app.getUrl();
 try{
  const body={input:{organizationId:ids.organizationId,fieldSeasonId:ids.fieldSeasonId,reason:'fixture',from:'2026-12-01T00:00:00Z',to:'2026-12-04T00:00:00Z'},command:{idempotencyKey:'i',correlationId:'c',causationId:'k'}};
  let r=await fetch(url+'/v1/remote-sensing/scenes/search',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,401);assert.equal(calls,0);
  const headers={'authorization':'Bearer synthetic-fixture','content-type':'application/json'};
  r=await fetch(url+'/v1/remote-sensing/scenes/search',{method:'POST',headers,body:JSON.stringify(body)});assert.equal(r.status,200);assert.deepEqual(await r.json(),{status:'MISSING',scenes:[]});assert.deepEqual(seen.a,{tenantId:ids.tenantId,subjectId:ids.subjectId});
  r=await fetch(url+'/v1/remote-sensing/scenes/search',{method:'POST',headers,body:JSON.stringify({...body,actor:{subjectId:'spoof'}})});assert.equal(r.status,400);assert.equal(calls,1);
  r=await fetch(url+`/v1/remote-sensing/series?organizationId=${ids.organizationId}&fieldSeasonId=${ids.fieldSeasonId}`,{headers});assert.equal(r.status,200);assert.equal(seen.k,'series');
 }finally{await app.close();}
});
test('real module boots default-deny without production provider or credentials',async()=>{const c=await NestFactory.createApplicationContext(RemoteSensingModule,{logger:false});try{const p=c.get(RemoteSensingProvider);await assert.rejects(p.authorize({tenantId:ids.tenantId,subjectId:ids.subjectId},'remote_sensing.view',ids.organizationId),/FORBIDDEN/);}finally{await c.close();}});
