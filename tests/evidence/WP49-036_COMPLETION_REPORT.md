# WP49-036 Completion Report — Remote sensing/Sentinel

Date: 2026-12-04 Europe/Moscow. Branch: codex/wp49-036.
Status: IN PROGRESS. DONE requires observed exact final-head required checks, clear findings, ordinary two-parent merge, exact merge-SHA push CI, and completed CR-0101 closeout. Exact final SHA/PR/run identifiers are recorded in the existing CR closeout after observation; no self-referential report rewrite is required. No pending result below is PASS.

## G0 and authority

G0 PASS before implementation, after the owner's explicit approval of the concrete consolidated amendment. Live main independently checked twice via ls-remote at b7a9c05af177cfbd875f6eb39d177e8315578094, matching expected. Separate initially clean worktree /private/tmp/agro-wp49-036; original dirty checkout unchanged. No competing WP036 branch or PR. Frozen manifest is byte-identical: id WP49-036, title Remote sensing/Sentinel, W4/V1, dependencies023/026/028, literal /apps/api/modules/remote-sensing, exit criteria unchanged. Static status is not evidence.

Read AGENTS/CODEX_INSTRUCTIONS, authority/release/order/gate/change-class/invariant records and applicable DOC47/48/49/50 plus DOC17/24/33/34 and original MASTER workbook. Authority hierarchy and canonical ownership apply; no latest-document-wins. Scope CR97 resolves the compiler-path mismatch and, with the approved amendment, explicitly maps MD-016 and narrow MASTER-091/092/093 V1 processing/catalog/series behavior. Frozen records remain unchanged. Other future scope is excluded.

