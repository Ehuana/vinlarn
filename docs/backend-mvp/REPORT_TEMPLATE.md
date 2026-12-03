# VinLarn Backend MVP: Implementation Report

> Copy this file to `docs/backend-mvp/REPORT.md` and fill it in **as you work**, not only at the end.
> Rules: paste the real commands and their trimmed output as evidence. Write "NOT RUN" plus the reason, never "should work".
> Keep it factual and short. The user reads this to decide what happens next.

**Agent / model:**
**Branch:** `feat/backend-mvp`
**Started:** YYYY-MM-DD · **Last updated:** YYYY-MM-DD
**Tool versions:** Node `vX` · Wrangler `vX` (via `npx wrangler@X`)

---

## 1. Status at a glance

| Phase | Status (✅ done / 🟡 partial / ⛔ blocked / ⬜ not started) | Commit | Notes (one line) |
|---|---|---|---|
| 0 Scaffold and restructure | | | |
| 1 Preview | | | |
| 2 Checkout + KHQR | | | |
| 3 Fulfillment + LLM | | | |
| 4 Frontend integration | | | |
| 4b R2 photos (optional) | | | |

**Test totals:** `node --test` → X passed / Y failed · `smoke.mjs` → X passed / Y failed

---

## 2. Blockers and open questions (needs the user)

Copy PLAN §8 (Q1 to Q11) here. Update each row as answers come in, and add any new ones.

| # | Question | Default used | Impact if unanswered | Answer (user fills) |
|---|---|---|---|---|
| Q1 | | | | |

**Approvals requested** (for example, running `npx wrangler`, downloading or vendoring a file):

| What | Why | Approved? |
|---|---|---|
| | | |

---

## 3. Phase logs

Repeat this block for each phase.

### Phase N: <name>

**What was built** (2 to 5 bullets)
-

**Files added / changed / deleted**
| Path | A/M/D | Purpose |
|---|---|---|
| | | |

**Commands run and evidence**
```text
> node --test tests/
...trimmed output...

> node scripts/smoke.mjs http://localhost:8788 --phase N
...trimmed output...

> npx wrangler@X d1 execute vinlarn --local --command "SELECT ..."
...trimmed output...
```

**Definition of Done checklist** (copy the items from PLAN §7 for this phase)
- [ ] item: evidence or the reason it wasn't done
- [ ]

**Deviations from PLAN** (what changed, why, and whether the user needs to approve it)
-

**Defaults I chose** (decisions PLAN left open)
-

**Known issues / follow-ups**
-

---

## 4. Verifications PLAN asked for specifically

| Check | Result | Evidence / notes |
|---|---|---|
| Pages Functions can import `../../server/*` and `../../public/js/vin-utils.js` | | |
| `_`-prefixed files in `functions/` are not routed | | |
| `/wrangler.toml`, `/functions/...`, `/migrations/...`, `/docs/...` return 404 | | |
| D1 per-row and per-value size limit (from the docs) | | the value plus a link |
| Pages `[env.production]` var inheritance behavior | | |
| KHQR spec source (title, version, URL) | | |
| KHQR payload reproduces the spec sample byte for byte | | |
| KHQR scanned with a real Cambodian banking app | | user to do; mark "pending" |
| MD5 implementation passes the RFC 1321 vectors | | |
| Anthropic API docs consulted (URLs) for `output_config.format`, `fallbacks`, `anthropic-version` | | |
| Atomic fulfillment claim under 5 parallel polls → exactly 1 attempt | | |
| Vendored files (path, source URL, version, license, SHA-256) | | |

---

## 5. Contract and schema changes proposed

If you believe PLAN §4 (schema) or §5 (report contract) needs to change, propose it here and don't apply it until the user approves.

| Proposal | Reason | Compatibility impact |
|---|---|---|
| | | |

---

## 6. Sample outputs (for human review)

**Preview response, Lexus fixture**
```json
```

**Full report, Lexus fixture** (trim the long arrays)
```json
```

**LLM summaries** (only if a key was supplied; otherwise "pending key")
| VIN | verdict | summary.source | km | en | post-check |
|---|---|---|---|---|---|
| JTDKN3DU4L1234567 | | | | | |
| 2T2HK31U4G1234567 | | | | | |
| 4T1BF3EK0J1234567 | | | | | |

---

## 7. Phase 4 manual browser checklist

| # | Check (PLAN §7 Phase 4) | km | en | Notes / screenshot path |
|---|---|---|---|---|
| 1 | Instant language toggle on every screen and state | | | |
| 2 | No Khmer vowel or subscript clipping in new strings | | | |
| 3 | Full flow for the 3 demo VINs gives the right verdict | | | |
| 4 | QR decodes exactly to `khqr.payload` | | | |
| 5 | Reload mid-checkout resumes; recent unlocked report reopens | | | |
| 6 | Legacy localStorage handled | | | |
| 7 | Server-down errors are friendly | | | |
| 8 | DEMO_MODE=false hides demo UI; prod + mock fails closed | | | |
| 9 | 375 px layout matches V1; no forbidden styles | | | |
| 10 | Print view | | | |

**New i18n keys added** (key: en text / km text)
-

---

## 8. Security and privacy self-review

| Item | Status | Notes |
|---|---|---|
| No secret in git (`git grep -nE "sk-ant|api[_-]?key\s*=\s*['\"][^'\"]+"`) | | |
| `.dev.vars` ignored; `.dev.vars.example` has names only | | |
| Reports only reachable with orderId + token; token never in a URL | | |
| Mock confirm unreachable in prod or non-mock modes | | |
| Webhook: HMAC over the raw body, timestamp window, idempotent | | |
| Only hashed IPs stored; no payer PII logged | | |
| All upstream JSON size-capped and validated before storing | | |
| All rendered strings escaped with `esc()` | | |

---

## 9. How to run it yourself (Windows / PowerShell)

Write numbered steps the user can paste in, from a fresh clone: create `.dev.vars` from the example, apply the migrations
locally, start `pages dev`, run the tests, run the smoke test, open the browser, try the 3 demo VINs, and switch to EN.

1.
2.

---

## 10. Recommended next steps (ranked)

1.
2.
3.
