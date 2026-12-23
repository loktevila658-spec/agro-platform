import { Injectable, Inject, OnModuleDestroy } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';
import { fingerprint } from '../../../../../packages/connectors/src/index.cjs';
import { fail } from './remote-sensing.validation';
import type { RsActor, RsBase, RsCommand, RsProfile } from './remote-sensing.types';
export const RS_POOL=Symbol('RS_POOL');
@Injectable()
export class RemoteSensingRepository implements OnModuleDestroy {
 constructor(@Inject(RS_POOL)readonly pool:Pool){}
 async onModuleDestroy(){await this.pool.end();}
 async profile(tx:PoolClient,a:RsActor,p:RsProfile){const hash=fingerprint(p);await tx.query('INSERT INTO remote_sensing.profile VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING',[a.tenantId,p.id,p.version,hash,p]);const row=(await tx.query('SELECT hash FROM remote_sensing.profile WHERE tenant_id=$1 AND id=$2 AND version=$3',[a.tenantId,p.id,p.version])).rows[0];if(row.hash!==hash)fail('PROFILE_VERSION_CONFLICT');}
 async effect(tx:PoolClient,a:RsActor,d:RsBase,c:RsCommand,id:string,event:string,data:unknown,now:string){await tx.query('SELECT remote_sensing.record_effect($1,$2,$3,$4,$5,$6,$7,$8,$9)',[a.tenantId,id,a.subjectId,d.reason,c.correlationId,c.causationId,event,data,now]);}
 async scene(tx:PoolClient,a:RsActor,d:RsBase,id:string){const row=(await tx.query('SELECT * FROM remote_sensing.scene WHERE tenant_id=$1 AND organization_id=$2 AND field_season_id=$3 AND id=$4',[a.tenantId,d.organizationId,d.fieldSeasonId,id])).rows[0];if(!row)fail('NOT_AVAILABLE');return row;}
 async superseded(tx:PoolClient,a:RsActor,id:string){return !!(await tx.query('SELECT id FROM remote_sensing.correction WHERE tenant_id=$1 AND old_id=$2',[a.tenantId,id])).rowCount;}
}
