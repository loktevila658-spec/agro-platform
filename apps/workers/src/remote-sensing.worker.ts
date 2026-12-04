import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import type { Readable } from 'node:stream';
import type { Pool } from 'pg';
/** Versioned process boundary. Values are transient windows, never raster persistence. */
export interface WindowBand {values:(number|null)[];valuesHash:string;sourceHash:string;sourceResolutionM:number;sourceCrs:string;sourceTransform:number[];scale:number;offset:number;resampling:string;}
export interface RasterWindows {
 contractVersion:'remote-window/1';sourceHash:string;processingBaseline:string;
 grid:{crs:string;resolutionM:number;origin:[number,number];sampling:'CENTER'};
 windows:{id:string;x:number;y:number;width:number;height:number;bands:Record<string,WindowBand>;quality:WindowBand&{band:string}}[];
}
// Deliberately JSON at the runnable-application boundary; no import of API internals.
export type RemoteJob=Record<string,any>;
export interface RemoteWorkerPorts {
 /** Must check CURRENT tenant/actor/org permissions AND pinned owner context, before/after awaits. */
 authorize(job:Readonly<RemoteJob>):Promise<boolean>;
 windows(job:Readonly<RemoteJob>,signal:AbortSignal):Promise<RasterWindows>;
 now():string;
}
export class RasterFailure extends Error {constructor(readonly code:string,readonly retryable:boolean){super(code);}}
const sha=(v:unknown)=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
function freeze<T>(v:T):T{if(v&&typeof v==='object'){for(const x of Object.values(v))freeze(x);Object.freeze(v);}return v;}
function reject(code:string):never{throw new RasterFailure(code,false);}
function instant(s:unknown):s is string{return typeof s==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,19)===s.slice(0,19);}
function checkJob(j:RemoteJob,now:string){
 if(!instant(now)||!instant(j.scene?.snapshot?.capturedAt)||!instant(j.profile?.license?.validUntil)||j.profile?.contractVersion!=='remote-sensing-profile/1'||j.profile.dataset!=='SENTINEL2_L2A'||j.profile.processing.algorithmVersion!=='raster-indices/1')reject('INVALID_JOB');
 const l=j.profile.license;
 if(!l.metadataStorage||!l.perpetualMetadataAndNumericRetention||!l.numericDerivedStorage||!l.transientProcessing||l.retention!=='IMMUTABLE_METADATA_NUMERIC_NO_RASTERS'||Date.parse(now)>Date.parse(l.validUntil))reject('LICENSE_UNAVAILABLE');
 const age=Date.parse(now)-Date.parse(j.scene.snapshot.capturedAt);if(age<0||age>j.profile.maxAgeMs)reject('STALE_OR_UNKNOWN_SCENE');
 if(j.profile.windowAccess!=='CONFIGURED')reject('WINDOW_PROVIDER_UNAVAILABLE');
 if(j.profile.processing.formula==='TRUE_COLOR')reject('PREVIEW_PORT_UNAVAILABLE');
 if(!Number.isSafeInteger(j.profile.timeoutMs)||j.profile.timeoutMs<1||j.profile.timeoutMs>30000||!Number.isSafeInteger(j.profile.processing.maxPixels)||j.profile.processing.maxPixels<1||j.profile.processing.maxPixels>65536)reject('INVALID_JOB');
}
export function validateWindows(j:RemoteJob,b:RasterWindows){
 const p=j.profile.processing;
 if(!b||b.contractVersion!=='remote-window/1'||b.sourceHash!==j.scene.snapshot.sourceHash||b.processingBaseline!==j.scene.details.processingBaseline||b.grid?.crs!==p.crs||b.grid.resolutionM!==p.resolutionM||b.grid.sampling!==p.sampling||!Array.isArray(b.grid.origin)||b.grid.origin.length!==2||b.grid.origin.some((x,i)=>!Number.isFinite(x)||x!==p.gridOrigin[i])||!Array.isArray(b.windows)||!b.windows.length||b.windows.length>64)reject('INVALID_WINDOWS');
 let cells=0;const ids=new Set();
 const check=(v:WindowBand|undefined,expected:Record<string,any>,n:number)=>{
  if(!v||!Array.isArray(v.values)||v.values.length!==n||v.values.some(x=>x!==null&&(typeof x!=='number'||!Number.isFinite(x)))||v.valuesHash!==sha(v.values)||!/^[a-f0-9]{64}$/.test(v.sourceHash)||v.sourceResolutionM!==expected.sourceResolutionM||v.sourceCrs!==expected.sourceCrs||!Array.isArray(v.sourceTransform)||v.sourceTransform.length!==6||v.sourceTransform.some(x=>!Number.isFinite(x))||(v.sourceTransform[1]! * v.sourceTransform[5]! - v.sourceTransform[2]! * v.sourceTransform[4]!) === 0||v.scale!==expected.scale||v.offset!==expected.offset||v.resampling!==expected.resampling)reject('WINDOW_BAND_BINDING');
 };
 for(const w of b.windows){
  if(!w||typeof w.id!=='string'||!/^[-A-Za-z0-9_.]{1,200}$/.test(w.id)||ids.has(w.id)||![w.x,w.y,w.width,w.height].every(Number.isSafeInteger)||Math.abs(w.x)>1e8||Math.abs(w.y)>1e8||w.width<1||w.height<1)reject('INVALID_TILE');ids.add(w.id);
  const n=w.width*w.height;cells+=n;if(!Number.isSafeInteger(n)||cells>p.maxPixels)reject('PIXEL_LIMIT');
  const names=Object.values(p.bands as Record<string,any>).map(x=>x.band);
  if(!w.bands||Object.keys(w.bands).length!==names.length||Object.keys(w.bands).some(x=>!names.includes(x)))reject('MISSING_BANDS');
  for(const band of Object.values(p.bands as Record<string,any>))check(w.bands[band.band],band,n);
  if(w.quality?.band!==p.mask.band)reject('QUALITY_BINDING');check(w.quality,{...p.mask,scale:1,offset:0},n);
  if(w.quality.values.some(x=>x!==null&&(!Number.isSafeInteger(x)||x<0||x>255)))reject('QUALITY_CLASS');
 }
 if(Buffer.byteLength(JSON.stringify(b))>16777216)reject('WINDOW_SIZE');
}
const RASTER_SCRIPT=String.raw`
import sys,json,math,statistics,resource,os
phase='INIT'
def diagnostic(kind,value,tb):
 sys.stderr.write('RS_RASTER_STAGE:'+phase+':'+kind.__name__)
sys.excepthook=diagnostic
resource.setrlimit(resource.RLIMIT_AS,(768*1024*1024,768*1024*1024))
resource.setrlimit(resource.RLIMIT_CPU,(20,20))
from osgeo import ogr,osr,gdal
import numpy as np
gdal.UseExceptions()
x=json.load(sys.stdin);j=x['job'];b=x['windows'];p=j['profile']['processing'];r=p['resolutionM'];ox,oy=b['grid']['origin']
phase='GEOMETRY'
src=osr.SpatialReference();src.ImportFromEPSG(4326);src.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
dst=osr.SpatialReference();assert dst.SetFromUserInput(p['crs'])==0;dst.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
assert dst.IsProjected() and abs(dst.GetLinearUnits()-1)<1e-12
assert p['sampling']=='CENTER' and p['algorithmVersion']=='raster-indices/1'
f=ogr.CreateGeometryFromJson(json.dumps(j['context']['geometry']['geometry']));s=ogr.CreateGeometryFromJson(json.dumps(j['scene']['details']['footprint']))
assert f and s and f.IsValid() and s.IsValid()
t=osr.CoordinateTransformation(src,dst);f.Transform(t);s.Transform(t)
aoi=f.Intersection(s);assert aoi and not aoi.IsEmpty()
phase='GRID'
xmin,xmax,ymin,ymax=f.GetEnvelope();c0=math.floor((xmin-ox)/r);c1=math.ceil((xmax-ox)/r);r0=math.floor((oy-ymax)/r);r1=math.ceil((oy-ymin)/r)
w=c1-c0;h=r1-r0;assert 0<w*h<=p['maxPixels']
phase='WINDOWS'
seen=set();samples={}
for tile in b['windows']:
 assert c0<=tile['x'] and r0<=tile['y'] and tile['x']+tile['width']<=c1 and tile['y']+tile['height']<=r1
 for dy in range(tile['height']):
  for dx in range(tile['width']):
   pos=(tile['x']+dx,tile['y']+dy);assert pos not in seen;seen.add(pos);samples[pos]=(tile,dy*tile['width']+dx)
excluded=set(v for a in p['mask']['excluded'].values() for v in a)
valid_classes=set(p['mask']['validClasses']);assert valid_classes and not valid_classes.intersection(excluded)
roles={k:v['band'] for k,v in p['bands'].items()}
formulas={'NDVI':('KPI-RS-001/1',['NIR','RED']),'GNDVI':('KPI-RS-002/1',['NIR','GREEN']),'NDRE':('KPI-RS-003/1',['NIR','RED_EDGE']),'EVI':('KPI-RS-004/1',['NIR','RED','BLUE']),'SAVI':('KPI-RS-005/1',['NIR','RED']),'MSAVI2':('KPI-RS-006/1',['NIR','RED']),'NDMI':('KPI-RS-007/1',['NIR','SWIR1']),'NDWI_GREEN_NIR':('KPI-RS-008/1',['GREEN','NIR']),'NBR':('KPI-RS-009/1',['NIR','SWIR2'])}
assert p['formula'] in formulas and p['formulaVersion']==formulas[p['formula']][0] and set(roles)==set(formulas[p['formula']][1])
assert p['rounding']==0.001
if p['formula']=='NDVI': assert roles['NIR']=='B08' and roles['RED']=='B04' and r==10

def calc(v):
 n=v.get('NIR');red=v.get('RED');kind=p['formula']
 if kind=='MSAVI2':
  disc=(2*n+1)**2-8*(n-red)
  return None if disc<0 else (2*n+1-math.sqrt(disc))/2
 if kind=='EVI': top=2.5*(n-red);bottom=n+6*red-7.5*v['BLUE']+1
 elif kind=='SAVI': top=(1+p['soilL'])*(n-red);bottom=n+red+p['soilL']
 else:
  a,z={'NDVI':('NIR','RED'),'GNDVI':('NIR','GREEN'),'NDRE':('NIR','RED_EDGE'),'NDMI':('NIR','SWIR1'),'NDWI_GREEN_NIR':('GREEN','NIR'),'NBR':('NIR','SWIR2')}[kind];top=v[a]-v[z];bottom=v[a]+v[z]
 return None if bottom==0 else top/bottom
phase='SAMPLES'
vals=[];inside=0;missing=0;mask=np.zeros((h,w),dtype=np.uint8)
for row in range(r0,r1):
 for col in range(c0,c1):
  pt=ogr.Geometry(ogr.wkbPoint);pt.AddPoint_2D(ox+(col+.5)*r,oy-(row+.5)*r)
  if not f.Intersects(pt):continue
  inside+=1
  if not s.Intersects(pt):continue
  if (col,row) not in samples:missing+=1;continue
  tile,i=samples[(col,row)];q=tile['quality']['values'][i]
  assert q is None or q in excluded or q in valid_classes
  if q is None or q in excluded:continue
  v={};invalid=False
  for role,name in roles.items():
   band=tile['bands'][name];raw=band['values'][i]
   if raw is None:invalid=True;break
   value=raw*band['scale']+band['offset'];assert math.isfinite(value) and p['reflectanceRange'][0]<=value<=p['reflectanceRange'][1]
   v[role]=value
  if invalid:continue
  value=calc(v)
  if value is None:continue
  assert math.isfinite(value) and p['expectedRange'][0]<=value<=p['expectedRange'][1]
  vals.append(value);mask[row-r0,col-c0]=1
coverage=len(vals)/inside*100 if inside else 0
status='CALCULATED' if vals and coverage>=p['minValidPixelPercent'] else ('LOW_COVERAGE' if vals else 'UNCALCULATED')
code=None if vals else 'NO_VALID_PIXELS'
if missing:status='UNCALCULATED';code='MISSING_TILES';vals=[];mask[:]=0
phase='POLYGONIZE'
geom=None
if vals:
 ds=gdal.GetDriverByName('MEM').Create('',w,h,1,gdal.GDT_Byte);ds.SetGeoTransform((ox+c0*r,r,0,oy-r0*r,0,-r));ds.SetProjection(dst.ExportToWkt());ds.GetRasterBand(1).WriteArray(mask)
 mem=ogr.GetDriverByName('Memory').CreateDataSource('');layer=mem.CreateLayer('valid',srs=dst,geom_type=ogr.wkbPolygon)
 gdal.Polygonize(ds.GetRasterBand(1),ds.GetRasterBand(1),layer,-1,[])
 parts=ogr.Geometry(ogr.wkbMultiPolygon)
 for feature in layer:parts.AddGeometry(feature.GetGeometryRef())
 u=parts.UnionCascaded().Intersection(aoi);assert u and u.IsValid() and not u.IsEmpty()
 u.Transform(osr.CoordinateTransformation(dst,src));geom=json.loads(u.ExportToJson())
 def vertices(v):
  if isinstance(v,list):return 1 if v and isinstance(v[0],(int,float)) else sum(vertices(t) for t in v)
  return 0
 assert vertices(geom['coordinates'])<=5000
phase='OUTPUT'
mean=statistics.fmean(vals) if vals else None
out={'contractVersion':'remote-raster-result/1','status':status,'code':code,'mean':mean,'median':statistics.median(vals) if vals else None,'reportedMean':math.floor(mean/0.001+0.5)*0.001 if mean is not None else None,'validPixelPercent':coverage,'validPixelCount':len(vals),'fieldPixelCount':inside,'missingPixelCount':missing,'validGeometry':geom,'engine':{'algorithm':'raster-indices/1','gdal':gdal.VersionInfo(),'sampling':'CENTER_INTERSECTS'}}
with os.fdopen(3,'w',encoding='utf-8') as result_pipe:
 json.dump(out,result_pipe,allow_nan=False,separators=(',',':'))
`;
export async function processWindows(job:RemoteJob,windows:RasterWindows,python='/usr/bin/python3'):Promise<Record<string,any>>{
 validateWindows(job,windows);
 return new Promise((resolve,rejectPromise)=>{
  const child=spawn(python,['-I','-c',RASTER_SCRIPT],{stdio:['pipe','pipe','pipe','pipe'],env:{PATH:'/usr/bin:/bin',PYTHONNOUSERSITE:'1',PROJ_NETWORK:'OFF',OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'}});
  let out='',diagnostic='',bytes=0,diagnosticBytes=0,done=false;
  const finish=(error?:Error,result?:Record<string,any>)=>{if(done)return;done=true;clearTimeout(timer);error?rejectPromise(error):resolve(result!);};
  const timer=setTimeout(()=>{child.kill('SIGKILL');finish(new RasterFailure('RASTER_TIMEOUT',true));},job.profile.timeoutMs);
  child.on('error',()=>finish(new RasterFailure('RASTER_RUNTIME_UNAVAILABLE',false)));
  (child.stdio[3] as Readable).on('data',(d:Buffer)=>{bytes+=d.length;if(bytes>2097152){child.kill('SIGKILL');finish(new RasterFailure('RASTER_OUTPUT_LIMIT',false));}else out+=d.toString();});
  child.stdout.on('data',(d:Buffer)=>{diagnosticBytes+=d.length;if(diagnosticBytes>2097152){child.kill('SIGKILL');finish(new RasterFailure('RASTER_DIAGNOSTIC_LIMIT',false));}});
  child.stderr.on('data',(d:Buffer)=>{diagnostic=(diagnostic+d.toString()).slice(-1024);});child.stdin.on('error',()=>undefined);
  child.on('close',(code,signal)=>{if(code!==0){const stage=diagnostic.match(/RS_RASTER_STAGE:(INIT|GEOMETRY|GRID|WINDOWS|SAMPLES|POLYGONIZE|OUTPUT):([A-Za-z_][A-Za-z0-9_]{0,59})/);return finish(new RasterFailure(stage?'RASTER_INVALID_'+stage[1]+'_'+stage[2]:'RASTER_INVALID_EXIT_'+String(code)+'_'+(signal??'NONE'),false));}try{const result=JSON.parse(out);if(result.contractVersion!=='remote-raster-result/1'||!['CALCULATED','LOW_COVERAGE','UNCALCULATED'].includes(result.status)||typeof result.validPixelPercent!=='number'||!Number.isFinite(result.validPixelPercent))return finish(new RasterFailure('RASTER_INVALID',false));finish(undefined,result);}catch{finish(new RasterFailure('RASTER_INVALID_OUTPUT_JSON_'+bytes+'_'+(out.trim().charCodeAt(0)||0),false));}});
  child.stdin.end(JSON.stringify({job,windows}));
 });
}
export class RemoteSensingWorker {
 // Transient scheduling position, never business authority or a persisted permission grant.
 private cursor?:{at:string;tenantId:string;jobId:string};
 private roundAt?:string;
 constructor(private readonly pool:Pool,private readonly ports?:RemoteWorkerPorts){}
 async runOnce():Promise<number>{
  if(!this.ports||process.env.AGRO_DEPLOYMENT_MODE!=='LOCAL_PRIMARY')return 0;
  const ports=this.ports,now=ports.now();if(!instant(now))reject('INVALID_CLOCK');if(!this.roundAt)this.roundAt=now;const tx=await this.pool.connect();
  try{
   await tx.query('BEGIN');await tx.query("SET LOCAL lock_timeout='5s'");
   const row=(await tx.query("SELECT j.*,s.attempts,s.next_attempt_at::text AS claim_at FROM remote_sensing.job_state s JOIN remote_sensing.job j ON j.tenant_id=s.tenant_id AND j.id=s.job_id WHERE s.status IN('QUEUED','RETRY') AND s.next_attempt_at<=$1 AND ($2::timestamptz IS NULL OR (s.next_attempt_at,s.tenant_id,s.job_id)>($2::timestamptz,$3::uuid,$4::uuid)) ORDER BY s.next_attempt_at,s.tenant_id,s.job_id FOR UPDATE OF s SKIP LOCKED LIMIT 1",[this.roundAt,this.cursor?.at??null,this.cursor?.tenantId??null,this.cursor?.jobId??null])).rows[0];
   if(!row){this.cursor=undefined;this.roundAt=undefined;await tx.query('COMMIT');return 0;}
   this.cursor={at:row.claim_at,tenantId:row.tenant_id,jobId:row.id};
   const j=freeze(structuredClone(row.request)) as RemoteJob;
   if(j.actor.tenantId!==row.tenant_id||j.actor.subjectId!==row.actor_id||j.id!==row.id||j.base.organizationId!==row.organization_id||j.base.fieldSeasonId!==row.field_season_id||j.scene.id!==row.scene_id)reject('JOB_SCOPE');
   if(!await ports.authorize(j)){await tx.query('ROLLBACK');return 0;}
   const superseded=async()=>!!(await tx.query('SELECT id FROM remote_sensing.correction WHERE tenant_id=$1 AND old_id=ANY($2::uuid[])',[row.tenant_id,[row.scene_id,...(j.baseline?[j.baseline.sceneId]:[])]] )).rowCount;
   let result:Record<string,any>,windows:RasterWindows|undefined;
   try{
    checkJob(j,ports.now());if(await superseded())reject('SUPERSEDED_INPUT');
    const controller=new AbortController();let timer:NodeJS.Timeout|undefined;
    try{windows=freeze(structuredClone(await Promise.race([ports.windows(j,controller.signal),new Promise<never>((_,r)=>{timer=setTimeout(()=>{controller.abort();r(new RasterFailure('PROVIDER_TIMEOUT',true));},j.profile.timeoutMs);})])));validateWindows(j,windows);}finally{if(timer)clearTimeout(timer);}
    if(!await ports.authorize(j))throw Error('RS_AUTHORIZATION_REVOKED');
    result=await processWindows(j,windows);checkJob(j,ports.now());
   }catch(e){
    if(!await ports.authorize(j))throw Error('RS_AUTHORIZATION_REVOKED');
    const failure=e instanceof RasterFailure?e:new RasterFailure('PROVIDER_UNAVAILABLE',true);
    if(failure.retryable&&row.attempts+1<j.profile.retry.maxAttempts){
     await tx.query("UPDATE remote_sensing.job_state SET status='RETRY',attempts=attempts+1,next_attempt_at=$3,code=$4 WHERE tenant_id=$1 AND job_id=$2",[row.tenant_id,row.id,new Date(Date.parse(ports.now())+j.profile.retry.delayMs).toISOString(),failure.code]);
     await tx.query('INSERT INTO remote_sensing.audit VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[randomUUID(),row.tenant_id,row.id,row.actor_id,j.base.reason,{attempt:row.attempts+1,code:failure.code},j.command.correlationId,j.command.causationId,ports.now()]);await tx.query('COMMIT');return 1;
    }
    result={status:'UNCALCULATED',code:failure.code,mean:null,median:null,reportedMean:null,validPixelPercent:0,validPixelCount:0,fieldPixelCount:0,validGeometry:null};
   }
   if(!await ports.authorize(j))throw Error('RS_AUTHORIZATION_REVOKED');
   // Same lock as API corrections protects the final input-state check and publication.
   await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('remote-sensing/'||$1,0))",[row.tenant_id]);
   if(await superseded())result={status:'UNCALCULATED',code:'SUPERSEDED_INPUT',mean:null,median:null,reportedMean:null,validPixelPercent:0,validGeometry:null};
   const at=ports.now();if(!instant(at))reject('INVALID_CLOCK');
   // Transient source data stays in memory; persist only hashes/normalization/grid and numeric summary.
   const {validGeometry,...summary}=result,id=randomUUID();
   const data={...summary,resultId:id,sceneId:row.scene_id,capturedAt:j.scene.snapshot.capturedAt,processedAt:at,basis:j.basis,profile:j.profile,context:j.context,source:j.scene,baseline:j.baseline,inputHash:windows?sha(windows):null,grid:windows?.grid??null,windowProvenance:windows?.windows.map(w=>({id:w.id,x:w.x,y:w.y,width:w.width,height:w.height,bands:Object.fromEntries(Object.entries(w.bands).map(([name,{values,...b}])=>[name,b])),quality:(({values,...q})=>q)(w.quality)}))??[]};
   await tx.query('INSERT INTO remote_sensing.result(tenant_id,id,organization_id,field_season_id,job_id,scene_id,data,processed_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[row.tenant_id,id,row.organization_id,row.field_season_id,row.id,row.scene_id,data,at]);
   const effect=async(entity:string,event:string,evidence:unknown)=>tx.query('SELECT remote_sensing.record_effect($1,$2,$3,$4,$5,$6,$7,$8,$9)',[row.tenant_id,entity,row.actor_id,j.base.reason,j.command.correlationId,j.command.causationId,event,evidence,at]);
   await effect(id,'remote_sensing.index.processed',data);
   const a=j.profile.processing.anomaly,base=j.baseline;
   if(a&&base&&result.status==='CALCULATED'&&base.status==='CALCULATED'&&base.basis===j.basis&&typeof base.mean==='number'&&Number.isFinite(base.mean)&&base.validPixelPercent>=j.profile.processing.minValidPixelPercent&&validGeometry){
    const gap=Date.parse(j.scene.snapshot.capturedAt)-Date.parse(base.capturedAt),delta=result.mean-base.mean;
    if(a.algorithmVersion!=='FIELD_MEAN_TEMPORAL_DELTA/1'||a.formulaVersion!=='KPI-RS-019/1'||a.zone!=='VALID_OBSERVATION_FOOTPRINT')reject('ANOMALY_VERSION');
    if(gap>0&&gap<=a.windowMs&&delta<=-a.dropThreshold){
     const zone=randomUUID(),evidence={status:'CANDIDATE',semantics:'FIELD_MEAN_DROP_OVER_VALID_OBSERVATION_FOOTPRINT',resultId:id,baselineResultId:base.resultId,sceneId:row.scene_id,geometryVersionId:j.context.geometry.id,fieldSeasonId:row.field_season_id,algorithm:a,delta,configuredConfidence:a.confidence,confidenceRef:a.confidenceRef,diagnosis:null,action:null};
     await tx.query('INSERT INTO remote_sensing.anomaly VALUES($1,$2,$3,$4,$5,ST_Multi(ST_CollectionExtract(ST_Intersection(ST_SetSRID(ST_GeomFromGeoJSON($6),4326),ST_SetSRID(ST_GeomFromGeoJSON($7),4326)),3)),$8)',[row.tenant_id,zone,row.organization_id,row.field_season_id,id,JSON.stringify(validGeometry),JSON.stringify(j.context.geometry.geometry),evidence]);await effect(zone,'remote_sensing.anomaly.detected',evidence);
    }
   }
   await tx.query('UPDATE remote_sensing.job_state SET status=$3,attempts=attempts+1,code=$4 WHERE tenant_id=$1 AND job_id=$2',[row.tenant_id,row.id,result.status==='UNCALCULATED'?'UNCALCULATED':'SUCCEEDED',result.code??null]);
   if(!await ports.authorize(j))throw Error('RS_AUTHORIZATION_REVOKED');await tx.query('COMMIT');return 1;
  }catch(e){await tx.query('ROLLBACK').catch(()=>undefined);throw e;}finally{tx.release();}
 }
}
