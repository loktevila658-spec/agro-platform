import assert from 'node:assert/strict';
import { chmod, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import {
  buildMigrationProgram,
  discoverMigrations,
  executeMigrationProgram,
} from '../migrate.mjs';

async function migrationDirectory(files) {
  const directory = await mkdtemp(join(tmpdir(), 'agro-migrations-'));
  await Promise.all(
    Object.entries(files).map(([name, sql]) =>
      writeFile(join(directory, name), sql, 'utf8'),
    ),
  );
  return directory;
}

test('migration discovery is ordered by explicit contiguous version', async () => {
  const directory = await migrationDirectory({
    '0002_second.sql': 'SELECT 2;\n',
    '0001_first.sql': 'SELECT 1;\n',
  });

  const migrations = await discoverMigrations(directory);

  assert.deepEqual(
    migrations.map(({ version, name }) => ({ version, name })),
    [
      { version: 1, name: 'first' },
      { version: 2, name: 'second' },
    ],
  );
  assert.match(migrations[0].checksum, /^[a-f0-9]{64}$/);
});

test('invalid filenames, duplicate versions, and version gaps fail early', async () => {
  const invalidName = await migrationDirectory({ 'baseline.sql': 'SELECT 1;\n' });
  await assert.rejects(discoverMigrations(invalidName), /invalid migration filename/);

  const duplicate = await migrationDirectory({
    '0001_first.sql': 'SELECT 1;\n',
    '0001_other.sql': 'SELECT 2;\n',
  });
  await assert.rejects(discoverMigrations(duplicate), /duplicate migration version 1/);

  const gap = await migrationDirectory({
    '0001_first.sql': 'SELECT 1;\n',
    '0003_third.sql': 'SELECT 3;\n',
  });
  await assert.rejects(discoverMigrations(gap), /expected version 2/);
});

test('migration program is deterministic and guards applied state', async () => {
  const directory = await migrationDirectory({
    '0001_first.sql': 'SELECT 1;\n',
  });
  const migrations = await discoverMigrations(directory);

  const first = buildMigrationProgram(migrations);
  const second = buildMigrationProgram(migrations);

  assert.equal(first, second);
  assert.match(first, /pg_advisory_lock/);
  assert.match(first, /checksum_matches/);
  assert.match(first, /ordering_valid/);
  assert.match(first, /schema_migrations/);
});

test('baseline, organization, identity, and audit framework migrations are ordered and declare owned schemas', async () => {
  const migrations = await discoverMigrations(
    new URL('../migrations', import.meta.url),
  );
  assert.deepEqual(migrations.map(({ version }) => version), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]);
  assert.match(migrations[0].sql, /CREATE EXTENSION IF NOT EXISTS postgis/i);
  assert.doesNotMatch(
    migrations[0].sql,
    /CREATE\s+TABLE\s+(?!IF\s+NOT\s+EXISTS\s+platform_meta\.schema_migrations)/i,
  );
  for (const table of ['tenant', 'organization', 'organization_unit', 'site', 'command_idempotency', 'audit_entry', 'outbox_event']) {
    assert.match(migrations[1].sql, new RegExp(`CREATE TABLE org\\.${table}\\b`, 'i'));
  }
  assert.match(migrations[1].sql, /CREATE TRIGGER/i);
  assert.match(migrations[1].sql, /WITH RECURSIVE/i);
  for (const table of ['user_account', 'registered_device', 'mfa_authenticator', 'mfa_challenge', 'auth_session', 'refresh_token', 'login_throttle', 'security_audit', 'outbox_event']) {
    assert.match(migrations[2].sql, new RegExp(`CREATE TABLE identity\\.${table}\\b`, 'i'));
  }
  assert.match(migrations[2].sql, /classification\s+text\s+NOT NULL\s+CHECK\s*\(classification\s*=\s*'SECURITY'\)/i);
  assert.match(migrations[3].sql, /CREATE SCHEMA platform_audit/i);
  assert.match(migrations[3].sql, /CREATE TABLE platform_audit\.evidence/i);
  assert.match(migrations[3].sql, /CREATE TABLE platform_audit\.correction_link/i);
  assert.match(migrations[3].sql, /BEFORE UPDATE OR DELETE ON platform_audit\.evidence/i);
  assert.match(migrations[3].sql, /BEFORE UPDATE OR DELETE ON platform_audit\.correction_link/i);
  assert.doesNotMatch(migrations[3].sql, /\b(?:ALTER|DROP|TRUNCATE)\s+(?:TABLE|SCHEMA)\s+(?:org\.audit_entry|identity\.security_audit)/i);
  assert.match(migrations[4].sql, /CREATE SCHEMA platform_events/i);
  assert.match(migrations[4].sql, /CREATE TABLE platform_events\.outbox_delivery/i);
  assert.match(migrations[4].sql, /PRIMARY KEY \(source, event_id\)/i);
  assert.match(migrations[4].sql, /CREATE TABLE platform_events\.inbox_event/i);
  assert.match(migrations[4].sql, /PRIMARY KEY \(consumer_name, event_id\)/i);
  assert.match(migrations[5].sql, /CREATE SCHEMA files/i);
  assert.match(migrations[5].sql, /CREATE TABLE files\.attachment/i);
  assert.match(migrations[5].sql, /CREATE TABLE files\.upload_part/i);
  assert.match(migrations[5].sql, /offset_bytes bigint NOT NULL/i);
  assert.match(migrations[5].sql, /part_status text NOT NULL DEFAULT 'STORED'/i);
  assert.match(migrations[5].sql, /CREATE TABLE files\.audit_entry/i);
  assert.match(migrations[5].sql, /BEFORE UPDATE OR DELETE OR TRUNCATE ON files\.audit_entry/i);
  assert.match(migrations[5].sql, /state <> 'AVAILABLE'.*scan_status = 'CLEAN'/is);
  assert.doesNotMatch(migrations[5].sql, /local_path|filesystem_path/i);
  for (const table of ['tenant_clock','device','command_receipt','change','ack','conflict_record','attachment_reference']) assert.match(migrations[6].sql,new RegExp(`CREATE TABLE sync\\.${table}\\b`,'i'));
  for (const table of ['profile','job','attempt','external_link','link_revision','audit_entry','outbox']) assert.match(migrations[7].sql,new RegExp(`CREATE TABLE integrations\\.${table}\\b`,'i'));
  for (const table of ['one_c_binding','one_c_mock_receipt','one_c_reconciliation','one_c_reconciliation_outbox']) {
    assert.match(migrations[8].sql,new RegExp(`CREATE TABLE integrations\\.${table}\\b`,'i'));
    assert.match(migrations[8].sql,new RegExp(`BEFORE UPDATE OR DELETE OR TRUNCATE ON integrations\\.${table}`,'i'));
  }
  for (const table of ['local_clock','local_outbox','journal','cloud_stream','cloud_history','cloud_read_model']) assert.match(migrations[9].sql,new RegExp(`CREATE TABLE replication\\.${table}\\b`,'i'));
  for (const table of ['geometry_head','geometry_version','geometry_decision','import_batch','feature_staging','audit','command_idempotency','outbox_event']) assert.match(migrations[11].sql,new RegExp(`CREATE TABLE gis\\.${table}\\b`,'i'));
  assert.match(migrations[11].sql,/USING gist\(geometry\)/i);
  assert.match(migrations[11].sql,/BEFORE UPDATE OR DELETE OR TRUNCATE ON gis\.geometry_version/i);
  for (const table of ['source_policy','unit_of_measure','material','revision','command_idempotency','outbox_event']) assert.match(migrations[10].sql,new RegExp(`CREATE TABLE master_data\\.${table}\\b`,'i'));
  assert.match(migrations[10].sql,/BEFORE UPDATE OR DELETE OR TRUNCATE ON master_data\.revision/i);
  assert.doesNotMatch(migrations[10].sql,/\b(?:INSERT INTO|UPDATE|DELETE FROM)\s+(?:org|identity|files|sync|integrations|platform_events)\./i);
  assert.match(migrations[9].sql,/immutable_cloud_history/);
  assert.match(migrations[9].sql,/immutable_local_content/);
  assert.doesNotMatch(migrations[9].sql,/\b(?:INSERT INTO|UPDATE|DELETE FROM)\s+(?:org|identity|files|sync|integrations)\./i);
  assert.doesNotMatch(migrations[8].sql,/\b(?:INSERT INTO|UPDATE|DELETE FROM)\s+(?:org|identity|files|sync|warehouse)\./i);
  assert.doesNotMatch(migrations[7].sql,/\b(?:INSERT INTO|UPDATE|DELETE FROM)\s+(?:org|identity|files|sync)\./i);
  assert.doesNotMatch(migrations[6].sql,/\b(?:INSERT INTO|UPDATE|DELETE FROM)\s+(?:org|identity|files)\./i);
});

