import { Module } from '@nestjs/common';
import { Pool } from 'pg';
import { ProvidersModule } from '../../providers/providers.module';
import { FarmModule } from '../../farm/farm.module';
import { GisModule } from '../../gis/gis.module';
import { OrgModule } from '../../org/org.module';
import { WeatherRegistry } from './weather.registry';
import { WeatherService, WEATHER_POOL } from './weather.service';
@Module({imports:[ProvidersModule,FarmModule,GisModule,OrgModule],providers:[WeatherRegistry,WeatherService,{provide:WEATHER_POOL,useFactory:()=>new Pool({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000,statement_timeout:5000,max:5})}],exports:[WeatherRegistry,WeatherService]})
export class WeatherModule {}
