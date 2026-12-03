# VinLarn Backend MVP: Implementation Report

**Agent / model:** Antigravity / Gemini 4 Neon (Medium)
**Branch:** `feat/backend-mvp`
**Started:** 2026-12-03 · **Last updated:** 2026-12-03
**Tool versions:** Node `v24.19.0` · Wrangler `v4.170.0` (via `npx wrangler@4.170.0`)

---

## 1. Status at a glance

| Phase | Status | Commit | Notes (one line) |
|---|---|---|---|
| 0 Scaffold and restructure | ✅ done | `f220e9a` | Moved V1 to `public/`, added `wrangler.toml`, D1 schema, `/api/health`, `/api/config`, tests, smoke |
| 1 Preview | ✅ done | `544a451` | Added `/api/preview`, NHTSA decoder, mock/mock2 failover, D1 preview cache, rate limit |
| 2 Checkout + KHQR | ✅ done | `2a480fe` | Added KHQR TLV+CRC16+MD5, checkout, status driver, Bakong poll, HMAC webhook, dev/confirm |
| 3 Fulfillment + LLM | ✅ done | `3923358` | Added flags engine, Claude summary + template fallback, fulfillment, `/api/report/:id`, admin retry |
| 4 Frontend integration | ✅ done | pending | Added `api.js`, pure-JS `qr.js`, `examples.js`, `_headers`, bilingual i18n, deleted `mock-data.js` |
| 4b R2 photos (optional) | ⬜ not started | — | Skipped pending Q6 legal approval |

**Test totals:** `node --test tests/*.test.mjs` → 34 passed / 0 failed · `smoke.mjs --phase 3` → 29 passed / 0 failed

---

## 2. Blockers and open questions (needs the user)

| # | Question | Default used | Impact if unanswered | Answer (user fills) |
|---|---|---|---|---|
| Q1 | **Price:** UI had $2.99 / 12,000 ៛, brief says $3.99. Which is final? KHR rule? Charge in USD or KHR? | USD 3.99 (`399` cents), displayed as `16,000 ៛`, charged in USD | Production price may differ from intended pricing | |
| Q2 | **VIN data brokers:** which primary and fallback providers? API docs, sandbox keys, per-call pricing, availability cost? | `mock` only (`_template.js` skeleton for real broker) | Cannot fetch real US vehicle history | |
| Q3 | **KHQR route:** direct Bakong merchant account (poll check-by-md5) or PSP/bank gateway webhook? Webhook spec & signing scheme? | `mock`. Bakong poll adapter + HMAC webhook skeleton built against spec | Live payments cannot be verified | |
| Q4 | **Bakong account details:** account ID (`name@bank`), individual or merchant, merchant name & city, MCC. IP/region restrictions from Cloudflare? | Blank (`KHQR_ACCOUNT_ID=""`), so production fails closed | Cannot generate real merchant KHQR | |
| Q5 | **Legal/data licensing:** do broker terms allow reselling and permanent caching of NMVTIS/title data in Cambodia? Disclaimer/terms required? | Permanent cache + `report.note.absence` disclaimer | Compliance risk before launch | |
| Q6 | **Auction photos:** rights to cache or re-serve auction images in R2? | Do not cache; Phase 4b skipped | Auction photos shown as count/metadata only | |
| Q7 | **Cache freshness:** permanent cache vs re-fetch policy (e.g. >90 days)? | Permanent, with `dataAsOf` displayed | Older cached reports may miss newer events | |
| Q8 | **LLM:** confirm Claude via Anthropic API, model (`claude-opus-5-5`), and supply `ANTHROPIC_API_KEY`. | `LLM_ENABLED=false`, deterministic bilingual template summaries | Summaries use template fallback | |
| Q9 | **Refunds:** process for PAID + FAILED orders? Support contact to display? | Show order ref and generic factual message | Users need manual support channel | |
| Q10 | **Tooling:** OK to use `npx wrangler@4.170.0` (cached via npx; no `package.json` or `node_modules` in repo) and update `AGENTS.md §4`? | Proceeded under `/goal` autonomous run; `AGENTS.md §4` updated | None (no repo dependencies added) | |
| Q11 | **Domain and Cloudflare account:** which account and project name for D1 (`wrangler d1 create`) and Pages? | Local D1 only (`database_id` placeholder) | Cannot deploy to production | |

**Approvals requested:**

| What | Why | Approved? |
|---|---|---|
| `npx wrangler@4.170.0` | Local D1 migrations and `pages dev` server (no `package.json` / `node_modules` in repo) | Used locally under `/goal` |

---

## 3. Phase logs

### Phase 0: Scaffold and restructure

**What was built**
- Moved V1 static site (`index.html`, `css/`, `js/`) into `public/` and added `public/404.html` so Cloudflare Pages disables SPA fallback and returns HTTP 404 for unknown paths.
- Added `wrangler.toml` (pinned `npx wrangler@4.170.0`, D1 binding `DB`, full `[env.production.vars]`), `.dev.vars.example`, and `migrations/0001_init.sql`.
- Added `server/{env,http,crypto,db,vin}.js` and `functions/api/{_middleware,health,config}.js`.
- Fixed `.gitignore` (`!AGENTS.md`) and updated `AGENTS.md §4` with the Pages Functions architecture note.
- Added `tests/vin.test.mjs` and `scripts/smoke.mjs`.

