import { WeatherService } from '../dist/modules/agronomy/providers/weather.service.js';
import { WeatherRegistry } from '../dist/modules/agronomy/providers/weather.registry.js';
import { calculateGdd } from '../dist/modules/agronomy/providers/weather.gdd.js';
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
test('Weather/GDD real PostGIS owners, provider failures, immutable reproduction and atomic delivery',{timeout:900000},async(t)=>{
  const container = `agro-wp49-035-weather-${process.pid}`;
  const password = 'wp49_027_ephemeral_test_only';
  const temporaryDirectory = await mkdtemp(join(tmpdir(), 'agro-land-integration-'));
  const psqlWrapper = join(temporaryDirectory, 'psql');
  let pool;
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
    const actor={tenantId,subjectId};
    Object.assign(process.env,{ORG_BOOTSTRAP_TOKEN:randomUUID(),ORG_BOOTSTRAP_ACTOR_ID:subjectId,ORG_BOOTSTRAP_TENANT_IDS:tenantId,ORG_BOOTSTRAP_PERMISSIONS:'org.hierarchy.read'});
    await pool.query("INSERT INTO org.tenant(id,code,name,timezone,created_by) VALUES($1,'WEATHER-A','Fixture','UTC',$2)",[tenantId,subjectId]);
    await pool.query("INSERT INTO org.organization(id,tenant_id,code,name,organization_type,created_by) VALUES($1,$2,'WEATHER-ORG','Fixture','FARM',$3)",[organizationId,tenantId,subjectId]);
    await pool.query("INSERT INTO org.site(id,tenant_id,organization_id,code,name,site_type,timezone,created_by) VALUES($1,$2,$3,'WEATHER-SITE','Fixture','FIELD','Europe/Moscow',$4)",[siteId,tenantId,organizationId,subjectId]);
    let farmAllowed=true,gisAllowed=true,weatherAllowed=true,providerAllowed=true;
    const farmRegistry=new FarmRegistry(),gisRegistry=new GisRegistry(),landRegistry=new LandRegistry();
    farmRegistry.installPolicy(async a=>farmAllowed&&a.subjectId===subjectId);gisRegistry.installPolicy(async()=>gisAllowed);landRegistry.installPolicy(async()=>true);
    const gis=new GisService(pool,gisRegistry),land=new LandService(pool,landRegistry,gis),farm=new FarmService(pool,farmRegistry,land,gis),org=new OrgService(pool);
    const ctx=(id=randomUUID())=>({idempotencyKey:id,correlationId:'wp035-fixed-scenario',causationId:'wp035-fixture'});
    const at='2026-11-01T00:00:00.000Z';let now='2026-11-04T12:00:00.000Z';
    const shape={type:'Polygon',coordinates:[[[30,50],[30.01,50],[30.01,50.01],[30,50.01],[30,50]]]};
    const geometry=await gis.propose(actor,{expectedVersion:'0',geometry:shape,source:{type:'MANUAL',sourceCrs:'EPSG:4326',capturedAt:at},reason:'Fixture boundary'},ctx());
    await gis.decide(actor,{geometryId:geometry.geometryId,versionId:geometry.versionId,expectedVersion:'1',decision:'APPROVED',effectiveAt:at,reason:'Fixture approval'},ctx());
    const field=await farm.createField(actor,{organizationId,code:'WX-F1',data:{name:'Fixture field',nominalAreaHa:'10',status:'ACTIVE',siteId,geometryVersionId:geometry.versionId,allocations:[]},effectiveAt:at,reason:'Fixture field'},ctx());
    const season=await farm.createSeason(actor,{organizationId,data:{name:'Fixture season',year:2027,startDate:'2026-09-01',endDate:'2027-08-31',status:'ACTIVE'},effectiveAt:at,reason:'Explicit season'},ctx());
    const fs=await farm.createFieldSeason(actor,{fieldId:field.entityId,seasonId:season.entityId,data:{plannedAreaHa:'10',status:'ACTIVE'},effectiveAt:at,reason:'Fixture FieldSeason'},ctx());
    const fieldSeasonId=fs.entityId;
    const initialPolicy={id:'fixture-policy',version:'1',approvalRef:'fixture-only-reviewed-policy',fieldSeasonId,crop:{id:randomUUID(),revisionId:randomUUID()},formula:'daily-minmax-positive-excess/1',base:10,caps:null,temperatureUnit:'degC',resultUnit:'degC.d',tmin:'tmin_daily',tmax:'tmax_daily',profileId:'fixture-profile',provider:'fixture-only',apiVersion:'1',model:'fixture-model',resolution:'daily',dailyTimezone:'Europe/Moscow',conversions:[{unit:'degC',scale:1,offset:0,approvalRef:'fixture-identity'},{unit:'fixture-K',scale:1,offset:-273.15,approvalRef:'fixture-approved-conversion'}],maxAgeMs:10*86400000,timeoutMs:50};
    let configuration=structuredClone(initialPolicy);
    const makeRegistry=()=>{const r=new WeatherRegistry();r.install({authorize:async(a,_action,o)=>weatherAllowed&&a.subjectId===subjectId&&o===organizationId,configuration:async()=>configuration,orgContext:async()=>({token:process.env.ORG_BOOTSTRAP_TOKEN}),now:()=>now});return r;};
    const integrationRegistry=new IntegrationsRegistry();integrationRegistry.installPolicy(async(a,action)=>providerAllowed&&a.tenantId===tenantId&&action==='READ');
    const providers=new ProvidersService(integrationRegistry);let behavior='good',calls=0,revision='v1',sourceHash='a'.repeat(64),runAt='2026-11-04T00:00:00.000Z',unit='degC',min=8,max=20,seenSignal;
    providers.register(tenantId,'fixture-profile',{kind:'weather',provider:'fixture-only',apiVersion:'1',contractVersion:'external-provider/1',access:'FILE_IMPORT',licenseRef:'test-only-not-production'},{read:async(q,c)=>{
      calls++;seenSignal=c.signal;
      if(behavior==='empty')return [];
      if(behavior==='timeout'){await new Promise(resolve=>setTimeout(resolve,80));return [];}
      if(behavior==='auth')throw new ProviderError('AUTH');if(behavior==='rate')throw new ProviderError('RATE_LIMIT',1000);if(behavior==='unknown')throw Error('private raw body fixture');
      if(behavior==='revoke-weather')weatherAllowed=false;if(behavior==='revoke-provider')providerAllowed=false;
      const day=q.mode==='FORECAST'?'2026-11-05':'2026-11-01';
      const variables=[{name:'tmin_daily',unit,at:day+'T00:00:00.000Z',value:min},{name:'tmax_daily',unit,at:day+'T00:00:00.000Z',value:max}];
      return [{contractVersion:'external-provider/1',kind:'weather',provider:'fixture-only',apiVersion:'1',externalId:'fixture-daily-extrema',sourceVersion:revision,sourceHash,capturedAt:runAt,processedAt:null,retrievedAt:now,data:{mode:q.mode,model:'fixture-model',runAt,spatialMethod:'fixture-centroid',resolution:'daily',point:[...q.point],variables}}];
    }});
    const registry=makeRegistry(),service=new WeatherService(pool,registry,providers,farm,gis,org);
    const ingest=(extra={})=>({organizationId,fieldSeasonId,reason:'Fixture reviewed ingestion',profileId:'fixture-profile',mode:'HISTORY',from:'2026-11-01T00:00:00.000Z',to:'2026-11-03T00:00:00.000Z',...extra});
    const calc=(ids,extra={})=>({organizationId,fieldSeasonId,reason:'Fixture approved calculation',snapshotIds:ids,from:'2026-11-01',to:'2026-11-01',...extra});
    const counts=async()=>(await pool.query(`SELECT (SELECT count(*) FROM weather.snapshot) AS snapshots,(SELECT count(*) FROM weather.ingestion) AS ingestions,(SELECT count(*) FROM weather.calculation) AS calculations,(SELECT count(*) FROM weather.correction) AS corrections,(SELECT count(*) FROM weather.audit) AS audit,(SELECT count(*) FROM weather.outbox_event) AS outbox,(SELECT count(*) FROM weather.command_idempotency) AS receipts`)).rows[0];
    let original,gdd,replacement;
    await t.test('real owner binding, Site calendar priority, concurrency/replay and durable duplicate provenance',async()=>{
      const c=ctx('first-ingestion'),r=await Promise.all([service.ingest(actor,ingest(),c),service.ingest(actor,ingest(),c)]);assert.deepEqual(r[0],r[1]);assert.equal(calls,1);original=r[0];assert.equal(original.status,'AVAILABLE');assert.equal(original.context.calendar.source,'org.site');assert.equal(original.context.calendar.timezone,'Europe/Moscow');assert.equal(original.context.location.geometryVersionId,geometry.versionId);assert.equal(original.context.fieldSeason.fieldRevisionId,field.revisionId);assert.equal(original.context.startDate,'2026-09-01');
      const again=await service.ingest(actor,ingest(),ctx());assert.equal(again.records[0].snapshotId,original.records[0].snapshotId);assert.equal((await counts()).snapshots,'1');
      const stored=await service.read(actor,organizationId,fieldSeasonId,'snapshot',original.records[0].snapshotId);assert.equal(stored.snapshot.sourceHash,'a'.repeat(64));assert.equal(stored.snapshot.retrievedAt,now);
      const previousNow=now;now='2026-12-01T12:00:00.000Z';assert.equal((await service.read(actor,organizationId,fieldSeasonId,'snapshot',stored.id)).currentFreshness.state,'STALE');now=previousNow;
      await assert.rejects(service.ingest(actor,ingest({reason:'changed'}),c),/IDEMPOTENCY/);
      sourceHash='b'.repeat(64);const before=await counts();await assert.rejects(service.ingest(actor,ingest(),ctx()),/DUPLICATE_CONFLICT/);assert.deepEqual(await counts(),before);sourceHash='a'.repeat(64);
    });
    await t.test('DOC34 golden calculation and restart reproducibility; exact input FK and immutable history',async()=>{
      gdd=await service.calculate(actor,calc([original.records[0].snapshotId]),ctx('first-calculation'));assert.equal(gdd.total,4);assert.equal(gdd.days[0].min,8);assert.equal(gdd.days[0].max,20);assert.equal(gdd.policy.base,10);assert.equal(gdd.timezone,'Europe/Moscow');
      const restarted=new WeatherService(pool,makeRegistry(),providers,farm,gis,org),read=await restarted.read(actor,organizationId,fieldSeasonId,'calculation',gdd.id);const replay=calculateGdd(read.result.inputs,read.result.policy,read.result.from,read.result.to,read.result.evaluatedAt);assert.equal(replay.total,4);assert.deepEqual(replay.days,read.result.days);
      for(const table of ['snapshot','calculation','calculation_input','ingestion','audit','outbox_event','policy'])await assert.rejects(pool.query(`UPDATE weather.${table} SET tenant_id=tenant_id`),/WEATHER_IMMUTABLE/);
      await assert.rejects(service.calculate(actor,calc([original.records[0].snapshotId],{to:'2026-11-02'}),ctx()),/MISSING_DAY/);
      await assert.rejects(service.calculate(actor,calc([original.records[0].snapshotId],{from:'2026-08-31'}),ctx()),/INPUT/);
      assert.equal((await pool.query('SELECT count(*)::int AS n FROM weather.calculation_input WHERE calculation_id=$1',[gdd.id])).rows[0].n,1);
    });
    await t.test('forecast separation, stale and late opaque versions, missing/error/timeout and revocation',async()=>{
      const forecast=await service.ingest(actor,ingest({mode:'FORECAST',from:'2026-11-05T00:00:00.000Z',to:'2026-11-06T00:00:00.000Z'}),ctx());assert.equal(forecast.status,'AVAILABLE');await assert.rejects(service.calculate(actor,calc([forecast.records[0].snapshotId],{from:'2026-11-05',to:'2026-11-05'}),ctx()),/DAILY_BINDING/);
      revision='opaque-old-z';runAt='2026-09-01T00:00:00.000Z';const stale=await service.ingest(actor,ingest(),ctx());assert.equal(stale.records[0].freshness.state,'STALE');await assert.rejects(service.calculate(actor,calc([stale.records[0].snapshotId]),ctx()),/STALE/);runAt='2026-11-04T00:00:00.000Z';revision='v1';
      for(const [b,status,code] of [['empty','MISSING'],['auth','ERROR','AUTH'],['rate','ERROR','RATE_LIMIT'],['unknown','ERROR','TEMPORARY'],['timeout','ERROR','TIMEOUT']]){behavior=b;const r=await service.ingest(actor,ingest(),ctx());assert.equal(r.status,status);assert.equal(r.records.length,0);if(code)assert.equal(r.error.code,code);if(b==='rate')assert.equal(r.error.retryAfterMs,1000);if(b==='timeout')assert.equal(seenSignal.aborted,true);assert.ok(!JSON.stringify(r).includes('private raw body'));}
      behavior='revoke-weather';const before=await counts();await assert.rejects(service.ingest(actor,ingest(),ctx()),/FORBIDDEN/);weatherAllowed=true;assert.deepEqual(await counts(),before);
      behavior='revoke-provider';await assert.rejects(service.ingest(actor,ingest(),ctx()),/denied|FORBIDDEN|Permission/i);providerAllowed=true;behavior='good';
      const unavailable=new WeatherService(pool,registry,new ProvidersService(integrationRegistry),farm,gis,org);assert.equal((await unavailable.ingest(actor,ingest(),ctx())).error.code,'UNAVAILABLE');
    });
    await t.test('explicit correction retains prior GDD; changed approved policy creates distinct result with conversion',async()=>{
      revision='v2';sourceHash='c'.repeat(64);min=283.15;max=303.15;unit='fixture-K';replacement=await service.ingest(actor,ingest(),ctx());
      const correction=await service.supersede(actor,{organizationId,fieldSeasonId,oldId:original.records[0].snapshotId,newId:replacement.records[0].snapshotId,reason:'Explicit fixture source correction'},ctx('correction'));assert.equal(correction.oldId,original.records[0].snapshotId);
      const stored=await service.read(actor,organizationId,fieldSeasonId,'calculation',gdd.id);assert.equal(stored.result.total,4);assert.equal(calculateGdd(stored.result.inputs,stored.result.policy,stored.result.from,stored.result.to,stored.result.evaluatedAt).total,4);
      await assert.rejects(service.calculate(actor,calc([original.records[0].snapshotId]),ctx()),/SUPERSEDED/);
      const corrected=await service.calculate(actor,calc([replacement.records[0].snapshotId]),ctx());assert.equal(corrected.total,10);assert.equal(corrected.policy.conversions[1].offset,-273.15);
      await assert.rejects(service.supersede(actor,{organizationId,fieldSeasonId,oldId:replacement.records[0].snapshotId,newId:original.records[0].snapshotId,reason:'Cycle fixture'},ctx()),/CORRECTION/);
      configuration={...initialPolicy,base:0,version:'2'};const next=await service.calculate(actor,calc([replacement.records[0].snapshotId]),ctx());assert.equal(next.total,20);assert.notEqual(next.id,gdd.id);assert.equal(next.policy.version,'2');
      configuration={...configuration,base:5};const freshRegistry=new WeatherService(pool,makeRegistry(),providers,farm,gis,org);await assert.rejects(freshRegistry.calculate(actor,calc([replacement.records[0].snapshotId]),ctx()),/POLICY_VERSION_CONFLICT/);configuration={...initialPolicy,version:'2',base:0};
    });
    await t.test('default deny, tenant/organization/owner permissions, missing policy/calendar/geometry and cloud fail closed',async()=>{
      const deny=new WeatherService(pool,new WeatherRegistry(),providers,farm,gis,org);await assert.rejects(deny.ingest(actor,ingest(),ctx()),/FORBIDDEN/);
      await assert.rejects(service.read({...actor,tenantId:otherTenant},organizationId,fieldSeasonId,'calculation',gdd.id),/CONTEXT|UNAVAILABLE/);
      await assert.rejects(service.ingest(actor,ingest({organizationId:randomUUID()}),ctx()),/FORBIDDEN/);
      weatherAllowed=false;await assert.rejects(service.ingest(actor,ingest(),ctx('first-ingestion')),/FORBIDDEN/);weatherAllowed=true;
      farmAllowed=false;await assert.rejects(service.ingest(actor,ingest(),ctx()),/FORBIDDEN/);farmAllowed=true;gisAllowed=false;await assert.rejects(service.ingest(actor,ingest(),ctx()),/FORBIDDEN/);gisAllowed=true;
      const saved=configuration;configuration=undefined;await assert.rejects(service.ingest(actor,ingest(),ctx()),/WEATHER_INVALID/);configuration=saved;
      const token=process.env.ORG_BOOTSTRAP_TOKEN;delete process.env.ORG_BOOTSTRAP_TOKEN;await assert.rejects(service.ingest(actor,ingest(),ctx()),/authenticated/);process.env.ORG_BOOTSTRAP_TOKEN=token;
      process.env.AGRO_DEPLOYMENT_MODE='CLOUD';await assert.rejects(service.ingest(actor,ingest(),ctx()),/LOCAL_PRIMARY/);process.env.AGRO_DEPLOYMENT_MODE='LOCAL_PRIMARY';
      const noGeometry=await farm.createField(actor,{organizationId,code:'WX-NO-GEO',data:{name:'Manual-only field',nominalAreaHa:'10',status:'ACTIVE',allocations:[]},effectiveAt:at,reason:'Manual fixture'},ctx());
      const missing=await farm.createFieldSeason(actor,{fieldId:noGeometry.entityId,seasonId:season.entityId,data:{plannedAreaHa:'10',status:'ACTIVE'},effectiveAt:at,reason:'Manual fixture'},ctx());
      await assert.rejects(service.ingest(actor,ingest({fieldSeasonId:missing.entityId}),ctx()),/WEATHER_INVALID/);assert.equal((await farm.read(actor,missing.entityId)).kind,'FIELD_SEASON');
      const tx=await pool.connect();try{await tx.query('BEGIN');const cal=await org.calendarReferenceInTransaction(tx,tenantId,organizationId,undefined,{token});assert.equal(cal.source,'org.tenant');assert.equal(cal.timezone,'UTC');await tx.query('ROLLBACK');}finally{tx.release();}
    });
    await t.test('snapshot/audit/outbox failures roll back full evidence, result and receipt effects',async()=>{
      await pool.query("CREATE FUNCTION weather.fixture_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture failure'; END $$");
      for(const table of ['snapshot','ingestion','audit','outbox_event']){revision='rollback-'+table;sourceHash='d'.repeat(64);const before=await counts();await pool.query(`CREATE TRIGGER fixture_failure BEFORE INSERT ON weather.${table} FOR EACH ROW EXECUTE FUNCTION weather.fixture_fail()`);await assert.rejects(service.ingest(actor,ingest(),ctx('rollback-'+table)),/fixture failure/);assert.deepEqual(await counts(),before);await pool.query(`DROP TRIGGER fixture_failure ON weather.${table}`);await service.ingest(actor,ingest(),ctx('rollback-'+table));}
      for(const table of ['calculation','calculation_input']){const before=await counts();await pool.query(`CREATE TRIGGER fixture_failure BEFORE INSERT ON weather.${table} FOR EACH ROW EXECUTE FUNCTION weather.fixture_fail()`);await assert.rejects(service.calculate(actor,calc([replacement.records[0].snapshotId]),ctx()),/fixture failure/);assert.deepEqual(await counts(),before);await pool.query(`DROP TRIGGER fixture_failure ON weather.${table}`);}
    });
    await t.test('catalogued actual outbox/inbox retry and replay delivers each immutable mutation once',async()=>{
      const events=(await pool.query('SELECT * FROM weather.outbox_event')).rows;assert.equal(events.length,Number((await counts()).audit));
      const catalog=await loadAndValidateContracts();for(const e of events){assert.ok(catalog.events.events.some(c=>c.name===e.event_name&&c.producer==='weather'));assert.deepEqual(Object.keys(e.payload).sort(),['eventId','entityId','revisionId','revision','tenantId','actorId','correlationId','causationId','occurredAt'].sort());}
      await pool.query('CREATE TABLE weather.fixture_delivery(id uuid PRIMARY KEY)');let fail=true;
      const inbox=new InboxService(pool),dispatcher=new OutboxDispatcherService(pool,[{name:'wp035-fixture',async handle(tx,event){if(event.source!=='weather')return;if(fail)throw Error('fixture delivery failure');await tx.query('INSERT INTO weather.fixture_delivery(id) VALUES($1)',[event.id]);}}],inbox);
      await dispatcher.dispatchAvailable(1000);assert.equal((await pool.query('SELECT count(*)::int AS n FROM weather.fixture_delivery')).rows[0].n,0);fail=false;
      await pool.query("UPDATE platform_events.outbox_delivery SET next_attempt_at=clock_timestamp() WHERE source='weather'");await dispatcher.dispatchAvailable(1000);assert.equal((await pool.query('SELECT count(*)::int AS n FROM weather.fixture_delivery')).rows[0].n,events.length);
      await pool.query("UPDATE platform_events.outbox_delivery SET delivered_at=NULL,next_attempt_at=clock_timestamp() WHERE source='weather'");await dispatcher.dispatchAvailable(1000);assert.equal((await pool.query('SELECT count(*)::int AS n FROM weather.fixture_delivery')).rows[0].n,events.length);
      console.log(JSON.stringify({scenario:'WP49-035-weather-gdd',clock:now,formula:'daily-minmax-positive-excess/1',originalGdd:4,correctedGdd:10,changedPolicyGdd:20,immutableInputs:true,atomicRollback:true,events:events.length}));
    });
  }finally{
    if(pool)await pool.end();if(started)docker(['stop',container]);await rm(temporaryDirectory,{recursive:true,force:true});
    if(previousMode===undefined)delete process.env.AGRO_DEPLOYMENT_MODE;else process.env.AGRO_DEPLOYMENT_MODE=previousMode;
    for(const [key,value] of Object.entries(previousOrg)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
  }
});
