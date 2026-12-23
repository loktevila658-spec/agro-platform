import {createPublicKey,verify} from 'node:crypto';
import {ForbiddenException} from '@nestjs/common';
import type {SyncActor,SyncCommand} from '../sync/sync.types';
import type {PlannedSampleAuthorization} from './quality-sampling.types';
import {BadRequestException} from '@nestjs/common';
import type {CustodyData,SampleData,SampleLocation,SampleState,SamplingProfile} from './quality-sampling.types';
export {uuidv7} from '../master-data/master-data.validation';
export const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export const V7=/^[a-f0-9]{8}-[a-f0-9]{4}-7[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export function fail():never{throw new BadRequestException('QUALITY_SAMPLING_INVALID');}
export function id(x:unknown):asserts x is string{if(typeof x!=='string'||!UUID.test(x))fail();}
export function text(x:unknown,max=4000):asserts x is string{if(typeof x!=='string'||!x.trim()||x.length>max)fail();}
export function keys(x:unknown,allowed:string[]):asserts x is Record<string,unknown>{if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).some(k=>!allowed.includes(k)))fail();}
export function time(x:unknown):asserts x is string{
 if(typeof x!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(x)||!Number.isFinite(Date.parse(x)))fail();
 const canonical=x.includes('.')?x.replace(/\.(\d+)Z$/,(_,d:string)=>'.'+d.padEnd(3,'0')+'Z'):x.replace('Z','.000Z');
 if(new Date(x).toISOString()!==canonical)fail();
}
function coordinate(lat:unknown,lon:unknown){if(typeof lat!=='number'||typeof lon!=='number'||!Number.isFinite(lat)||!Number.isFinite(lon)||Math.abs(lat)>90||Math.abs(lon)>180)fail();}
function location(x:unknown):SampleLocation{keys(x,['latitude','longitude','accuracyMetres','provider','observedAt']);coordinate(x.latitude,x.longitude);if(typeof x.accuracyMetres!=='number'||!Number.isFinite(x.accuracyMetres)||x.accuracyMetres<0)fail();text(x.provider,64);time(x.observedAt);return structuredClone(x) as unknown as SampleLocation;}
function quantity(x:unknown){keys(x,['value','uom']);if(typeof x.value!=='string'||! /^(?:0|[1-9]\d{0,17})(?:\.\d{1,12})?$/.test(x.value)||!/[1-9]/.test(x.value))fail();text(x.uom,16);}
export function validateSample(x:unknown):SampleData{
 keys(x,['organizationId','fieldSeasonId','sampleType','humanIdentifier','collectorId','collectedAt','planned','actual','quantity','depth','container','sealNumber','note']);
 id(x.organizationId);id(x.fieldSeasonId);id(x.collectorId);time(x.collectedAt);text(x.humanIdentifier,128);if(!['SOIL','PLANT'].includes(String(x.sampleType)))fail();
 if(x.planned!==undefined){keys(x.planned,['pointId','latitude','longitude','plannedAt']);id(x.planned.pointId);coordinate(x.planned.latitude,x.planned.longitude);time(x.planned.plannedAt);}
 if(x.actual!==undefined)location(x.actual);
 if(x.quantity!==undefined)quantity(x.quantity);if(x.depth!==undefined)quantity(x.depth);
 for(const field of ['container','sealNumber','note'])if(x[field]!==undefined)text(x[field],field==='note'?4000:128);
 return structuredClone(x) as unknown as SampleData;
}
export function validateCustody(x:unknown):CustodyData{
 keys(x,['eventType','fromCustodianId','toCustodianId','sealNumber','location','locationRef']);id(x.fromCustodianId);
 if(!['SEALED','HANDED_OVER','RECEIVED','LOST','DAMAGED','TAMPERED'].includes(String(x.eventType)))fail();
 if(['HANDED_OVER','RECEIVED'].includes(String(x.eventType))){id(x.toCustodianId);if(x.toCustodianId===x.fromCustodianId)fail();}else if(x.toCustodianId!==undefined)fail();
 if(x.eventType==='SEALED')text(x.sealNumber,128);else if(x.sealNumber!==undefined)fail();
 if(x.location!==undefined)location(x.location);if(x.locationRef!==undefined)text(x.locationRef,128);
 return structuredClone(x) as unknown as CustodyData;
}
export function validateProfile(x:unknown):SamplingProfile{
 keys(x,['version','requireSeal','quantityRequired','quantityUnits','depthUnits','receiptConditions']);text(x.version,128);
 if(typeof x.requireSeal!=='boolean'||typeof x.quantityRequired!=='boolean')fail();
 for(const k of ['quantityUnits','depthUnits']){const a=x[k];if(!Array.isArray(a)||a.length>100||new Set(a).size!==a.length)fail();for(const v of a)text(v,16);}
 if(!Array.isArray(x.receiptConditions)||!x.receiptConditions.length||new Set(x.receiptConditions).size!==x.receiptConditions.length||x.receiptConditions.some(v=>!['NORMAL','LOST','DAMAGED','TAMPERED'].includes(v)))fail();
 return structuredClone(x) as unknown as SamplingProfile;
}
export function transition(head:SampleState,data:CustodyData,profile:SamplingProfile):SampleState{
 const s=structuredClone(head);if(s.stage==='RECEIVED_BY_LAB'||s.custodianId!==data.fromCustodianId)fail();
 if(['LOST','DAMAGED','TAMPERED'].includes(data.eventType)){if(s.condition===data.eventType)fail();return {...s,condition:data.eventType as SampleState['condition']};}
 if(data.eventType==='SEALED'){if(s.stage!=='COLLECTED'||s.pendingCustodianId)fail();return {...s,stage:'SEALED'};}
 if(data.eventType==='HANDED_OVER'){if(!['COLLECTED','SEALED'].includes(s.stage)||s.pendingCustodianId||profile.requireSeal&&s.stage!=='SEALED')fail();return {...s,stage:'IN_TRANSIT',pendingCustodianId:data.toCustodianId!};}
 if(s.stage!=='IN_TRANSIT'||s.pendingCustodianId!==data.toCustodianId||!profile.receiptConditions.includes(s.condition))fail();
 return {...s,stage:profile.requireSeal?'SEALED':'COLLECTED',custodianId:data.toCustodianId!,pendingCustodianId:null};
}