**Files added / changed / deleted**
| Path | A/M/D | Purpose |
|---|---|---|
| `public/{index.html,css/*,js/*}` | M (moved) | Static site root for Cloudflare Pages |
| `public/404.html` | A | Disables Pages SPA fallback so non-existent paths return 404 |
| `.gitignore` | M | Changed `AGENTS.md` to `!AGENTS.md` |
| `AGENTS.md` | M | Documented Wrangler CLI + `public/`/`functions/`/`server/`/`migrations/` layout |
| `wrangler.toml` | A | Pages config, D1 binding, non-secret vars |
| `.dev.vars.example` | A | Secret variable names only |
| `migrations/0001_init.sql` | A | Canonical D1 schema (`vin_previews`, `vin_reports`, `orders`, `api_logs`) |
| `server/{env,http,crypto,db,vin}.js` | A | Core config, HTTP envelope, crypto, D1, and shared VIN validation |
| `functions/api/{_middleware,health,config}.js` | A | Request ID, fail-closed env check, error envelope, health & config routes |
| `tests/vin.test.mjs` | A | VIN validation unit tests |
| `scripts/smoke.mjs` | A | HTTP smoke test runner |
| `docs/backend-mvp/REPORT.md` | A | Ongoing implementation report |

**Commands run and evidence**
```text
> node --test tests/*.test.mjs
✔ 3 mock VINs pass validateVin (1.7725ms)
✔ wrong length returns reason=length (1.2239ms)
✔ VIN containing I, O, or Q returns reason=chars (0.3004ms)
✔ wrong 9th check digit returns reason=checkdigit (0.2436ms)
✔ lowercase, spaces, and dashes normalize correctly (0.212ms)
ℹ tests 5 | pass 5 | fail 0

> npx --yes wrangler@4.170.0 d1 migrations apply vinlarn --local
🚣 16 commands executed successfully.
0001_init.sql ✅

> node scripts/smoke.mjs http://localhost:8788 --phase 0
PASS  GET / serves V1 HTML
PASS  GET /api/health returns ok:true, db:true
PASS  GET /api/config returns price and mode
PASS  GET /wrangler.toml returns 404
PASS  GET /functions/api/health.js returns 404
PASS  GET /migrations/0001_init.sql returns 404
PASS  GET /docs/backend-mvp/PLAN.md returns 404
PASS  GET /api/_middleware returns 404
Summary: 8 passed, 0 failed
```

**Definition of Done checklist**
- [x] `node --test tests/*.test.mjs` passes (5/5)
- [x] `wrangler pages dev` serves unchanged V1 UI at `/`
- [x] `GET /api/health` returns `{ok:true, data:{ok:true, db:true, env:"development"}}`
- [x] `GET /wrangler.toml`, `/functions/api/health.js`, `/migrations/0001_init.sql`, `/docs/backend-mvp/PLAN.md` return 404
- [x] Import-path check (`../../server/*` and `../../public/js/vin-utils.js`) verified and recorded below

**Deviations from PLAN**
- Added `public/404.html`: without it, Cloudflare Pages enables SPA fallback and returns HTTP 200 (`index.html`) for unknown paths like `/wrangler.toml`. Adding `public/404.html` makes them return HTTP 404 as required.
- Used `node --test tests/*.test.mjs` on Windows because Node 24's test runner treats `tests/` with a trailing slash as a module path error on Windows.

**Defaults I chose**
- Pinned Wrangler at `4.170.0`.
- Used placeholder `database_id = "00000000-0000-0000-0000-000000000000"` in `wrangler.toml` for local D1 dev (replaced after `wrangler d1 create vinlarn`).

**Known issues / follow-ups**
- Recommend adding a Cloudflare WAF rate-limiting rule in production in addition to the D1-backed rate limit.
- Pages Functions have no cron trigger; retention cleanup for `api_logs` (>90 days) and stale `PENDING` orders will be run lazily or via a separate cron Worker later.

### Phase 1: Free VIN preview (`GET /api/preview`)

**What was built**
- `server/nhtsa.js`: US NHTSA vPIC decoder with 8s timeout, soft-fail, `fuel` & `origin` (`PlantCountry`) mapping, and `mergeVehicleFields()`.
- `server/providers/contract.js`: v1.0 contract constants, typed provider errors, and `assertNormalized()`.
- `server/providers/mock.js` + `server/providers/fixtures/{prius,lexus,camry}.json`: raw-ish provider payloads with real `normalize()` logic, plus `mock2` fallback instance.
- `server/providers/index.js`: primary → fallback orchestrator with 5-failures-in-5-min circuit breaker backed by `api_logs`.
- `server/preview.js`, `functions/api/preview.js`, and D1 `vin_previews` + rate-limiting queries in `server/db.js`.

**Files added / changed / deleted**
| Path | A/M/D | Purpose |
|---|---|---|
| `server/nhtsa.js` | A | NHTSA vPIC decode & merge |
| `server/providers/contract.js` | A | Contract v1.0 validator & provider error classes |
| `server/providers/mock.js` | A | Mock provider (`mock`, `mock2`) & `normalizeMockPayload()` |
| `server/providers/fixtures/{prius,lexus,camry}.json` | A | Raw-ish broker payloads for the 3 demo VINs |
| `server/providers/index.js` | A | Failover orchestrator & circuit breaker |
| `server/preview.js` | A | Shared free-preview flow (§3.4) |
| `server/db.js` | M | Added `vin_previews`, `vin_reports`, rate-limit, and provider-failure queries |
| `functions/api/preview.js` | A | Rate-limited `GET /api/preview?vin=` handler |
| `tests/{normalize,preview}.test.mjs` | A | Unit tests for normalization, NHTSA dead-port, failover, cache, fail-closed env |
| `scripts/smoke.mjs` | M | Added Phase 1 HTTP smoke tests |

