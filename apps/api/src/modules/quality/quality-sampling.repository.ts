import {Inject,Injectable,OnModuleDestroy} from '@nestjs/common';
import {Pool,type PoolClient} from 'pg';
import type {SampleRow} from './quality-sampling.types';
import {id} from './quality-sampling.validation';
export const QUALITY_POOL=Symbol('QUALITY_POOL');
@Injectable()
export class QualitySamplingRepository implements OnModuleDestroy {
 constructor(@Inject(QUALITY_POOL)readonly pool:Pool){}
 async onModuleDestroy(){await this.pool.end();}
 async transaction<T>(effect:(tx:PoolClient)=>Promise<T>){const tx=await this.pool.connect();try{await tx.query('BEGIN');const value=await effect(tx);await tx.query('COMMIT');return value;}catch(e){await tx.query('ROLLBACK').catch(()=>undefined);throw e;}finally{tx.release();}}
 async row(tx:Pool|PoolClient,tenant:string,key:string,lock=false):Promise<SampleRow|undefined>{id(tenant);id(key);return(await tx.query<SampleRow>(`SELECT s.*,h.version,h.state,h.last_event_id FROM quality.sample s JOIN quality.sample_head h ON h.tenant_id=s.tenant_id AND h.sample_id=s.id WHERE s.tenant_id=$1 AND s.id=$2${lock?' FOR UPDATE OF h':''}`,[tenant,key])).rows[0];}
}