/** Validate the existing platform Ed25519 signed envelope using the standard Node implementation.
 * No new wire protocol: an owner-specific copy travels in existing command provenance. */
export function verifyOfflineSampleGrant(a:SyncActor,c:SyncCommand,plan:PlannedSampleAuthorization,now:number):void{
 try{
 const envelope=c.provenance.qualityOfflineGrant;
 if(typeof envelope!=='string'||envelope.length>131072)throw Error();
 const [payload,signature,extra]=envelope.split('.');
 if(extra||!payload||!signature||! /^[A-Za-z0-9_-]+$/.test(payload)||! /^[A-Za-z0-9_-]+$/.test(signature))throw Error();
 const material=process.env.SYNC_GRANT_PUBLIC_KEY??process.env.SYNC_GRANT_PRIVATE_KEY;
 if(!material)throw Error();const key=createPublicKey(material);
 if(key.asymmetricKeyType!=='ed25519'||!verify(null,Buffer.from(payload),key,Buffer.from(signature,'base64url')))throw Error();
 const g=JSON.parse(Buffer.from(payload,'base64url').toString('utf8')) as Record<string,unknown>;
 const issued=Date.parse(String(g.issuedAt)),expires=Date.parse(String(g.expiresAt));
 if(g.id!==c.offlineAuthId||g.tenant!==a.tenantId||g.user!==a.userId||g.deviceId!==a.deviceId||g.scopeVersion!==plan.scopeVersion||g.risk!=='O1'||!Number.isFinite(issued)||!Number.isFinite(expires)||issued>now||expires<=now||expires<=issued||expires-issued>604800000)throw Error();
 if(!Array.isArray(g.commands)||!g.commands.includes(c.type)||!Array.isArray(g.owners)||!g.owners.includes(`QualitySample:${c.aggregate.id}`)||g.owners.some(x=>typeof x!=='string'||! /^QualitySample:[0-9a-f-]{36}$/.test(x))||g.owners.length>1000)throw Error();
 if(plan.revoked||Date.parse(plan.validFrom)>now||Date.parse(plan.expiresAt)<=now||plan.sampleId!==c.aggregate.id||plan.actorId!==a.userId||plan.deviceId!==a.deviceId||plan.tenantId!==a.tenantId)throw Error();
 }catch{throw new ForbiddenException('QUALITY_OFFLINE_AUTHORIZATION_INVALID');}
}