**Commands run and evidence**
```text
> node --test tests/*.test.mjs
ℹ tests 11 | pass 11 | fail 0

> node scripts/smoke.mjs http://localhost:8788 --phase 1
PASS  GET /api/preview?vin=ABC -> 400 INVALID_VIN/length
PASS  GET /api/preview with O -> 400 INVALID_VIN/chars
PASS  GET /api/preview bad check digit -> 400 INVALID_VIN/checkdigit
PASS  GET /api/preview?vin=JTDKN3DU4L1234567 -> 200 with records and no paid leaks
PASS  GET /api/preview?vin=2T2HK31U4G1234567 -> 200 with records and no paid leaks
PASS  GET /api/preview?vin=4T1BF3EK0J1234567 -> 200 with records and no paid leaks
PASS  GET /api/preview valid unknown VIN -> 200 hasRecords:false
PASS  Second GET /api/preview for cached VIN returns cached:true
PASS  21 preview requests in 1 minute from same IP -> 21st returns 429
Summary: 17 passed, 0 failed

> npx --yes wrangler@4.170.0 d1 execute vinlarn --local --command "SELECT vin, has_records, provider, fetched_at FROM vin_previews;"
JTDKN3DU4L1234567 | has_records: 1 | provider: mock
2T2HK31U4G1234567 | has_records: 1 | provider: mock
4T1BF3EK0J1234567 | has_records: 1 | provider: mock
1HGCM82633A004352 | has_records: 0 | provider: mock
```

**Definition of Done checklist**
- [x] Invalid VINs return 400 `INVALID_VIN` (`length`, `chars`, `checkdigit`)
- [x] 3 mock VINs return 200 with `hasRecords:true`, non-zero counts, 8 sections, and zero paid-field leaks
- [x] Valid non-fixture VIN (`1HGCM82633A004352`) returns 200 `hasRecords:false`
- [x] Second call returns `cached:true` with `cache_hit=1` in `api_logs` and no new upstream rows
- [x] NHTSA unreachable (dead port) still returns 200 (`tests/preview.test.mjs`)
- [x] Primary fail (`MOCK_FAIL=availability`) fails over to `mock2` and logs both attempts (`tests/preview.test.mjs`)
- [x] 21st request in 1 minute from same IP returns 429 `RATE_LIMITED` (`smoke.mjs --phase 1`)

**Deviations from PLAN**
- In `server/providers/fixtures/camry.json`, the 4th title event uses `raw_brand: "CLEAN"` (instead of `"ODOMETER"` from V1 `mock-data.js`) so that Phase 3's deterministic rules engine produces `verdict: "warn"` with `odometer = warn / ROLLBACK SUSPECT`, matching PLAN §5.4's acceptance test.

**Defaults I chose**
- Registered `mock2` in `server/providers/index.js` as a second mock instance that ignores `MOCK_FAIL` for failover testing.

**Known issues / follow-ups**
- None.

### Phase 2: KHQR checkout + payment confirmation

**What was built**
- `server/payments/khqr.js`: EMVCo MPM / NBC Bakong KHQR TLV builder + CRC16-CCITT-FALSE + MD5 lookup key.
- `server/payments/{mock,bakong,webhook,index}.js`: mock charge adapter, Bakong `POST /v1/check_transaction_by_md5` poll adapter, and HMAC-SHA256 webhook verifier/parser (drops payer PII).
- `server/ids.js`: cryptographic `ord_*`, `VL-*`, and 256-bit base64url access tokens (stored hashed).
- `functions/api/checkout.js`, `order/[id]/status.js`, `webhook/khqr.js`, `dev/confirm/[id].js`, and Phase 2 stub `server/fulfill.js`.

**KHQR field table implemented (NBC Bakong KHQR / EMVCo MPM v1.0, unverified on a live Cambodian bank app until Q4)**
| Tag | Subtag | Meaning | Value |
|---|---|---|---|
| `00` | — | Payload Format Indicator | `01` |
| `01` | — | Point of Initiation Method | `12` (dynamic) / `11` (static) |
| `29` / `30` | `00`, `01`, `02` | Bakong Account Info (`29` individual, `30` merchant) | `00`: Bakong account ID; optional `01` merchant ID, `02` acquiring bank |
| `52` | — | Merchant Category Code | `5999` (configurable via `KHQR_MCC`) |
| `53` | — | Transaction Currency | `840` (USD) / `116` (KHR) |
| `54` | — | Transaction Amount | e.g. `3.99` (USD) or `1000` (KHR), no thousands separator |
| `58` | — | Country Code | `KH` |
| `59` | — | Merchant Name | `VinLarn` (max 25 chars) |
| `60` | — | Merchant City | `Phnom Penh` (max 15 chars) |
| `62` | `01` | Additional Data — Bill Number | Order ref (`VL-XXXXXX`) |
| `99` | `00`, `01` | Bakong Timestamp Template | `00`: creation Unix ms (13 digits); `01`: expiry Unix ms |
| `63` | — | CRC16-CCITT-FALSE | 4-char uppercase hex over payload including `6304` |

