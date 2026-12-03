# VinLarn Backend MVP: Implementation Plan for the Implementing Agent

> **Who this is for:** an AI coding agent that will build VinLarn's backend MVP.
> **What you deliver:** working code, plus a filled-in progress report at
> `docs/backend-mvp/REPORT.md`, built from `docs/backend-mvp/REPORT_TEMPLATE.md`.
> **Read this whole file before you touch anything.** Sections 0–2 are rules. Sections 3–6 are the
> design contracts. Section 7 lists the phases, and you must do them in order.

---

## 0. Before you start (required)

1. Read `AGENTS.md` all the way through. Its design, typography, and copy rules still apply. This plan changes only
   **§4 Technical Architecture**, and only in the ways listed in §2.1 below.
2. Read every V1 file: `index.html`, `css/styles.css`, `js/i18n.js`, `js/vin-utils.js`,
   `js/mock-data.js`, `js/app.js`. Learn these before you start:
   - The UI state machine in `js/app.js`: `goTo(1..4)` switches between `search → preview → checkout → report`.
   - How `renderPreview()` and `renderReport()` read the mock object's shape (`vehicle`, `verdict`, `title.records`,
     `odometer`, `auction`, `flags[]`, `summary{km,en}`). **The normalized report contract in §5 deliberately keeps
     this shape**, so the frontend rewrite stays small.
   - The localStorage keys `vinlarn.recent`, `vinlarn.unlocked`, and `vinlarn.lang` (in i18n.js).
3. Create a branch called `feat/backend-mvp`. Make **one commit per phase** (for example `phase-1: preview endpoint`) with
   a clear message. **Never push.** **Never deploy to production.** The user does both of those.
4. Create `docs/backend-mvp/REPORT.md` by copying the template. Update it at the end of every phase, not only
   at the very end.

### 0.1 Facts about the current codebase (checked by the planner on 2026-12-03)

| Fact | Consequence |
|---|---|
| The UI shows a price of **$2.99 / 12,000 ៛** (`PRICE` in `js/app.js:12`, `index.html:115,140-141`), but the brief says **$3.99**. | The price moves to the server (env `PRICE_USD_CENTS`, `PRICE_KHR`). The frontend reads it from the API. Use 399 / 16000 as defaults **and list this in REPORT → Open questions**. |
| `.gitignore` has `AGENTS.md` under a heading that says "Project rules stay committed", so the rule actually *ignores* the file. It is already tracked, so nothing breaks today. | Housekeeping in Phase 0: delete that line (or change it to `!AGENTS.md`). |
| `.gitignore` already ignores `.dev.vars`, `.wrangler/`, and `node_modules/`. | Good. Keep them ignored. |
| The 3 mock VINs (`JTDKN3DU4L1234567`, `2T2HK31U4G1234567`, `4T1BF3EK0J1234567`) **pass** `validateVin` (check digit included). They are not real vehicles. | Use them as fixtures for the `mock` provider. In non-demo mode, hide the example chips (§6.2). |
| `css/styles.css` already has a neutral `.flag-dot.is-clear` style. | Reuse that neutral style for the new `unknown` severity (§6.4). Do not invent new colors. |
| `renderRecent()` in `js/app.js:128` drops recent items that are not in the mock dataset. | Remove that filter in Phase 4. |
| `js/vin-utils.js` holds pure ES module validation (`validateVin`, `computeCheckDigit`) and `fetchVpic`. | The server reuses `validateVin` (§3.3). There must be one source of truth for VIN rules. |

---

## 1. Ground rules (follow all of them)

1. **Stay zero-build.** Use plain JavaScript ES modules only. No TypeScript, no bundler config, no `package.json`, no `node_modules`
   in the repo, no React/Vue/Vite. The only tooling allowed is the **Wrangler CLI run through `npx wrangler@<pinned version>`** (§2.1)
   and **Node's built-in test runner** (`node --test`).
2. **No runtime dependencies.** Anything you would normally `npm install` (QR encoding, CRC16, HMAC, ULIDs) gets
   written by hand, or vendored as **one** MIT/Apache-licensed file under `public/js/vendor/` with its license header,
   source URL, version, and SHA-256 recorded in REPORT. Use Web Crypto (`crypto.subtle`, `crypto.getRandomValues`),
   which works in Workers and in Node 20+.
3. **Secrets never go in git and never reach the client.** Locally they live in `.dev.vars` (already gitignored). Deployed, they are set with
   `wrangler pages secret put`. Commit a `.dev.vars.example` that has names only.
4. **Never weaken payment checks to make a test pass.** Mock payment confirmation is available **only** when
   `PAYMENT_MODE=mock` **and** `APP_ENV !== "production"`. Enforce both checks on the server.
5. **Absence of data is not a clean result.** If a provider did not return a field, it is `null` in the normalized
   report and `unknown` in flags. Never default it to `CLEAN`, `0`, or `false`.
6. **Copy rules from AGENTS.md still apply.** Every new UI string goes in `js/i18n.js` for **both** `km` and
   `en`. Write factual, bank-statement tone. No marketing copy. Khmer text gets `line-height ≥ 1.75` (body) or `1.5` (headings).
7. **Treat external data as untrusted.** Escape everything rendered (`esc()` already exists). Validate and size-cap every
   upstream JSON before you store it.
8. **Do not store personal data.** `trust.2` promises this. Store IPs only as `sha256(IP_HASH_SALT + ip)`. Never store
   names, phone numbers, or bank account numbers. If a payment webhook carries payer details, drop them before logging.
9. **Stop and ask** (record it in REPORT → Blockers, then continue with mocks) when:
   - a real credential, account ID, or API spec is needed (see §8),
   - a step would require pushing, deploying, buying anything, or creating accounts,
   - you want to change anything in §4 or §5 (the schema or contract). Propose the change in REPORT; don't just make it.

---

## 2. Target architecture

### 2.1 Platform choice: Cloudflare **Pages + Pages Functions**, D1, optional R2

- **Use Pages Functions instead of a separate Worker.** The API is then served on the same origin as the static UI: there's no CORS, there's one
  deploy, and the Functions bind straight to D1 and R2.
- **Move the static site into `public/`.** With `pages_build_output_dir = "./public"`, only
  the frontend is served. `functions/`, `server/`, `migrations/`, `docs/`, and `wrangler.toml` are **never** exposed
  as static files. The static file layout inside `public/` stays exactly as it was (`index.html`, `css/`, `js/`, `assets/`).
- Run Wrangler with `npx wrangler@<version>` and pin the version in `docs/backend-mvp/REPORT.md` and in a
  comment in `wrangler.toml`. Before the first run, **get the user's OK in REPORT** to download Wrangler. In Phase 0, update
  `AGENTS.md §4` with one bullet saying the Wrangler CLI is an allowed dev tool and that there's still no package.json or node_modules.

### 2.2 Directory structure (target)

