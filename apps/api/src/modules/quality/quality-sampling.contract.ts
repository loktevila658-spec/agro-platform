import type {PoolClient} from 'pg';
import type {SyncActor,SyncCommand} from '../sync/sync.types';
import type {QualityEffect} from './quality-sampling.types';
export const QUALITY_SAMPLING_CONTRACT='quality-sampling/1' as const;
/** Caller owns BEGIN/COMMIT/ROLLBACK. A transaction-local effect is not a committed receipt.
 * The owning implementation rechecks current permission/domain/version/idempotency and
 * appends its own canonical facts/audit/outbox. Consumers never access its repository. */
export interface QualitySamplingContract {
 apply(transaction:PoolClient,actor:SyncActor,command:SyncCommand):Promise<QualityEffect>;
 referenceInTransaction(transaction:PoolClient,actor:SyncActor,sampleId:string):Promise<Record<string,unknown>>;
 read(actor:SyncActor,sampleId:string):Promise<Record<string,unknown>>;
 history(actor:SyncActor,sampleId:string):Promise<Record<string,unknown>[]>;
}
