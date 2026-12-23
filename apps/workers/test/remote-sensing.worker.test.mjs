import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile,mkdtemp,writeFile,chmod,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import pg from 'pg';
import { RemoteSensingWorker,processWindows,validateWindows,RasterFailure } from '../dist/remote-sensing.worker.js';
export const ids={tenantId:'00000000-0000-4000-8000-000000000001',subjectId:'00000000-0000-4000-8000-000000000002',organizationId:'00000000-0000-4000-8000-000000000003',fieldSeasonId:'00000000-0000-4000-8000-000000000004'};
export const shape={type:'Polygon',coordinates:[[[0,0],[0.0001796630568239043,0],[0.0001796630568239043,0.0001796630568236098],[0,0.0001796630568236098],[0,0]]]};
export function profileFixture(){return {contractVersion:'remote-sensing-profile/1',dataset:'SENTINEL2_L2A',id:'synthetic-fixture-policy',version:'1',approvalRef:'SYNTHETIC_TEST_ONLY_NOT_PRODUCTION_POLICY',fieldSeasonId:ids.fieldSeasonId,providerProfileId:'fixture-satellite',provider:'synthetic-sentinel',apiVersion:'fixture-1',collection:'synthetic-s2-l2a',processingLevel:'L2A',license:{id:'synthetic-test-license',version:'1',approvalRef:'TEST_ONLY_NO_SENTINEL_RIGHTS_CLAIMED',termsRef:'synthetic-fixture-owned-input',attribution:'Synthetic test data only',validUntil:'2027-01-01T00:00:00Z',metadataStorage:true,numericDerivedStorage:true,transientProcessing:true,perpetualMetadataAndNumericRetention:true,retention:'IMMUTABLE_METADATA_NUMERIC_NO_RASTERS'},maxAgeMs:864000000,timeoutMs:30000,maxSceneCloudPercent:100,windowAccess:'CONFIGURED',processing:{algorithmVersion:'raster-indices/1',formula:'NDVI',formulaVersion:'KPI-RS-001/1',bands:{NIR:{band:'B08',sourceResolutionM:10,sourceCrs:'EPSG:3857',scale:1,offset:0,resampling:'NONE'},RED:{band:'B04',sourceResolutionM:10,sourceCrs:'EPSG:3857',scale:1,offset:0,resampling:'NONE'}},reflectanceRange:[0,1],expectedRange:[-1,1],soilL:null,rounding:0.001,crs:'EPSG:3857',resolutionM:10,gridOrigin:[0,20],sampling:'CENTER',maxPixels:100,mask:{version:'SYNTHETIC_CODES_NOT_SENTINEL_SCL_POLICY',band:'SCL',sourceResolutionM:10,sourceCrs:'EPSG:3857',resampling:'NONE',validClasses:[4],excluded:{CLOUD:[21],SHADOW:[22],CIRRUS:[23],SNOW:[24],NODATA:[25],SATURATED:[26]}},minValidPixelPercent:50,anomaly:{algorithmVersion:'FIELD_MEAN_TEMPORAL_DELTA/1',formulaVersion:'KPI-RS-019/1',windowMs:864000000,dropThreshold:0.1,zone:'VALID_OBSERVATION_FOOTPRINT',confidence:0.5,confidenceRef:'SYNTHETIC_CONFIGURED_SCORE_NOT_PROBABILITY'}},retry:{maxAttempts:2,delayMs:1}};}
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export function jobFixture(){const p=profileFixture();return {id:ids.organizationId,actor:{tenantId:ids.tenantId,subjectId:ids.subjectId},base:{organizationId:ids.organizationId,fieldSeasonId:ids.fieldSeasonId,reason:'synthetic'},command:{correlationId:'fixed',causationId:'fixed',idempotencyKey:'fixed'},profile:p,scene:{id:ids.subjectId,snapshot:{sourceHash:'a'.repeat(64),capturedAt:'2026-12-01T00:00:00Z'},details:{processingBaseline:'fixture-baseline-1',footprint:shape}},context:{geometry:{id:ids.tenantId,geometry:shape}},basis:'fixture-basis',baseline:null};}
export function windowsFixture(j=jobFixture(),values={}){
 const p=j.profile.processing;
 const make=(spec,raw)=>({values:raw,valuesHash:hash(raw),sourceHash:'b'.repeat(64),sourceResolutionM:spec.sourceResolutionM,sourceCrs:spec.sourceCrs,sourceTransform:[0,spec.sourceResolutionM,0,20,0,-spec.sourceResolutionM],scale:spec.scale,offset:spec.offset,resampling:spec.resampling});
 const inputs={NIR:0.7,RED:0.2,GREEN:0.3,RED_EDGE:0.4,BLUE:0.1,SWIR1:0.5,SWIR2:0.6,...values};
 const bands=Object.fromEntries(Object.entries(p.bands).map(([role,b])=>[b.band,make(b,Array.isArray(inputs[role])?inputs[role]:Array(4).fill(inputs[role]))]));
 return {contractVersion:'remote-window/1',sourceHash:j.scene.snapshot.sourceHash,processingBaseline:j.scene.details.processingBaseline,grid:{crs:p.crs,resolutionM:p.resolutionM,origin:[0,20],sampling:'CENTER'},windows:[{id:'synthetic-tile',x:0,y:0,width:2,height:2,bands,quality:{band:p.mask.band,...make({...p.mask,scale:1,offset:0},values.quality??[4,4,4,4])}}]};
}
// Actual temporary GeoTIFF/range-window and explicit resampling fixture. Not a production file port.
const GDAL_FIXTURE=String.raw`
import sys,json,tempfile,hashlib
from pathlib import Path
from osgeo import gdal,osr
import numpy as np
gdal.UseExceptions();x=json.load(sys.stdin);w=x['windows'][0];p=x['grid']
srs=osr.SpatialReference();srs.SetFromUserInput(p['crs'])
with tempfile.TemporaryDirectory() as td:
 for name,b in list(w['bands'].items())+[('quality',w['quality'])]:
  res=b['sourceResolutionM'];n=int(20/res);assert n>=1 and n*res==20
  a=np.array([np.nan if v is None else v for v in b['values']],dtype='float64').reshape(2,2)
  if n==1:a=np.array([[a[0,0]]])
  fn=str(Path(td)/(name+'.tif'));d=gdal.GetDriverByName('GTiff').Create(fn,n,n,1,gdal.GDT_Float64);d.SetGeoTransform((0,res,0,20,0,-res));d.SetProjection(srs.ExportToWkt());d.GetRasterBand(1).SetNoDataValue(float('nan'));d.GetRasterBand(1).WriteArray(a);d=None
  b['sourceCrs']=p['crs'];b['sourceTransform']=[0,res,0,20,0,-res]
  b['sourceHash']=hashlib.sha256(Path(fn).read_bytes()).hexdigest()
  if b['resampling']=='NONE':d=gdal.Open(fn)
  else:d=gdal.Warp('',fn,format='MEM',dstSRS=p['crs'],outputBounds=[0,0,20,20],xRes=p['resolutionM'],yRes=p['resolutionM'],resampleAlg={'NEAREST':'near','BILINEAR':'bilinear','CUBIC':'cubic','AVERAGE':'average'}[b['resampling']])
  b['values']=[None if not np.isfinite(v) else float(v) for v in d.GetRasterBand(1).ReadAsArray(0,0,2,2).reshape(-1)];d=None
json.dump(x,sys.stdout,allow_nan=False)
`;
export function gdalFixture(j,values={}){const b=windowsFixture(j,values);const r=spawnSync('/usr/bin/python3',['-I','-c',GDAL_FIXTURE],{input:JSON.stringify(b),encoding:'utf8',timeout:30000,env:{PATH:'/usr/bin:/bin',OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'}});assert.equal(r.status,0,'GDAL fixture failed: '+r.stderr);const out=JSON.parse(r.stdout);for(const w of out.windows){for(const b of [...Object.values(w.bands),w.quality])b.valuesHash=hash(b.values);}return out;}
if(process.argv[2]==='--scenario'){
 const spec=JSON.parse(await readFile(process.argv[3],'utf8')),pool=new pg.Pool({connectionString:spec.databaseUrl,max:2,statement_timeout:5000});let calls=0;
 try{
  const worker=new RemoteSensingWorker(pool,{now:()=>spec.now,authorize:async j=>{const r=await fetch(spec.authorizationUrl,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(j)});return r.ok&&(await r.json()).allowed;},windows:async(j,signal)=>{calls++;if(spec.failure==='TEMPORARY')throw new RasterFailure('SYNTHETIC_TEMPORARY',true);if(spec.failure==='TIMEOUT')return new Promise((_,reject)=>{signal.addEventListener('abort',()=>reject(new RasterFailure('PROVIDER_TIMEOUT',true)),{once:true});});return gdalFixture(j,spec.sceneValues?.[j.scene.snapshot.externalId]??{});}});
  let processed=0;for(let i=0;i<(spec.cycles??1);i++)processed+=await worker.runOnce();process.stdout.write(JSON.stringify({processed,calls}));
 }finally{await pool.end();}
}else{
 test('unconfigured/default-deny or cloud worker has no provider/write authority',async()=>{const p={query(){throw Error('must not query');}};assert.equal(await new RemoteSensingWorker(p).runOnce(),0);const old=process.env.AGRO_DEPLOYMENT_MODE;process.env.AGRO_DEPLOYMENT_MODE='CLOUD';assert.equal(await new RemoteSensingWorker(p,{authorize:async()=>true,windows:async()=>{throw Error();},now:()=>''}).runOnce(),0);if(old===undefined)delete process.env.AGRO_DEPLOYMENT_MODE;else process.env.AGRO_DEPLOYMENT_MODE=old;});
 test('result protocol isolates native output and rejects absent/wrong result versions',async()=>{
  const d=await mkdtemp(join(tmpdir(),'wp036-protocol-')),file=join(d,'python-fixture');
  try{
   const good={contractVersion:'remote-raster-result/1',status:'CALCULATED',validPixelPercent:100};
   await writeFile(file,`#!/bin/sh\nprintf '%s' 'PRIVATE_NATIVE_OUTPUT_FIXTURE'\nprintf '%s' '${JSON.stringify(good)}' >&3\n`);await chmod(file,0o700);
   const result=await processWindows(jobFixture(),windowsFixture(),file);assert.deepEqual(result,good);assert.equal(JSON.stringify(result).includes('PRIVATE_NATIVE'),false);
   await writeFile(file,`#!/bin/sh\nprintf '%s' '${JSON.stringify({...good,contractVersion:'wrong'})}' >&3\n`);await assert.rejects(processWindows(jobFixture(),windowsFixture(),file),/RASTER_INVALID/);
   await writeFile(file,`#!/bin/sh\nprintf '%s' '${JSON.stringify(good)}'\n`);await assert.rejects(processWindows(jobFixture(),windowsFixture(),file),/RASTER_INVALID_OUTPUT_JSON/);
  }finally{await rm(d,{recursive:true,force:true});}
 });
 test('window contract rejects altered source/values hashes, overlap identifiers, unsafe/nonfinite bands and implicit resampling',()=>{
  const j=jobFixture(),b=windowsFixture(j);validateWindows(j,b);
  for(const mutate of [v=>v.sourceHash='x',v=>v.contractVersion='remote-window/2',v=>v.windows[0].bands.B08.values[0]=NaN,v=>v.windows[0].bands.B08.valuesHash='x',v=>v.windows[0].bands.B08.resampling='BILINEAR',v=>delete v.windows[0].bands.B04,v=>v.windows.push(v.windows[0]),v=>v.windows[0].width=1000000,v=>v.grid.crs='EPSG:4326',v=>v.grid.origin=[1,20],v=>v.windows[0].bands.B08.sourceCrs='EPSG:4326',v=>v.windows[0].bands.B08.sourceTransform=[0,0,0,0,0,0]]){const c=structuredClone(b);mutate(c);assert.throws(()=>validateWindows(j,c),RasterFailure);}
 });
 test('actual GDAL GeoTIFF/window golden formulas match the sourced registry',async t=>{
  const expected={NDVI:0.5555555555555556,GNDVI:0.4,NDRE:0.2727272727272727,EVI:0.5813953488372093,SAVI:0.5357142857142857,MSAVI2:0.53667504192892,NDMI:0.16666666666666666,NDWI_GREEN_NIR:-0.4,NBR:0.07692307692307693};
  const roles={NDVI:['NIR','RED'],GNDVI:['NIR','GREEN'],NDRE:['NIR','RED_EDGE'],EVI:['NIR','RED','BLUE'],SAVI:['NIR','RED'],MSAVI2:['NIR','RED'],NDMI:['NIR','SWIR1'],NDWI_GREEN_NIR:['GREEN','NIR'],NBR:['NIR','SWIR2']};let n=0;
  for(const [formula,value]of Object.entries(expected))await t.test(formula,async()=>{const j=jobFixture(),p=j.profile.processing;p.formula=formula;p.formulaVersion=`KPI-RS-${String(++n).padStart(3,'0')}/1`;p.bands=Object.fromEntries(roles[formula].map((r,i)=>[r,{band:r==='NIR'?'B08':r==='RED'?'B04':'SYNTHETIC_'+r,sourceResolutionM:10,sourceCrs:'EPSG:3857',scale:1,offset:0,resampling:'NONE'}]));p.expectedRange=[-10,10];p.soilL=formula==='SAVI'?0.5:null;const r=await processWindows(j,gdalFixture(j));assert.equal(r.status,'CALCULATED');assert.equal(r.validPixelCount,4);assert.equal(r.fieldPixelCount,4);assert.ok(Math.abs(r.mean-value)<1e-12,formula+':'+r.mean);assert.ok(r.validGeometry);assert.equal(r.engine.algorithm,'raster-indices/1');});
 });
 test('configured pixel quality mask, exact coverage boundary, nodata and denominator zero',async()=>{
  const j=jobFixture(),masked=gdalFixture(j,{quality:[4,21,22,4]});let r=await processWindows(j,masked);assert.equal(r.validPixelPercent,50);assert.equal(r.status,'CALCULATED');assert.equal(r.validPixelCount,2);
  j.profile.processing.minValidPixelPercent=50.001;r=await processWindows(j,masked);assert.equal(r.status,'LOW_COVERAGE');
  r=await processWindows(j,gdalFixture(j,{NIR:[0,0,null,0],RED:0}));assert.equal(r.mean,null);assert.equal(r.status,'UNCALCULATED');
  r=await processWindows(j,gdalFixture(j,{quality:[21,22,23,24]}));assert.equal(r.validPixelPercent,0);assert.equal(r.mean,null);
  await assert.rejects(processWindows(j,windowsFixture(j,{quality:[99,4,4,4]})),/RASTER_INVALID/);
 });
 test('missing/overlapping/out-of-AOI tiles and geographic/non-metre grid fail explicitly',async()=>{
  const j=jobFixture(),b=windowsFixture(j);b.windows[0].height=1;for(const x of [...Object.values(b.windows[0].bands),b.windows[0].quality]){x.values=x.values.slice(0,2);x.valuesHash=hash(x.values);}const r=await processWindows(j,b);assert.equal(r.status,'UNCALCULATED');assert.equal(r.code,'MISSING_TILES');assert.equal(r.mean,null);
  const overlap=windowsFixture(j);overlap.windows.push({...structuredClone(overlap.windows[0]),id:'tile-two'});await assert.rejects(processWindows(j,overlap),/RASTER_INVALID/);
  const bad=windowsFixture(j);bad.windows[0].x=100;await assert.rejects(processWindows(j,bad),/RASTER_INVALID/);
 });
 test('mixed resolution records explicit target/source/resampling and preserves raw values out of persisted results',async()=>{const j=jobFixture(),p=j.profile.processing;p.formula='NDMI';p.formulaVersion='KPI-RS-007/1';p.bands={NIR:p.bands.NIR,SWIR1:{band:'B11',sourceResolutionM:20,sourceCrs:'EPSG:3857',scale:1,offset:0,resampling:'NEAREST'}};const b=gdalFixture(j);const r=await processWindows(j,b);assert.equal(r.status,'CALCULATED');assert.equal(b.windows[0].bands.B11.sourceResolutionM,20);assert.equal(b.windows[0].bands.B11.resampling,'NEAREST');assert.ok(Math.abs(r.mean-1/6)<1e-12);assert.equal(JSON.stringify(r).includes('"values"'),false);});
}