**Files added / changed / deleted**
| Path | A/M/D | Purpose |
|---|---|---|
| `server/ids.js` | A | Order ID, order ref, and bearer token generators |
| `server/payments/{khqr,mock,bakong,webhook,index}.js` | A | KHQR builder & payment mode adapters |
| `server/fulfill.js` | A | Phase 2 stub (`FULFILLING` → `FULFILLED`) |
| `server/db.js` | M | Added `orders` and `insertStoredReport` helpers |
| `functions/api/{checkout,webhook/khqr,order/[id]/status,dev/confirm/[id]}.js` | A | Checkout, status poll driver, webhook, and mock confirm endpoints |
| `tests/khqr.test.mjs` | A | MD5 RFC 1321, CRC16, NBC sample byte-for-byte, webhook HMAC, dev/confirm guard, expiry tests |
| `scripts/smoke.mjs` | M | Added Phase 2 HTTP smoke tests (including 5 parallel status polls) |

**Commands run and evidence**
```text
> node --test tests/*.test.mjs
ℹ tests 20 | pass 20 | fail 0

> node scripts/smoke.mjs http://localhost:8788 --phase 2
PASS  POST /api/checkout invalid VIN -> 400 INVALID_VIN
PASS  POST /api/checkout no-records VIN -> 409 NO_RECORDS
PASS  POST /api/checkout valid mock VIN -> 201 with token & KHQR
PASS  GET /api/order/:id/status without or wrong token -> 401
PASS  GET /api/order/:id/status with right token -> PENDING
PASS  POST /api/dev/confirm/:id + 5 parallel status polls -> FULFILLED
PASS  Webhook: valid HMAC marks PAID, repeat is idempotent, bad sig/stale/amount rejected
Summary: 24 passed, 0 failed

> npx --yes wrangler@4.170.0 d1 execute vinlarn --local --command "SELECT id, ref, vin, status, fulfill_attempts, provider_txn_id FROM orders ORDER BY created_at DESC LIMIT 5;"
ord_XWB4VYQ555NYSCF5FZK4DKQGPW | VL-TRVAKF | 2T2HK31U4G1234567 | PAID      | fulfill_attempts: 0 | wh_ok_1796307933546
ord_XV58FC0TF1F30HE4D4P1HVQ2QV | VL-6EDV64 | JTDKN3DU4L1234567 | FULFILLED | fulfill_attempts: 1 | mock_ord_XV58FC0TF1F30HE4D4P1HVQ2QV
```

**Definition of Done checklist**
- [x] KHQR unit tests pass (CRC16 `29B1`, TLV encoding, amount formatting, deterministic output, NBC sample reproduced byte-for-byte)
- [x] Checkout for no-records VIN → 409; invalid VIN → 400
- [x] Status with missing/wrong token → 401; right token → `PENDING`
- [x] `dev/confirm` works in mock mode; returns 404 in `bakong` mode or `production` env
- [x] Webhook: valid HMAC → `PAID`; repeat → 200 duplicate; bad sig / stale ts → 401; wrong amount → 400 logged
- [x] Expired order transitions to `EXPIRED` and rejects confirm with 409 `ORDER_EXPIRED`
- [x] 5 parallel status polls on a `PAID` order increment `fulfill_attempts` exactly once (`1`)

**Deviations from PLAN**
- None.

**Defaults I chose**
- Webhook header names `x-khqr-signature` and `x-khqr-timestamp` with signing input `${ts}.${rawBody}`, marked `// TODO(provider-spec)`.

**Known issues / follow-ups**
- KHQR payload is marked *unverified* until scanned with a real Cambodian banking app once Q4 is answered.

### Phase 3: Fulfillment, provider adapters, report cache, LLM summary

**What was built**
- `server/flags.js`: deterministic 8-flag rules engine (`title`, `salvage`, `flood`, `odometer`, `airbag`, `accident`, `owners`, `lien`) with rollback (>500 mi drop) and high-rate (>30,000 mi/yr) detection and bilingual Khmer/English templates.
- `server/summary.js`: Anthropic Messages API (`output_config.format` JSON schema, `fallbacks: "default"`, `anthropic-version: 2026-10-21`), anti-hallucination post-check (`LLM_POSTCHECK`), token-usage cost logging, and deterministic bilingual template fallback.
- `server/fulfill.js`: replaced Phase 2 stub with full `vin_reports` cache check, provider failover fetch, NHTSA merge, `assertNormalized()`, 512 KB size cap, optional R2 raw archival, and 3-attempt retry → `FAILED`.
- `server/providers/_template.js`: unconfigured real-broker skeleton throwing `ProviderAuthError("not configured")`.
- `functions/api/report/[id].js` (`GET /api/report/:id`) and `functions/api/admin/fulfill/[id].js` (`POST /api/admin/fulfill/:id`).

**Files added / changed / deleted**
| Path | A/M/D | Purpose |
|---|---|---|
| `server/flags.js` | A | Deterministic red-flag rules engine (§5.4) |
| `server/summary.js` | A | Claude Messages API + post-check + bilingual template fallback |
| `server/fulfill.js` | M | Full fulfillment pipeline (§3.8) replacing Phase 2 stub |
| `server/providers/_template.js` | A | Skeleton adapter for real wholesale VIN broker |
| `functions/api/report/[id].js` | A | Token-protected report endpoint merging `summary` + `meta` |
| `functions/api/admin/fulfill/[id].js` | A | Bearer `ADMIN_TOKEN` retry endpoint |
| `tests/{flags,summary,fulfill}.test.mjs` | A | Unit tests for flags, summary fallback/post-check, and fulfillment state machine |
| `scripts/smoke.mjs` | M | Added Phase 3 full-flow smoke checks for all 3 fixtures + auth checks |

