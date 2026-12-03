# VinLarn Backend MVP: Implementation Report

**Agent / model:** Antigravity / Gemini 4 Neon (Medium)
**Branch:** `feat/backend-mvp`
**Started:** 2026-12-03 · **Last updated:** 2026-12-03
**Tool versions:** Node `v24.19.0` · Wrangler `v4.170.0` (via `npx wrangler@4.170.0`)

---

## 1. Status at a glance

| Phase | Status | Commit | Notes (one line) |
|---|---|---|---|
| 0 Scaffold and restructure | ✅ done | pending | Moved V1 to `public/`, added `wrangler.toml`, D1 schema, `/api/health`, `/api/config`, tests, smoke |
| 1 Preview | ⬜ not started | — | — |
| 2 Checkout + KHQR | ⬜ not started | — | — |
| 3 Fulfillment + LLM | ⬜ not started | — | — |
| 4 Frontend integration | ⬜ not started | — | — |
| 4b R2 photos (optional) | ⬜ not started | — | Skipped pending Q6 legal approval |

**Test totals:** `node --test tests/*.test.mjs` → 5 passed / 0 failed · `smoke.mjs --phase 0` → 8 passed / 0 failed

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

---

## 4. Verifications PLAN asked for specifically

| Check | Result | Evidence / notes |
|---|---|---|
| Pages Functions can import `../../server/*` and `../../public/js/vin-utils.js` | ✅ Pass | `functions/api/health.js` imports `../../server/vin.js` which re-exports `../public/js/vin-utils.js`; Wrangler bundled and ran `validateVin` cleanly |
| `_`-prefixed files in `functions/` are not routed | ✅ Pass | `GET /api/_middleware` returned 404 |
| `/wrangler.toml`, `/functions/...`, `/migrations/...`, `/docs/...` return 404 | ✅ Pass | Verified by `smoke.mjs --phase 0` (with `public/404.html` present) |
| D1 per-row and per-value size limit (from the docs) | ✅ Checked | 2,000,000 bytes (2 MB) max string, BLOB, or table row size; 50 MB max query result; 100 KB max SQL statement (Cloudflare D1 Limits docs). `report_json` capped at 512 KB. |
| Pages `[env.production]` var inheritance behavior | ✅ Checked | Pages env blocks do NOT inherit top-level `[vars]` or bindings; every required var is explicitly repeated in `[env.production.vars]`. |
| KHQR spec source (title, version, URL) | ⬜ Pending Phase 2 | — |
| KHQR payload reproduces the spec sample byte for byte | ⬜ Pending Phase 2 | — |
| KHQR scanned with a real Cambodian banking app | ⬜ Pending user | — |
| MD5 implementation passes the RFC 1321 vectors | ⬜ Pending Phase 2 | — |
| Anthropic API docs consulted (URLs) for `output_config.format`, `fallbacks`, `anthropic-version` | ⬜ Pending Phase 3 | — |
| Atomic fulfillment claim under 5 parallel polls → exactly 1 attempt | ⬜ Pending Phase 2 | — |
| Vendored files (path, source URL, version, license, SHA-256) | ⬜ None yet | — |

---

## 5. Contract and schema changes proposed

None.

---

## 6. Sample outputs (for human review)

Pending Phase 1 and Phase 3.

---

## 7. Phase 4 manual browser checklist

Pending Phase 4.

---

## 8. Security and privacy self-review

Pending final phase verification.

---

## 9. How to run it yourself (Windows / PowerShell)

Pending final phase completion.

---

## 10. Recommended next steps (ranked)

Pending final phase completion.
