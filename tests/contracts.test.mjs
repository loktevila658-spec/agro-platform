import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  parseYamlDocument,
  validateOpenApi,
} from '../packages/contracts/scripts/lib/contracts.mjs';

test('OpenAPI contains the exact bootstrap and WP49-011 operation set', () => {
  const source = readFileSync('openapi/openapi.yaml', 'utf8');
  const { document, operations } = validateOpenApi(source);

  assert.equal(document.openapi, '3.1.0');
  assert.equal(document['x-status'], 'BOOTSTRAP');
  assert.deepEqual(Object.keys(document.paths).sort(), [
    '/health/live',
    '/health/ready',
    '/metrics',
    '/org/organization-units',
    '/org/organizations',
    '/org/sites',
    '/org/tenants',
    '/org/tenants/{tenantId}/hierarchy',
    '/system/schema-version',
    "/v1/agronomy/operations",
    "/v1/agronomy/operations/capture-contexts",
    "/v1/agronomy/operations/{id}",
    "/v1/agronomy/operations/{id}/commands/{action}",
    "/v1/agronomy/operations/{id}/history",
    '/v1/agronomy/plans',
    '/v1/agronomy/plans/{id}',
    '/v1/agronomy/plans/{id}/commands/{action}',
    '/v1/agronomy/plans/{id}/history',
    '/v1/agronomy/plans/{id}/resources/{revisionId}',
    '/v1/agronomy/plans/{id}/task-draft',
    '/v1/attachments/init',
    '/v1/attachments/{localId}/complete',
    '/v1/attachments/{localId}/parts/{number}',
    '/v1/auth/login',
    '/v1/auth/logout',
    '/v1/auth/mfa/verify',
    '/v1/auth/refresh',
    '/v1/me/sessions',
    '/v1/me/sessions/{id}/commands/revoke',
    '/v1/offline-gis/fields',
    '/v1/offline-gis/packages/{packageId}',
    '/v1/offline-gis/packages/{packageId}/commands/{action}',
    '/v1/offline-gis/sources',
    '/v1/qr-codes',
    '/v1/qr/resolve',
    '/v1/quality/samples',
    '/v1/quality/samples/capture-contexts',
    '/v1/quality/samples/{id}',
    '/v1/quality/samples/{id}/commands/receivesample',
    '/v1/quality/samples/{id}/commands/recordcustodyevent',
    '/v1/quality/samples/{id}/history',
    '/v1/remote-sensing/anomalies',
    '/v1/remote-sensing/jobs',
    '/v1/remote-sensing/jobs/{id}',
    '/v1/remote-sensing/scenes',
    '/v1/remote-sensing/scenes/corrections',
    '/v1/remote-sensing/scenes/search',
    '/v1/remote-sensing/series',
    '/v1/scouting/observations',
    '/v1/scouting/observations/capture-contexts',
    '/v1/scouting/observations/{id}',
    '/v1/scouting/observations/{id}/commands/correct',
    '/v1/scouting/observations/{id}/commands/creatework',
    '/v1/scouting/observations/{id}/history',
    '/v1/sync/ack',
    '/v1/sync/bootstrap',
    '/v1/sync/devices/register',
    '/v1/sync/health',
    '/v1/sync/pull',
    '/v1/sync/push',
    '/v1/tasks',
    '/v1/tasks/{taskId}',
    '/v1/tasks/{taskId}/commands/{action}',
  ]);
  assert.deepEqual(operations.map(({ method, operationId, path }) => ({ method, operationId, path })), [
    { method: 'GET', operationId: 'getLiveness', path: '/health/live' },
    { method: 'GET', operationId: 'getReadiness', path: '/health/ready' },
    { method: 'GET', operationId: 'getMetrics', path: '/metrics' },
    { method: 'POST', operationId: 'createOrgOrganizationUnit', path: '/org/organization-units' },
    { method: 'POST', operationId: 'createOrgOrganization', path: '/org/organizations' },
    { method: 'POST', operationId: 'createOrgSite', path: '/org/sites' },
    { method: 'POST', operationId: 'createOrgTenant', path: '/org/tenants' },
    { method: 'GET', operationId: 'getOrgHierarchy', path: '/org/tenants/{tenantId}/hierarchy' },
    { method: 'GET', operationId: 'getSchemaVersion', path: '/system/schema-version' },
    {"method":"GET","operationId":"actualOperationList","path":"/v1/agronomy/operations"},
    {"method":"POST","operationId":"actualOperationCapture","path":"/v1/agronomy/operations"},
    {"method":"GET","operationId":"actualOperationContexts","path":"/v1/agronomy/operations/capture-contexts"},
    {"method":"GET","operationId":"actualOperationRead","path":"/v1/agronomy/operations/{id}"},
    {"method":"POST","operationId":"actualOperationCommand","path":"/v1/agronomy/operations/{id}/commands/{action}"},
    {"method":"GET","operationId":"actualOperationHistory","path":"/v1/agronomy/operations/{id}/history"},
    {"method":"GET","operationId":"agronomyList","path":"/v1/agronomy/plans"},
    {"method":"POST","operationId":"agronomyCreate","path":"/v1/agronomy/plans"},
    {"method":"GET","operationId":"agronomyRead","path":"/v1/agronomy/plans/{id}"},
    {"method":"POST","operationId":"agronomyCommand","path":"/v1/agronomy/plans/{id}/commands/{action}"},
    {"method":"GET","operationId":"agronomyHistory","path":"/v1/agronomy/plans/{id}/history"},
    {"method":"GET","operationId":"agronomyResources","path":"/v1/agronomy/plans/{id}/resources/{revisionId}"},
    {"method":"POST","operationId":"agronomyTaskDraft","path":"/v1/agronomy/plans/{id}/task-draft"},
    { method: 'POST', operationId: 'initSyncAttachment', path: '/v1/attachments/init' },
    { method: 'POST', operationId: 'completeSyncAttachment', path: '/v1/attachments/{localId}/complete' },
    { method: 'PUT', operationId: 'putSyncAttachmentPart', path: '/v1/attachments/{localId}/parts/{number}' },
    { method: 'POST', operationId: 'login', path: '/v1/auth/login' },
    { method: 'POST', operationId: 'logout', path: '/v1/auth/logout' },
    { method: 'POST', operationId: 'verifyMfa', path: '/v1/auth/mfa/verify' },
    { method: 'POST', operationId: 'refreshSession', path: '/v1/auth/refresh' },
    { method: 'GET', operationId: 'listMySessions', path: '/v1/me/sessions' },
    { method: 'POST', operationId: 'revokeMySession', path: '/v1/me/sessions/{id}/commands/revoke' },
    {"method": "GET", "operationId": "offlineGisFields", "path": "/v1/offline-gis/fields"},
    {"method": "GET", "operationId": "offlineGisRead", "path": "/v1/offline-gis/packages/{packageId}"},
    {"method": "POST", "operationId": "offlineGisCommand", "path": "/v1/offline-gis/packages/{packageId}/commands/{action}"},
    {"method": "GET", "operationId": "offlineGisSources", "path": "/v1/offline-gis/sources"},
    {method:'POST',operationId:'qrCodeCreate',path:'/v1/qr-codes'},
    {method:'POST',operationId:'qrResolve',path:'/v1/qr/resolve'},
    {"method":"POST","operationId":"qualitySampleCreate","path":"/v1/quality/samples"},
    {"method":"GET","operationId":"qualitySamplingContexts","path":"/v1/quality/samples/capture-contexts"},
    {"method":"GET","operationId":"qualitySampleRead","path":"/v1/quality/samples/{id}"},
    {"method":"POST","operationId":"qualitySampleReceive","path":"/v1/quality/samples/{id}/commands/receivesample"},
    {"method":"POST","operationId":"qualitySampleRecordCustodyEvent","path":"/v1/quality/samples/{id}/commands/recordcustodyevent"},
    {"method":"GET","operationId":"qualitySampleHistory","path":"/v1/quality/samples/{id}/history"},
    {"method":"GET","operationId":"remoteAnomalyList","path":"/v1/remote-sensing/anomalies"},
    {"method":"POST","operationId":"remoteProcessingJobCreate","path":"/v1/remote-sensing/jobs"},
    {"method":"GET","operationId":"remoteProcessingJobRead","path":"/v1/remote-sensing/jobs/{id}"},
    {"method":"GET","operationId":"remoteSceneList","path":"/v1/remote-sensing/scenes"},
    {"method":"POST","operationId":"remoteSceneCorrect","path":"/v1/remote-sensing/scenes/corrections"},
    {"method":"POST","operationId":"remoteSceneSearch","path":"/v1/remote-sensing/scenes/search"},
    {"method":"GET","operationId":"remoteSeriesGet","path":"/v1/remote-sensing/series"},
    {"method":"GET","operationId":"scoutingList","path":"/v1/scouting/observations"},
    {"method":"POST","operationId":"scoutingCapture","path":"/v1/scouting/observations"},
    {"method":"GET","operationId":"scoutingContexts","path":"/v1/scouting/observations/capture-contexts"},
    {"method":"GET","operationId":"scoutingRead","path":"/v1/scouting/observations/{id}"},
    {"method":"POST","operationId":"scoutingCorrect","path":"/v1/scouting/observations/{id}/commands/correct"},
    {"method":"POST","operationId":"scoutingCreatework","path":"/v1/scouting/observations/{id}/commands/creatework"},
    {"method":"GET","operationId":"scoutingHistory","path":"/v1/scouting/observations/{id}/history"},
    { method: 'POST', operationId: 'ackSync', path: '/v1/sync/ack' },
    { method: 'POST', operationId: 'bootstrapSync', path: '/v1/sync/bootstrap' },
    { method: 'POST', operationId: 'registerSyncDevice', path: '/v1/sync/devices/register' },
    { method: 'GET', operationId: 'syncHealth', path: '/v1/sync/health' },
    { method: 'POST', operationId: 'pullSync', path: '/v1/sync/pull' },
    { method: 'POST', operationId: 'pushSync', path: '/v1/sync/push' },
    {"method":"GET","operationId":"taskList","path":"/v1/tasks"},
    {"method":"POST","operationId":"taskCreate","path":"/v1/tasks"},
    {"method":"GET","operationId":"taskRead","path":"/v1/tasks/{taskId}"},
    {"method":"POST","operationId":"taskCommand","path":"/v1/tasks/{taskId}/commands/{action}"},
  ]);

  const compatibilityOperations = [
    ['GET', '/system/schema-version', 'getSchemaVersion'],
    ['GET', '/health/live', 'getLiveness'],
    ['GET', '/health/ready', 'getReadiness'],
    ['GET', '/metrics', 'getMetrics'],
  ];
  for (const [method, path, operationId] of compatibilityOperations) {
    const operation = document.paths[path][method.toLowerCase()];
    assert.deepEqual(operation.parameters, [{ $ref: '#/components/parameters/CorrelationId' }]);
    assert.deepEqual(operations.find((item) => item.operationId === operationId).inputs.header, [
      { name: 'X-Correlation-Id', required: false, type: 'string' },
    ]);
  }

  assert.deepEqual(operations.filter(({ path }) => path.startsWith('/v1/auth/') || path.startsWith('/v1/me/')).map(({ operationId }) => operationId), [
    'login', 'logout', 'verifyMfa', 'refreshSession', 'listMySessions', 'revokeMySession',
  ]);
  assert.deepEqual(operations.filter(({ path }) => path.startsWith('/org/')).map(({ operationId }) => operationId), [
    'createOrgOrganizationUnit', 'createOrgOrganization', 'createOrgSite', 'createOrgTenant', 'getOrgHierarchy',
  ]);

  for (const [path, method, ref] of [
    ['/org/tenants', 'post', 'BootstrapAuthorization'], ['/org/organizations', 'post', 'BootstrapAuthorization'],
    ['/org/organization-units', 'post', 'BootstrapAuthorization'], ['/org/sites', 'post', 'BootstrapAuthorization'],
    ['/org/tenants/{tenantId}/hierarchy', 'get', 'BootstrapAuthorization'], ['/v1/auth/logout', 'post', 'IdentityAuthorization'],
    ['/v1/me/sessions', 'get', 'IdentityAuthorization'], ['/v1/me/sessions/{id}/commands/revoke', 'post', 'IdentityAuthorization'],
  ]) {
    const operation = document.paths[path][method];
    assert.ok(operation.parameters.some(({ $ref }) => $ref === `#/components/parameters/${ref}`), `${method} ${path} uses ${ref}`);
    const other = ref === 'BootstrapAuthorization' ? 'IdentityAuthorization' : 'BootstrapAuthorization';
    assert.ok(!operation.parameters.some(({ $ref }) => $ref === `#/components/parameters/${other}`), `${method} ${path} excludes ${other}`);
  }
  assert.equal(document.components.parameters.BootstrapAuthorization.name, 'Authorization');
  assert.equal(document.components.parameters.IdentityAuthorization.name, 'Authorization');
  assert.match(document.components.parameters.IdentityAuthorization.description, /Bearer access JWT issued by the local identity module/);
  assert.deepEqual(document['x-sources'], ['DOC28', 'DOC19', 'DOC49', 'DOC50']);
  assert.deepEqual(parseYamlDocument(readFileSync('events/catalog/index.yaml', 'utf8')).sources, ['DOC02', 'DOC10', 'DOC19', 'DOC49', 'DOC50']);
  for (const operationId of ['logout', 'revokeMySession']) assert.equal(operations.find((operation) => operation.operationId === operationId).inputs.body, undefined);
  for (const [path, method] of [['/v1/auth/logout', 'post'], ['/v1/me/sessions', 'get'], ['/v1/me/sessions/{id}/commands/revoke', 'post']]) {
    assert.ok(document.paths[path][method].responses['503'], `${method} ${path} documents storage unavailability`);
  }
});