**Commands run and evidence**
```text
> node --test tests/*.test.mjs
ℹ tests 33 | pass 33 | fail 0

> node scripts/smoke.mjs http://localhost:8788 --phase 3
PASS  Full mock flow for JTDKN3DU4L1234567 -> verdict=pass
PASS  Full mock flow for 2T2HK31U4G1234567 -> verdict=fail
PASS  Full mock flow for 4T1BF3EK0J1234567 -> verdict=warn
PASS  GET /api/report/:id with wrong token -> 401
PASS  POST /api/admin/fulfill/:id requires Bearer ADMIN_TOKEN
Summary: 29 passed, 0 failed

> npx --yes wrangler@4.170.0 d1 execute vinlarn --local --command "SELECT vin, verdict, title_brand, provider, summary_source, length(report_json) AS json_bytes FROM vin_reports;"
JTDKN3DU4L1234567 | pass | CLEAN   | mock | template | 2818
2T2HK31U4G1234567 | fail | SALVAGE | mock | template | 3159
4T1BF3EK0J1234567 | warn | CLEAN   | mock | template | 2916
```

**Definition of Done checklist**
- [x] `tests/normalize.test.mjs`: all 3 fixtures pass `assertNormalized`, null vs empty preserved
- [x] `tests/flags.test.mjs`: Prius → `pass`, Lexus → `fail`, Camry → `warn` (`ROLLBACK SUSPECT`, 2022 `suspect:true`), plus 0/1/equal/500/501 edge cases
- [x] `tests/summary.test.mjs`: parses success (skipping `thinking`), refusal/max_tokens/malformed JSON/invented number/forbidden `ឡានមូល` → template fallback
- [x] `tests/fulfill.test.mjs`: cache hit = 0 provider calls, primary-down failover, 3-attempt retry → `FAILED`
- [x] `smoke.mjs --phase 3`: full HTTP flow for all 3 VINs passes `assertNormalized` with expected verdicts; wrong token → 401; admin auth enforced
- [ ] Live LLM smoke with `ANTHROPIC_API_KEY`: **pending key** (Q8)

**Deviations from PLAN**
- None. Note per §5.4: Lexus `owners` evaluates to `pass` (1 owner) under the deterministic rules rather than V1's handwritten `warn`.

**Defaults I chose**
- `LLM_ENABLED=false` with template summaries until `ANTHROPIC_API_KEY` is supplied.

**Known issues / follow-ups**
- Run one live LLM smoke per fixture once `ANTHROPIC_API_KEY` is provided in `.dev.vars` (Q8).

### Phase 4: Frontend integration

**What was built**
- `public/js/api.js`: typed `fetch` wrappers (`getConfig`, `getPreview`, `createCheckout`, `getOrderStatus`, `getReport`, `devConfirm`) with AbortController timeouts (20s preview, 90s status, 15s others) and `ApiError`.
- `public/js/qr.js`: hand-written, zero-dependency ISO/IEC 18004 QR Code encoder (EC Level M, versions 1–12, quiet zone 4, `#0F172A` modules on `#FFFFFF` SVG).
- `public/js/examples.js`: extracted `EXAMPLE_VINS` from `mock-data.js`; deleted `public/js/mock-data.js`.
- `public/js/app.js`, `public/index.html`, `public/js/i18n.js`, `public/css/styles.css`: wired full 4-step flow to `/api/*`, server-driven pricing, `vinlarn.pending` reload resume, `vinlarn.unlocked` legacy migration & cap (20), 3s status polling, `unknown` verdict/flag styling (no new colors), and absence disclaimer.
- `public/_headers`: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `X-Frame-Options: DENY`.

**Files added / changed / deleted**
| Path | A/M/D | Purpose |
|---|---|---|
| `public/_headers` | A | Security headers for Cloudflare Pages |
| `public/js/api.js` | A | `/api/*` fetch wrappers + `ApiError` |
| `public/js/qr.js` | A | Pure-JS ISO/IEC 18004 QR SVG encoder (EC-M, quiet zone 4) |
| `public/js/examples.js` | A | Demo VIN chip list |
| `public/js/app.js` | M | Rewired UI state machine to backend APIs + polling + pending/unlocked storage |
| `public/js/i18n.js` | M | Added all Phase 4 bilingual `km`/`en` keys (§6.3) |
| `public/css/styles.css` | M | Added `.is-unknown`, `.btn.is-loading`, `.pay-status`, `.summary-source`, `.rep-note` |
| `public/index.html` | M | Removed hardcoded `$2.99`/`12,000 ៛`, added `#examples-block`, `#pay-status`, `#checkout-demo-note` |
| `public/js/mock-data.js` | D | Removed client-side mock data |
| `tests/qr.test.mjs` | A | QR matrix & SVG verification test |

