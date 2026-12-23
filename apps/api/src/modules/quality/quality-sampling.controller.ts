import {BadRequestException,Body,Controller,Get,Headers,HttpCode,Param,Post} from '@nestjs/common';
import {SyncService} from '../sync/sync.service';
import type {TaskRequest} from '../tasks/tasks.types';
import {QualitySamplingService} from './quality-sampling.service';
@Controller('v1/quality/samples')
export class QualitySamplingController {
 constructor(private readonly service:QualitySamplingService,private readonly sync:SyncService){}
 @Get('capture-contexts')async contexts(@Headers('authorization')auth?:string){return {items:await this.service.contexts(await this.sync.registeredActor(auth))};}
 @Get(':id')async read(@Param('id')id:string,@Headers('authorization')auth?:string){return this.service.read(await this.sync.actor(auth),id);}
 @Get(':id/history')async history(@Param('id')id:string,@Headers('authorization')auth?:string){return {events:await this.service.history(await this.sync.actor(auth),id)};}
 @Post()@HttpCode(200)async create(@Body()body:TaskRequest,@Headers('authorization')auth?:string){if(body?.command?.type!=='QualitySample.CreateSample')throw new BadRequestException('QUALITY_INVALID_ROUTE');return this.submit(auth,body);}
 @Post(':id/commands/:action')@HttpCode(200)async command(@Param('id')id:string,@Param('action')action:string,@Body()body:TaskRequest,@Headers('authorization')auth?:string){const expected=action==='recordcustodyevent'?'RecordCustodyEvent':action==='receivesample'?'ReceiveSample':undefined;if(!expected||body?.command?.aggregate?.id!==id||body.command.type!==`QualitySample.${expected}`)throw new BadRequestException('QUALITY_INVALID_ROUTE');return this.submit(auth,body);}
 private async submit(auth:string|undefined,body:TaskRequest){const a=await this.sync.actor(auth);return this.sync.push(auth,{deviceId:a.deviceId,scopeVersion:body.scopeVersion,schemaVersion:1,commands:[body.command]});}
}
