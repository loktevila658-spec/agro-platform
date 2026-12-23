# CR0102 Quality sampling owner — prerequisite acceptance

2026-12-23 Europe/Moscow. Phase A RESUMED under the owner’s subsequent continuous-execution instruction. Historical G5 FAIL retained below; current corrected runtime acceptance pending. No acceptance/DONE claimed.
Baseline live main: `ef286987c3bc1422b31a8a576de7a473dabf17cf`.
Fresh isolated branch `codex/cr0102-quality-sampling-owner`, `/private/tmp/agro-cr0102-quality-owner`; original dirty checkout preserved.

## Authority and preimplementation G0 — PASS

DOC50 execution > DOC48 scope > DOC47 ownership > DOC49 graph; DOC39 sampling and DOC34/24 spatial contracts. REV47-004/CR47-001 keep canonical Sample/custody in Quality. No latest-document-wins. Frozen WP037/WP051 manifests, dependencies, releases and exit criteria unchanged. No WP050 satisfaction, WP051 execution/completion or Phase B claimed.

Owner approved exact amendment [7999792301](https://github.com/loktevila658-spec/agro-platform/issues/99#issuecomment-7999792301) before code: [approval7999997641](https://github.com/loktevila658-spec/agro-platform/issues/99#issuecomment-7999997641). Exact86-path union and sequential Phase A prerequisite before037 G0/050, narrowed SOIL/PLANT owner, PUBLIC publication, full gates and exclusions accepted. Phase A has no self-provider prerequisite. Core remains LOCAL_PRIMARY with existing SyncService transaction/receipt/feed, File ownership, current permissions and immutable audit/outbox.

All following implementation/report merge SHAs are independently verified ancestors of baseline. Each exact run independently verified event=push, matching headSha, conclusion SUCCESS, all then-required jobs SUCCESS. CRs40/50/62/65/72/84 independently CLOSED/COMPLETED. Completion Reports017/020/025/026/028/030 present. Historical report activation conditions were resolved by observed completed governance/merge evidence, not static NOT_STARTED or general CI.

| WP | Merge SHA | Exact push run | Successful jobs |
|---|---|---|---|
| 017 implementation | 99041cf69721040a9749b9d7cfca726ff7fea8c3 | 38669122765 | 7/7 |
| 017 report | dfa7bb060eafaae579a1b0f90a1ada43e889fae1 | 38669533575 | 7/7 |
| 017 final report43 | 99c3f8b599c71d4c1b70abe4950bb654f66b4490 | 38669938779 | 7/7 |
| 020 implementation/report | d20c5fc2142eeefcc2892f10320ffb46273ff07c | 40724649127 | 8/8 |
| 025 implementation | 73591bc241a4a64d76cbf62cd32dd87259ec2216 | 41355973494 | 8/8 |
| 025 final report | 0ba90c70cb2b88556c3c01165fb2ec14ba44b476 | 41492980286 | 8/8 |
| 026 corrective implementation | 97574a4768085ec8e9c72bc96dd7372527f356f5 | 41516292979 | 8/8 |
| 026 report | 92b6a5318a526d8ac7ba58dbac0305112dbc3fb8 | 41520797527 | 8/8 |
| 028 implementation | 5a9afb7bb47ceaca678cf67028ff308df2547793 | 41689928078 | 8/8 |
| 028 report | 5df078ef543d7dfda0ae3ddee8f85404de1fe9de | 41701826258 | 8/8 |
| 030 implementation | 7ebbd39b4b91cf877c733cc9ff65c3ebf8ee4246 | 43329158307 | 8/8 |
| 030 report | 7da00394191352fc4ff6005450c44684d948a652 | 43337488489 | 8/8 |

Baseline schema22, compiled API src-only registration, existing API test/*.test.mjs and CI8 jobs retained. Migration23 path unoccupied; approved24 remains reserved for B. Farm pinned context, GIS approved geometry and MasterData transaction-bound UnitOfMeasure query exist. Quality must consume those public services, not foreign SQL. Sync has transaction-bound handlers, current authorization before replay, receipt/version/savepoint/feed; Files policies and binary upload queue stay owner-controlled. Identity Tags initially Material-only; explicitly approved additive QualitySample registration and DB type constraints needed. No package/compiler/test-glob/workflow/generator changes.

## Gates

G0 PASS before code as above. G1–G12 pending; tests/CI/merge not yet accepted. Phase B remains blocked until actual Phase A acceptance, ordinary merge and exact merge-SHA CI. Any mandatory gate failure stops execution and is recorded without substituted evidence.


## Mandatory stop — G5 FAIL

Owner instruction: stop at a failed mandatory gate and record evidence. Implementation has stopped; no correction/retry/Phase B/PR/merge/closeout is performed after this finding. The86-path approval remains valid and no new permission block is claimed.

The current QualitySamplingService.action accepts aggregate type `QualitySample`, with the sample UUID. QualitySamplingSync.offlinePolicy emits finite owners `QualityFieldSeason:<fieldSeasonId>`. Existing mobile CommandDraft.ownerRef is exactly `<aggregateType>:<aggregateId>`, and CommandQueue.enqueue requires exact membership in grant.allowedOwners. Therefore an offline-created sample UUID cannot be enqueued under the implemented grant; changing its aggregate to QualityFieldSeason is rejected by the implemented owner. This is an implementation binding defect, not an unavoidable framework limit or missing owner approval.

A deterministic source-contract check read those four actual files, verified each restriction, and failed assert.equal on the produced namespace references (exit1). It establishes an explicit contract incompatibility; it is **static evidence**, not a Flutter/native/runtime execution claim. Raw log: `/private/tmp/wp49-037-governance/PHASE_A_G5_OFFLINE_CONTRACT_FAILURE.log`. Required G5 compatibility is FAIL and G8 is unverified. No source test assertion or shared sync contract was weakened, no wildcard/unlimited grant, permissive policy or fake provider was substituted.

Red fixtures existed before implementation; their expected initial missing-module RED was retained. No unit GREEN, complete build/typecheck, migration, real Postgres/HTTP, codegen or native acceptance is claimed. Dependency setup attempts: offline install lacked package-mirror metadata; online frozen install timed out fetching pinned packages; filtered offline install linked cached packages but again rejected missing metadata. The API build invocation attempted dependency preparation and was explicitly interrupted with SIGINT/exit130 at the mandatory gate stop; TypeScript compilation did not run or pass. No dependency process was left running by that invocation. No lockfile/package/compiler/glob/generator/CI path changed.

### Final observed ledger at stop

| Gate | Actual status |
|---|---|
| G0 | PASS before Phase A code; exact12 dependency push runs/ancestry/completed CRs and approval recorded above |
| G1 | NOT ACCEPTED; no successful complete build/typecheck/static gate |
| G2 | NOT RUN; additive23 SQL is a draft and has not been applied/accepted |
| G3 | NOT ACCEPTED; preimplementation red fixtures only, no GREEN claim |
| G4 | NOT RUN; no real owner/Postgres/HTTP acceptance |
| G5 | FAIL; explicit finite-grant/aggregate reference incompatibility |
| G6 | NOT RUN; draft receipts/audit/outbox not transactionally accepted |
| G7 | NOT RUN; draft policy/party/tenant checks not accepted |
| G8 | NOT RUN; current contract incompatibility blocks offline capture |
| G9 | NOT RUN; draft immutable storage/provenance not accepted |
| G10 | NOT RUN; no accepted deterministic canonical handoff scenario |
| G11 | NOT RUN; no security/performance acceptance |
| G12 | NOT MET; no implementation PR, tested head/merge/exact CI, accepted report or CR closeout |

### Partial changed paths, all within approved Phase A envelope

- `apps/api/src/app.module.ts`
- `apps/api/src/modules/events/events.types.ts`
- `apps/api/src/modules/events/outbox-dispatcher.service.ts`
- `apps/api/src/modules/identity-tags/identity-tags.module.ts`
- `apps/api/src/modules/identity-tags/identity-tags.payload.ts`
- `apps/api/src/modules/identity-tags/identity-tags.service.ts`
- `apps/api/src/modules/identity-tags/identity-tags.types.ts`
- `apps/api/src/modules/quality/quality-sampling.contract.ts`
- `apps/api/src/modules/quality/quality-sampling.controller.ts`
- `apps/api/src/modules/quality/quality-sampling.module.ts`
- `apps/api/src/modules/quality/quality-sampling.registry.ts`
- `apps/api/src/modules/quality/quality-sampling.repository.ts`
- `apps/api/src/modules/quality/quality-sampling.service.ts`
- `apps/api/src/modules/quality/quality-sampling.sync.ts`
- `apps/api/src/modules/quality/quality-sampling.types.ts`
- `apps/api/src/modules/quality/quality-sampling.validation.ts`
- `apps/api/test/quality-sampling.unit.test.mjs`
- `database/migrations/0023_quality_sampling.sql`
- `tests/evidence/CR0102_QUALITY_SAMPLING_OWNER_ACCEPTANCE.md`

Source remains isolated in `codex/cr0102-quality-sampling-owner`; no commit or implementation publication/PR/merge. Live main remains `ef286987c3bc1422b31a8a576de7a473dabf17cf`. Both frozen manifests are byte-identical to baseline. Original dirty checkout preserved. Phase B, WP038, general LIMS and the remainder of WP051 not started. CR99 stays OPEN with scope/amendment APPROVED and execution unaccepted. This is a stop/acceptance ledger, not successful Completion evidence.


## Continuous execution resume — current status

Owner explicitly resumed the existing19 changes and approved fixing within the published86-path union, including the preferred preallocated sample UUID/current survey/geometry/finite-grant checks. Live main remains the same baseline; published amendment matrix and approval were fetched directly from CR99 and the19 partial paths matched its Phase A subset. No clone/reset/archive or frozen-manifest change.

The historical G5 stop above is an event ledger, not the current implementation state. Its exact source mismatch has been corrected: grants now enumerate exact QualitySample UUIDs from trusted bounded current planned-sample authorizations. Existing queue/Sync exact-owner matching is unchanged. Existing signed platform envelope travels in owner provenance; server verifies its signature with standard Node Ed25519 verification, identity/owner/command/expiry and current plan revocation/context/revision/survey/geometry, including before receipt replay. No new cryptographic protocol, wildcard grant or permissive policy. Trusted plan policy is default-empty and production permissions stay default-deny. New plan/provenance semantics are owner-specific, explicitly requested by the resumed user instruction.

Observed local checks: direct pinned API TypeScript build and typecheck successful; architecture11/11; targeted domain/signed-grant/QR/schema/permissions/migration/contracts/root checks57/57 before one additional QR roundtrip fixture; generated drift PASS; secret scan zero findings. Historical targeted attempt failed only exact expected inventories/order after additive API/permissions; these were extended with explicit new entries while every old assertion was retained, then all57 passed. No source effect/DB/native PASS inferred from these local checks. The new actual PostGIS/Sync/HTTP/owner/QR/outbox/concurrency integration fixture awaits hosted execution. Docker daemon socket absent locally; no repeated Compose retry or fake DB provider used.

Dependency setup recovered with a normal online frozen-lockfile filtered install, including supply-chain policy check; no security policy was disabled. The earlier interrupted/time-out/offline metadata failures remain historical. Local API scripts use the installed pinned TypeScript binary; full workspace/real migrations/native acceptance must be observed in exact-head hosted CI. Phase B is still unstarted and G12 still pending.
