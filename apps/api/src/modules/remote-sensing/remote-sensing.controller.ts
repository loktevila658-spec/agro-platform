import { Body, Controller, Get, Headers, HttpCode, Param, Post, Query } from '@nestjs/common';
import { IdentityService } from '../identity/identity.service';
import { RemoteSensingService } from './remote-sensing.service';
import { keys } from './remote-sensing.validation';
import type { RsBase, RsCommand } from './remote-sensing.types';
@Controller('v1/remote-sensing')
export class RemoteSensingController {
 private async actor(auth:string|undefined){const c=await this.identity.authenticate(auth);return Object.freeze({tenantId:c.tenantId,subjectId:c.userId});}
 constructor(private readonly service:RemoteSensingService,private readonly identity:IdentityService){}
 private envelope<T>(body:T):T{keys(body,['input','command']);return body;}
 @Post('scenes/search') @HttpCode(200) async search(@Headers('authorization')auth:string|undefined,@Body()body:{input:RsBase&{from:string;to:string};command:RsCommand}){return this.service.search(await this.actor(auth),this.envelope(body).input,body.command);}
 @Post('jobs') @HttpCode(200) async create(@Headers('authorization')auth:string|undefined,@Body()body:{input:RsBase&{sceneId:string;baselineResultId:string|null};command:RsCommand}){return this.service.createJob(await this.actor(auth),this.envelope(body).input,body.command);}
 @Post('scenes/corrections') @HttpCode(200) async correct(@Headers('authorization')auth:string|undefined,@Body()body:{input:RsBase&{oldId:string;newId:string};command:RsCommand}){return this.service.correct(await this.actor(auth),this.envelope(body).input,body.command);}
 @Get('scenes') async scenes(@Headers('authorization')auth:string|undefined,@Query('organizationId')org:string,@Query('fieldSeasonId')field:string){return this.service.read(await this.actor(auth),org,field,'scenes');}
 @Get('jobs/:id') async job(@Headers('authorization')auth:string|undefined,@Param('id')id:string,@Query('organizationId')org:string,@Query('fieldSeasonId')field:string){return this.service.read(await this.actor(auth),org,field,'jobs',id);}
 @Get('series') async series(@Headers('authorization')auth:string|undefined,@Query('organizationId')org:string,@Query('fieldSeasonId')field:string){return this.service.read(await this.actor(auth),org,field,'series');}
 @Get('anomalies') async anomalies(@Headers('authorization')auth:string|undefined,@Query('organizationId')org:string,@Query('fieldSeasonId')field:string){return this.service.read(await this.actor(auth),org,field,'anomalies');}
}
