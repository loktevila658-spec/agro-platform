# WP49-035 Completion Report — Weather/GDD provider

Implementation: 2026-11-29; evidence reconciliation: 2026-12-03 Europe/Moscow. Baseline main `44a14ae820a2f127d8ba9c243fca1a1ad884200f`.
Branch `codex/wp49-035`, isolated initially clean `/private/tmp/agro-wp49-035`.
Status: IMPLEMENTATION ACCEPTED by exact executable CI below. Final G12/DONE activates
only after this report head required checks, clear findings, ordinary merge, exact
merge-SHA push CI and completed CR95 closeout. Those final publication/merge IDs are
recorded in CR95 after observation, without a self-referential report-hash rewrite.
Self-review only; no production integration or unobserved merge result claimed.

## Authority and G0

G0 PASS before implementation, after direct owner scope/policy approval recorded at
[CR95 approval](https://github.com/loktevila658-spec/agro-platform/issues/95#issuecomment-7258123530).
Live main rechecked unchanged after approval. Source order DOC50 > DOC48 > DOC47 > DOC49;
applicable DOC34 §13–14/AGR34-072–078/082–083/AT34-029–033, DOC13 §14,
DOC10 calendar/units and DOC23/24 immutable provenance/geometry contracts applied.
AGENTS, CODEX_INSTRUCTIONS, SPEC_AUTHORITY, RELEASE_BASELINE, IMPLEMENTATION_ORDER,
QUALITY_GATES, CHANGE_CLASSES, invariants, REV47 and conflict records inspected.
Frozen WP49-035 remains byte-identical: W4/V1, dependencies023/028, literal
`/apps/api/modules/agronomy/providers`, exit `weather snapshots, GDD, provenance/freshness.`
No latest-document-wins or static NOT_STARTED completion inference.

Dependency evidence independently checked from live metadata, all8 jobs and ancestry:
WP023 PR57 merge `d7b2cdac29ee7e4dfc5aad5fc48658866ac836e3`, exact push
[41314307864](https://github.com/loktevila658-spec/agro-platform/actions/runs/41314307864)
all8 SUCCESS, CR56 CLOSED/completed, canonical report and final activation read.
WP028 PR73 merge `5a9afb7bb47ceaca678cf67028ff308df2547793`, exact push
[41689928078](https://github.com/loktevila658-spec/agro-platform/actions/runs/41689928078)
and report PR74 merge `5df078ef543d7dfda0ae3ddee8f85404de1fe9de`, exact push
[41701826258](https://github.com/loktevila658-spec/agro-platform/actions/runs/41701826258),
both all8 SUCCESS, CR72 CLOSED/completed with final publication verification read.
All merges are baseline ancestors. Baseline exact push46003837661 all8 SUCCESS also
verified, not substituted for dependency evidence. Schema20/provider contract compatible.

Original dirty checkout untouched. Fetch there initially failed opening FETCH_HEAD
under filesystem permissions; live read-only ref check and independent clean clone
resolved isolation without changing its metadata. All implementation is in this clone.

## Approved scope and public publication

One complete pre-code matrix and explicit policy decision: [Scope CR95](https://github.com/loktevila658-spec/agro-platform/issues/95).
Initial public issue creation was rejected by automatic review for missing explicit
external-disclosure permission; no issue was posted or workaround used. Owner then
explicitly authorized PUBLIC publication and approved the exact consolidated proposal,
paths/policy and subsequent implementation/PR/report/closeout. Exact proposal SHA256
`fbe31078ad5dfd961baf093589a2410d30943ded53821fb5f6ace88b0c297225`.
Issue and separate direct-owner approval record preceded code. No unilateral agent
approval, independent reviewer claim or outstanding publication block.
Frozen path is excluded by src-only compiler and remains unchanged. Approved compiled
paths do not broaden compiler/CI/globs/packages or alter another WP. Full exact matrix:

| Path | Owner / purpose / authorization / verification |
|---|---|
| apps/api/src/modules/agronomy/providers/weather.types.ts | Internal commands, snapshot/context/policy/result contracts; Agronomy weather; This CR; G1/G3/G7 |
| apps/api/src/modules/agronomy/providers/weather.validation.ts | Strict daily binding, policy/date/unit/provenance validation; Agronomy weather; This CR; G3/G7/G11 |
| apps/api/src/modules/agronomy/providers/weather.gdd.ts | Deterministic versioned calculation, explicit input lineage and local dates; Agronomy weather; This CR; G3/G9/G10 |
| apps/api/src/modules/agronomy/providers/weather.registry.ts | Immutable trusted current authorization and approved policy composition, default deny; Agronomy weather; This CR; G3/G7 |
| apps/api/src/modules/agronomy/providers/weather.service.ts | Provider facade orchestration, immutable persistence/queries/correction and atomic commands; Agronomy weather; This CR; G4/G6/G7/G9 |
| apps/api/src/modules/agronomy/providers/weather.module.ts | Compiled Nest registration, existing Provider/Farm/GIS/Org ports and bounded pool; Composition; This CR; G1/G4 |
| apps/api/src/modules/agronomy/providers/README.md | Authority, explicit configuration, units/calendar, compatibility and mock-only limits; Agronomy weather; This CR; G12 |
| apps/api/src/app.module.ts | Register WeatherModule; Composition; This CR; G1/G4 |
| apps/api/src/modules/farm/farm.service.ts | Narrow permission-checked transaction-bound weather context with pinned Field/season metadata and geometry, no foreign writes; Farm; This CR; G4/G7/G9 |
| apps/api/src/modules/gis/gis.service.ts | Permission-checked pinned approved geometry centroid with versioned method, no geometry mutation; GIS; This CR; G4/G7/G9 |
| apps/api/src/modules/org/org.service.ts | Permission-checked transaction-bound owned Site/Tenant calendar query, no writes; Org; This CR; G4/G7/G9 |
| apps/api/src/modules/org/org.module.ts | Export existing OrgService for owner query composition; Composition; This CR; G1/G4 |
| database/migrations/0021_weather_gdd.sql | Owned immutable snapshot/ingestion/result/correction/audit/receipt/outbox persistence and event-source constraint expansion; Database/Agronomy weather; This CR; G2/G4/G9 |
| apps/api/src/schema-version.service.ts | Expected schema21; Schema; This CR; G2 |
| apps/api/test/schema-version.test.mjs | Current21/ahead22 assertions, retain negatives; API tests; This CR; G2/G3 |
| apps/api/test/identity.integration.test.mjs | Current-version alignment only; API tests; This CR; G2/G4 |
| database/test/migrate.test.mjs | Contiguous21 and new immutable schema assertions, retain regressions; Database tests; This CR; G2/G3 |
| database/test/database.integration.test.mjs | Clean/repeated/current/count21 and owned immutable schema checks; Database tests; This CR; G2/G4 |
| apps/api/test/weather.unit.test.mjs | RED validation and formula/date/unit/freshness/reproduction fixtures; Agronomy tests; This CR; G3/G7/G9/G10 |
| apps/api/test/weather.integration.test.mjs | Real PostGIS owner/context/provider failures/restart/tenant/current permission/concurrency/idempotency/correction/rollback/outbox deterministic scenarios; Agronomy tests; This CR; G0-G11 |
| apps/api/test/permissions.test.mjs | Exact weather registry expectations, preserve existing negatives; Permission tests; This CR; G7 |
| permissions/catalog.yaml | Explicit weather view/ingest/correct/calculate actions, no grants; Permissions; This CR; G7 |
| apps/api/src/modules/events/events.types.ts | Explicit weather producer source; Events; This CR; G6 |
| apps/api/src/modules/events/outbox-dispatcher.service.ts | Discover/load owned weather outbox via existing retry/inbox; Events; This CR; G6 |
| events/catalog/index.yaml | Versioned snapshot-ingested and GDD-calculated metadata events; Events; This CR; G5/G6 |
| packages/contracts/src/generated/contracts.ts | Existing canonical generator output; Contracts; This CR; G5 |
| packages/contracts/generated/dart/contracts.dart | Existing canonical generator output; Contracts; This CR; G5 |
| packages/contracts/generated/manifest.json | Existing canonical generator hashes; Contracts; This CR; G5 |
| apps/mobile/lib/generated/contracts.dart | Existing canonical generator output only, no mobile feature; Contracts; This CR; G5 |
| packages/contracts/test/contracts.test.mjs | Append exact weather event expectations; Contract tests; This CR; G5 |
| tests/contracts.test.mjs | Append exact weather event expectations; Contract tests; This CR; G5 |
| tests/evidence/WP49-035_COMPLETION_REPORT.md | Full matrix, G0-G12, exact dependency/PR/CR/head/merge/run evidence and limitations; Evidence; This CR; G12 |

## Delivered behavior and policy

Compiled WeatherModule uses existing ProvidersService external-provider/1 and real
Farm/GIS/Org owner application queries. No concrete production provider is configured;
fixtures are test-only. Raw normalized source metadata, model/run/location/resolution,
explicit units/readings and nullable values remain intact. Original observation and
forecast are distinct, with UTC source capture/process/retrieval, target instants,
server receipt, pinned FieldSeason/Field/season/geometry revisions and calendar source.
GIS sampling is versioned centroid of approved pinned geometry; no guessed station
location, distance/coverage or polygon copy. Org Site timezone takes priority, otherwise
explicit Tenant timezone; date range comes from pinned AgriculturalSeason metadata.

DOC34 formula is daily `max(0, (Tmax+Tmin)/2 - Tbase)`, summed over explicit period.
Approved CR95 supports only `daily-minmax-positive-excess/1`, explicit caps=null.
No crop/phase, Tbase, units, conversions, calendar or provider defaults. Trusted current
composition must resolve genuinely approved versioned Crop/Variety/Policy configuration
bound to FieldSeason with approval provenance. Non-null caps/missing/invalid config
reject; no unspecified clipping rule. Approved daily variable/aggregation timezone
binding prevents hourly readings being passed off as daily extrema. Conversion uses
explicit approved scale/offset references. No implicit rounding or biological threshold.
Policy snapshots are durable immutable by tenant/ID/version, including after restart.

HISTORY GDD uses explicit unique immutable snapshot IDs and one complete unambiguous
daily pair from a single run per day. Null/missing/reversed/conflicting extrema,
unknown unit, stale/unknown freshness, forecast, superseded or unused input rejects.
No zero fill/interpolation/newest-version selection. Result preserves exact snapshot
IDs and FK input links, full original weather/context/source policy, applied policy,
formula/version, conversion provenance, local dates/timezone/period/evaluation time,
normalized extrema and per-day/total values. Prior results reproduce offline at their
original evaluation time even after source correction. Threshold change gives a distinct
calculation under a new approved policy version, never overwrites history.

Provider freshness remains runAt-based with explicit trusted now/maxAgeMs; retrieval
cannot freshen evidence. Accepted missing/error/timeout/retry metadata are distinct
persisted ingestion outcomes without observations. No raw provider errors or secrets
persist. Each ingestion retains its retrieval/freshness; first persisted evidence is
immutable. Same source identity/different content is conflict, distinct opaque late/
out-of-order runs retained separately. Explicit compatible-source reasoned supersession
links append, prohibit branches/cycles and leave original weather/GDD intact.

Authoritative commands require LOCAL_PRIMARY, current tenant/org authorization, owner
permissions, pinned identity/input, actor-bound idempotency, tenant transaction lock,
shared command effect, audit and atomic outbox. Permissions/owner context rechecked
after awaited provider. Query/replay cannot bypass current permissions. Schema21 owns
weather policy/snapshot/ingestion/calculation/input/correction/receipt/audit/outbox only;
no foreign authoritative writes. Existing dispatcher/inbox retry/replay with versioned
weather.ingestion.completed/weather.gdd.calculated/weather.snapshot.superseded metadata.
Canonical event codegen updated together; OpenAPI unchanged (internal provider service).

## Validation and review

Initial RED unit fixtures and integration import scaffold failed missing compiled
Weather files before runtime implementation. Detailed real-DB scenarios were completed
with the implementation; no claim they all ran RED before code. Tests/assertions are
not weakened. Existing schema current/count/sequence expectations advance20->21 only;
all negative/regression checks retained. Unit test fixture values are explicitly
approved test configurations, not production crop thresholds.

Local dependency installation initially timed out; offline filtered installation could
not complete metadata policy validation. A subsequent online API-only frozen-lockfile
installation passed supply-chain validation and installed without tracked dependency
changes. API TypeScript compile PASS. Local final targeted40/40 and architecture/contracts34/34 PASS, zero skips.
Canonical generation/drift check PASS. Docker engine probe and real weather integration
attempt failed at image build: daemon unavailable at the configured Unix socket, before
database startup. No local real-DB/migration/runtime PASS claimed. Hosted unchanged CI
supplies the observed real-infrastructure acceptance below. No repeated Docker retry loop.

Self-review covered full diff, strict approved-path matrix, owner SQL boundaries,
source/version/units/date/calendar binding, durable correction/reproduction, current
permissions after await, pinned actor/input, idempotency/concurrency/transaction rollback,
immutable policy versions, atomic audit/outbox and sanitized failure/resource limits.
Fixes include source policy/freshness retained beside snapshot, current freshness on
read, exact context revalidation after await, profile binding and unused/duplicate input
rejection. No independent reviewer or gate waiver claimed. Final PR findings/protection
and exact-head checks remain required before merge.

| Gate | Accepted evidence and final activation condition |
|---|---|
| G0 | PASS — exact dependency reports/CRs/merge CI/ancestry, compatible baseline, direct pre-code scope/policy approval |
| G1 | PASS — hosted full workspace typecheck/architecture; exact32 approved paths; lint capability N/A (no configured linter) |
| G2 | PASS — real schema21 clean/repeated/checksum/current/count/API and invalid-state migration tests; additive expand compatibility |
| G3 | PASS — local targeted40/40; hosted API251/251, contracts20/20, config17/17, connectors2/2, root15/15, migration units13/13; zero skipped acceptance |
| G4 | PASS — actual PostGIS owner/persistence/restart scenarios, real migration and production Compose runtime plus retained infrastructure regressions |
| G5 | PASS — canonical events/catalog/codegen/drift and backward contracts; public HTTP/OpenAPI unchanged |
| G6 | PASS — atomic snapshot/result/audit/outbox/receipt rollback and actual inbox retry/replay;19 accepted weather mutations delivered once |
| G7 | PASS — default/current/revoked-on-replay/provider-after-await/tenant/org/Farm/GIS/Org/cloud negatives |
| G8 | PASS applicable retained Flutter73/73/native9/9 offline regressions and persisted snapshot read without provider; new client workflow N/A |
| G9 | PASS — immutable original source/policy/context/history, exact FK input provenance, reasoned correction and unchanged reproducible prior GDD |
| G10 | PASS — seven real PostGIS deterministic subscenarios and golden formula/date/DST/unit/missing/stale cases; fixture GDD4->10->20 |
| G11 | PASS — unchanged security/secret scanner, cumulative input/resource validation, full runtime/mobile regression; no new SLA or physical-device certification |
| G12 | PENDING at report preparation; activates PASS only after exact report-head required checks/clear findings, ordinary merge, exact merge-push all8 SUCCESS and completed CR95 closeout are observed and recorded there |

## Limitations and unlock

No production provider/license/credential/crop policy/threshold seed, public weather
HTTP API, scheduler, deployment, crop catalog/calendar subsystem, non-null cap variants,
retention/purge, mobile UI/sync feature, station hardware/AI dependency or physical-device
certification. No FieldSeason/geometry/operational fact mutation, weather risk, diagnosis,
recommendation, phenology, satellite/remote sensing or WP036+. Production composition
must install approved policies and current permissions; absence fails closed while
manual agronomy remains usable. Bound1000 snapshots/1MiB provider payload,10000 variables,
1000 calculation inputs/cumulative1MiB evidence,3660 calendar dates,30 conversions,30s provider read cap,5s DB
statement timeout and pool5 are resource bounds, not invented agronomy semantics/SLA.
No physical source coverage claim beyond supplied spatial metadata/centroid sampling.

Implementation is accepted by the exact executable CI below. Final DONE requires
observed G12 activation conditions and completed CR95 closeout. WP036 not started.
Exact PR/head/merge/run evidence will be recorded after observation, without claiming
future checks or creating an indefinite report-self-hash rewrite loop.

## Hosted execution history

First workflow_dispatch [46280043035](https://github.com/loktevila658-spec/agro-platform/actions/runs/46280043035)
on9189e77dcc9b751ccf700343d7e8e6431486f807 observed Typecheck/Contract/Lint/Migration/Runtime SUCCESS.
Unit failed before API tests because the unchanged repository secret scanner flagged
a fixed fixture-only bootstrap token literal (not a real credential). The test now
generates an ephemeral token at runtime; scanner/acceptance rules unchanged. This run
is not final acceptance evidence. Subsequent review added a cumulative1MiB GDD evidence
bound and current-freshness read test; final exact-head CI must cover those changes.

Second workflow_dispatch [46280263292](https://github.com/loktevila658-spec/agro-platform/actions/runs/46280263292)
on4327511 observed real schema21 Migration/Runtime and Typecheck/Contract/Lint SUCCESS.
Unit reached API tests and found an invalid fixture Site type FIELD; the existing Org
contract allows FARM for this fixture. Corrected fixture to FARM; no schema/validation
rule or acceptance assertion changed. This unsuccessful/superseded run is not PASS
evidence. Local security baseline10/10 and secret scan969 files/zero findings PASS.

## Exact executable acceptance and final publication verification

[PR96](https://github.com/loktevila658-spec/agro-platform/pull/96), executable head
`cc806cba00cfd37a5a1643a0b4baac773a05643a`, exact pull_request
[run46280713656](https://github.com/loktevila658-spec/agro-platform/actions/runs/46280713656),
attempt2: overall SUCCESS, all8 latest jobs individually SUCCESS. Exact SHA/event/run
metadata independently verified again on2026-12-03. Live main remains the baseline.

Attempt1 passed Unit/API251/251 without skips, Typecheck, Contract, Migration, Runtime
and Lint. Mobile passed Flutter73 and7 native tests, then hung after installation of
the unchanged QR test APK before test startup. The existing50-minute job timeout
cancelled it and aggregate failed; no merge/PASS claimed. Logs inspected before one
targeted retry on the identical SHA, without workflow/timeout/test changes. Attempt2
Mobile completed Flutter73/73 and native9/9. Native enqueue P95=16ms; retained scouting
metadata P95<=250ms. These are CI emulator measurements, not physical-device certification.
Six previously successful gates were retained by GitHub's retry; latest attempt lists
all8 jobs SUCCESS, including the rerun Mobile and required aggregate.

Successful real-DB Unit emitted:
`{"scenario":"WP49-035-weather-gdd","clock":"2026-11-04T12:00:00.000Z","formula":"daily-minmax-positive-excess/1","originalGdd":4,"correctedGdd":10,"changedPolicyGdd":20,"immutableInputs":true,"atomicRollback":true,"events":19}`.
Values come from explicit fixture policies, not production crop thresholds.

All32 remote PR blobs matched reviewed local executable HEAD. Reviews/threads and
conversation findings were empty before final evidence update; final checks are
repeated immediately before merge. Strict required CI quality gates, enforce-admins
and conversation-resolution protection stay unchanged. No reviewer approval is
required by current protection; no independent approval is claimed. No auto-merge,
admin/force/bypass or weakened test. Final report-only changes from the accepted
executable are confined to this already approved evidence path. All required checks
must pass again on that exact head. Its exact SHA/run, ordinary merge parents/tree/live
main, exact merge-push CI and completed CR95 closure are recorded in the CR after
observation. This avoids claiming future results or an indefinite report-self-hash loop.

The November29 temporary clone was removed during the interruption. On December3 it
was restored from the published exact branch head; clean status, unchanged live main,
remote PR/CR approval, exact accepted CI and all approved paths were rechecked. The
original dirty checkout remains untouched. No implementation or specification scope
changed during evidence reconciliation. WP036 is not started.