```
vinlarn/
├── AGENTS.md                      # +1 bullet about Wrangler and the public/ layout (Phase 0)
├── wrangler.toml                  # Pages config, D1/R2 bindings, non-secret vars
├── .dev.vars.example              # secret NAMES only
├── migrations/
│   └── 0001_init.sql              # canonical schema (this is "schema.sql"; see §4)
├── public/                        # ← everything Cloudflare serves (was the repo root)
│   ├── index.html
│   ├── _headers                   # security headers (see Phase 4)
│   ├── css/styles.css
│   ├── js/
│   │   ├── app.js                 # UI state machine, now calls js/api.js
│   │   ├── api.js                 # NEW: fetch wrappers for /api/*
│   │   ├── i18n.js
│   │   ├── vin-utils.js           # unchanged API; also imported by server
│   │   ├── qr.js                  # NEW: renders a real QR SVG from a payload string
│   │   ├── examples.js            # NEW: EXAMPLE_VINS (moved out of mock-data.js)
│   │   └── vendor/                # optional: one vendored QR encoder file + LICENSE
│   └── assets/
├── functions/                     # Pages Functions: file-based routing ONLY, thin handlers
│   └── api/
│       ├── _middleware.js         # request id, error envelope, inbound api_logs, rate limit
│       ├── health.js              # GET  /api/health
│       ├── config.js              # GET  /api/config
│       ├── preview.js             # GET  /api/preview?vin=
│       ├── checkout.js            # POST /api/checkout
│       ├── order/[id]/status.js   # GET  /api/order/:id/status
│       ├── report/[id].js         # GET  /api/report/:id
│       ├── webhook/khqr.js        # POST /api/webhook/khqr
│       ├── dev/confirm/[id].js    # POST /api/dev/confirm/:id     (mock mode only)
│       └── admin/fulfill/[id].js  # POST /api/admin/fulfill/:id   (ADMIN_TOKEN only)
├── server/                        # all real logic; pure modules, unit-testable in Node
│   ├── env.js                     # reads and validates env/config with defaults
│   ├── http.js                    # json(), error(), ApiError, codes
│   ├── db.js                      # thin D1 helpers + repositories (previews, reports, orders, logs)
│   ├── ids.js                     # order ids, refs, access tokens
│   ├── crypto.js                  # sha256Hex, hmacSha256, timingSafeEqual, md5 (needed for KHQR; see §7 Phase 2)
│   ├── vin.js                     # re-exports validateVin from ../public/js/vin-utils.js
│   ├── nhtsa.js                   # vPIC decode → normalized `vehicle` fields
│   ├── providers/
│   │   ├── index.js               # registry + failover orchestration
│   │   ├── contract.js            # JSDoc typedefs + assertNormalized()
│   │   ├── mock.js                # serves fixtures for the 3 demo VINs
│   │   ├── fixtures/              # prius.json, lexus.json, camry.json (raw-ish provider payloads)
│   │   └── <broker>.js            # one file per real broker, added once credentials exist
│   ├── flags.js                   # deterministic red-flag rules engine → flags[] + verdict
│   ├── summary.js                 # LLM call (Claude) + deterministic template fallback
│   ├── fulfill.js                 # PAID → FULFILLING → FULFILLED state machine
│   └── payments/
│       ├── index.js               # selects mode: mock | bakong | psp
│       ├── khqr.js                # EMVCo/KHQR TLV builder + CRC16-CCITT
│       ├── mock.js
│       ├── bakong.js              # poll-based confirmation (check transaction by md5)
│       └── webhook.js             # signature verification + payload parsing for a PSP
├── tests/                         # node --test (no deps)
│   ├── vin.test.mjs
│   ├── khqr.test.mjs
│   ├── flags.test.mjs
│   ├── normalize.test.mjs
│   ├── summary.test.mjs           # template fallback + response parsing (no network)
│   └── fulfill.test.mjs           # with an in-memory fake DB
├── scripts/
│   └── smoke.mjs                  # end-to-end HTTP smoke test against `wrangler pages dev`
└── docs/backend-mvp/
    ├── PLAN.md                    # this file
    ├── REPORT_TEMPLATE.md
    └── REPORT.md                  # you create and maintain this
```

**Things to verify early in Phase 0 and record in REPORT:**
- Pages Functions can import modules from `../../server/*.js` and from `../../public/js/vin-utils.js`; Wrangler bundles
  them. If it can't, fall back to `functions/_lib/` and adjust the tree. Write down what you did.
- Files under `functions/` whose names start with `_` (other than `_middleware.js`) are not treated as routes.
  Check this, because it affects the fallback above.

### 2.3 `wrangler.toml` (starting point; adjust after checking the current Wrangler docs)

```toml
# Wrangler pinned via: npx wrangler@<VERSION>   (record version in REPORT)
name = "vinlarn"
pages_build_output_dir = "./public"
compatibility_date = "<today's date when you create it>"

[vars]
APP_ENV            = "development"     # development | preview | production
PAYMENT_MODE       = "mock"            # mock | bakong | psp
VIN_PROVIDER_PRIMARY  = "mock"
VIN_PROVIDER_FALLBACK = ""             # empty = no fallback
FALLBACK_ON_EMPTY  = "false"           # try fallback when primary says "no records"
PRICE_USD_CENTS    = "399"
PRICE_KHR          = "16000"
ORDER_TTL_SECONDS  = "600"
PREVIEW_TTL_DAYS   = "30"
LLM_ENABLED        = "false"           # true once ANTHROPIC_API_KEY exists
LLM_MODEL          = "claude-opus-5-5"
DEMO_MODE          = "true"            # shows example chips + "simulate payment"
KHQR_MERCHANT_NAME = "VinLarn"
KHQR_MERCHANT_CITY = "Phnom Penh"
KHQR_ACCOUNT_ID    = ""                # Bakong account id, e.g. name@bank (user supplies)
RATE_LIMIT_PREVIEW_PER_MIN = "20"

[[d1_databases]]
binding        = "DB"
database_name  = "vinlarn"
database_id    = "<filled after `wrangler d1 create vinlarn`; local dev works without it>"
migrations_dir = "migrations"

# Phase 4b only (optional):
# [[r2_buckets]]
# binding     = "MEDIA"
# bucket_name = "vinlarn-media"

# Pages supports only [env.preview] and [env.production] overrides.
[env.production.vars]
APP_ENV      = "production"
PAYMENT_MODE = "bakong"      # or "psp". Never "mock".
DEMO_MODE    = "false"
# ...repeat every var; Pages env blocks do not inherit [vars]. Check this in the docs.
```

`.dev.vars.example` (names only):
```
ANTHROPIC_API_KEY=
VIN_PRIMARY_API_KEY=
VIN_FALLBACK_API_KEY=
BAKONG_API_TOKEN=
KHQR_WEBHOOK_SECRET=
IP_HASH_SALT=
ADMIN_TOKEN=
```

`server/env.js` must **fail closed** at request time. If `APP_ENV=production` and `PAYMENT_MODE=mock`, or
`DEMO_MODE=true`, or `IP_HASH_SALT`/`ADMIN_TOKEN` is missing, every `/api/*` route returns `500 CONFIG_ERROR`.

---

## 3. API design

### 3.1 Response envelope (every endpoint)

```jsonc
// success
{ "ok": true, "data": { ... } }
// failure
{ "ok": false, "error": { "code": "INVALID_VIN", "reason": "checkdigit", "message": "human-readable, English" } }
```
The frontend maps `error.code` / `error.reason` to i18n keys. Never show `message` raw to users.

| HTTP | `code` | When |
|---|---|---|
| 400 | `INVALID_VIN` (`reason`: `length` \| `chars` \| `checkdigit`, the same reasons `validateVin` returns) | bad VIN |
| 400 | `BAD_REQUEST` | malformed body or params |
| 401 | `UNAUTHORIZED` | missing or wrong order token, admin token, or webhook signature |
| 404 | `NOT_FOUND` | unknown order |
| 409 | `NO_RECORDS` | checkout attempted for a VIN with no available history |
| 409 | `ORDER_EXPIRED` / `ORDER_NOT_PAID` | state conflicts |
| 429 | `RATE_LIMITED` | over the per-IP limit |
| 502 | `UPSTREAM_UNAVAILABLE` | every provider failed |
| 500 | `CONFIG_ERROR` / `INTERNAL` | misconfiguration / bug (log it; never leak stack traces) |

Every response carries an `X-Request-Id` header. `_middleware.js` generates it and writes it to `api_logs`.

### 3.2 Endpoints

