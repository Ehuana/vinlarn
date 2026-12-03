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

`server/preview.js#getOrBuildPreview`, in order:

1. **Validate** ISO 3779: 17 chars, no I/O/Q, mod-11 check digit at position 9.
   All 3 demo VINs carry a correct check digit, so no bypass exists or is needed.
2. **Step A — cache.** `vin_reports` (a paid report already exists → specs and
   counts from it, $0), then `vin_previews` (fresh within `PREVIEW_TTL_DAYS`).
3. **Steps B + C in parallel** (`Promise.allSettled`):
   - **B:** NHTSA vPIC `decodevinvalues` → year, make, model, trim, body, engine,
     drive, fuel, plant country. Soft-fails to `null`.
   - **C:** `adapter.checkAvailability(vin)` across the provider chain → `hasRecords`
     and counts (title records, odometer readings, auction sales, photos).
4. Merge (provider hint first, NHTSA fills the gaps), cache in `vin_previews`, and
   return. **No severities, brands or findings ever leave this tier.**

Degradation rules:

| Situation | Result |
|---|---|
| D1 missing / migrations not applied | Cache skipped with one console warning; preview still returns 200 |
| NHTSA down | Vehicle fields come from the provider hint only |
| Primary provider down, 401, unknown id, or circuit open | Next provider in the chain |
| Not production, no mock provider in the chain | `mock` is appended as the last resort |
| Every provider failed | Stale `vin_previews` row if any, otherwise `502 UPSTREAM_UNAVAILABLE` |
| Provider says "no records" | `200` with `hasRecords:false`; the UI names the decoded car and says nothing was charged |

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