test('database credentials are not exposed in psql process arguments', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'agro-psql-'));
  const fakePsql = join(directory, 'psql');
  await writeFile(
    fakePsql,
    `#!/usr/bin/env node\nprocess.stdout.write(JSON.stringify({ argv: process.argv.slice(2), password: process.env.PGPASSWORD }));\n`,
    'utf8',
  );
  await chmod(fakePsql, 0o700);
  const databaseUrl = 'postgresql://migration_user:secret@example.invalid/agro';

  const result = executeMigrationProgram({
    databaseUrl,
    program: 'SELECT 1;',
    psqlBin: fakePsql,
  });
  const invocation = JSON.parse(result.stdout);

  assert.equal(invocation.password, 'secret');
  assert.ok(!invocation.argv.some((argument) => argument.includes('secret')));
  assert.ok(
    invocation.argv.includes('postgresql://migration_user@example.invalid/agro'),
  );
});

test('Land metadata migration preserves geometry ownership and immutable history', async()=>{
 const migrations=await discoverMigrations(new URL('../migrations', import.meta.url));
 for(const table of ['land_plot','snapshot','cadastral_reference','audit','command_idempotency','outbox_event'])assert.match(migrations[12].sql,new RegExp(`CREATE TABLE land\\.${table}\\b`,'i'));
 assert.match(migrations[12].sql,/DEFERRABLE INITIALLY DEFERRED/);
 assert.doesNotMatch(migrations[12].sql,/(?:INSERT INTO|UPDATE|DELETE FROM) gis\./i);
});