| Method & path | Auth | Purpose |
|---|---|---|
| `GET /api/health` | none | `{ok, db: true/false, env: APP_ENV}`. Must not expose secrets. |
| `GET /api/config` | none | `{demoMode, paymentMode, price: {usdCents, khr, currency:"USD"}, orderTtlSeconds}` |
| `GET /api/preview?vin=` | none (rate-limited) | free preview (§3.4) |
| `POST /api/checkout` | none (rate-limited) | creates a PENDING order and a KHQR payload (§3.5) |
| `GET /api/order/:id/status` | `X-Order-Token` | status poll; also **drives payment checks and fulfillment** (§3.6) |
| `GET /api/report/:id` | `X-Order-Token` | the normalized report (§5) for a FULFILLED order |
| `POST /api/webhook/khqr` | HMAC signature | PSP/bank callback that marks an order PAID (§3.7) |
| `POST /api/dev/confirm/:id` | `X-Order-Token` + mock mode + non-prod | simulates payment |
| `POST /api/admin/fulfill/:id` | `Authorization: Bearer ADMIN_TOKEN` | retries fulfillment for a stuck or FAILED order |

> **Change from the brief: `POST /api/fulfill` is not public.** A public fulfill route would let anyone set off
> paid broker calls. Fulfillment is an internal function (`server/fulfill.js`), called from the status
> poll, with an admin-only retry route.

**Why the report is keyed by order rather than by VIN:** if `GET /api/report?vin=` existed, anyone could
read a paid report for free. Access needs the `orderId` plus an `accessToken` (128-bit random, returned once by
checkout, stored on the server only as a SHA-256 hash). Send it in the `X-Order-Token` header, **never in a URL**.

### 3.3 VIN validation (shared)

`server/vin.js` does `export { validateVin, normalizeVin } from "../public/js/vin-utils.js";`. Every endpoint that takes
a VIN validates it before doing anything else. `tests/vin.test.mjs` covers: the 3 mock VINs pass; wrong length →
`length`; containing I/O/Q → `chars`; a wrong 9th digit → `checkdigit`; lowercase and dashes normalize correctly.

### 3.4 `GET /api/preview?vin=` flow

```
validate VIN ─► SELECT vin_previews WHERE vin=? AND expires_at > now
   ├─ hit  ─► return cached (cached:true)
   └─ miss ─► in parallel (Promise.allSettled):
                a) NHTSA vPIC decode            (timeout 8s, soft-fail → vehicle fields null)
                b) provider.checkAvailability()  (primary → fallback on error; §5.3)
              ─► if (b) failed on every provider and there is no stale cache → 502 UPSTREAM_UNAVAILABLE
              ─► UPSERT vin_previews (expires_at = now + PREVIEW_TTL_DAYS)
              ─► return
```
If `vin_reports` already has the VIN, build the preview from the stored report (it costs $0 and is the most accurate source),
and set `availability.source = "report_cache"`.

Response `data`:
```jsonc
{
  "vin": "2T2HK31U4G1234567",
  "cached": false,
  "vehicle": { "year": 2016, "make": "Lexus", "model": "RX 350", "trim": "Base",
               "body": "Sport Utility Vehicle (SUV)", "engine": "3.5L 6 cyl", "drive": "AWD",
               "fuel": "Gasoline", "origin": "Canada", "mileage": 118400 },   // any field may be null
  "availability": {
    "hasRecords": true,
    "counts": { "titleRecords": 4, "odometerReadings": 5, "auctionSales": 1, "photos": 32 }, // null = unknown
    "sections": ["title","salvage","flood","odometer","owners","lien","airbag","accident"],    // locked list names
    "source": "provider" | "report_cache"
  },
  "price": { "usdCents": 399, "khr": 16000, "currency": "USD" }
}
```
**Never** include severities, brands, or anything else that gives away the paid result. The preview shows *which sections
exist*, not what they say (the V1 UI already works this way).

### 3.5 `POST /api/checkout`

Request: `{ "vin": "...", "lang": "km" | "en" }`

1. Validate the VIN. Load the preview (cache, or compute through the §3.4 logic). If `hasRecords === false`, return `409 NO_RECORDS`.
2. Create the order: `id = "ord_" + 26 random base32 chars`; `ref = "VL-" + 6 random base32 chars` (unique, retried on collision);
   `accessToken` = 32 random bytes in base64url, of which only `sha256Hex` is stored.
3. Build the KHQR payload (§7 Phase 2) for `amount_usd_cents` in USD, with `ref` as the bill number and an expiry of
   `now + ORDER_TTL_SECONDS`. Store `khqr_payload` and `khqr_md5`.
4. Return:
```jsonc
{ "orderId": "ord_…", "ref": "VL-7K3Q9M", "accessToken": "…",          // token shown ONCE
  "amount": { "usdCents": 399, "khr": 16000, "currency": "USD" },
  "khqr": { "payload": "000201010212…6304ABCD", "md5": "…" },
  "expiresAt": 1764751200000, "paymentMode": "mock" }
```

### 3.6 `GET /api/order/:id/status` (the driver)

The client polls this every 3 seconds. Each call:
1. Authenticates the token (constant-time compare of hashes) and loads the order.
2. If `PENDING` and `now > expires_at`, sets `EXPIRED`.
3. If `PENDING` and `PAYMENT_MODE=bakong`, and `last_payment_check_at` was more than 5 s ago: calls the Bakong check-by-md5 API, and on a confirmed
   match (amount and currency equal) marks the order `PAID` (store `provider_txn_id`, `paid_at`).
4. If `PAID` (or `FULFILLING` with `fulfill_started_at` older than 120 s, which means a stale lock): **claims the lock atomically**
   (`UPDATE orders SET status='FULFILLING', fulfill_started_at=?, fulfill_attempts=fulfill_attempts+1
   WHERE id=? AND (status='PAID' OR (status='FULFILLING' AND fulfill_started_at < ?))`, then checks `meta.changes === 1`), and
   then **runs fulfillment inline** in the same request (§3.8). Doing it inline avoids the time limit on `waitUntil`. The client is
   waiting anyway, with a 90 s fetch timeout.
5. Returns `{ status, expiresAt, paidAt, ref, reportReady: status === "FULFILLED" }`.

If `fulfill_attempts >= 3` and fulfillment fails again, the order becomes `FAILED` (paid but not delivered, so it needs a manual
refund or an admin retry). The UI shows the order ref and a factual message.

### 3.7 `POST /api/webhook/khqr`

The webhook's shape depends on which PSP or bank sends it, and **that is unknown until the user answers Q3 in §8**. Build:
- `server/payments/webhook.js` with `verifySignature(rawBody, headers, secret)` using HMAC-SHA256 over the **raw** body,
  a timestamp header checked against a ±5 min window, and a constant-time compare. Leave the header names as constants marked
  `// TODO(provider-spec)`.
- `parseEvent(json) → { orderRef | md5, txnId, amountCents, currency, paidAt }`.
- Idempotency: `UPDATE orders SET status='PAID' … WHERE id=? AND status='PENDING'`. A repeat event returns 200 with no change.
  The partial unique index on `provider_txn_id` blocks double use.
- Reject (and log `error_code`) on a wrong amount, a wrong currency, an expired order (accept it, but flag it as `paid_late` in the log, because the
  money has been taken), or an unknown ref.
- The webhook **only marks the order PAID**. Fulfillment happens on the next status poll.
- Respond quickly with `200 {ok:true}`, since providers retry on timeouts.

### 3.8 Fulfillment (`server/fulfill.js`)

