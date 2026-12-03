# VIN lookup architecture — 2 tiers, one adapter interface

Status: tiers 1 and 2 and the adapter interface are built and tested. The
`mock` adapter is live. `nmvtis_*` and `broker_*` are specified below but not
written; they need a contract, API docs and keys (PLAN §8 Q2).

## Where the code lives (and why not `functions/lib/`)

Cloudflare Pages turns **every** file under `functions/` into a public route,
so `functions/lib/vin-provider.js` would be served as `/lib/vin-provider`.
Shared logic therefore lives in `server/` (AGENTS.md §4), and `functions/`
holds only thin route handlers.

| Piece | File |
|---|---|
| Free preview route | `functions/api/preview.js` → `server/preview.js` |
| Adapter registry, failover, circuit breaker | `server/providers/index.js` |
| Contract: schema version, brand codes, error classes | `server/providers/contract.js` |
| Mock adapter (3 demo VINs) | `server/providers/mock.js` + `fixtures/` |
| Skeleton for a real adapter | `server/providers/_template.js` |
| NHTSA vPIC decode (free, no key) | `server/nhtsa.js` |
| Paid fulfilment (full report, flags, summary, cache) | `server/fulfill.js` |

## Tier 1 — free preview: `GET /api/preview?vin=`

`server/preview.js#getOrBuildPreview`. Every VIN first passes ISO 3779
validation: 17 characters, no I/O/Q, and a mod-11 check digit at position 9.
All 3 demo VINs have a correct check digit, so there is no bypass. Then:

1. **Cache.** If `vin_reports` already holds a paid report for the VIN, the
   preview comes from it, and that report can be sold again at $0. Otherwise
   a fresh `vin_previews` row is used, but only one from the same kind of
   source: demo rows answer only demo VINs, and broker rows answer only while
   a broker is connected.
2. **Three paths:**

| Path | When | Preview | Checkout |
|---|---|---|---|
| **1 · Demo** | One of the 3 fixture VINs and `DEMO_MODE=true` | NHTSA + mock provider in parallel; findings count shown | Works end to end (simulated KHQR, demo report) |
| **2 · Not a real vehicle** | Check digit valid, but NHTSA returns no make **or** no model year | `400 INVALID_VIN`, reason `notfound` (km + en message) | Blocked: checkout builds the same preview first |
| **3 · Real vehicle** | NHTSA returns make **and** model year | NHTSA specs. With a live broker: its record counts. Without one: `hasRecords:null`, `source:"nhtsa"`, `reportAvailable:false`, not cached | With a live broker: normal. Without one: `503 REPORTS_NOT_CONNECTED`; no order and no KHQR are created, and the UI shows an inline notice |

A broker counts as "live" when `liveReportsAvailable(config)` is true:
`VIN_PROVIDER_PRIMARY` (or `_FALLBACK`) names a **registered, non-mock**
adapter **and** `VIN_API_KEY` (alias of `VIN_PRIMARY_API_KEY`) is set. No
real adapter exists yet, so today this is always false.

NHTSA decodes **patterns** (maker code, model year, plant); it does not check
that a car with this exact serial was ever built or registered. A made-up
serial on a real maker prefix with a correct check digit therefore passes
path 3. Only a paid broker lookup can tell those apart; path 3 is honest
about this because it never shows findings or takes payment without a broker.

**No severities, brands or findings ever leave this tier.**

Degradation rules:

| Situation | Result |
|---|---|
| D1 missing / migrations not applied | Cache skipped with one console warning; preview still returns 200 |
| NHTSA down, demo VIN | Vehicle fields come from the provider hint only |
| NHTSA down, any other VIN | Stale usable cache row, else `502 UPSTREAM_UNAVAILABLE`. Never reported as "invalid" |
| Primary provider down, 401, unknown id, or circuit open | Next provider in the chain |
| Not production, demo VIN, no mock provider in the chain | `mock` is appended as the last resort (never for real VINs) |
| Every provider failed | Stale usable `vin_previews` row, else `502 UPSTREAM_UNAVAILABLE` |
| Live broker says "no records" | `200` with `hasRecords:false`; the UI names the decoded car and says nothing was charged |

## Tier 2 — paid full report (only after payment is confirmed)

An order reaches `PAID` in one of two ways: in `bakong` mode, the status poll
asks Bakong; in `psp` mode, the HMAC-verified `POST /api/webhook/khqr`. Only
then does `server/fulfill.js` run:

1. `vin_reports` hit → reuse it ($0 broker, $0 LLM).
2. Otherwise `adapter.fetchReport(vin)` → `{ raw, providerRef }` across the chain.
3. `adapter.normalize(raw, vin)`, a **pure** function, → VinLarn schema v1.0.
   The raw payload never reaches the browser; it can be archived to R2
   (`raw/<provider>/<vin>/<ts>.json`).
4. Merge NHTSA fields, run the deterministic flags engine (`server/flags.js`),
   validate against the contract (`assertNormalized`).
5. Generate the bilingual km + en summary **once** (Claude, or the template
   fallback), store everything permanently in `vin_reports`, and mark the order
   `FULFILLED`.

### Adapter interface

Your `fetchFullReport(vin)` is deliberately split in two: `fetchReport` does
the I/O and `normalize` is pure. `normalize` can then be unit-tested against
saved fixtures, with no network and no keys.

```js
export default {
  id: "nmvtis_vinaudit",          // value used in VIN_PROVIDER_PRIMARY / _FALLBACK
  label: "NMVTIS (via VinAudit)", // shown in report "Data source"; never the broker's logo
  costs: { availabilityMicros, reportMicros },
  async checkAvailability(vin, config, log) { /* -> { hasRecords, counts, vehicleHint } */ },
  async fetchReport(vin, config, log)       { /* -> { raw, providerRef } */ },
  normalize(raw, vin, { fetchedAt })        { /* -> contract v1.0 minus flags/verdict/summary/meta */ }
};
```

Errors the chain understands, from `contract.js`:

- `ProviderUnavailableError`: network failure, 5xx, 429 or timeout (15 s). Fails over.
- `ProviderAuthError`: 401/403 or a missing key. Fails over.
- `ProviderBadResponseError`: the response doesn't parse or doesn't match the schema. Fails over.
- `ProviderNoRecordsError`: the broker has no records for this VIN. The chain stops and returns `hasRecords:false`, unless `FALLBACK_ON_EMPTY=true`.

### Adapters

| id | Source | State | Notes |
|---|---|---|---|
| `mock`, `mock2` | `fixtures/*.json`: clean Prius, salvage + flood Lexus RX 350, rollback Camry | **Live** | Refused in production by `server/env.js` |
| `nmvtis_vinaudit` / `nmvtis_clearvin` | NMVTIS-approved REST JSON | Specified | Key in `VIN_PRIMARY_API_KEY` (`.dev.vars` / Pages secret). Missing key → `ProviderAuthError` → next in chain |
| `broker_html` | `/api/check` + `/api/report` endpoints that return HTML | Specified, **not recommended** | See the warning below |

To add one: copy `_template.js`, implement the three methods, add it to
`defaultRegistry` in `server/providers/index.js`, save one real response
(redacted) under `tests/fixtures/`, and add a `normalize` test next to
`tests/normalize.test.mjs`.

**`broker_html` warning.** Parsing another site's HTML report means scraping a
product you don't have a data contract for. It usually breaks that site's terms
of service. It breaks silently whenever their markup changes. And it can carry
their trademarks and data rights into your report. Build it only with written
permission from the source. If you do:

- Parse on the server, inside `fetchReport`.
- Keep only the fields the schema needs; drop names, logos and their wording.
- Have `normalize` fail closed (`ProviderBadResponseError`) when an expected
  element is missing, instead of returning a half-empty "clean" report.

## Running locally with no API keys

```powershell
npx --yes wrangler@4.170.0 d1 migrations apply vinlarn --local
```

```powershell
npx --yes wrangler@4.170.0 pages dev --port 8788
```

- Do **not** pass `.` to `pages dev`. `wrangler.toml` already sets
  `pages_build_output_dir = "./public"`, and `.` would serve the whole repo
  (`server/`, `docs/`, `functions/` source) as static files.
- There is no `schema.sql`. The schema is `migrations/0001_init.sql`, applied
  by the migrations command above, which records what has already run.
- `.dev.vars` needs only `KHQR_WEBHOOK_SECRET`, `IP_HASH_SALT` and
  `ADMIN_TOKEN`. No broker or Anthropic key is required: the provider is `mock`
  and `LLM_ENABLED=false`.
- If the migrations step is skipped, the preview still works. Checkout returns
  `503 DB_NOT_READY`, and the dev server prints the command to run.

Checks:

```powershell
curl.exe -s "http://localhost:8788/api/preview?vin=JTDKN3DU4L1234567"
```

```powershell
node --test tests/*.test.mjs
```

```powershell
node scripts/smoke.mjs http://localhost:8788 --phase 3
```
