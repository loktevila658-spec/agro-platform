import type { PoolClient } from 'pg';
import type { SyncActor,SyncCommand,SyncChange } from '../sync/sync.types';
export const QUALITY_ACTIONS=new Set(['quality.sample.read','quality.sample.collect','quality.sample.custody','quality.sample.receive']);
export const QUALITY_COMMANDS=['CreateSample','RecordCustodyEvent','ReceiveSample'] as const;
export type QualityAction=typeof QUALITY_COMMANDS[number];
export type SampleCondition='NORMAL'|'LOST'|'DAMAGED'|'TAMPERED';
export interface SamplingProfile {version:string;requireSeal:boolean;quantityRequired:boolean;quantityUnits:string[];depthUnits:string[];receiptConditions:SampleCondition[];}
export interface SampleLocation {latitude:number;longitude:number;accuracyMetres:number;provider:string;observedAt:string;}
export interface SampleData {organizationId:string;fieldSeasonId:string;sampleType:'SOIL'|'PLANT';humanIdentifier:string;collectorId:string;collectedAt:string;planned?:{pointId:string;latitude:number;longitude:number;plannedAt:string};actual?:SampleLocation;quantity?:{value:string;uom:string};depth?:{value:string;uom:string};container?:string;sealNumber?:string;note?:string;}
export interface CustodyData {eventType:'SEALED'|'HANDED_OVER'|'RECEIVED'|'LOST'|'DAMAGED'|'TAMPERED';fromCustodianId:string;toCustodianId?:string;sealNumber?:string;location?:SampleLocation;locationRef?:string;}
export interface SampleState {stage:'COLLECTED'|'SEALED'|'IN_TRANSIT'|'RECEIVED_BY_LAB';condition:SampleCondition;custodianId:string;pendingCustodianId:string|null;}
export interface SampleRow {tenant_id:string;id:string;organization_id:string;field_season_id:string;data:SampleData;source_refs:Record<string,unknown>;profile:SamplingProfile;version:string;state:SampleState;last_event_id:string;recorded_at:Date|string;}
export interface QualityParty {id:string;tenantId:string;organizationId:string;kind:'PERSON'|'LAB';version:string;authorizedActorIds:string[];}
/** Trusted current plan authorization, resolved through the survey owner port; never client-installed. */
export interface PlannedSampleAuthorization {
 sampleId:string;tenantId:string;actorId:string;deviceId:string;organizationId:string;
 fieldSeasonId:string;fieldId:string;fieldRevisionId:string;fieldSeasonRevisionId:string;geometryVersionId:string;
 surveyId:string;surveyVersion:string;planVersion:string;scopeVersion:number;validFrom:string;expiresAt:string;revoked:boolean;
 planned?:SampleData['planned'];
}
export interface QualityPolicy {
 authorize(actor:Readonly<SyncActor>,action:string,organizationId:string):Promise<boolean>;
 captureScopes(actor:Readonly<SyncActor>):Promise<{organizationId:string;fieldSeasonId:string}[]>;
 profile(tx:PoolClient,actor:Readonly<SyncActor>,fieldSeasonId:string):Promise<SamplingProfile>;
 party(tx:PoolClient,actor:Readonly<SyncActor>,partyId:string,organizationId:string):Promise<QualityParty|undefined>;
 plannedSamples?(tx:PoolClient,actor:Readonly<SyncActor>):Promise<PlannedSampleAuthorization[]>;
 now?():number;
 offlineTtlSeconds?:number;
}
export interface QualityEffect {canonical:Record<string,unknown>;aggregateVersion:number;changes:SyncChange[];}
export type QualityCommand=SyncCommand;