```
fulfill(order):
  1. report = SELECT vin_reports WHERE vin = order.vin
  2. if !report:
        raw, providerId = providers.fetchFullReport(vin)        # primary → fallback (§5.3)
        normalized = provider.normalize(raw)                     # → contract §5 (minus flags/verdict/summary)
        merge NHTSA decode into normalized.vehicle where provider fields are null
        { flags, verdict } = flags.evaluate(normalized)          # deterministic
        assertNormalized(normalized)                             # throws on contract violation
        summary = await summary.generate(normalized, flags, verdict)   # LLM, or template on any failure
        INSERT vin_reports (…)                                   # permanent cache
        (optional R2) put raw payload at raw/{providerId}/{vin}/{fetchedAt}.json
  3. UPDATE orders SET status='FULFILLED', fulfilled_at=? WHERE id=? AND status='FULFILLING'
```
A repeat VIN skips step 2 entirely, so it costs $0 in broker fees and $0 in LLM fees. Log every upstream call (§4 `api_logs`) with
`duration_ms` and an estimated `cost_usd_micros`.

---

## 4. D1 schema: `migrations/0001_init.sql`

Conventions: every timestamp is an **INTEGER of Unix milliseconds**. Booleans are `INTEGER CHECK (x IN (0,1))`. JSON goes in `TEXT`.
Apply locally with `npx wrangler d1 migrations apply vinlarn --local`.

```sql
-- ─────────────────────────────────────────────────────────────
-- vin_previews: free-preview cache (NHTSA decode + record availability)
-- Added beyond the brief's 3 tables: availability checks can cost money,
-- and they expire, unlike full reports.
-- ─────────────────────────────────────────────────────────────
CREATE TABLE vin_previews (
  vin               TEXT    PRIMARY KEY CHECK (length(vin) = 17),
  decoded_json      TEXT,                                   -- normalized vehicle fields from vPIC; NULL if vPIC failed
  availability_json TEXT    NOT NULL,                       -- §3.4 `availability` object
  has_records       INTEGER NOT NULL CHECK (has_records IN (0,1)),
  provider          TEXT    NOT NULL,                       -- 'mock' | '<broker id>' | 'report_cache'
  fetched_at        INTEGER NOT NULL,
  expires_at        INTEGER NOT NULL
);
CREATE INDEX idx_vin_previews_expires ON vin_previews (expires_at);

-- ─────────────────────────────────────────────────────────────
-- vin_reports: permanent normalized-report cache (1 row per VIN)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE vin_reports (
  vin             TEXT    PRIMARY KEY CHECK (length(vin) = 17),
  schema_version  TEXT    NOT NULL,                         -- e.g. '1.0'
  report_json     TEXT    NOT NULL,                         -- contract §5 WITHOUT `summary` and `meta.order*`
  verdict         TEXT    NOT NULL CHECK (verdict IN ('pass','warn','fail','unknown')),
  title_brand     TEXT,                                     -- denormalized for analytics
  provider        TEXT    NOT NULL,                         -- provider that supplied the history
  provider_ref    TEXT,                                     -- provider's own report/request id
  raw_r2_key      TEXT,                                     -- NULL unless R2 enabled
  summary_km      TEXT    NOT NULL,
  summary_en      TEXT    NOT NULL,
  summary_source  TEXT    NOT NULL CHECK (summary_source IN ('llm','template')),
  summary_model   TEXT,                                     -- e.g. 'claude-opus-5-5'; NULL for template
  fetched_at      INTEGER NOT NULL,                         -- when provider data was pulled ("data as of")
  created_at      INTEGER NOT NULL,
  updated_at      INTEGER NOT NULL
);
CREATE INDEX idx_vin_reports_verdict    ON vin_reports (verdict);
CREATE INDEX idx_vin_reports_fetched_at ON vin_reports (fetched_at);

-- ─────────────────────────────────────────────────────────────
-- orders: one KHQR payment = one order
-- ─────────────────────────────────────────────────────────────
CREATE TABLE orders (
  id                     TEXT    PRIMARY KEY,               -- 'ord_' + 26 base32 chars
  ref                    TEXT    NOT NULL UNIQUE,           -- 'VL-XXXXXX', shown to user + KHQR bill number
  vin                    TEXT    NOT NULL CHECK (length(vin) = 17),
  status                 TEXT    NOT NULL CHECK (status IN
                           ('PENDING','PAID','FULFILLING','FULFILLED','EXPIRED','FAILED')),
  amount_usd_cents       INTEGER NOT NULL CHECK (amount_usd_cents > 0),
  amount_khr             INTEGER,                           -- display equivalent at time of order
  currency               TEXT    NOT NULL DEFAULT 'USD' CHECK (currency IN ('USD','KHR')),
  payment_mode           TEXT    NOT NULL CHECK (payment_mode IN ('mock','bakong','psp')),
  khqr_payload           TEXT    NOT NULL,
  khqr_md5               TEXT    NOT NULL,
  provider_txn_id        TEXT,                              -- bank/PSP transaction hash once paid
  access_token_hash      TEXT    NOT NULL,                  -- sha256 hex of the bearer token
  lang                   TEXT    NOT NULL DEFAULT 'km' CHECK (lang IN ('km','en')),
  ip_hash                TEXT,
  fulfill_attempts       INTEGER NOT NULL DEFAULT 0,
  last_error             TEXT,                              -- short code only, no PII
  last_payment_check_at  INTEGER,
  created_at             INTEGER NOT NULL,
  expires_at             INTEGER NOT NULL,
  paid_at                INTEGER,
  fulfill_started_at     INTEGER,
  fulfilled_at           INTEGER
);
CREATE INDEX        idx_orders_vin            ON orders (vin);
CREATE INDEX        idx_orders_status_expires ON orders (status, expires_at);
CREATE UNIQUE INDEX idx_orders_khqr_md5       ON orders (khqr_md5);
CREATE UNIQUE INDEX idx_orders_provider_txn   ON orders (provider_txn_id) WHERE provider_txn_id IS NOT NULL;

-- ─────────────────────────────────────────────────────────────
-- api_logs: inbound requests + every upstream call (cost/latency audit)
-- ─────────────────────────────────────────────────────────────
CREATE TABLE api_logs (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  ts               INTEGER NOT NULL,
  request_id       TEXT    NOT NULL,
  kind             TEXT    NOT NULL CHECK (kind IN ('inbound','upstream','payment')),
  route            TEXT    NOT NULL,     -- '/api/preview' | 'nhtsa:decode' | 'broker:<id>:availability'
                                         -- | 'broker:<id>:report' | 'llm:summary' | 'bakong:check' | 'webhook:khqr'
  method           TEXT,
  vin              TEXT,
  order_id         TEXT,
  status           INTEGER,              -- HTTP status (inbound response or upstream response)
  ok               INTEGER NOT NULL CHECK (ok IN (0,1)),
  cache_hit        INTEGER CHECK (cache_hit IN (0,1)),
  duration_ms      INTEGER,
  cost_usd_micros  INTEGER,              -- estimated upstream cost (1 USD = 1,000,000)
  error_code       TEXT,
  ip_hash          TEXT
);
CREATE INDEX idx_api_logs_ts       ON api_logs (ts);
CREATE INDEX idx_api_logs_route_ts ON api_logs (route, ts);
CREATE INDEX idx_api_logs_vin      ON api_logs (vin);
CREATE INDEX idx_api_logs_ip_ts    ON api_logs (ip_hash, ts);   -- rate limiting
```

Notes:
- Rate limiting: `SELECT COUNT(*) FROM api_logs WHERE ip_hash=? AND route=? AND kind='inbound' AND ts > now-60000`.
  This is enough for an MVP. In REPORT, recommend a Cloudflare WAF rate-limit rule as well (the user configures it in the dashboard).
- Write logs with `context.waitUntil(...)` so they never block the response, and never let a logging failure fail a request.
- Pages Functions have no cron. Retention cleanup (delete `api_logs` older than 90 days, mark stale PENDING orders EXPIRED) is
  done lazily inside `/api/admin/*`, or by a separate cron Worker later. Note this in REPORT, and don't build the cron Worker.
