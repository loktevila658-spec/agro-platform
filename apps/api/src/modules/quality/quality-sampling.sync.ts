import {Injectable,OnModuleInit} from '@nestjs/common';
import {SyncRegistry} from '../sync/sync.registry';
import {QUALITY_COMMANDS} from './quality-sampling.types';
import {QualitySamplingService} from './quality-sampling.service';
@Injectable()
export class QualitySamplingSync implements OnModuleInit {
 constructor(private readonly registry:SyncRegistry,private readonly service:QualitySamplingService){}
 onModuleInit(){const s=this.service;
 this.registry.registerProjectionPolicy('QualitySample',async(a,id)=>{try{await s.read(a,id);return true;}catch{return false;}});
 this.registry.registerFilePolicy('QualitySample',async r=>{try{const a={tenantId:r.tenantId,userId:r.actorId,deviceId:'',sessionId:''},sample=await s.read(a,r.ownerRef.slice('QualitySample:'.length));return r.action==='file.read'||await s.registry.can(a,'quality.sample.custody',String(sample.organizationId))||await s.registry.can(a,'quality.sample.collect',String(sample.organizationId));}catch{return false;}});
 for(const action of QUALITY_COMMANDS)this.registry.register({commandType:`QualitySample.${action}`,version:1,requiresVersion:true,authorize:(tx,a,c)=>s.authorize(tx,a,c),assertVersion:(tx,a,c)=>s.assertVersion(tx,a,c),currentState:(tx,a,c)=>s.current(tx,a,c),execute:(tx,a,c)=>s.apply(tx,a,c),offlinePolicy:a=>s.offlineOwners(a,action)});
 }
}