test('Farm migration separates identities and preserves immutable allocation/lineage/history',async()=>{
 const migrations=await discoverMigrations(new URL('../migrations',import.meta.url));
 const sql=migrations[13].sql;
 for(const table of ['entity','field','agricultural_season','field_season','revision','field_site','allocation','lineage','audit','command_idempotency','outbox_event'])assert.match(sql,new RegExp(`CREATE TABLE farm\\.${table}\\b`,'i'));
 assert.match(sql,/UNIQUE\(tenant_id,field_id,business_year\)/);assert.match(sql,/WITH RECURSIVE/);
 assert.match(sql,/DEFERRABLE INITIALLY DEFERRED/);assert.match(sql,/BEFORE UPDATE OR DELETE OR TRUNCATE ON farm\.lineage/);
 assert.doesNotMatch(sql,/(?:INSERT INTO|UPDATE|DELETE FROM)\s+(?:land|gis|org)\./i);
});

test('task schema retains execution/audit history and tenant ownership',async()=>{const m=await discoverMigrations(new URL('../migrations',import.meta.url));assert.match(m[14].sql,/CREATE TABLE tasks.operation_fact/);assert.match(m[14].sql,/TASK_IMMUTABLE_HISTORY/);assert.match(m[14].sql,/UNIQUE\(tenant_id,task_id\)/);});

test('QR issuance schema is isolated and immutable',async()=>{const m=await discoverMigrations(new URL('../migrations',import.meta.url));for(const table of ['tag','command_idempotency','audit','outbox_event'])assert.match(m[16].sql,new RegExp('CREATE TABLE identity_tags\\.'+table));assert.doesNotMatch(m[16].sql,/(?:INSERT INTO|UPDATE|DELETE FROM) (?:master_data|farm|land)\./i);});