- Check D1's current per-row and per-value size limit. If a raw provider payload might exceed it, do **not** store the raw
  payload in D1 (use R2 or drop it). `report_json` must be capped (reject anything over 512 KB and log it).

---

## 5. Normalized report contract (v1.0): what the frontend consumes

### 5.1 Design rules
- **Superset of the V1 mock shape.** Every field `js/app.js` reads today keeps its name and type. New fields are additive.
- **Provider-agnostic.** No broker-specific field names. Each provider adapter maps its payload onto this shape.
- `null` means **unknown or not provided**. `[]` means **known to be empty**. Never mix the two up.
- Dates are `YYYY-MM-DD` strings (timestamps are ISO-8601 UTC). Mileage is an integer in **miles** (the UI says "miles"). Money is a **number in USD**
  (as in V1 `lastSalePrice`).
- Brand codes come from a closed enum: `CLEAN, SALVAGE, FLOOD, JUNK, REBUILT, LEMON, HAIL, ODOMETER, FIRE, OTHER`.
  Unmapped provider brands become `OTHER`, with the raw text kept in `brandRaw`.

### 5.2 Shape (an example with every field)

```jsonc
{
  "schemaVersion": "1.0",
  "vin": "2T2HK31U4G1234567",
  "dataAsOf": "2026-12-03T08:14:51Z",            // provider fetch time (vin_reports.fetched_at)
  "source": "NMVTIS · Copart · NHTSA vPIC",      // display string (V1 field; built from `sources`)
  "sources": [ { "id": "nhtsa_vpic", "label": "NHTSA vPIC" },
               { "id": "<broker>",   "label": "NMVTIS (via <broker>)" } ],

  "vehicle": {
    "year": 2016, "make": "Lexus", "model": "RX 350", "trim": "Base",
    "body": "SUV, 4-door", "engine": "3.5L V6", "drive": "AWD", "fuel": "Gasoline",
    "origin": "Canada-built (imported to US)", "color": "Pearl White",
    "mileage": 118400                             // latest known reading, or null
  },

  "verdict": "fail",                              // pass | warn | fail | unknown, computed by flags.js

  "title": {
    "brand": "SALVAGE",                           // most severe current brand, or null if no title data
    "brands": ["FLOOD", "SALVAGE", "REBUILT"],    // every brand ever recorded (deduped, chronological)
    "state": "Louisiana",
    "issuedOn": "2021-09-08",
    "owners": 1,                                  // null if unknown
    "lastOdometer": 118400,
    "lien": { "status": "none" | "active" | "released" | null },
    "records": [
      { "date": "2021-09-08", "state": "LA", "event": "Salvage title issued",
        "brand": "SALVAGE", "brandRaw": "SALVAGE", "odometer": 97400 }   // odometer may be null
    ]
  },

  "odometer": [                                   // chronological
    { "date": "2021-08-30", "miles": 97400, "source": "Insurance", "suspect": false }
  ],

  "damage": {                                     // NEW (airbag/accident red flags)
    "totalLoss": true,                            // null if unknown
    "airbagDeployed": false,                      // null if unknown
    "events": [
      { "date": "2021-08-30", "type": "flood" | "collision" | "fire" | "hail" | "theft" | "other",
        "severity": "minor" | "moderate" | "severe" | null,
        "area": "Front" | null, "airbagDeployed": false | null, "source": "Insurance" }
    ]
  },

  "auction": {                                    // null if provider has no auction data
    "hasPhotos": true, "photoCount": 32,
    "lastSaleDate": "2021-10-02", "lastSalePrice": 6950,
    "location": "New Orleans, LA", "condition": "Flood / Does Not Run",
    "photos": [ { "url": "https://…", "r2Key": null } ]   // Phase 4b fills r2Key; UI may ignore for MVP
  },

  "flags": [                                      // ALWAYS these 8 keys, in this order
    { "key": "title",    "severity": "fail",    "usValue": "SALVAGE",
      "note": { "km": "…", "en": "Salvage title: insurer declared a total loss" } },
    { "key": "salvage",  "severity": "fail",    "usValue": "SALVAGE",  "note": { "km": "…", "en": "…" } },
    { "key": "flood",    "severity": "fail",    "usValue": "FLOOD",    "note": { "km": "…", "en": "…" } },
    { "key": "odometer", "severity": "warn",    "usValue": "CHECK",    "note": { "km": "…", "en": "…" } },
    { "key": "airbag",   "severity": "unknown", "usValue": "NO DATA",  "note": { "km": "…", "en": "…" } },
    { "key": "accident", "severity": "fail",    "usValue": "SEVERE",   "note": { "km": "…", "en": "…" } },
    { "key": "owners",   "severity": "pass",    "usValue": "1",        "note": { "km": "…", "en": "…" } },
    { "key": "lien",     "severity": "pass",    "usValue": "NONE",     "note": { "km": "…", "en": "…" } }
  ],

  "summary": {                                    // merged in from vin_reports columns at read time
    "km": "…", "en": "…",
    "source": "llm" | "template", "model": "claude-opus-5-5" | null
  },

  "meta": {                                       // per-request, added by GET /api/report/:id
    "reportId": "rpt_<vin>",                       // stable
    "orderRef": "VL-7K3Q9M",
    "generatedAt": "2026-12-03T08:15:02Z"
  }
}
```

`server/providers/contract.js` exports JSDoc typedefs and `assertNormalized(obj)`, a hand-written validator
(no deps) that checks required keys, types, enums, date formats, and the 8 flag keys. Run it in tests **and** before
every insert into `vin_reports`.

### 5.3 Provider adapter interface

```js
/** @typedef {{ hasRecords: boolean, counts: { titleRecords:number|null, odometerReadings:number|null,
 *              auctionSales:number|null, photos:number|null } }} Availability */
/** Every adapter in server/providers/*.js exports: */
export default {
  id: "mock",                                   // stable id stored in DB/logs
  label: "Demo data",                           // goes into `sources`
  costs: { availabilityMicros: 0, reportMicros: 0 },   // estimates for api_logs
  /** @returns {Promise<Availability>} */ async checkAvailability(vin, env, log) {},
  /** @returns {Promise<{ raw: unknown, providerRef: string|null }>} */ async fetchReport(vin, env, log) {},
  /** Pure function. raw → contract §5 minus flags/verdict/summary/meta. */ normalize(raw, vin) {}
};
```

Errors adapters must throw (`server/providers/index.js` handles them):
- `ProviderUnavailableError`: network failure, 5xx, timeout (15 s), or 429. **Triggers failover.**
- `ProviderNoRecordsError`: the provider answered with nothing. Triggers failover only if `FALLBACK_ON_EMPTY=true`.
- `ProviderAuthError` / `ProviderBadResponseError`: the provider is misconfigured or changed its schema. **Triggers failover** and logs a loud error code.

The orchestrator in `index.js` tries `[VIN_PROVIDER_PRIMARY, VIN_PROVIDER_FALLBACK]` in order, logs every attempt to `api_logs`,
and returns `{ providerId, result }`. Add a simple circuit breaker: if the primary has had ≥5 failures in the last 5 minutes (query
`api_logs`), skip straight to the fallback.

**Mock provider:** convert the 3 datasets in `js/mock-data.js` into **raw-ish** provider payloads under
`server/providers/fixtures/` (a different shape from the contract, so that `normalize()` actually gets exercised). Use the same vehicles and the same
events. Give the Lexus fixture `damage.events` (flood, severe, `airbagDeployed: null`) and give the Prius
`airbagDeployed: false`.

### 5.4 Red-flag rules engine (`server/flags.js`), deterministic, no LLM

