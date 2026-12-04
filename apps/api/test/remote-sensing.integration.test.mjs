import { RemoteSensingService } from '../dist/modules/remote-sensing/remote-sensing.service.js';
import { RemoteSensingProvider } from '../dist/modules/remote-sensing/remote-sensing.provider.js';
import { RemoteSensingRepository } from '../dist/modules/remote-sensing/remote-sensing.repository.js';
import { profileFixture,snapshotFixture,detailsFixture,shape as shapeFixture } from './remote-sensing.unit.test.mjs';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { ProvidersService } from '../dist/modules/providers/providers.service.js';
import { ProviderError } from '../dist/modules/providers/providers.contracts.v1.js';
import { IntegrationsRegistry } from '../dist/modules/integrations/integrations.registry.js';
import { OrgService } from '../dist/modules/org/org.service.js';
import assert from 'node:assert/strict';
import { chmod, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import pg from 'pg';
import { FarmService } from '../dist/modules/farm/farm.service.js';
import { FarmRegistry } from '../dist/modules/farm/farm.registry.js';
import { LandService } from '../dist/modules/land/land.service.js';
import { LandRegistry } from '../dist/modules/land/land.registry.js';
import { GisService } from '../dist/modules/gis/gis.service.js';
import { GisRegistry } from '../dist/modules/gis/gis.registry.js';
import { InboxService } from '../dist/modules/events/inbox.service.js';
import { OutboxDispatcherService } from '../dist/modules/events/outbox-dispatcher.service.js';
import { loadAndValidateContracts } from '../../../packages/contracts/scripts/lib/contracts.mjs';
const {Pool}=pg;
const repositoryRoot=resolve(dirname(fileURLToPath(import.meta.url)),'../../..');
const image=process.env.POSTGIS_TEST_IMAGE??'agroplatform/wp49-003-postgis:test';
function docker(args){return spawnSync('docker',args,{cwd:repositoryRoot,encoding:'utf8'});}
function assertCommand(result,action){assert.equal(result.status,0,`${action} failed\n${result.stdout}\n${result.stderr}`);}
test('Remote sensing real PostGIS owners, GDAL worker, provenance, isolation and atomic effects',{timeout:900000},async(t)=>{
  const container = `agro-wp49-036-remote-${process.pid}`;
  const password = 'wp49_027_ephemeral_test_only';
  const temporaryDirectory = await mkdtemp(join(tmpdir(), 'agro-land-integration-'));
  const psqlWrapper = join(temporaryDirectory, 'psql');
  let pool,authorizationServer;
  const previousMode=process.env.AGRO_DEPLOYMENT_MODE;
  process.env.AGRO_DEPLOYMENT_MODE='LOCAL_PRIMARY';
  const orgKeys=['ORG_BOOTSTRAP_TOKEN','ORG_BOOTSTRAP_ACTOR_ID','ORG_BOOTSTRAP_TENANT_IDS','ORG_BOOTSTRAP_PERMISSIONS'];
  const previousOrg=Object.fromEntries(orgKeys.map(k=>[k,process.env[k]]));
  let started = false;

  try {
    await writeFile(psqlWrapper, `#!/bin/sh\nexec docker exec -i ${container} psql "$@"\n`, 'utf8');
    await chmod(psqlWrapper, 0o700);
    const imageCheck = docker(['image', 'inspect', image]);
    if (imageCheck.status !== 0 && !process.env.POSTGIS_TEST_IMAGE) {
      assertCommand(docker(['build', '--tag', image, '--file', 'database/test/Dockerfile.postgis', '.']), 'PostGIS image build');
    } else {
      assertCommand(imageCheck, 'PostGIS image lookup');
    }
    assertCommand(docker([
      'run', '--detach', '--rm', '--publish', '127.0.0.1::5432', '--volume', `${repositoryRoot}:${repositoryRoot}:ro`,
      '--name', container, '--env', `POSTGRES_PASSWORD=${password}`, '--env', 'POSTGRES_DB=agro_test', image,
    ]), 'PostgreSQL test container start');
    started = true;
    const portResult = docker(['inspect', '--format', '{{(index (index .NetworkSettings.Ports "5432/tcp") 0).HostPort}}', container]);
    assertCommand(portResult, 'PostgreSQL port lookup');
    const port = portResult.stdout.trim();
    const databaseUrl = `postgresql://postgres:${password}@127.0.0.1:${port}/agro_test`;
    const socketUrl = 'postgresql:///agro_test?host=%2Fvar%2Frun%2Fpostgresql&user=postgres';
    pool = new Pool({ connectionString: databaseUrl, connectionTimeoutMillis: 1000 });

    let ready = false;
    for (let attempt = 0; attempt < 100; attempt += 1) {
      try {
        const probe = await pool.query("SELECT current_database() AS name, pg_is_in_recovery() AS replica");
        if (probe.rows[0].name === 'agro_test' && !probe.rows[0].replica) { ready = true; break; }
      } catch {}
      await new Promise((resolveWait) => setTimeout(resolveWait, 100));
    }
    assert.equal(ready, true, 'PostgreSQL did not become ready');

    const migration = spawnSync(process.execPath, ['database/migrate.mjs'], {
      cwd: repositoryRoot,
      encoding: 'utf8',
      env: { ...process.env, DATABASE_URL: socketUrl, PSQL_BIN: psqlWrapper },
    });
    assertCommand(migration, 'Database migrations');
    assert.match(migration.stdout, /migration 14 applied/);


    const tenantId=randomUUID(),otherTenant=randomUUID(),subjectId=randomUUID(),organizationId=randomUUID(),siteId=randomUUID();
    const actor={tenantId,subjectId},allowedSubjects=new Set([subjectId]);
    Object.assign(process.env,{ORG_BOOTSTRAP_TOKEN:randomUUID(),ORG_BOOTSTRAP_ACTOR_ID:subjectId,ORG_BOOTSTRAP_TENANT_IDS:tenantId,ORG_BOOTSTRAP_PERMISSIONS:'org.hierarchy.read'});
    await pool.query("INSERT INTO org.tenant(id,code,name,timezone,created_by) VALUES($1,'WEATHER-A','Fixture','UTC',$2)",[tenantId,subjectId]);
    await pool.query("INSERT INTO org.organization(id,tenant_id,code,name,organization_type,created_by) VALUES($1,$2,'WEATHER-ORG','Fixture','FARM',$3)",[organizationId,tenantId,subjectId]);
    await pool.query("INSERT INTO org.site(id,tenant_id,organization_id,code,name,site_type,timezone,created_by) VALUES($1,$2,$3,'WEATHER-SITE','Fixture','FARM','Europe/Moscow',$4)",[siteId,tenantId,organizationId,subjectId]);
    let farmAllowed=true,gisAllowed=true,weatherAllowed=true,providerAllowed=true;
    const farmRegistry=new FarmRegistry(),gisRegistry=new GisRegistry(),landRegistry=new LandRegistry();
    farmRegistry.installPolicy(async a=>farmAllowed&&allowedSubjects.has(a.subjectId));gisRegistry.installPolicy(async()=>gisAllowed);landRegistry.installPolicy(async()=>true);
    const gis=new GisService(pool,gisRegistry),land=new LandService(pool,landRegistry,gis),farm=new FarmService(pool,farmRegistry,land,gis),org=new OrgService(pool);
    const ctx=(id=randomUUID())=>({idempotencyKey:id,correlationId:'wp036-fixed-scenario',causationId:'wp036-fixture'});
    const at='2026-11-01T00:00:00.000Z';let now='2026-12-04T00:00:00Z';
    const shape=shapeFixture;
    const geometry=await gis.propose(actor,{expectedVersion:'0',geometry:shape,source:{type:'MANUAL',sourceCrs:'EPSG:4326',capturedAt:at},reason:'Fixture boundary'},ctx());
    await gis.decide(actor,{geometryId:geometry.geometryId,versionId:geometry.versionId,expectedVersion:'1',decision:'APPROVED',effectiveAt:at,reason:'Fixture approval'},ctx());
    const field=await farm.createField(actor,{organizationId,code:'WX-F1',data:{name:'Fixture field',nominalAreaHa:'10',status:'ACTIVE',siteId,geometryVersionId:geometry.versionId,allocations:[]},effectiveAt:at,reason:'Fixture field'},ctx());
    const season=await farm.createSeason(actor,{organizationId,data:{name:'Fixture season',year:2027,startDate:'2026-09-01',endDate:'2027-08-31',status:'ACTIVE'},effectiveAt:at,reason:'Explicit season'},ctx());
    const fs=await farm.createFieldSeason(actor,{fieldId:field.entityId,seasonId:season.entityId,data:{plannedAreaHa:'10',status:'ACTIVE'},effectiveAt:at,reason:'Fixture FieldSeason'},ctx());
    const fieldSeasonId=fs.entityId;
    let policy=profileFixture();policy.fieldSeasonId=fieldSeasonId;
    let rsAllowed=true,batch=[snapshotFixture({externalId:'old',capturedAt:'2026-12-01T00:00:00Z'})],calls=0,mode='GOOD',describeMode='GOOD';
    const integrationRegistry=new IntegrationsRegistry();integrationRegistry.installPolicy(async(a,action)=>providerAllowed&&a.tenantId===tenantId&&allowedSubjects.has(a.subjectId)&&action==='READ');
    const providers=new ProvidersService(integrationRegistry);
    providers.register(tenantId,policy.providerProfileId,{kind:'satellite',provider:policy.provider,apiVersion:policy.apiVersion,contractVersion:'external-provider/1',access:'FILE_IMPORT',licenseRef:policy.license.termsRef},{read:async()=>{
      calls++;if(mode==='AUTH')throw new ProviderError('AUTH');if(mode==='RATE')throw new ProviderError('RATE_LIMIT',1000);if(mode==='UNKNOWN')throw Error('private response body');if(mode==='REVOKE')rsAllowed=false;if(mode==='REVOKE_LICENSE')policy.license.metadataStorage=false;return structuredClone(batch);
    }});
    const makePort=()=>{const p=new RemoteSensingProvider(providers);p.install({authorize:async(a,action,org)=>rsAllowed&&a.tenantId===tenantId&&allowedSubjects.has(a.subjectId)&&org===organizationId,configuration:async()=>policy,now:()=>now,describe:async s=>{
      const d=detailsFixture(s,policy);if(describeMode==='MISSING_BAND')d.bands=d.bands.filter(b=>b.band!=='B04');if(describeMode==='BAD_FOOTPRINT')d.footprint={type:'Polygon',coordinates:[[[50,50],[51,50],[51,51],[50,50]]]};return d;
    }});return p;};
    const repository=new RemoteSensingRepository(pool),service=new RemoteSensingService(repository,makePort(),farm,gis);
    const base=()=>({organizationId,fieldSeasonId,reason:'Synthetic WP036 deterministic observation'});
    const search=(extra={})=>({...base(),from:'2026-12-01T00:00:00Z',to:'2026-12-04T00:00:00Z',...extra});
    const processJob=(sceneId,baselineResultId=null)=>service.createJob(actor,{...base(),sceneId,baselineResultId},ctx());
    const counts=async()=>(await pool.query(`SELECT (SELECT count(*) FROM remote_sensing.scene)::int scenes,(SELECT count(*) FROM remote_sensing.result)::int results,(SELECT count(*) FROM remote_sensing.anomaly)::int anomalies,(SELECT count(*) FROM remote_sensing.audit)::int audit,(SELECT count(*) FROM remote_sensing.outbox_event)::int outbox,(SELECT count(*) FROM remote_sensing.command_idempotency)::int receipts`)).rows[0];
    const foreign=async()=>(await pool.query(`SELECT (SELECT count(*) FROM farm.revision)::int farm,(SELECT count(*) FROM gis.geometry_version)::int gis,(SELECT count(*) FROM tasks.work_order)::int tasks`)).rows[0];
    // Test-only transport composes the worker's current-authorization port with real API owner contracts.
    let workerAuthorizationCalls=0,denyWorkerAt=Infinity;
    authorizationServer=createServer(async(req,res)=>{try{let body='',bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>1048576)throw Error('large');body+=chunk;}if(++workerAuthorizationCalls>=denyWorkerAt)rsAllowed=false;const allowed=await service.authorizeWorkerRequest(JSON.parse(body));res.setHeader('content-type','application/json');res.end(JSON.stringify({allowed}));}catch{res.statusCode=403;res.end('{}');}});
    await new Promise(resolve=>authorizationServer.listen(0,'127.0.0.1',resolve));
    const authorizationUrl=`http://127.0.0.1:${authorizationServer.address().port}`;
    const worker=async(options={},expectFailure=false)=>{
      const input=join(temporaryDirectory,'worker-input.json');await writeFile(input,JSON.stringify({databaseUrl,authorizationUrl,now,sceneValues:{current:{NIR:0.3,quality:[4,21,4,4]}},...options}),{mode:0o600});
      const output=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,['apps/workers/test/remote-sensing.worker.test.mjs','--scenario',input],{cwd:repositoryRoot,env:{...process.env,AGRO_DEPLOYMENT_MODE:'LOCAL_PRIMARY'},stdio:['ignore','pipe','pipe']});let stdout='',stderr='';child.stdout.on('data',d=>stdout+=d);child.stderr.on('data',d=>stderr+=d);child.on('error',reject);child.on('close',code=>resolve({code,stdout,stderr}));});
      if(expectFailure){assert.notEqual(output.code,0);return output;}assert.equal(output.code,0,output.stderr);return JSON.parse(output.stdout);
    };
    const originalForeign=await foreign();let oldScene,currentScene,oldResult,currentResult;
    await t.test('catalog current owner binding, durable duplicates, immutable source/geometry and out-of-order discovery',async()=>{
      const c=ctx('catalog-first'),r=await Promise.all([service.search(actor,search(),c),service.search(actor,search(),c)]);assert.deepEqual(r[0],r[1]);assert.equal(calls,1);oldScene=r[0].scenes[0].id;
      assert.equal((await service.search(actor,search(),ctx())).scenes[0].id,oldScene);assert.equal((await counts()).scenes,1);
      const catalog=await service.read(actor,organizationId,fieldSeasonId,'scenes');assert.equal(catalog.items[0].context.geometry.id,geometry.versionId);assert.equal(catalog.items[0].context.fieldSeason.fieldRevisionId,field.revisionId);assert.equal(catalog.items[0].snapshot.sourceHash,'a'.repeat(64));
      batch=[snapshotFixture({externalId:'current',capturedAt:'2026-12-02T00:00:00Z'}),snapshotFixture({externalId:'old',capturedAt:'2026-12-01T00:00:00Z'})];const both=await service.search(actor,search(),ctx());assert.equal(both.scenes.length,2);currentScene=both.scenes.find(x=>x.id!==oldScene).id;
      batch=[snapshotFixture({externalId:'old',capturedAt:'2026-12-01T00:00:00.000Z'})];batch[0].processedAt='2026-12-03T00:00:00.000Z';assert.equal((await service.search(actor,search(),ctx())).scenes[0].id,oldScene);
      const ordered=await service.read(actor,organizationId,fieldSeasonId,'scenes');assert.deepEqual(ordered.items.map(x=>x.snapshot.externalId),['old','current']);
      const before=await counts();batch=[snapshotFixture({externalId:'old',hash:'b'.repeat(64)})];await assert.rejects(service.search(actor,search(),ctx()),/DUPLICATE_CONFLICT/);assert.deepEqual(await counts(),before);
      await assert.rejects(service.search(actor,search({reason:'changed intent'}),c),/IDEMPOTENCY_CONFLICT/);
    });
    await t.test('actual isolated GDAL worker, numeric-only persistence, repeat execution and temporal candidate geometry',async()=>{
      const first=await processJob(oldScene);assert.equal(first.status,'QUEUED');assert.equal((await worker()).processed,1);assert.equal((await worker()).processed,0);
      let rows=(await service.read(actor,organizationId,fieldSeasonId,'series')).items;oldResult=rows[0];assert.equal(oldResult.data.status,'CALCULATED');assert.ok(Math.abs(oldResult.data.mean-5/9)<1e-12);assert.equal(oldResult.data.validPixelCount,4);assert.equal(oldResult.data.profile.processing.formulaVersion,'KPI-RS-001/1');assert.equal(oldResult.data.windowProvenance[0].bands.B08.sourceHash.length,64);assert.equal(JSON.stringify(oldResult).includes('"values":'),false);
      const second=await processJob(currentScene,oldResult.id);assert.equal(second.status,'QUEUED');assert.equal((await worker()).processed,1);rows=(await service.read(actor,organizationId,fieldSeasonId,'series')).items;currentResult=rows.find(x=>x.data.sceneId===currentScene);assert.ok(Math.abs(currentResult.data.mean-0.2)<1e-12);assert.equal(currentResult.data.validPixelPercent,75);
      const zones=(await service.read(actor,organizationId,fieldSeasonId,'anomalies')).items;assert.equal(zones.length,1);assert.equal(zones[0].data.status,'CANDIDATE');assert.equal(zones[0].data.geometryVersionId,geometry.versionId);assert.equal(zones[0].data.baselineResultId,oldResult.id);assert.equal(zones[0].data.diagnosis,null);assert.equal(zones[0].data.action,null);
      assert.equal((await pool.query('SELECT ST_CoveredBy(geometry,ST_SetSRID(ST_GeomFromGeoJSON($1),4326)) AND ST_IsValid(geometry) AS valid FROM remote_sensing.anomaly',[JSON.stringify(shape)])).rows[0].valid,true);assert.deepEqual(await foreign(),originalForeign);
      const restarted=new RemoteSensingService(repository,makePort(),farm,gis);assert.deepEqual((await restarted.read(actor,organizationId,fieldSeasonId,'series')).items,rows);
    });
    await t.test('current permissions, tenant/org/subject isolation, cloud writes and owner revocation',async()=>{
      const before=await counts();for(const a of [{...actor,tenantId:otherTenant},{...actor,subjectId:randomUUID()}])await assert.rejects(service.read(a,organizationId,fieldSeasonId,'scenes'),/FORBIDDEN/);
      await assert.rejects(service.read(actor,randomUUID(),fieldSeasonId,'scenes'),/FORBIDDEN/);rsAllowed=false;await assert.rejects(service.createJob(actor,{...base(),sceneId:oldScene,baselineResultId:null},ctx()),/FORBIDDEN/);rsAllowed=true;
      farmAllowed=false;await assert.rejects(processJob(oldScene),/FARM_FORBIDDEN/);farmAllowed=true;gisAllowed=false;await assert.rejects(processJob(oldScene),/GIS_FORBIDDEN/);gisAllowed=true;
      process.env.AGRO_DEPLOYMENT_MODE='CLOUD';await assert.rejects(processJob(oldScene),/LOCAL_PRIMARY/);process.env.AGRO_DEPLOYMENT_MODE='LOCAL_PRIMARY';assert.deepEqual(await counts(),before);
      const queued=await processJob(oldScene);rsAllowed=false;assert.equal((await worker()).processed,0);rsAllowed=true;farmAllowed=false;assert.equal((await worker()).processed,0);farmAllowed=true;assert.equal((await worker()).processed,1);
      const row=(await service.read(actor,organizationId,fieldSeasonId,'jobs',queued.id)).items[0];assert.equal(row.status,'SUCCEEDED');
      await processJob(oldScene);const beforeRevoke=await counts();workerAuthorizationCalls=0;denyWorkerAt=2;await worker({},true);assert.deepEqual(await counts(),beforeRevoke);denyWorkerAt=Infinity;rsAllowed=true;assert.equal((await worker()).processed,1);
    });
    await t.test('provider outage/empty/unsafe assets, licence refusal, stale/missing bands and policy-version immutability',async()=>{
      const before=await counts();batch=[];assert.equal((await service.search(actor,search(),ctx())).status,'MISSING');
      for(const value of ['AUTH','RATE','UNKNOWN']){mode=value;await assert.rejects(service.search(actor,search(),ctx()),/RS_PROVIDER_/);}mode='GOOD';assert.equal((await service.read(actor,organizationId,fieldSeasonId,'series')).items.length>=2,true);
      batch=[snapshotFixture({externalId:'unsafe'})];batch[0].data.assets[0].ref='https://invalid.example/secret';await assert.rejects(service.search(actor,search(),ctx()),/UNSAFE_ASSET/);
      batch=[snapshotFixture({externalId:'outside'})];describeMode='BAD_FOOTPRINT';await assert.rejects(service.search(actor,search(),ctx()),/FOOTPRINT/);describeMode='GOOD';
      const beforeRevoked=await counts(),savedPolicy=structuredClone(policy);batch=[snapshotFixture({externalId:'license-revoked'})];mode='REVOKE_LICENSE';await assert.rejects(service.search(actor,search(),ctx()),/LICENSE/);assert.deepEqual(await counts(),beforeRevoked);mode='GOOD';policy=structuredClone(savedPolicy);
      batch=[snapshotFixture({externalId:'before-geometry',capturedAt:'2026-10-01T00:00:00Z'})];const beforeGeometry=(await service.search(actor,search({from:'2026-10-01T00:00:00Z'}),ctx())).scenes[0].id;await assert.rejects(processJob(beforeGeometry),/GEOMETRY_NOT_EFFECTIVE/);
      const valid=structuredClone(policy);policy.license.metadataStorage=false;await assert.rejects(service.search(actor,search(),ctx()),/LICENSE/);policy=structuredClone(valid);
      policy.processing.minValidPixelPercent=60;await assert.rejects(processJob(oldScene),/PROFILE_VERSION_CONFLICT/);policy=structuredClone(valid);
      now='2026-12-20T00:00:00Z';const stale=await processJob(oldScene);assert.equal(stale.status,'UNCALCULATED');assert.equal(stale.code,'STALE_OR_UNKNOWN_SCENE');assert.equal((await service.read(actor,organizationId,fieldSeasonId,'scenes')).items[0].currentFreshness.state,'STALE');now='2026-12-04T00:00:00Z';
      batch=[snapshotFixture({externalId:'missing-band'})];describeMode='MISSING_BAND';const r=await service.search(actor,search(),ctx());describeMode='GOOD';const absent=await processJob(r.scenes[0].id);assert.equal(absent.status,'UNCALCULATED');assert.equal(absent.code,'MISSING_BANDS');
    });
    await t.test('bounded worker retry persists attempts; missing/late provider cannot duplicate numeric results',async()=>{
      const job=await processJob(oldScene),before=await counts();assert.equal((await worker({failure:'TEMPORARY'})).processed,1);let state=(await service.read(actor,organizationId,fieldSeasonId,'jobs',job.id)).items[0];assert.equal(state.status,'RETRY');assert.equal(state.attempts,1);assert.equal((await counts()).results,before.results);
      now='2026-12-04T00:00:00.010Z';assert.equal((await worker()).processed,1);state=(await service.read(actor,organizationId,fieldSeasonId,'jobs',job.id)).items[0];assert.equal(state.status,'SUCCEEDED');assert.equal(state.attempts,2);assert.equal((await counts()).results,before.results+1);now='2026-12-04T00:00:00Z';
    });
    await t.test('worker timeout abort has bounded retry and a terminal explicit uncalculated result',async()=>{
      const valid=structuredClone(policy);policy.version='timeout-profile';policy.timeoutMs=10;
      const job=await processJob(oldScene);assert.equal((await worker({failure:'TIMEOUT'})).processed,1);now='2026-12-04T00:00:00.010Z';assert.equal((await worker({failure:'TIMEOUT'})).processed,1);
      const state=(await service.read(actor,organizationId,fieldSeasonId,'jobs',job.id)).items[0];assert.equal(state.status,'UNCALCULATED');assert.equal(state.code,'PROVIDER_TIMEOUT');assert.equal(state.attempts,2);policy=structuredClone(valid);now='2026-12-04T00:00:00Z';
    });
    await t.test('revoked queued request cannot starve another authorized actor; retry position is not authority',async()=>{
      const secondSubject=randomUUID(),otherActor={tenantId,subjectId:secondSubject};allowedSubjects.add(secondSubject);
      const denied=await processJob(oldScene),permitted=await service.createJob(otherActor,{...base(),sceneId:oldScene,baselineResultId:null},ctx());
      await pool.query('UPDATE remote_sensing.job_state SET next_attempt_at=$3 WHERE tenant_id=$1 AND job_id=$2',[tenantId,denied.id,'2026-12-03T23:59:59Z']);
      allowedSubjects.delete(subjectId);
      const work=await worker({cycles:3});assert.equal(work.processed,1);assert.equal(work.calls,1);
      const blocked=(await pool.query('SELECT status,attempts FROM remote_sensing.job_state WHERE tenant_id=$1 AND job_id=$2',[tenantId,denied.id])).rows[0];assert.equal(blocked.status,'QUEUED');assert.equal(blocked.attempts,0);
      assert.equal((await service.read(otherActor,organizationId,fieldSeasonId,'jobs',permitted.id)).items[0].status,'SUCCEEDED');
      allowedSubjects.add(subjectId);assert.equal((await worker()).processed,1);allowedSubjects.delete(secondSubject);
    });
    await t.test('reasoned immutable scene supersession invalidates old queued inputs and annotates retained historical results',async()=>{
      const queued=await processJob(oldScene);batch=[snapshotFixture({externalId:'old',sourceVersion:'v2',hash:'c'.repeat(64)})];const replacement=(await service.search(actor,search(),ctx())).scenes[0].id;
      await service.correct(actor,{...base(),oldId:oldScene,newId:replacement},ctx());await assert.rejects(processJob(oldScene),/SUPERSEDED/);
      assert.equal((await worker()).processed,1);const state=(await service.read(actor,organizationId,fieldSeasonId,'jobs',queued.id)).items[0];assert.equal(state.status,'UNCALCULATED');assert.equal(state.code,'SUPERSEDED_INPUT');
      const retained=(await service.read(actor,organizationId,fieldSeasonId,'series')).items.find(x=>x.id===oldResult.id);assert.equal(retained.data.mean,oldResult.data.mean);assert.equal(retained.superseded_by,replacement);
      await assert.rejects(service.correct(actor,{...base(),oldId:replacement,newId:oldScene},ctx()),/CORRECTION_CONFLICT/);
      await assert.rejects(processJob(currentScene,oldResult.id),/BASELINE_UNAVAILABLE/);
      for(const table of ['scene','profile','result','anomaly','correction','audit','outbox_event','job','command_idempotency'])await assert.rejects(pool.query(`UPDATE remote_sensing.${table} SET tenant_id=tenant_id`),/REMOTE_SENSING_IMMUTABLE/);
    });
    await t.test('fault-injected catalog and worker publication effects roll back atomically, then retry unchanged intent',async()=>{
      await pool.query("CREATE FUNCTION remote_sensing.fixture_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture failure'; END $$");
      batch=[snapshotFixture({externalId:'rollback-catalog'})];let before=await counts();await pool.query('CREATE TRIGGER fixture_fail BEFORE INSERT ON remote_sensing.outbox_event FOR EACH ROW EXECUTE FUNCTION remote_sensing.fixture_fail()');await assert.rejects(service.search(actor,search(),ctx()),/fixture failure/);assert.deepEqual(await counts(),before);await pool.query('DROP TRIGGER fixture_fail ON remote_sensing.outbox_event');
      const job=await processJob(currentScene);before=await counts();await pool.query('CREATE TRIGGER fixture_fail BEFORE INSERT ON remote_sensing.audit FOR EACH ROW EXECUTE FUNCTION remote_sensing.fixture_fail()');await worker({},true);assert.deepEqual(await counts(),before);await pool.query('DROP TRIGGER fixture_fail ON remote_sensing.audit');assert.equal((await worker()).processed,1);assert.equal((await service.read(actor,organizationId,fieldSeasonId,'jobs',job.id)).items[0].status,'SUCCEEDED');
    });
    await t.test('catalogued outbox/inbox failure, retry and replay; no foreign fact effects',async()=>{
      const events=(await pool.query('SELECT * FROM remote_sensing.outbox_event')).rows,catalog=await loadAndValidateContracts();for(const e of events)assert.ok(catalog.events.events.some(c=>c.name===e.event_name&&c.producer==='remote-sensing'));
      await pool.query('CREATE TABLE remote_sensing.fixture_delivery(id uuid PRIMARY KEY)');let failDelivery=true;
      const dispatcher=new OutboxDispatcherService(pool,[{name:'wp036-fixture',async handle(tx,e){if(e.source!=='remote-sensing')return;if(failDelivery)throw Error('fixture delivery failure');await tx.query('INSERT INTO remote_sensing.fixture_delivery VALUES($1)',[e.id]);}}],new InboxService(pool));
      await dispatcher.dispatchAvailable(1000);assert.equal((await pool.query('SELECT count(*)::int n FROM remote_sensing.fixture_delivery')).rows[0].n,0);failDelivery=false;
      for(let i=0;i<2;i++){await pool.query("UPDATE platform_events.outbox_delivery SET delivered_at=NULL,next_attempt_at=clock_timestamp() WHERE source='remote-sensing'");await dispatcher.dispatchAvailable(1000);assert.equal((await pool.query('SELECT count(*)::int n FROM remote_sensing.fixture_delivery')).rows[0].n,events.length);}
      assert.deepEqual(await foreign(),originalForeign);console.log(JSON.stringify({scenario:'WP49-036-DEMO27-RS',clock:now,ndvi:oldResult.data.mean,current:currentResult.data.mean,coverage:75,anomaly:'CANDIDATE',rasterRetention:false,immutableProvenance:true,atomicRollback:true,events:events.length}));
    });
  }finally{
    if(authorizationServer)await new Promise(resolve=>authorizationServer.close(resolve));if(pool)await pool.end();if(started)docker(['stop',container]);await rm(temporaryDirectory,{recursive:true,force:true});
    if(previousMode===undefined)delete process.env.AGRO_DEPLOYMENT_MODE;else process.env.AGRO_DEPLOYMENT_MODE=previousMode;
    for(const[key,value]of Object.entries(previousOrg)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
  }
});