test('organization create response schemas expose commandId as a UUID', () => {
  const source = readFileSync('openapi/openapi.yaml', 'utf8');
  const { document } = validateOpenApi(source);
  for (const schemaName of ['TenantResponse', 'OrganizationResponse', 'OrganizationUnitResponse', 'SiteResponse']) {
    const schema = document.components.schemas[schemaName];
    assert.ok(!schema.required.includes('commandId'), `${schemaName} keeps historical replay responses compatible`);
    assert.equal(schema.properties.commandId.type, 'string');
    assert.equal(schema.properties.commandId.format, 'uuid');
  }
});

test('event catalog preserves WP49-011 organization events and appends the DOC19 identity events', () => {
  const source = readFileSync('events/catalog/index.yaml', 'utf8');
  const catalog = parseYamlDocument(source);

  assert.equal(catalog.status, 'BOOTSTRAP');
  assert.deepEqual(catalog.events.map(({ name, version, producer }) => ({ name, version, producer })), [
    { name: 'org.tenant.created', version: '1.0.0', producer: 'org' },
    { name: 'org.organization.created', version: '1.0.0', producer: 'org' },
    { name: 'org.unit.created', version: '1.0.0', producer: 'org' },
    { name: 'org.site.created', version: '1.0.0', producer: 'org' },
    { name: 'security.session_created', version: '1.0.0', producer: 'identity' },
    { name: 'security.session_revoked', version: '1.0.0', producer: 'identity' },
    { name: 'security.mfa_changed', version: '1.0.0', producer: 'identity' },
    { name: 'master_data.unit.changed', version: '1.0.0', producer: 'master-data' },
    { name: 'master_data.material.changed', version: '1.0.0', producer: 'master-data' },
    { name: 'gis.geometry.changed', version: '1.0.0', producer: 'gis' },
    { name: 'land.plot.changed', version: '1.0.0', producer: 'land' },
    { name: 'farm.entity.changed', version: '1.0.0', producer: 'farm' },
    { name: 'task.changed', version: '1.0.0', producer: 'tasks' },
    {name:'qr_code.created',version:'1.0.0',producer:'identity-tags'},
    {"name":"agronomy.plan.changed","version":"1.0.0","producer":"agronomy"},
    {"name":"agronomy.season_plan.created","version":"1.0.0","producer":"agronomy"},
    {"name":"agronomy.season_plan.published","version":"1.0.0","producer":"agronomy"},
    {"name":"agronomy.tech_map.published","version":"1.0.0","producer":"agronomy"},
    {"name":"agronomy.resource_demand.calculated","version":"1.0.0","producer":"agronomy"},
    {"name":"agronomy.operation.captured","version":"1.0.0","producer":"agronomy-actual"},
    {"name":"agronomy.operation.submitted","version":"1.0.0","producer":"agronomy-actual"},
    {"name":"agronomy.operation.confirmed","version":"1.0.0","producer":"agronomy-actual"},
    {"name":"agronomy.operation.rejected","version":"1.0.0","producer":"agronomy-actual"},
    {"name":"agronomy.operation.corrected","version":"1.0.0","producer":"agronomy-actual"},
    {"name":"scouting.observation.changed","version":"1.0.0","producer":"scouting"},
    {"name":"weather.ingestion.completed","version":"1.0.0","producer":"weather"},
    {"name":"weather.gdd.calculated","version":"1.0.0","producer":"weather"},
    {"name":"weather.snapshot.superseded","version":"1.0.0","producer":"weather"},
    {"name":"remote_sensing.scene.registered","version":"1.0.0","producer":"remote-sensing"},
    {"name":"remote_sensing.index.processed","version":"1.0.0","producer":"remote-sensing"},
    {"name":"remote_sensing.anomaly.detected","version":"1.0.0","producer":"remote-sensing"},
    {"name":"remote_sensing.scene.superseded","version":"1.0.0","producer":"remote-sensing"},
    {"name":"remote_sensing.job.created","version":"1.0.0","producer":"remote-sensing"},
    {"name":"quality.sample.created","version":"1.0.0","producer":"quality"},
    {"name":"quality.sample.custody.recorded","version":"1.0.0","producer":"quality"},
    {"name":"quality.sample.received","version":"1.0.0","producer":"quality"},


  ]);
});