| key | fail | warn | pass | unknown |
|---|---|---|---|---|
| `title` | any brand in {SALVAGE, FLOOD, JUNK, FIRE, ODOMETER} | brand in {REBUILT, LEMON, HAIL, OTHER} | title records exist and all are CLEAN | no title records |
| `salvage` | SALVAGE or JUNK brand, or `damage.totalLoss === true` | n/a | title data present, none of those | no title data |
| `flood` | FLOOD brand, or any `damage.events[].type === "flood"` | n/a | title data present and damage data present, no flood | otherwise |
| `odometer` | ODOMETER brand ("not actual", "exceeds mechanical limits") | any reading lower than an earlier one by >500 mi (mark it `suspect:true`, `usValue:"ROLLBACK SUSPECT"`), **or** >30,000 mi/yr between consecutive readings (`usValue:"CHECK"`) | ≥2 readings, monotonic | <2 readings |
| `airbag` | `damage.airbagDeployed === true` or any event with `airbagDeployed:true` | n/a | `=== false` | `null` |
| `accident` | any event with `severity:"severe"` (collision/fire) | any collision event of another severity | `damage.events` known and has no collision | `damage === null` |
| `owners` | n/a | `owners >= 3` | 1–2 | `null` |
| `lien` | n/a | `active` | `none` / `released` | `null` |

`verdict`: `fail` if any flag is fail. Otherwise `warn` if any is warn. Otherwise `unknown` if `title`, `salvage`, `flood`, or
`odometer` is unknown. Otherwise `pass`.

Flag `note` text comes from **bilingual templates inside flags.js** (not from the LLM), using the Khmer terms in AGENTS.md
§1.1 (`ឡានមូល`, `បុកធ្ងន់ / Salvage`, `លិចទឹក / Flood`, `កែគីឡូ`). Write numbers in the notes with Latin digits and
thousands separators (for example `88,600`), so they match the mono-font readings.

**Acceptance (tests/flags.test.mjs):** the fixtures give Prius → `pass`, Lexus → `fail`, Camry → `warn`, and Camry's
odometer flag is `ROLLBACK SUSPECT` with the 2022 reading `suspect:true`. Lexus `owners` may now be `pass` (1 owner),
which differs from V1's handwritten mock. That's acceptable; note it in REPORT.

---

## 6. Frontend integration contract (Phase 4)

### 6.1 New `public/js/api.js`
```js
export async function getConfig()                     // GET /api/config  (cache in memory)
export async function getPreview(vin)                 // GET /api/preview?vin=
export async function createCheckout(vin, lang)       // POST /api/checkout
export async function getOrderStatus(orderId, token)  // GET /api/order/:id/status  (X-Order-Token)
export async function getReport(orderId, token)       // GET /api/report/:id        (X-Order-Token)
export async function devConfirm(orderId, token)      // POST /api/dev/confirm/:id
```
Each one uses `fetch` with an `AbortController` timeout (preview 20 s, status 90 s, others 15 s), unwraps the envelope, and throws
`ApiError {code, reason, status}`. Network errors become `code: "NETWORK"`.

### 6.2 `public/js/app.js` changes (keep the markup, classes, and visual design the same)

| Area | Change |
|---|---|
| imports | Remove `getMockVehicle`. Import `EXAMPLE_VINS` from `./examples.js` and the API functions from `./api.js`. |
| `PRICE` const | Remove it. Get the price from `getConfig()` / the preview response. |
| `init()` | `await getConfig()`. Hide `#example-chips` and its eyebrow when `demoMode === false`. |
| `submitVin()` | After local `validateVin`, call `getPreview`. Show a loading state on `#vin-submit` (disabled, with an i18n "checking…" label). On `ApiError`, map it to i18n keys (§6.3). Call `addRecent` with the preview's vehicle. |
| `openPreview()` | Stays async and uses preview data. If `vinlarn.unlocked` has an entry for the VIN, call `getReport(orderId, token)` and go to step 4. If that returns 401/404, remove the stale entry and show the preview. |
| `enrichVehicle()` | **Delete it.** The server now merges the NHTSA data. |
| `renderPreview()` | Use `availability.sections` for the locked list and count. Mileage may be null (show `—`). |
| `renderQr()` | Replace the fake hash pattern with a real QR from `js/qr.js`, encoding `khqr.payload` (error correction M, quiet zone 4). Keep the SVG output, the `#0F172A` modules, and the KHQR badge. |
| `openCheckout()` | Call `createCheckout`. Show `ref`, the amounts, and the QR. Start the countdown from the server's `expiresAt`. **Save `{vin, orderId, token, ref, at}` to `vinlarn.pending` immediately**, so a reload or a closed tab can resume. Start polling. |
| polling | Every 3 s: `getOrderStatus`. On `PAID`/`FULFILLING`, swap the QR card's text to "Payment received, preparing report" (i18n). On `FULFILLED`, move the entry from pending to `vinlarn.unlocked`, call `getReport`, and go to step 4. On `EXPIRED`, show the expired message and a "new QR" button. On `FAILED`, show the order ref and the support message. Stop polling when the panel is left. |
| `#pay-done` button | In demo mode, label it "Simulate payment (demo)" and have it call `devConfirm`. Otherwise relabel it to "Check payment status" and have it trigger an immediate status poll. |
| `checkout.demo` note | Show it only when `paymentMode === "mock"`. |
| `renderReport()` | Read from the report JSON. Add the `unknown` verdict and severity. Show `dataAsOf` in the meta rows. Use `meta.orderRef` instead of the fake `"VL-" + vin.slice(-5)`. Use `title.owners`. Show the `damage` information through the new flags only (no new section is needed for the MVP). |
| `renderRecent()` | Remove the `getMockVehicle` filter. |
| localStorage | `vinlarn.unlocked` becomes an array of `{vin, orderId, token, ref, at}`. **Migration:** on load, drop legacy string entries (V1 mock unlocks). Cap it at 20 entries. Do not store full reports in localStorage. |
| `public/js/mock-data.js` | Delete it after Phase 4 (the fixtures now live in `server/providers/fixtures/`). |

### 6.3 New i18n keys (both `km` and `en`; there's a draft English text for each, and the Khmer must be natural, not literal)
`search.checking`, `err.network`, `err.rateLimited`, `err.upstream`, `err.noRecords`, `err.generic`,
`flag.airbag`, `flag.accident`, `report.verdict.unknown`, `report.meta.dataAsOf`, `report.note.absence`
(en: "No record does not guarantee no event. Records depend on what US states and insurers reported."),
`checkout.waiting`, `checkout.received`, `checkout.preparing`, `checkout.expired`, `checkout.newQr`,
`checkout.failed` (with the order ref), `checkout.checkStatus`, `checkout.simulate`, plus any new `preview.include.*`
needed for airbag and accident. List every new key in REPORT.

### 6.4 CSS
- `unknown` severity: reuse the neutral look (`.flag-dot.is-clear` → add an `.is-unknown` alias). For `.flag-val.is-unknown` and
  `.rep-banner.is-unknown`, use `--ink-muted` on `--surface-sunk` with `--line`. **No new colors.**
- The loading state on buttons uses opacity and a `disabled` cursor only. No spinners with glow, and nothing from AGENTS.md §2's list.

---

## 7. Phased build. Each phase is independently testable. Do not start phase N+1 until phase N is green.

Each phase has the same structure: **Build → Test → Definition of Done → Report.**
Assume the local dev loop is:
```
npx wrangler@<v> d1 migrations apply vinlarn --local
npx wrangler@<v> pages dev            # serves ./public + functions on http://localhost:8788
node --test tests/
node scripts/smoke.mjs http://localhost:8788 --phase <n>
```

### Phase 0: Scaffold and restructure (no behavior change)

Build:
1. `git mv index.html css js assets public/` (create `public/` first, and move `assets/` too if it exists). Run nothing else yet.
2. Add `wrangler.toml`, `.dev.vars.example`, `migrations/0001_init.sql` (§4), and `functions/api/_middleware.js` (request id,
   envelope, error catch-all), plus `health.js` and `config.js`. Add `server/env.js`, `server/http.js`, and `server/db.js` (minimal).