- [Original CR-0101](https://github.com/loktevila658-spec/agro-platform/issues/97), original approval7401389270, consolidated proposal7401760720 and [explicit owner approval7401819066](https://github.com/loktevila658-spec/agro-platform/issues/97#issuecomment-7401819066). No duplicate CR, new path or self-issued scope approval. First turn stopped before code; this approval resolved that gate.
- WP023: PR57, merge d7b2cdac29ee7e4dfc5aad5fc48658866ac836e3, exact push [41314307864](https://github.com/loktevila658-spec/agro-platform/actions/runs/41314307864), all8 SUCCESS; canonical report read, CR56 CLOSED/completed.
- WP026: corrective PR67, merge97574a4768085ec8e9c72bc96dd7372527f356f5, exact push [41516292979](https://github.com/loktevila658-spec/agro-platform/actions/runs/41516292979), all8 SUCCESS; report PR68 merge92b6a5318a526d8ac7ba58dbac0305112dbc3fb8, exact push [41520797527](https://github.com/loktevila658-spec/agro-platform/actions/runs/41520797527), all8 SUCCESS; CR65 final publication closeout CLOSED/completed.
- WP028: PR73 merge5a9afb7bb47ceaca678cf67028ff308df2547793, exact push [41689928078](https://github.com/loktevila658-spec/agro-platform/actions/runs/41689928078), all8 SUCCESS; report PR74 merge5df078ef543d7dfda0ae3ddee8f85404de1fe9de, exact push [41701826258](https://github.com/loktevila658-spec/agro-platform/actions/runs/41701826258), all8 SUCCESS; CR72 CLOSED/completed.

All five run head SHAs/events/conclusions and eight jobs independently queried again after amendment approval; all five merges verified ancestors of baseline. Compatible external-provider/1, schema21, owner Farm/GIS contracts, Files/ObjectStorage, default-deny policies, actual Nest/compiler/Docker paths, migration/version assertions, OpenAPI/codegen, events/inbox/outbox, test globs and CI graph inspected before changes. Dependency CI is not WP036 CI.

## Scope and implementation

Compiled RemoteSensingModule provides authenticated metadata catalog/search, queued processing, job status, derived series/anomaly queries and explicit reasoned scene supersession. Owner application queries pin FieldSeason/Field/season and approved immutable GIS geometry. No foreign authoritative SQL access from Remote Sensing or worker. Only Farm/GIS owners read their own tables. New schema22 owns metadata, immutable profiles/jobs/results/corrections/audit/outbox, mutable technical job attempts, and PostGIS footprints/candidate geometry. Current expected/count/ahead assertions advance together without weakening negatives. Canonical additive OpenAPI, no-grant permission actions and five versioned metadata events are generated into the existing four client artifacts.

Every command checks Local authority/current policy/tenant/org/owner context, pins actor and input, validates before effect, serializes with the tenant correction lock, applies actor-bound idempotency, and commits audit plus outbox atomically. Worker claims queued technical state with SKIP LOCKED, uses injected CURRENT authorization/owner context before and after awaits, bounded provider timeout/AbortSignal and explicit retry policy, and publishes immutable results/effects under the same correction lock. An API application port revalidates the stored job, current profile, permissions and owner context; deployment transport is explicit. No direct runnable-application imports.

## Data, algorithms and license boundary

Sources used as references: DOC17 KPI-RS-001–009/015–017/019; DOC24 GIS106–119/121–135 and GIS-T032–041/051–053; DOC34 AGR089–109 and AT035–043. These identifiers provide traceability; no specification excerpts or provider terms are reproduced here.

- The unchanged WP023 metadata port is supplemented by remote-scene-details/1 and remote-window/1, scoped to approved paths. Details bind source hash, L2A processing level/baseline, footprint, band resolution and explicit license identity/version. No production provider/credentials or real-data access is installed.
- remote-sensing-profile/1 is mandatory, immutable by durable tenant/id/version hash. Explicit SENTINEL2_L2A family plus collection/provider/API, explicit band mappings/scale/offset/source resolution, mask version/classes, source CRS/affine provenance, target metre CRS/resolution/fixed grid origin, CENTER sampling, declared resampling, quality threshold, freshness/cloud bounds, formula version, retry/timeout, comparison window and anomaly threshold have no silent business defaults.
- raster-indices/1 implements NDVI, GNDVI, NDRE, EVI, SAVI, MSAVI2, NDMI, the explicitly named Green-NIR NDWI variant and NBR using the sourced registry identifiers. Sentinel NDVI profile requires B08/B04 with10m target. SAVI coefficient and every mixed-resolution transformation are explicit. Denominator zero/invalid mask/nodata remain uncalculated pixels; impossible reflectance/index results fail rather than clamp. Mean/median and coverage are pixel-first statistics. Missing tiles, low coverage, stale/unknown source and missing bands are separate states.
- TRUE_COLOR metadata/profile is recognized; preview remains explicitly UNCALCULATED/PREVIEW_PORT_UNAVAILABLE without an accepted authorized port. No image, raster store, extra preview endpoint or mobile UI is implemented, as approved by the amendment.
- Heavy work runs in a bounded isolated Python/GDAL process in the separate worker, operating only on field windows. Field/scene geometry determines center-intersection samples; full scenes are never loaded into HTTP. Max65536 field-grid pixels,64 windows,16MiB input,2MiB subprocess output,768MiB address space,20s CPU,<=30s explicit wall timeout and5000 output vertices are resource ceilings, not agronomic policy defaults. Oversized work fails explicitly; no silent simplification/repair.
- FIELD_MEAN_TEMPORAL_DELTA/1 uses KPI-RS-019/1 against an explicitly selected compatible earlier result within its profile window. A configured drop threshold can create a CANDIDATE over the valid observation footprint clipped to the pinned Field geometry. This is a field-mean temporal observation, not pixel-local disease localization. Source result IDs, formula/grid/mask/context basis, delta, algorithm/profile version and configured confidence reference are retained. The configured score is not a calibrated probability. Low coverage/superseded/incompatible inputs cannot produce a candidate. No diagnosis, prescription, recommendation, Task, scouting action or business command is dispatched.
- Acquisition, source processing/retrieval, job and actual result-processing times remain separate. Retrieval never refreshes source age. Identical repeated source observations reuse immutable scenes; conflicting same-identity data fails. Out-of-order discovery is sorted by acquisition and retains revisions. Corrections explicitly supersede scenes, preserve old results/geometry/provenance and annotate history; they never overwrite owner facts. Queued and baseline input supersession is rechecked at publication.
- No Sentinel production license or cache right is inferred from licenseRef. A trusted versioned deployment grant must expressly permit metadata storage, transient processing and numeric-derived retention, with terms/approval/attribution/access-processing expiry and a separate explicit perpetual metadata/numeric-retention grant. The latter is mandatory because this WP provides immutable retention and no purge engine; limited-retention grants are refused rather than silently retained past expiry. Missing/invalid/expired rights refuse the operation. Only synthetic owned fixtures are used here; they establish no Copernicus rights. Profiles, metadata, numeric summaries, grid/normalization/source/window hashes and anomaly geometry are retained; raw bands, pixel arrays and source/derived raster objects are not stored. No destructive purge policy is invented; immutable provenance/legal-hold boundary is preserved.

## Full pre-change approved path matrix

The literal frozen /apps/api/modules/remote-sensing is excluded by rootDir=src/include=src/**/*.ts and is not modified or silently normalized. The original complete41-path CR matrix below was prepared and approved before source/tests/migration changes; its authorization remains valid with the explicit release amendment. No compiler/glob/workflow/object-store/Files/vendor/mobile-UI path was added.

| Exact path | Purpose / owner | Authorization | Verification |
|---|---|---|---|
| `apps/api/src/modules/remote-sensing/remote-sensing.types.ts` | Internal catalog, profile, processing, result and provenance types; Remote Sensing | CR-0101 #97 original approved matrix | G1/G3 |
| `apps/api/src/modules/remote-sensing/remote-sensing.validation.ts` | Strict provider/profile/time/band/config/tenant validation; Remote Sensing | CR-0101 #97 original approved matrix | G3/G7/G11 |
| `apps/api/src/modules/remote-sensing/remote-sensing.provider.ts` | Adapter over the existing provider owner contract; no vendor implementation; Remote Sensing | CR-0101 #97 original approved matrix | G3/G4/G11 |
| `apps/api/src/modules/remote-sensing/remote-sensing.processor.ts` | Version-bound cloud-mask/index processing; Remote Sensing | CR-0101 #97 original approved matrix | G3/G4/G10 |
| `apps/api/src/modules/remote-sensing/remote-sensing.anomaly.ts` | Version-bound candidate-zone derivation; Remote Sensing | CR-0101 #97 original approved matrix | G3/G9/G10 |
| `apps/api/src/modules/remote-sensing/remote-sensing.repository.ts` | Tenant-scoped writes/reads in module-owned schema; Remote Sensing | CR-0101 #97 original approved matrix | G2/G4/G7/G9 |
| `apps/api/src/modules/remote-sensing/remote-sensing.service.ts` | Commands, async jobs, catalog and result orchestration; Remote Sensing | CR-0101 #97 original approved matrix | G4/G6/G7/G9 |
| `apps/api/src/modules/remote-sensing/remote-sensing.controller.ts` | Permission-checked API surface; Remote Sensing | CR-0101 #97 original approved matrix | G5/G7 |
| `apps/api/src/modules/remote-sensing/remote-sensing.module.ts` | Compiled Nest composition; API composition | CR-0101 #97 original approved matrix | G1/G4 |
| `apps/api/src/app.module.ts` | Register compiled RemoteSensingModule; API composition | CR-0101 #97 original approved matrix | G1/G4 |
| `apps/api/src/modules/farm/farm.service.ts` | Narrow owner query for pinned Field/FieldSeason context; Farm | CR-0101 #97 original approved matrix | G4/G7/G9 |
| `apps/api/src/modules/gis/gis.service.ts` | Narrow owner query for approved pinned geometry; GIS | CR-0101 #97 original approved matrix | G4/G7/G9 |
| `apps/workers/src/main.ts` | Register async remote-sensing worker; Worker composition | CR-0101 #97 original approved matrix | G1/G4 |
| `apps/workers/src/remote-sensing.worker.ts` | Process persisted jobs without blocking HTTP; Worker | CR-0101 #97 original approved matrix | G3/G4/G10/G11 |
| `apps/workers/Dockerfile` | Add only already-used GDAL runtime required by the worker; Worker packaging | CR-0101 #97 original approved matrix | G4/G11 |
| `apps/workers/package.json` | Worker DB dependency and test script; Worker package | CR-0101 #97 original approved matrix | G1/G3 |
| `apps/pnpm-lock.yaml` | Lock the existing approved worker dependency; Workspace | CR-0101 #97 original approved matrix | G1/G11 |
| `apps/workers/test/remote-sensing.worker.test.mjs` | Deterministic worker job/retry/failure tests; Worker tests | CR-0101 #97 original approved matrix | G3/G4/G10 |
| `database/migrations/0022_remote_sensing.sql` | Additive module-owned scene/job/result/anomaly/audit/outbox schema; Database | CR-0101 #97 original approved matrix | G2/G4/G6/G9 |
| `apps/api/src/schema-version.service.ts` | Expected schema 22; API schema owner | CR-0101 #97 original approved matrix | G2 |
| `apps/api/test/schema-version.test.mjs` | Current/ahead/behind version assertions; API tests | CR-0101 #97 original approved matrix | G2/G3 |
| `apps/api/test/identity.integration.test.mjs` | Advance only current-schema assertion; API regression | CR-0101 #97 original approved matrix | G2/G4 |
| `database/test/migrate.test.mjs` | Contiguous schema 22 and migration guards; Database tests | CR-0101 #97 original approved matrix | G2/G3 |
| `database/test/database.integration.test.mjs` | Clean/repeated/current schema and PostGIS assertions; Database tests | CR-0101 #97 original approved matrix | G2/G4 |
| `apps/api/test/remote-sensing.unit.test.mjs` | Exact configured formula/mask/time/profile validation; API tests | CR-0101 #97 original approved matrix | G3/G10/G11 |
| `apps/api/test/remote-sensing.integration.test.mjs` | Real PostGIS persistence, owner queries, tenant isolation, correction and rollback; API tests | CR-0101 #97 original approved matrix | G4/G7/G9/G10 |
| `apps/api/test/remote-sensing.api.test.mjs` | API contract and permission-boundary tests; API tests | CR-0101 #97 original approved matrix | G5/G7 |
| `apps/api/test/remote-sensing.security.test.mjs` | License-policy fail-closed, unsafe asset reference, stale/duplicate/out-of-order and resource-bound tests; API tests | CR-0101 #97 original approved matrix | G7/G11 |
| `apps/api/test/permissions.test.mjs` | Preserve existing negatives and assert new actions; Permission tests | CR-0101 #97 original approved matrix | G7 |
| `permissions/catalog.yaml` | Explicit no-grant-by-default remote-sensing actions; Permissions | CR-0101 #97 original approved matrix | G7 |
| `openapi/openapi.yaml` | Canonical scene/job/series/anomaly API contract; API contract | CR-0101 #97 original approved matrix | G5 |
| `apps/api/src/modules/events/events.types.ts` | Add module event source; Events | CR-0101 #97 original approved matrix | G6 |
| `apps/api/src/modules/events/outbox-dispatcher.service.ts` | Discover module-owned outbox through existing dispatch path; Events | CR-0101 #97 original approved matrix | G6 |
| `events/catalog/index.yaml` | Versioned scene/result/anomaly metadata events; Events | CR-0101 #97 original approved matrix | G5/G6 |
| `packages/contracts/src/generated/contracts.ts` | Canonical generated event contract; Contracts | CR-0101 #97 original approved matrix | G5 |
| `packages/contracts/generated/dart/contracts.dart` | Canonical generated event contract; Contracts | CR-0101 #97 original approved matrix | G5 |
| `packages/contracts/generated/manifest.json` | Generated contract hashes; Contracts | CR-0101 #97 original approved matrix | G5 |
| `apps/mobile/lib/generated/contracts.dart` | Generated contract surface only; no mobile UI; Contracts | CR-0101 #97 original approved matrix | G5 |
| `packages/contracts/test/contracts.test.mjs` | Generated event expectations; Contract tests | CR-0101 #97 original approved matrix | G5 |
| `tests/contracts.test.mjs` | Root event compatibility expectations; Contract tests | CR-0101 #97 original approved matrix | G5 |
| `tests/evidence/WP49-036_COMPLETION_REPORT.md` | Full G0–G12, path matrix, evidence and closeout; Evidence | CR-0101 #97 original approved matrix | G12 |

## Verification and gate ledger

RED before runtime: API and worker acceptance imports failed with missing compiled modules, as expected. Local targeted suite62/62 PASS covering API/Nest, profile/formula/window preparation, license/time/baseline/security, current permissions, schema units and exact canonical contract regression. Workspace build/typecheck, architecture11/11 and contract/codegen drift PASS as recorded in execution logs. Lint capability gate PASS with existing N/A: no linter configured, no new exemption.

Local real-raster tests explicitly failed because /usr/bin/python3 has no osgeo; local PostGIS integration explicitly failed at container image startup because Docker Desktop daemon is unavailable. Neither is PASS or a skipped acceptance. No repeated blind retry or assertions weakened; existing hosted Unit installs python3-gdal and runs actual API/worker PostGIS/GDAL tests; hosted Migration and Runtime run actual infrastructure/production images. Full required exact-head and merge-SHA checks remain mandatory.

| Gate | Current observed verdict / final activation requirement |
|---|---|
| G0 | PASS before code — baseline/dependencies/compatibility, original scope and explicit amendment approval |
| G1 | Local typecheck/architecture11/11/contracts/diff PASS; exact-head static checks pending |
| G2 | Migration unit/schema22 assertions PASS; real clean/repeated/negative PostGIS pending hosted |
| G3 | Local targeted62/62 PASS; full hosted package/API/worker suites pending |
| G4 | Local infrastructure unavailable; real GDAL/PostGIS/owner/worker/storage regression pending hosted |
| G5 | Canonical OpenAPI/versioned internal contracts/codegen drift and compatibility PASS locally; hosted pending |
| G6 | Atomic SQL source/outbox/inbox wiring implemented; actual retry/replay/rollback hosted pending |
| G7 | Local default-deny/current policy/identity/unsafe-reference negatives PASS; real tenant/owner/revocation fixtures pending hosted |
| G8 | No new mobile/offline write/sync contract; retained local metadata independent from provider outage tested; unchanged hosted offline/mobile regressions pending |
| G9 | Immutable hashes/policies/context/corrections implemented; actual restart/supersession/rollback evidence pending hosted |
| G10 | Fixed-source-clock synthetic GDAL/PostGIS DEMO27-RS scenario implemented; execution pending hosted |
| G11 | Local bounds/license/strict validation negatives PASS; actual raster/security/retention/retry and unchanged performance regressions pending hosted |
| G12 | Approved41-path scope/report drafted; exact-head checks/findings, ordinary merge, exact merge-SHA CI and CR completed closeout pending |

## Deterministic acceptance / limitations

Fixtures use fixed acquisition/processing clock2026-12-01…04 and explicit synthetic profiles/classes/license/band values, never production parameters. Worker fixtures create temporary actual GeoTIFFs, perform GDAL window reads and explicit resampling, then remove them. Nine formula goldens, masking/coverage boundary/nodata/zero denominator/missing or overlapping tiles/limits and mixed resolution are executable. API integration drives the real worker as a separate process through a test-only current-authorization transport backed by real owner contracts, PostgreSQL audit/outbox and inbox delivery. Numeric output plus hashes reproduce the fixture while storing no raw arrays. Technical IDs do not choose domain outcomes.

No production provider, accepted production window/authorization transport, credentials, actual-data licensing, physical-device/WAN certification, retained raster/preview objects, UAV/productivity zones, AI/CV, diagnosis, auto action or later WP is delivered. Trusted deployment must install both API policy/details and worker current-authorization/window ports; defaults deny and unavailable profiles do not calculate. Revoked current authority cannot publish a queued result. Historical data remains inspectable under read permission; no retention deletion or geometry refresh occurs. No new remote-specific SLA is invented; existing enterprise infrastructure/performance regressions remain required.

Self-review only; no independent approval is claimed. Final scope/source/test/security findings and branch protection will be rechecked at the exact tested head. No auto-merge/admin/bypass or waived check is authorized. WP49-037 is NOT STARTED; work stops after WP036 closeout.

## Observed pre-final CI

PR98 initial head b6b9a6635cafb6565a2a82ef3ddde44cf17cf868, pull_request run47273223223: Migration/Runtime/Contract/Typecheck/Lint SUCCESS, Unit FAILED in GDAL worker fixtures (RASTER_INVALID). No gate or run PASS inferred. Python subprocess diagnostics now expose only a bounded allowlisted stage/exception class, never stderr/input contents; investigation continues. Review also adds the explicit acquisition-vs-effective-geometry guard and its boundary fixture. No assertions weakened. Exact final evidence will supersede this diagnostic head only after successful observation.

Diagnostic run47273664328 on b916cbe72288f79525b779366fdc54ab73ba4a6c again passed actual Migration/Runtime/Contract/Typecheck/Lint; Unit failed in the same raster path. Inline Python syntax checked locally with ast.parse and PASS. Bounded diagnostics retain the final stage/type marker (no raw text), including exit/signal distinctions. Explicit valid quality-class whitelist added to remove unknown-class acceptance; new negative fixtures retain all existing assertions. These runs are not final acceptance evidence.

Run47274122033 on e8e60a46d594710fe84321aa881a34601d455511 localized the failure to JSON result parsing after successful subprocess exit (RASTER_INVALID_OUTPUT_JSON), rather than formula acceptance. A fixed-JSON local subprocess reproduced a valid Node parser/pipe path. The Python/GDAL process now emits remote-raster-result/1 through a dedicated inherited result descriptor, isolated from bounded native stdout/stderr diagnostics. JSON/schema validation remains strict, no raster/golden assertion is relaxed. Final acceptance remains pending actual hosted execution.

Run47274854834 on796d492e30540159aadb151c33d93864c0f8daa2: all16 actual GDAL worker tests PASS, including nine formula goldens, masking/coverage/nodata/missing tiles/mixed resolution and result protocol. Real PostGIS/API catalog, actual worker, candidate geometry, current permission/owner revocation and no-foreign-effect scenarios passed. Remaining API integration failure traced to the fixture restoring a profile by an already-mutated alias; production correctly rejected that reused version. Fixture now restores an independent clone, retaining every version-conflict/remaining assertion. Source CRS/affine and fixed target origin are explicit profile/window provenance; NONE resampling is refused across resolution/CRS changes, while explicit same-resolution alignment resampling is retained honestly. Equivalent UTC timestamp spellings coalesce by instant while original acquisition/processing strings remain immutable. No assertion weakened to accept a wrong result.

Pre-final source head00deaa3ad3beb91e9662206889ba146197641c0c / run47275562782 Unit SUCCESS: API276/276, worker16/16, contracts20/20, config17/17, connectors2/2, root15/15, migration units14/14, zero skips. Fixed DEMO27-RS emitted NDVI0.5555555555555556, current0.19999999999999996, coverage75, CANDIDATE, no raster retention, immutable provenance and rollback,25 events. Retained GIS10k P95=2.274993ms and Sync P95=428.4ms. Migration/Runtime/Contract/Typecheck/Lint also SUCCESS; Mobile not claimed yet. Final review adds current profile/license re-read before catalog commit with an actual provider-await revocation/rollback fixture; source and final required checks must include this guard.
