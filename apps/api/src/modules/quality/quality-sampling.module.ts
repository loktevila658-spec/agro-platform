import {Module} from '@nestjs/common';
import {Pool} from 'pg';
import {FarmModule} from '../farm/farm.module';
import {GisModule} from '../gis/gis.module';
import {MasterDataModule} from '../master-data/master-data.module';
import {SyncModule} from '../sync/sync.module';
import {QualitySamplingRegistry} from './quality-sampling.registry';
import {QUALITY_POOL,QualitySamplingRepository} from './quality-sampling.repository';
import {QualitySamplingService} from './quality-sampling.service';
import {QualitySamplingSync} from './quality-sampling.sync';
import {QualitySamplingController} from './quality-sampling.controller';
@Module({imports:[FarmModule,GisModule,MasterDataModule,SyncModule],controllers:[QualitySamplingController],providers:[{provide:QUALITY_POOL,useFactory:()=>new Pool({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,statement_timeout:5000})},QualitySamplingRegistry,QualitySamplingRepository,QualitySamplingService,QualitySamplingSync],exports:[QualitySamplingRegistry,QualitySamplingService]})
export class QualitySamplingModule {}