3. Fix the `.gitignore` `AGENTS.md` line. Add the one-paragraph architecture note to `AGENTS.md §4` (Wrangler CLI allowed, `public/` is the
   static root, `functions/` + `server/` + `migrations/` are backend, still no package.json or node_modules).
4. Create `tests/` with `vin.test.mjs`, and create `scripts/smoke.mjs` (Node 20+ `fetch`, no deps; it exits non-zero on failure).

Test:
- `node --test tests/` passes.
- `wrangler pages dev` serves the **unchanged V1 UI** at `/`, and the whole mock flow still works by hand (it still uses mock-data.js).
- `GET /api/health` returns `{ok:true, data:{db:true,…}}` once the local migration has been applied.
- `GET /wrangler.toml`, `/functions/api/health.js`, `/migrations/0001_init.sql`, and `/docs/backend-mvp/PLAN.md` all return 404.

Done when all of the above pass and the import-path check from §2.2 is recorded in REPORT.

### Phase 1: Free VIN preview (`GET /api/preview`)

Build: `server/vin.js`, `server/nhtsa.js` (port the mapping from `fetchVpic`, and add `fuel` and `origin` from `PlantCountry`),
`server/providers/{index,contract,mock}.js` with fixtures (availability only for now, but write `normalize()` too, because Phase 3 needs it),
the D1 `vin_previews` repository, `api_logs` writes, rate limiting, and `functions/api/preview.js`.

Test (unit and smoke):
- `?vin=ABC` → 400 `INVALID_VIN/length`. A VIN with `O` → `chars`. A bad check digit → `checkdigit`.
- The 3 mock VINs → 200 with `hasRecords:true`, non-zero counts, and the 8 section names. **No severities or brands appear anywhere in the body**
  (the smoke test greps the JSON for `SALVAGE|FLOOD|ROLLBACK|fail|warn` and must find nothing).
- A valid VIN that isn't in the fixtures → 200 with `hasRecords:false` (the mock provider answers "no records").
- Second call → `cached:true`, plus an `api_logs` row with `cache_hit=1` and **no** new `upstream` rows.
- NHTSA unreachable (simulate it with an env `NHTSA_BASE_URL` override pointing at a dead port) → still 200, with vehicle fields from the fixture or null.
- Primary provider forced to fail (env `MOCK_FAIL=availability`) with a fallback configured (`VIN_PROVIDER_FALLBACK=mock2`, a second mock instance) → 200,
  and `api_logs` shows both attempts.
- 21 requests inside a minute from the same IP → the 21st gets 429.

Done when every check above passes in `node --test` and in `smoke.mjs --phase 1`, and the D1 rows look right
(paste `wrangler d1 execute vinlarn --local --command "SELECT …"` output into REPORT).

### Phase 2: KHQR checkout + payment confirmation