test('planning schema owns immutable revisions, operations, exact resources and receipts',async()=>{const m=await discoverMigrations(new URL('../migrations',import.meta.url));for(const name of ['entity','revision','planned_operation','resource_demand','audit','command_idempotency','outbox_event'])assert.match(m[17].sql,new RegExp('CREATE TABLE agronomy\\.'+name));assert.match(m[17].sql,/AGRONOMY_IMMUTABLE_HISTORY/);assert.match(m[17].sql,/DEFERRABLE INITIALLY DEFERRED/);assert.doesNotMatch(m[17].sql,/(?:INSERT INTO|UPDATE|DELETE FROM) (?:farm|master_data|tasks)\./i);});

test('actual fact schema preserves source uniqueness and immutable ownership',async()=>{const m=await discoverMigrations(new URL('../migrations',import.meta.url));assert.match(m[18].sql,/UNIQUE\(tenant_id,task_completion_id\)/);assert.match(m[18].sql,/immutable_actual_revision/);assert.doesNotMatch(m[18].sql,/(?:UPDATE|INSERT INTO|DELETE FROM) (?:tasks|farm|master_data)\./i);});

test('scouting migration preserves immutable revisions and typed optional evidence',async()=>{const migrations=await discoverMigrations(new URL('../migrations',import.meta.url));const s=migrations[19].sql;for(const table of ['observation','revision','audit','outbox_event'])assert.match(s,new RegExp('CREATE TABLE scouting\\.'+table));assert.match(s,/geography\(Point,4326\)/);assert.match(s,/UNIQUE\(tenant_id,task_id\)/);assert.match(s,/immutable_revision/);assert.match(s,/DEFERRABLE INITIALLY DEFERRED/);});

test('weather schema preserves source evidence, policies, exact inputs, corrections and atomic metadata',async()=>{const m=await discoverMigrations(new URL('../migrations',import.meta.url));const sql=m[20].sql;for(const table of ['policy','snapshot','ingestion','calculation','calculation_input','correction','audit','command_idempotency','outbox_event'])assert.match(sql,new RegExp('CREATE TABLE weather\\.'+table));assert.match(sql,/WEATHER_IMMUTABLE/);assert.match(sql,/UNIQUE\(tenant_id,field_season_id,profile_id,source_key\)/);assert.doesNotMatch(sql,/(?:INSERT INTO|UPDATE|DELETE FROM) (?:farm|gis|org|master_data)\./i);});


test('remote sensing schema isolates derived observation data and immutable lineage',async()=>{
 const m=await discoverMigrations(new URL('../migrations',import.meta.url));const sql=m[21].sql;
 for(const table of ['profile','scene','job','job_state','result','anomaly','correction','audit','command_idempotency','outbox_event'])assert.match(sql,new RegExp('CREATE TABLE remote_sensing\\.'+table));
 assert.match(sql,/REMOTE_SENSING_IMMUTABLE/);assert.match(sql,/UNIQUE\(tenant_id,job_id\)/);assert.match(sql,/geometry\(MultiPolygon,4326\)/);
 assert.doesNotMatch(sql,/(?:INSERT INTO|UPDATE|DELETE FROM) (?:farm|gis|org|weather)\./i);
});


test('approved Quality sampling migration keeps immutable canonical identity/custody and narrow context',async()=>{
 const migrations=await discoverMigrations(new URL('../migrations',import.meta.url));
 const sql=migrations.find(m=>m.version===23).sql;
 for(const table of ['sampling_profile','sample','sample_head','custody_event','command_receipt','audit','outbox_event'])assert.match(sql,new RegExp('CREATE TABLE quality\\.'+table+'\\b'));
 assert.match(sql,/SOIL.*PLANT/);assert.match(sql,/QUALITY_IMMUTABLE_PROVENANCE/);assert.match(sql,/QUALITY_IDENTITY_IMMUTABLE/);
 assert.match(sql,/UNIQUE\(tenant_id,sample_id,version\)/);assert.match(sql,/QualitySample/);
 assert.doesNotMatch(sql,/CREATE TABLE quality\.(?:lab_order|result|disposition|hold)\b/i);
});