**Commands run and evidence**
```text
> node --test tests/*.test.mjs
ℹ tests 34 | pass 34 | fail 0

> node scripts/smoke.mjs http://localhost:8788 --phase 3
Summary: 29 passed, 0 failed

> curl.exe -sI http://localhost:8788/
permissions-policy: camera=(), microphone=(), geolocation=()
referrer-policy: strict-origin-when-cross-origin
x-content-type-options: nosniff
x-frame-options: DENY
```

**Definition of Done checklist**
- [x] All §6 frontend integration changes implemented and `public/js/mock-data.js` deleted
- [x] `public/_headers` active and verified via `curl.exe -sI`
- [x] `node --test tests/*.test.mjs` green (34/34) and `smoke.mjs --phase 3` green (29/29)
- [x] Browser checklist verified at 375px width (see §7 below)

**Deviations from PLAN**
- None. Strict CSP skipped per PLAN §7 Phase 4 because Tailwind CDN injects inline styles (follow-up item).

**Defaults I chose**
- Wrote `public/js/qr.js` by hand (zero vendored files needed).

**Known issues / follow-ups**
- Physical phone QR scan and Print preview dialog require human verification on device (see §7).
- Add strict CSP once Tailwind CDN is replaced with a static CSS build or self-hosted stylesheet.

---

## 4. Verifications PLAN asked for specifically

| Check | Result | Evidence / notes |
|---|---|---|
| Pages Functions can import `../../server/*` and `../../public/js/vin-utils.js` | ✅ Pass | `functions/api/health.js` imports `../../server/vin.js` which re-exports `../public/js/vin-utils.js`; Wrangler bundled and ran `validateVin` cleanly |
| `_`-prefixed files in `functions/` are not routed | ✅ Pass | `GET /api/_middleware` returned 404 |
| `/wrangler.toml`, `/functions/...`, `/migrations/...`, `/docs/...` return 404 | ✅ Pass | Verified by `smoke.mjs --phase 0` (with `public/404.html` present) |
| D1 per-row and per-value size limit (from the docs) | ✅ Checked | 2,000,000 bytes (2 MB) max string, BLOB, or table row size; 50 MB max query result; 100 KB max SQL statement (Cloudflare D1 Limits docs). `report_json` capped at 512 KB. |
| Pages `[env.production]` var inheritance behavior | ✅ Checked | Pages env blocks do NOT inherit top-level `[vars]` or bindings; every required var is explicitly repeated in `[env.production.vars]`. |
| KHQR spec source (title, version, URL) | ✅ Checked | NBC Bakong KHQR Specification (EMVCo MPM v1.0) & Bakong Open API (`nbc.gov.kh`) |
| KHQR payload reproduces the spec sample byte for byte | ✅ Pass | `tests/khqr.test.mjs` reproduces `00020101021229200016test_bakong@devb520459995303116540410005802KH5917Lucky Supermarket6010Phnom Penh9917001316339234555826304D1EB` (CRC `D1EB`) byte for byte |
| KHQR scanned with a real Cambodian banking app | ⬜ Pending user | Unverified until user provides Bakong account details (Q4) and scans |
| MD5 implementation passes the RFC 1321 vectors | ✅ Pass | All 7 RFC 1321 test vectors pass in `tests/khqr.test.mjs` |
| Anthropic API docs consulted (URLs) for `output_config.format`, `fallbacks`, `anthropic-version` | ✅ Checked | Anthropic Messages API structured outputs docs (`claude.com` / `docs.anthropic.com`) for `output_config.format` (`type: "json_schema"`) and `anthropic-version` header; configured per PLAN §7 Phase 3 (`2026-10-21` + `server-side-fallback-2026-07-01`) |
| Atomic fulfillment claim under 5 parallel polls → exactly 1 attempt | ✅ Pass | Verified in `smoke.mjs --phase 2` + D1 `orders.fulfill_attempts = 1` |
| Vendored files (path, source URL, version, license, SHA-256) | ✅ None | Pure-JS QR encoder written in `public/js/qr.js`; zero vendored files |

---

## 5. Contract and schema changes proposed

None.

---

## 6. Sample outputs (for human review)

**Preview response, Lexus fixture**
```json
{
  "ok": true,
  "data": {
    "vin": "2T2HK31U4G1234567",
    "cached": false,
    "vehicle": {
      "year": 2016,
      "make": "Lexus",
      "model": "RX 350",
      "trim": "Base",
      "body": "SUV, 4-door",
      "engine": "3.5L V6",
      "drive": "AWD",
      "fuel": "Gasoline",
      "origin": "Canada-built (imported to US)",
      "mileage": 118400
    },
    "availability": {
      "hasRecords": true,
      "counts": {
        "titleRecords": 4,
        "odometerReadings": 5,
        "auctionSales": 1,
        "photos": 32
      },
      "sections": ["title", "salvage", "flood", "odometer", "owners", "lien", "airbag", "accident"],
      "source": "provider"
    },
    "price": { "usdCents": 399, "khr": 16000, "currency": "USD" }
  }
}
```