Build:
1. `server/payments/khqr.js`: the EMVCo Merchant-Presented-Mode TLV builder + CRC16-CCITT-FALSE (poly `0x1021`, init `0xFFFF`)
   over the payload including `"6304"`. Fields to support: `00` payload format, `01` = `"12"` (dynamic), the Bakong merchant account
   template (tag `29` for an individual or `30` for a merchant; which one depends on the user's account), `52` MCC, `53` currency (`840` USD / `116` KHR),
   `54` amount, `58` `KH`, `59` merchant name, `60` city, `62` additional data (subtag `01` bill number = `ref`), the KHQR
   timestamp/expiry template (tag `99`), `63` CRC.
   **You must get the field layout from the official NBC/Bakong KHQR specification, not from memory.** Record the spec version
   and URL in REPORT. Mark the payload *unverified* until the user scans one with a real Cambodian banking app (§8, Q4).
   `khqr_md5` = MD5 hex of the full payload string (Bakong's lookup key). Web Crypto has no MD5, so write a small,
   tested pure-JS MD5 in `server/crypto.js` (test it against the RFC 1321 test vectors).
2. `server/payments/{index,mock,bakong,webhook}.js`, `server/ids.js`, `functions/api/checkout.js`,
   `order/[id]/status.js`, `webhook/khqr.js`, and `dev/confirm/[id].js`.
3. Status-poll behavior exactly as in §3.6, with fulfillment **stubbed** in this phase (PAID → FULFILLED with no report;
   Phase 3 replaces the stub).

Test:
- KHQR unit tests: the CRC of a known string, TLV length encoding (2-digit lengths), amount formatting (`3.99`, no
  thousands separator), payload deterministic for fixed inputs, and **if the spec publishes sample payloads, reproduce them byte for byte**.
- Checkout for a no-records VIN → 409. An invalid VIN → 400.
- Checkout returns a token. Status with no token or a wrong token → 401. With the right token → `PENDING`.
- `dev/confirm` works in mock mode. With `PAYMENT_MODE=bakong` **or** `APP_ENV=production` → 404 (the route acts as if it doesn't exist).
- Webhook: a valid HMAC → PAID. The same event again → 200, no change. A bad signature → 401. Wrong amount → rejected and logged. A stale timestamp → 401.
- An order past `expires_at` → `EXPIRED`, after which confirm → 409 `ORDER_EXPIRED`.
- Concurrency: fire 5 parallel status polls on a PAID order → `fulfill_attempts` increments exactly once (prove the atomic claim).

Done when every check above is green and REPORT documents the KHQR field table you implemented and its source.

### Phase 3: Fulfillment, provider adapters, report cache, LLM summary

Build:
1. Full `server/providers/mock.js` (`fetchReport` + `normalize`), `assertNormalized`, `server/flags.js` (§5.4), and
   `server/fulfill.js` (§3.8), replacing the Phase 2 stub. Add `functions/api/report/[id].js` and `admin/fulfill/[id].js`.
2. Add a **skeleton** for one real broker adapter, `server/providers/_template.js`, with every method throwing
   `ProviderAuthError("not configured")` and comments showing where the mapping goes. **Do not invent a real broker's API.**
   Implement a real adapter only after the user supplies its docs and keys (§8, Q2).
3. `server/summary.js`, which calls Claude through the Messages API with plain `fetch` (no SDK, because the zero-build rule applies):

```js
const res = await fetch("https://api.anthropic.com/v1/messages", {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-api-key": env.ANTHROPIC_API_KEY,
    "anthropic-version": "2026-10-21",
    "anthropic-beta": "server-side-fallback-2026-07-01"   // enables `fallbacks` below
  },
  body: JSON.stringify({
    model: env.LLM_MODEL || "claude-opus-5-5",
    max_tokens: 16000,
    fallbacks: "default",                 // server-side retry on another model if a safety classifier declines
    output_config: {
      effort: "medium",                   // set explicitly; summary is short and fact-bound
      format: { type: "json_schema", schema: SUMMARY_SCHEMA }
    },
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: JSON.stringify(facts) }]
  }),
  signal: AbortSignal.timeout(45000)
});
```
   - `SUMMARY_SCHEMA`: `{ type:"object", additionalProperties:false, required:["km","en"],
     properties:{ km:{type:"string"}, en:{type:"string"} } }`.
   - `facts` is a compact object built from the normalized report and the **already computed** flags and verdict: vehicle name,
     title brands, owners, odometer summary (including any rollback), damage, airbag, auction condition, the `unknown` keys,
     and `dataAsOf`. Do not send the raw provider payload.
   - `SYSTEM_PROMPT` rules: write 2–4 plain sentences per language. Use **only** the facts given, and never add a fact, number, or
     recommendation that isn't there. Name every fail and warn item. Say clearly when data is unknown. Use a neutral inspection-sheet tone.
     In Khmer, use these terms where they apply: `ឡានមូល` (only if verdict = pass), `បុកធ្ងន់ / Salvage`, `លិចទឹក / Flood`,
     `កែគីឡូ`. Keep English brand codes (SALVAGE, FLOOD) as-is inside the Khmer text, and write numbers with Latin digits.
   - Response handling: read the response with `res.json()`. If `stop_reason` is `"refusal"` or `"max_tokens"`, use the template. Otherwise
     find the `content` block with `type === "text"` (skip any `thinking` or `fallback` blocks), `JSON.parse` it, and check that both
     strings are non-empty and under 1,200 chars.
   - **Post-check against hallucination:** every number with 3 or more digits in the summary must appear in `facts`; if verdict = fail, the
     `en` text must contain at least one fail flag's key word; `ឡានមូល` must not appear unless verdict = pass. If any check fails,
     use the template and log `error_code = "LLM_POSTCHECK"`.
   - **Template fallback** (deterministic, bilingual, built from the flags) whenever `LLM_ENABLED=false`, the key is missing, the
     request times out, the HTTP response isn't 2xx, or the request is refused or fails the post-check. Fulfillment must **never** fail just because the LLM failed.
   - Look up the current request shape in Anthropic's docs before you write this code (structured outputs `output_config.format`,
     the `fallbacks` parameter, the `anthropic-version` header), and record the doc URLs in REPORT. Don't send `temperature`. Log
     `usage.input_tokens` and `usage.output_tokens` into `api_logs.cost_usd_micros`.

Test:
- `tests/normalize.test.mjs`: each fixture → `assertNormalized` passes, and null-versus-empty semantics are preserved.
- `tests/flags.test.mjs`: the §5.4 acceptance tests, plus edge cases (no readings → unknown, 1 reading → unknown,
  an equal reading → not suspect, a 501 mi drop → suspect).
- `tests/summary.test.mjs` (no network; inject a fake `fetch`): parses a success response; refusal → template;
  `max_tokens` → template; malformed JSON → template; post-check catches an invented number → template.
- `tests/fulfill.test.mjs` (in-memory fake DB + fake providers): first fulfillment calls the provider once; a second order for the same
  VIN calls it **zero** times; primary down → fallback used; both down → order stays `FULFILLING` and then `PAID` for retry, and after 3
  attempts becomes `FAILED`.
- Smoke: full mock flow over HTTP (preview → checkout → dev/confirm → status poll until FULFILLED → report), where the report passes
  `assertNormalized` and has the expected verdict for each of the 3 VINs. Report with a wrong token → 401.
- If `ANTHROPIC_API_KEY` is present in `.dev.vars` (ask the user; don't create one), run the smoke with `LLM_ENABLED=true` **once per
  fixture** and paste the 3 summaries (km + en) into REPORT for human review. Otherwise mark this step "pending key".

Done when every unit test and the smoke run are green, and REPORT includes sample report JSON for the Lexus fixture.

### Phase 4: Frontend integration

Build: everything in §6, plus `public/_headers` (at least `X-Content-Type-Options: nosniff`,
`Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`,
`X-Frame-Options: DENY`. Skip a strict CSP for now, because the Tailwind CDN injects styles; record that as a follow-up). Use
`public/js/qr.js` (a hand-written or vendored encoder, per rule 1.2). Delete `public/js/mock-data.js`.

Test (manual, in a browser against `wrangler pages dev`; record a checklist with pass/fail in REPORT, and add screenshots if you can):
1. Khmer default; the EN toggle switches instantly on every one of the 4 screens and in every new state (loading, waiting, preparing, expired, failed).
2. Khmer text never clips (look closely at `ិ ី ឹ ឺ` and subscripts) in the new strings.
3. The full flow for all 3 demo VINs ends on the right verdict banner, and the summary shows `summary.source`.
4. Scan the generated QR with any phone QR reader: the decoded text equals `khqr.payload` exactly.
5. Reloading in the middle of checkout resumes from `vinlarn.pending`. Reopening a recent unlocked VIN loads the report from the server.
6. Legacy `vinlarn.unlocked = ["JTDKN3DU4L1234567"]` in localStorage doesn't crash anything and gets cleaned up.
7. With the server stopped: friendly `err.network` messages appear and nothing is stuck disabled.
8. `DEMO_MODE=false`: example chips are hidden and there's no simulate button. With `PAYMENT_MODE=mock` plus `APP_ENV=production`, every API call returns 500 CONFIG_ERROR (fail closed).
9. At 375 px width the layout matches V1, and none of the AGENTS.md §2 forbidden styles have been introduced.
10. Print (`report-print`) still produces a clean report.

Done when the checklist is all pass (or every failure has a filed open item), `node --test` is green, and the full smoke run is green.

### Phase 4b (optional; do it only if the user says so in REPORT): R2 auction photo caching
Before anything else, there's a legal question to clear with the user (§8, Q6). If approved: on fulfillment, copy up to N photo URLs into R2
`photos/{vin}/{i}.jpg`, set `r2Key`, and serve them through `GET /api/photo/:orderId/:i` (token-checked). Don't build it otherwise.

---

## 8. Questions the user must answer. Copy these into REPORT → Open questions, with your current default.

| # | Question | Default until answered |
|---|---|---|
| Q1 | **Price:** the UI says $2.99 / 12,000 ៛ and the brief says $3.99. Which is final? Which KHR figure, or which exchange-rate rule? Is the charge in USD or KHR? | USD 3.99, displayed as ≈16,000 ៛, charged in USD |
| Q2 | **VIN data brokers:** which primary and fallback providers? API docs, sandbox keys, per-call pricing, and whether the "availability check" costs money. | `mock` only |
| Q3 | **KHQR route:** direct Bakong merchant account (poll check-by-md5 with a Bakong API token) or a PSP/bank gateway that sends webhooks? Which one, plus the webhook spec and signing scheme. | `mock`. Bakong poll adapter built against the spec but untested |
| Q4 | **Bakong account details:** account ID (`name@bank`), individual or merchant, merchant name and city, MCC. Is the Bakong API restricted by IP or region from Cloudflare's network? | blank, so non-mock modes fail closed |
| Q5 | **Legal/data licensing:** do the broker terms allow reselling, and permanently caching, NMVTIS/title data to consumers in Cambodia? Is a disclaimer or terms page required? | permanent cache, plus the `report.note.absence` disclaimer |
| Q6 | **Auction photos:** do you have the rights to cache or re-serve auction images? | do not cache; link or show count only |
| Q7 | **Cache freshness:** "permanent" means a buyer may see data that's months old. Should there be a re-fetch policy (for example, refresh if older than 90 days, at your cost)? | permanent, with "data as of" shown |
| Q8 | **LLM:** confirm Claude via the Anthropic API, the model (`claude-opus-5-5` is configured; it's one call per unique VIN and then cached), and supply `ANTHROPIC_API_KEY`. | `LLM_ENABLED=false`, template summaries |
| Q9 | **Refunds:** process when an order is PAID but FAILED (both providers down). Manual via the order ref? Is there a support contact to show? | show the order ref and a generic message |
| Q10 | **Tooling:** OK to use `npx wrangler` (downloads the CLI; adds nothing to the repo) and update AGENTS.md §4 to say so? | ask before the first run |
| Q11 | **Domain and Cloudflare account:** which account and project name for D1 (`wrangler d1 create`) and Pages? | local only |

---

## 9. Reporting back

- Keep `docs/backend-mvp/REPORT.md` up to date (template: `REPORT_TEMPLATE.md`). Fill it in **as you go**.
- For every claim of "passes", paste the actual command and its trimmed output. Don't write "should work". If something wasn't run,
  say so and explain why.
- At the end, make sure REPORT has a **"How to run it yourself"** section the user can follow in PowerShell on Windows.
- Your final chat message to the user is short: the phase status table and the path to REPORT.md.
