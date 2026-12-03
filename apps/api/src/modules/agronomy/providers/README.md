# Weather and GDD provider application service

WP49-035, DOC50 > DOC48 > DOC47 > DOC49. Scope CR95 explicitly approves
compiled paths without editing the frozen `/apps/api/modules/agronomy/providers`.
DOC34 §13–14, AGR34-072–078/082–083 and AT34-029–033 govern this slice;
DOC13 §14 governs source/model/run provenance and DOC10 governs business dates.

`WeatherModule` is wired into the real API and exports server-only WeatherService
and WeatherRegistry. There is no HTTP endpoint, scheduler, production adapter,
credential, tariff or policy seed. Existing ProvidersService and its immutable
`external-provider/1` contract supply replaceable weather read ports. Test ports
are explicitly fixture-only. A production deployment must supply separately
approved provider access/license, current authorization and configuration through
the established trusted composition contracts. Manual agronomy has no dependency
on their availability. No diagnosis, risk, recommendation, phenology or operation
fact is inferred here. No satellite/remote-sensing or later WP is implemented.

## Explicit policy and time basis

WeatherRegistry defaults deny. Trusted composition installs once: current
organization-scoped authorization, transaction-bound approved configuration,
Org owner query authorization context and trusted server clock. It must resolve
an actually approved Crop/Variety/Policy configuration for that exact FieldSeason,
including crop identity/revision and approval reference. Client commands cannot
supply policies, thresholds, timezones, coordinates or conversions.

Only `daily-minmax-positive-excess/1` is supported:
`GDD_day = max(0, (Tmax + Tmin)/2 - Tbase)`; period result is its daily sum.
Parameters have no defaults: explicit Tbase, caps=null, temperature/result units,
provider/profile/API/model/resolution/daily timezone and variable bindings,
approved affine conversion scale/offset/reference for each accepted unit,
maxAgeMs and timeoutMs. Every missing/invalid policy fails closed. Non-null caps
are rejected because this profile does not define clipping semantics. No
biological thresholds or crop/phase values are embedded. A policy ID/version
is immutable in durable storage, including after process restart. Changing base
or other parameters requires a new approved version and a distinct result.

Daily variable bindings declare actual daily extrema, aggregated by that source
in the stated timezone; hourly readings cannot be relabelled daily minima/maxima.
Snapshots retain the original source-policy declaration. Conversion is explicit
`normalized = raw * scale + offset`; the target temperature unit must have an
identity mapping. No implicit conversion/rounding or unit inference is used.

Farm owner resolves pinned Field/FieldSeason/AgriculturalSeason revisions, exact
season dates, pinned geometry and Field Site. GIS owner returns the centroid of
that approved immutable geometry with `gis.centroid/1`; centroid is sampling
context, not a guarantee of field coverage or station location. Provider point,
spatial method and resolution retain their own provenance; no unknown station
coordinate/distance/coverage is fabricated. Org owner supplies Site timezone when
linked, otherwise explicit Tenant default. Calendar includes source identity and
fingerprint; IANA timezone is validated. All timestamps remain UTC, while daily
keys use that owner timezone, including DST. Missing geometry/calendar rejects
weather orchestration without changing manual FieldSeason workflows.

## Commands and persistence

Schema21 is additive. Only weather-owned data is mutated. Farm/GIS/Org reads use
permission-checked application queries; no weather foreign-table SQL or writes.
Each command pins actor/input/context before awaits and requires LOCAL_PRIMARY,
current tenant/org permissions, actor-bound idempotency, tenant transaction lock,
immutable approved policy version, transaction, audit and atomic catalogued outbox.
After provider awaits, current weather and owner permissions/context are checked
again. Query/replay also requires current authorization. Provider queries retain
WP023 default-deny READ before/after await and bounded AbortSignal timeout.
The command holds a transaction across that bounded read; timeout is explicitly
configured, capped at30s; DB queries use5s statement timeout and pool max5.
These are resource limits, not new product latency guarantees.

`ingest` accepts exact profile, HISTORY/FORECAST, UTC range and reason. The facade
validates normalized evidence before any snapshot is persisted. Snapshot records
retain original provider/API/external version/hash/capture/process/retrieval,
model/run/mode/variables/units/point/spatial method/resolution, source policy,
initial freshness, geographic/calendar owner references and server recordedAt.
Future retrieval or future HISTORY observation timestamps are rejected.

Cross-call duplicates use WP023 source identity semantics and a content hash that
excludes retrieval only. Changed content/hash at the same identity is conflict.
First persisted source evidence remains immutable; each accepted ingestion retains
its own retrieval time, fresh evaluation and snapshot links. Distinct late and
out-of-order versions/runs remain separate. No opaque source revision is compared
as a recency number. There is no automatic newest-run/correction selection.

MISSING/ERROR and stable sanitized retry metadata are persisted as ingestion
outcomes with no fabricated observation. No automatic retry loop is introduced.
Freshness is evaluated with trusted time using runAt and explicit maxAgeMs;
retrieval never refreshes old data. Stale evidence remains readable. Snapshot
reads include current freshness under the captured source policy and explicit
supersession links. No Redis/cache or cloud node becomes business authority.

`calculate` requires explicit unique HISTORY snapshot IDs and exact complete
calendar-date interval within the pinned AgriculturalSeason. Each day must have
one unambiguous Tmin/Tmax pair from a single snapshot/run. Missing/null/reversed
extrema, unknown unit, stale/unknown freshness, extra unused inputs, forecast,
superseded input or conflicting days are rejected. No zero fill or interpolation.
Different days may reference explicitly selected different source runs; source
lineage remains exact. Date enumeration uses calendar dates, not24-hour local days.

Every result stores the exact immutable input IDs (also protected by composite
foreign keys), original snapshots/values/source policy/context, applied complete
policy, formula version, conversion provenance, dates/timezone, evaluation time,
per-day normalized extrema and values and total. `calculateGdd` can reproduce that
result offline from retained inputs and the original evaluation time. Replaying a
command returns its original receipt; it does not recalculate with new weather.

`supersede` appends an explicit reasoned source correction between compatible
snapshots from the same seasonal/provider context; source identities must remain
resolvable. Unique old-edge/transaction guards prohibit branches/cycles. Original
weather and prior GDD are retained unchanged. A new product calculation must
explicitly select a current replacement. No delete/purge or retention rule is added.

Versioned metadata events: `weather.ingestion.completed` (including honest
MISSING/ERROR outcomes), `weather.gdd.calculated`, `weather.snapshot.superseded`.
The existing outbox dispatcher and inbox handle retry/replay. No downstream
consumer or public API/OpenAPI change is invented. Canonical event codegen is
regenerated together, including the existing mobile output only.

## Verification and boundaries

Existing API/database test globs and unchanged CI discover all additions.
Unit fixtures cover the authoritative formula, below/at/above base, explicit
conversion, date/DST/leap boundaries, fail-closed policy and missing/stale inputs.
Real PostGIS scenarios exercise Farm/GIS/Org owner binding, persistence/restart,
concurrency, duplicate/out-of-order/conflicting evidence, missing/provider errors,
timeout/revocation, permissions/tenants, correction/reproduction, policy-version
change, rollback at each persistence boundary and actual outbox/inbox retry/replay.
Combined GDD input evidence is capped at1MiB, including context, before calculation;
per-snapshot reads stop as soon as the cumulative limit is exceeded.
Core offline/mobile regressions remain required; no new client capture/sync/UI
is part of this provider service. There is no physical-device or live weather
vendor certification or production configuration/deployment claim.