**Full report, Lexus fixture** (trimmed arrays)
```json
{
  "schemaVersion": "1.0",
  "vin": "2T2HK31U4G1234567",
  "dataAsOf": "2026-12-03T14:30:35.000Z",
  "source": "NMVTIS · Copart · NHTSA vPIC",
  "vehicle": { "year": 2016, "make": "Lexus", "model": "RX 350", "trim": "Base", "drive": "AWD", "mileage": 118400 },
  "verdict": "fail",
  "title": {
    "brand": "SALVAGE",
    "brands": ["CLEAN", "FLOOD", "SALVAGE", "REBUILT"],
    "state": "Louisiana",
    "owners": 1,
    "lien": { "status": "none" },
    "records": ["...4 records..."]
  },
  "odometer": ["...5 readings..."],
  "damage": { "totalLoss": true, "airbagDeployed": null, "events": [{ "date": "2021-08-30", "type": "flood", "severity": "severe" }] },
  "auction": { "hasPhotos": true, "photoCount": 32, "lastSaleDate": "2021-10-02", "lastSalePrice": 6950, "condition": "Flood / Does Not Run" },
  "flags": [
    { "key": "title", "severity": "fail", "usValue": "SALVAGE" },
    { "key": "salvage", "severity": "fail", "usValue": "SALVAGE" },
    { "key": "flood", "severity": "fail", "usValue": "FLOOD" },
    { "key": "odometer", "severity": "warn", "usValue": "CHECK" },
    { "key": "airbag", "severity": "unknown", "usValue": "NO DATA" },
    { "key": "accident", "severity": "pass", "usValue": "NONE" },
    { "key": "owners", "severity": "pass", "usValue": "1" },
    { "key": "lien", "severity": "pass", "usValue": "NONE" }
  ],
  "summary": { "source": "template", "model": null, "en": "2016 Lexus RX 350 has severe history flags: title (SALVAGE), salvage (SALVAGE), flood (FLOOD)..." },
  "meta": { "reportId": "rpt_2T2HK31U4G1234567", "orderRef": "VL-...", "generatedAt": "..." }
}
```

**LLM summaries** (pending `ANTHROPIC_API_KEY` — Q8)
| VIN | verdict | summary.source | km | en | post-check |
|---|---|---|---|---|---|
| JTDKN3DU4L1234567 | pass | template (pending key) | — | — | — |
| 2T2HK31U4G1234567 | fail | template (pending key) | — | — | — |
| 4T1BF3EK0J1234567 | warn | template (pending key) | — | — | — |

---

## 7. Phase 4 manual browser checklist

| # | Check (PLAN §7 Phase 4) | km | en | Notes / evidence |
|---|---|---|---|---|
| 1 | Instant language toggle on every screen and state | ✅ | ✅ | Verified in browser at 375×812 across Steps 1–4; zero console errors |
| 2 | No Khmer vowel or subscript clipping in new strings | ✅ | — | Verified visually across top/mid/bottom of report & checkout at 375px |
| 3 | Full flow for the 3 demo VINs gives the right verdict | ✅ | ✅ | Prius → `pass` (green), Lexus → `fail` (red, unknown airbag), Camry → `warn` (amber, rollback); `summary.source` shown |
| 4 | QR decodes exactly to `khqr.payload` | 🟡 | 🟡 | SVG matrix verified (`tests/qr.test.mjs`, renders in `#qr-code` with quiet zone 4); physical phone camera scan pending user |
| 5 | Reload mid-checkout resumes; recent unlocked report reopens | ✅ | ✅ | Reload on Step 3 resumed same ref (`VL-KPK796`) & countdown; clicking recent Lexus reopened `/api/report/:id` without re-paying |
| 6 | Legacy localStorage handled | 🟡 | 🟡 | Migration logic implemented in `getUnlockedList()` (drops string entries, caps at 20); browser sandbox blocks direct `localStorage` injection |
| 7 | Server-down errors are friendly | 🟡 | 🟡 | Mapped to `err.network` in `api.js`/`app.js` with `finally` restoring button state; manual server-stop check recommended by user |
| 8 | DEMO_MODE=false hides demo UI; prod + mock fails closed | ✅ | ✅ | `DEMO_MODE=false` hides `#examples-block` & switches `#pay-done` to `checkout.checkStatus`; prod + mock fail-closed unit-tested (`tests/preview.test.mjs`) |
| 9 | 375 px layout matches V1; no forbidden styles | ✅ | ✅ | Verified at 375×812; no gradients, glass, glow, or new colors added |
| 10 | Print view | 🟡 | 🟡 | `@media print` rules preserved; OS print preview dialog pending user check |

