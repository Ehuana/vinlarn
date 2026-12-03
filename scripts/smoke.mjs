#!/usr/bin/env node
/* ═══════════════════════════════════════════
   scripts/smoke.mjs — End-to-end HTTP smoke test
   Usage: node scripts/smoke.mjs http://localhost:8788 --phase 0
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

async function main() {
  console.log(`Running smoke tests against ${baseUrl} (up to phase ${targetPhase})...\n`);
  await runPhase0();

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
