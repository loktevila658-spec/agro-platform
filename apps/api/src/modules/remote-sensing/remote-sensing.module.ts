import { Module } from '@nestjs/common';
import { Pool } from 'pg';
import { IdentityModule } from '../identity/identity.module';
import { FarmModule } from '../farm/farm.module';
import { GisModule } from '../gis/gis.module';
import { ProvidersModule } from '../providers/providers.module';
import { RemoteSensingProvider } from './remote-sensing.provider';
import { RemoteSensingRepository,RS_POOL } from './remote-sensing.repository';
import { RemoteSensingService } from './remote-sensing.service';
import { RemoteSensingController } from './remote-sensing.controller';
@Module({imports:[IdentityModule,FarmModule,GisModule,ProvidersModule],controllers:[RemoteSensingController],providers:[RemoteSensingProvider,RemoteSensingRepository,RemoteSensingService,{provide:RS_POOL,useFactory:()=>new Pool({connectionString:process.env.DATABASE_URL,max:5,connectionTimeoutMillis:5000,statement_timeout:5000})}],exports:[RemoteSensingProvider,RemoteSensingService]})
export class RemoteSensingModule {}