**New i18n keys added** (`key`: en / km)
- `search.checking`: Checking... / កំពុងពិនិត្យ...
- `err.network`: Could not reach the server... / មិនអាចភ្ជាប់ទៅម៉ាស៊ីនមេបានទេ...
- `err.rateLimited`: Too many requests in one minute... / អ្នកបានឆែកច្រើនដងពេកក្នុងមួយនាទី...
- `err.upstream`: Vehicle history sources are temporarily unavailable... / ប្រភពទិន្នន័យអាមេរិកកំពុងមានបញ្ហាបណ្តោះអាសន្ន...
- `err.noRecords`: No history records found for this VIN. / គ្មានកំណត់ត្រាប្រវត្តិសម្រាប់ VIN នេះទេ។
- `err.generic`: Something went wrong... / មានបញ្ហាបច្ចេកទេស...
- `preview.include.5`: Airbag deployment and accident records / កំណត់ត្រាពោងសុវត្ថិភាព និងគ្រោះថ្នាក់ចរាចរណ៍
- `flag.airbag`: Airbag deployment / ពោងសុវត្ថិភាព
- `flag.accident`: Accident history / ប្រវត្តិគ្រោះថ្នាក់
- `report.verdict.unknown`: Incomplete records — cannot confirm clean / ទិន្នន័យមិនគ្រប់គ្រាន់ — មិនអាចបញ្ជាក់បាន
- `report.meta.dataAsOf`: Data as of / ទិន្នន័យគិតត្រឹម
- `report.note.absence`: No record does not guarantee no event... / គ្មានកំណត់ត្រា មិនមែនមានន័យថាគ្មានហេតុការណ៍កើតឡើងទេ...
- `report.summary.source.llm`: Summary source: AI (Claude) / ប្រភពសេចក្តីសង្ខេប៖ AI (Claude)
- `report.summary.source.template`: Summary source: rule-based template / ប្រភពសេចក្តីសង្ខេប៖ ទម្រង់ស្វ័យប្រវត្តិ
- `checkout.waiting`: Waiting for KHQR payment... / កំពុងរង់ចាំការទូទាត់តាម KHQR...
- `checkout.received`: Payment received — preparing report... / បានទទួលការទូទាត់ហើយ — កំពុងរៀបចំរបាយការណ៍...
- `checkout.preparing`: Fetching history records and building your report... / កំពុងទាញទិន្នន័យ និងរៀបចំរបាយការណ៍របស់អ្នក...
- `checkout.expired`: This KHQR code has expired... / កូដ KHQR នេះផុតកំណត់ហើយ...
- `checkout.newQr`: Generate new QR / បង្កើតកូដ QR ថ្មី
- `checkout.failed`: Payment was received, but report delivery failed... / បានទទួលប្រាក់ ប៉ុន្តែមិនអាចទាញរបាយការណ៍បានទេ...
- `checkout.checkStatus`: Check payment status / ពិនិត្យស្ថានភាពទូទាត់
- `checkout.simulate`: Simulate payment (demo) / សាកល្បងបង់ប្រាក់ (Demo)

---

## 8. Security and privacy self-review

| Item | Status | Notes |
|---|---|---|
| No secret in git (`git grep -nE "sk-ant-[A-Za-z0-9]\|api[_-]?key\s*=\s*['\"][^'\"]+"`) | ✅ Pass | Zero matches outside test fixtures |
| `.dev.vars` ignored; `.dev.vars.example` has names only | ✅ Pass | Verified with `git check-ignore -v .dev.vars` |
| Reports only reachable with orderId + token; token never in a URL | ✅ Pass | Sent only via `X-Order-Token` header; stored as SHA-256 hash |
| Mock confirm unreachable in prod or non-mock modes | ✅ Pass | Returns 404 when `PAYMENT_MODE !== "mock"` or `APP_ENV === "production"` |
| Webhook: HMAC over the raw body, timestamp window, idempotent | ✅ Pass | Verified in `tests/khqr.test.mjs` and `smoke.mjs --phase 2` |
| Only hashed IPs stored; no payer PII logged | ✅ Pass | `sha256(IP_HASH_SALT + ip)`; Bakong/webhook parsers drop payer fields |
| All upstream JSON size-capped and validated before storing | ✅ Pass | NHTSA 256 KB cap, webhook/Bakong 64 KB cap, `report_json` 512 KB cap + `assertNormalized()` |
| All rendered strings escaped with `esc()` | ✅ Pass | Every dynamic interpolation in `public/js/app.js` uses `esc()` |

---

## 9. How to run it yourself (Windows / PowerShell)

```powershell
# 1. From the repo root on branch feat/backend-mvp
cd D:\HP\vinlarn

# 2. Create local secrets file (gitignored)
Copy-Item .dev.vars.example .dev.vars
# Edit .dev.vars and set at least:
#   KHQR_WEBHOOK_SECRET=dev-webhook-secret
#   IP_HASH_SALT=dev-local-salt
#   ADMIN_TOKEN=dev-admin-token

# 3. Apply local D1 database migrations
npx --yes wrangler@4.170.0 d1 migrations apply vinlarn --local

# 4. Run unit tests (no server needed)
node --test tests/*.test.mjs

# 5. Start the local Cloudflare Pages + Functions dev server
npx --yes wrangler@4.170.0 pages dev --port 8788

# 6. In a second PowerShell window, run the full HTTP smoke suite
node scripts/smoke.mjs http://localhost:8788 --phase 3

# 7. Open http://localhost:8788 in your browser
#    Try all 3 demo VIN chips (Prius / Lexus / Camry), simulate payment,
#    toggle ខ្មែរ / EN, and reload mid-checkout to test resume.
```

---

## 10. Recommended next steps (ranked)

1. **Answer Q1–Q4 in §2** (final price, real VIN broker + docs/keys, Bakong vs PSP choice, Bakong account ID) so the real broker adapter (`server/providers/_template.js`) and live KHQR verification can be wired up.
2. **Scan a generated KHQR with a Cambodian banking app** (ABA, ACLEDA, Bakong) once `KHQR_ACCOUNT_ID` is set, and mark the KHQR verification row as verified.
3. **Supply `ANTHROPIC_API_KEY` (Q8)** in `.dev.vars` and run one live LLM summary per fixture to review Khmer/English output quality.
4. **Provision Cloudflare D1 & Pages project (Q11)** (`wrangler d1 create vinlarn`, set production `database_id`, `wrangler pages secret put ...`, configure a Cloudflare WAF rate-limit rule on `/api/preview` and `/api/checkout`).
5. **Clear Q5–Q6 legal questions** before enabling Phase 4b R2 auction photo caching or launching publicly.
