# CR0102 — early Quality sampling owner

Approved amendment7999792301 / owner approval7999997641 extracts only SOIL/PLANT identity,
custody and receiving-lab receipt before WP037 and050. DOC50 execution > DOC48 scope >
DOC47 REV47-004/CR47-001 ownership > DOC49 graph; DOC39 §§7/20/22, Q39-020–024/027–029,
096–098/104/107 and AT39-003/005/006 are applied in this narrow context. DOC34 sampling
and DOC24 spatial references apply. This is not completion of WP051. Frozen manifests
and dependencies remain unchanged. No general LIMS, results/disposition/hold/COA,
aliquot/composite, grain or post-receipt testing/retention/disposal workflow.

`quality-sampling/1` owns one canonical stable UUID/human identifier, original sample,
append-only custody/exception history, current version/head and immutable receipts,
audit/provenance/outbox. Only Quality writes Quality storage. Consumers call the typed
transaction-bound application port with a real PoolClient; they own COMMIT/ROLLBACK.
A transaction-local effect is not a committed receipt. Existing SyncService handles
registered identities/devices, current authorization on replay, version conflicts,
receipts/feed, and separate Files-owned attachment intents/upload/scanning.

CreateSample records a manual SOIL/PLANT collection with separately retained planned
and actual location/time. RecordCustodyEvent records explicit sealing/handover,
transport reception and lost/damaged/tampered exceptions. Initiating a handover keeps
the sender as custodian until an authorized receiver accepts. ReceiveSample alone
accepts lab receipt; a LAB party cannot use the generic transport-received event.
A second receipt, invalid chain, changed identity/context or historical overwrite is
rejected. No seal/quantity/container/depth/unit/receipt-condition policy is inferred;
immutable explicit profile and public Farm/GIS/UOM owner references are required.
Missing deployment policies/parties deny. Receipt is Local-online; WAN is not needed.

## Exact finite offline authorization

The historical G5 defect was a mismatch between field-scope grants and sample
aggregates. Shared Sync/queue rules are unchanged. Trusted `plannedSamples` policy
resolves a bounded current authorization for each preallocated sample UUID, actor,
device, organization, FieldSeason/Field revisions, approved geometry, survey/plan
version, validity interval and revocation. No installed plan policy means no offline
sample grants. Bootstrap emits only exact `QualitySample:<UUID>` owners, with O1 TTL
clipped to the configured existing maximum and plan expiration. No wildcard or grant
for an unknown future UUID is issued.

The client carries the existing signed envelope in command provenance
`qualityOfflineGrant`, and the immutable prefetched plan in `qualitySamplePlan`.
The server verifies the existing Ed25519 platform envelope using Node's established
implementation and the configured public key (or public key derived from the existing
server signing key). It checks grant identity/time/tenant/user/device/current scoped
plan version/exact owner/command, current lease expiration/revocation, source owner
revisions and latest approved geometry. A stale survey/plan snapshot fails. These
checks also run in handler authorization before platform replay and again before
commit. Current domain and custody-party authorization always applies independently.
No common sync protocol, signed-envelope format, exact-owner queue rule or generic
Sync/Files source path is changed. The new provenance fields belong to this owner.

Offline capture across the fourteen-day baseline requires Local-LAN refresh of the
existing maximum seven-day O1 grants; expired authority never silently extends.
Rejected/conflicting intent remains the existing queue's evidence, never a fake
canonical sample. Optional photo metadata survives deferred/rejected upload. No
physical printer/GPS/QR scanner/AI is a prerequisite. Stable QR resolution uses the
Identity Tags owner and independently checks Quality permissions; QR is no authority.

## Deployment and acceptance limits

QualitySamplingModule installs a real Postgres-backed provider and versioned Sync
handlers, with no permissive production policy or in-memory fallback. Trusted
provisioning must install Quality/Farm/GIS/MasterData/Tag policies, current party and
plan sources, the existing signing configuration and Files storage/scanner ports.
Phase B supplies its actual survey/plan query via the owner policy boundary; no
consumer queries foreign tables. Test fixtures install isolated explicit identities,
policy/configuration and planned scopes into the real owner/DB; they establish no
production laboratory/accreditation or deployment claim. New requirements for future
Quality contexts must extend this same owner. Migrations23 and24 remain additive;
old migrations/checksums are immutable. Acceptance evidence is maintained separately
at tests/evidence/CR0102_QUALITY_SAMPLING_OWNER_ACCEPTANCE.md.
