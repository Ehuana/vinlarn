#!/usr/bin/env node
/* ═══════════════════════════════════════════
   scripts/smoke.mjs — End-to-end HTTP smoke test
   Usage: node scripts/smoke.mjs http://localhost:8788 --phase 1
   ═══════════════════════════════════════════ */

import assert from "node:assert/strict";

const args = process.argv.slice(2);
const baseUrl = (args[0] || "http://localhost:8788").replace(/\/$/, "");
const phaseIdx = args.indexOf("--phase");
const targetPhase = phaseIdx !== -1 ? Number(args[phaseIdx + 1]) : 0;

let passed = 0;
let failed = 0;

async function check(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL  ${name}\n      ${err?.message || err}`);
  }
}

async function fetchJson(path, init = {}) {
  const res = await fetch(`${baseUrl}${path}`, init);
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return { res, body, text };
}

async function runPhase0() {
  await check("GET / serves V1 HTML", async () => {
    const res = await fetch(`${baseUrl}/`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /VinLarn/);
    assert.match(html, /js\/app\.js/);
  });

  await check("GET /api/health returns ok:true, db:true", async () => {
    const { res, body } = await fetchJson("/api/health");
    assert.equal(res.status, 200);
    assert.ok(res.headers.get("x-request-id"), "missing X-Request-Id");
    assert.equal(body.ok, true);
    assert.equal(body.data.db, true);
    assert.equal(body.data.ok, true);
    assert.ok(typeof body.data.env === "string");
  });

  await check("GET /api/config returns price and mode", async () => {
    const { res, body } = await fetchJson("/api/config");
    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(typeof body.data.demoMode, "boolean");
    assert.equal(body.data.price.currency, "USD");
    assert.equal(body.data.price.usdCents, 399);
    assert.equal(body.data.price.khr, 16000);
  });

  for (const forbidden of [
    "/wrangler.toml",
    "/functions/api/health.js",
    "/migrations/0001_init.sql",
    "/docs/backend-mvp/PLAN.md",
    "/api/_middleware"
  ]) {
    await check(`GET ${forbidden} returns 404`, async () => {
      const res = await fetch(`${baseUrl}${forbidden}`);
      assert.equal(res.status, 404, `expected 404 for ${forbidden}, got ${res.status}`);
    });
  }
}

async function runPhase1() {
  const testIp = `198.51.100.${Math.floor(Math.random() * 200) + 10}`;
  const hdrs = { "cf-connecting-ip": testIp };

  await check("GET /api/preview?vin=ABC -> 400 INVALID_VIN/length", async () => {
    const { res, body } = await fetchJson("/api/preview?vin=ABC", { headers: hdrs });
    assert.equal(res.status, 400);
    assert.equal(body.ok, false);
    assert.equal(body.error.code, "INVALID_VIN");
    assert.equal(body.error.reason, "length");
  });

  await check("GET /api/preview with O -> 400 INVALID_VIN/chars", async () => {
    const { res, body } = await fetchJson("/api/preview?vin=JTDKN3DU4L123456O", { headers: hdrs });
    assert.equal(res.status, 400);
    assert.equal(body.error.code, "INVALID_VIN");
    assert.equal(body.error.reason, "chars");
  });

  await check("GET /api/preview bad check digit -> 400 INVALID_VIN/checkdigit", async () => {
    const { res, body } = await fetchJson("/api/preview?vin=JTDKN3DU9L1234567", { headers: hdrs });
    assert.equal(res.status, 400);
    assert.equal(body.error.code, "INVALID_VIN");
    assert.equal(body.error.reason, "checkdigit");
  });

  const leakRegex = /SALVAGE|FLOOD|ROLLBACK|\bfail\b|\bwarn\b/;
  for (const vin of ["JTDKN3DU4L1234567", "2T2HK31U4G1234567", "4T1BF3EK0J1234567"]) {
    await check(`GET /api/preview?vin=${vin} -> 200 with records and no paid leaks`, async () => {
      const { res, body, text } = await fetchJson(`/api/preview?vin=${vin}`, { headers: hdrs });
      assert.equal(res.status, 200);
      assert.equal(body.ok, true);
      assert.equal(body.data.vin, vin);
      assert.equal(body.data.availability.hasRecords, true);
      assert.ok(body.data.availability.counts.titleRecords > 0);
      assert.equal(body.data.availability.sections.length, 8);
      assert.equal(leakRegex.test(text), false, `paid info leaked in preview: ${text}`);
    });
  }

  await check("GET /api/preview valid unknown VIN -> 200 hasRecords:false", async () => {
    // 1HGCM82633A004352 has valid ISO 3779 check digit '3'
    const { res, body } = await fetchJson("/api/preview?vin=1HGCM82633A004352", { headers: hdrs });
    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.data.availability.hasRecords, false);
  });

  await check("Second GET /api/preview for cached VIN returns cached:true", async () => {
    const { res, body } = await fetchJson("/api/preview?vin=2T2HK31U4G1234567", { headers: hdrs });
    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.data.cached, true);
  });

  await check("21 preview requests in 1 minute from same IP -> 21st returns 429", async () => {
    const rlIp = `203.0.113.${Math.floor(Math.random() * 200) + 10}`;
    let got429 = false;
    for (let i = 1; i <= 21; i++) {
      const { res, body } = await fetchJson("/api/preview?vin=JTDKN3DU4L1234567", {
        headers: { "cf-connecting-ip": rlIp }
      });
      if (i <= 20) {
        assert.equal(res.status, 200, `expected 200 on request #${i}, got ${res.status}`);
      } else {
        assert.equal(res.status, 429, `expected 429 on request #21, got ${res.status}`);
        assert.equal(body.error.code, "RATE_LIMITED");
        got429 = true;
      }
    }
    assert.equal(got429, true);
  });
}

async function main() {
  console.log(`Running smoke tests against ${baseUrl} (up to phase ${targetPhase})...\n`);
  await runPhase0();
  if (targetPhase >= 1) await runPhase1();

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
