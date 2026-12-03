#!/usr/bin/env node
/* ═══════════════════════════════════════════
   scripts/smoke.mjs — End-to-end HTTP smoke test
   Usage: node scripts/smoke.mjs http://localhost:8788 --phase 3
   ═══════════════════════════════════════════ */

import assert from "node:assert/strict";
import { hmacSha256Hex } from "../server/crypto.js";
import { assertNormalized } from "../server/providers/contract.js";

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

  // Needs the live NHTSA API (free, no key).
  await check("GET /api/preview real VIN, no broker -> 200 NHTSA specs, reportAvailable:false", async () => {
    const { res, body } = await fetchJson("/api/preview?vin=1HGCM82633A004352", { headers: hdrs });
    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.data.vehicle.make, "HONDA");
    assert.equal(body.data.availability.hasRecords, null);
    assert.equal(body.data.availability.source, "nhtsa");
    assert.equal(body.data.reportAvailable, false);
  });

  await check("GET /api/preview fake VIN (valid check digit, unknown to NHTSA) -> 400 INVALID_VIN/notfound", async () => {
    const { res, body } = await fetchJson("/api/preview?vin=11111111111111111", { headers: hdrs });
    assert.equal(res.status, 400);
    assert.equal(body.error.code, "INVALID_VIN");
    assert.equal(body.error.reason, "notfound");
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

async function runPhase2() {
  const testIp = `198.51.100.${Math.floor(Math.random() * 200) + 10}`;
  const jsonHdrs = { "content-type": "application/json", "cf-connecting-ip": testIp };

  await check("POST /api/checkout invalid VIN -> 400 INVALID_VIN", async () => {
    const { res, body } = await fetchJson("/api/checkout", {
      method: "POST",
      headers: jsonHdrs,
      body: JSON.stringify({ vin: "BAD", lang: "km" })
    });
    assert.equal(res.status, 400);
    assert.equal(body.error.code, "INVALID_VIN");
  });

  await check("POST /api/checkout fake VIN -> 400 INVALID_VIN/notfound (no order)", async () => {
    const { res, body } = await fetchJson("/api/checkout", {
      method: "POST",
      headers: jsonHdrs,
      body: JSON.stringify({ vin: "11111111111111111", lang: "en" })
    });
    assert.equal(res.status, 400);
    assert.equal(body.error.reason, "notfound");
  });

  await check("POST /api/checkout real VIN, no broker -> 503 REPORTS_NOT_CONNECTED (no order)", async () => {
    const { res, body } = await fetchJson("/api/checkout", {
      method: "POST",
      headers: jsonHdrs,
      body: JSON.stringify({ vin: "1HGCM82633A004352", lang: "en" })
    });
    assert.equal(res.status, 503);
    assert.equal(body.error.code, "REPORTS_NOT_CONNECTED");
  });

  let order = null;
  await check("POST /api/checkout valid mock VIN -> 201 with token & KHQR", async () => {
    const { res, body } = await fetchJson("/api/checkout", {
      method: "POST",
      headers: jsonHdrs,
      body: JSON.stringify({ vin: "JTDKN3DU4L1234567", lang: "km" })
    });
    assert.equal(res.status, 201);
    assert.equal(body.ok, true);
    assert.match(body.data.orderId, /^ord_/);
    assert.match(body.data.ref, /^VL-/);
    assert.ok(body.data.accessToken.length >= 32);
    assert.ok(body.data.khqr.payload.startsWith("000201010212"));
    assert.equal(body.data.khqr.md5.length, 32);
    order = body.data;
  });

  await check("GET /api/order/:id/status without or wrong token -> 401", async () => {
    const noTok = await fetchJson(`/api/order/${order.orderId}/status`);
    assert.equal(noTok.res.status, 401);

    const badTok = await fetchJson(`/api/order/${order.orderId}/status`, {
      headers: { "x-order-token": "wrong-token" }
    });
    assert.equal(badTok.res.status, 401);
  });

  await check("GET /api/order/:id/status with right token -> PENDING", async () => {
    const { res, body } = await fetchJson(`/api/order/${order.orderId}/status`, {
      headers: { "x-order-token": order.accessToken }
    });
    assert.equal(res.status, 200);
    assert.equal(body.data.status, "PENDING");
    assert.equal(body.data.reportReady, false);
  });

  await check("POST /api/dev/confirm/:id + 5 parallel status polls -> FULFILLED", async () => {
    const conf = await fetchJson(`/api/dev/confirm/${order.orderId}`, {
      method: "POST",
      headers: { "x-order-token": order.accessToken }
    });
    assert.equal(conf.res.status, 200);
    assert.equal(conf.body.data.confirmed, true);

    const polls = await Promise.all(
      Array.from({ length: 5 }, () =>
        fetchJson(`/api/order/${order.orderId}/status`, {
          headers: { "x-order-token": order.accessToken }
        })
      )
    );
    for (const p of polls) {
      assert.equal(p.res.status, 200);
      assert.ok(["FULFILLING", "FULFILLED"].includes(p.body.data.status));
    }

    const finalPoll = await fetchJson(`/api/order/${order.orderId}/status`, {
      headers: { "x-order-token": order.accessToken }
    });
    assert.equal(finalPoll.body.data.status, "FULFILLED");
    assert.equal(finalPoll.body.data.reportReady, true);
  });

  const webhookSecret = process.env.KHQR_WEBHOOK_SECRET || "dev-webhook-secret";
  await check("Webhook: valid HMAC marks PAID, repeat is idempotent, bad sig/stale/amount rejected", async () => {
    const co = await fetchJson("/api/checkout", {
      method: "POST",
      headers: jsonHdrs,
      body: JSON.stringify({ vin: "2T2HK31U4G1234567", lang: "en" })
    });
    assert.equal(co.res.status, 201);
    const whOrder = co.body.data;

    const nowSec = Math.floor(Date.now() / 1000);
    const badAmountBody = JSON.stringify({
      orderRef: whOrder.ref,
      txnId: `wh_bad_${Date.now()}`,
      amountCents: 100,
      currency: "USD"
    });
    const badAmountSig = await hmacSha256Hex(webhookSecret, `${nowSec}.${badAmountBody}`);
    const badAmountRes = await fetchJson("/api/webhook/khqr", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-khqr-timestamp": String(nowSec),
        "x-khqr-signature": badAmountSig
      },
      body: badAmountBody
    });
    assert.equal(badAmountRes.res.status, 400);

    const goodBody = JSON.stringify({
      orderRef: whOrder.ref,
      txnId: `wh_ok_${Date.now()}`,
      amountCents: 399,
      currency: "USD"
    });

    const badSigRes = await fetchJson("/api/webhook/khqr", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-khqr-timestamp": String(nowSec),
        "x-khqr-signature": "0".repeat(64)
      },
      body: goodBody
    });
    assert.equal(badSigRes.res.status, 401);

    const staleTs = nowSec - 600;
    const staleSig = await hmacSha256Hex(webhookSecret, `${staleTs}.${goodBody}`);
    const staleRes = await fetchJson("/api/webhook/khqr", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-khqr-timestamp": String(staleTs),
        "x-khqr-signature": staleSig
      },
      body: goodBody
    });
    assert.equal(staleRes.res.status, 401);

    const goodSig = await hmacSha256Hex(webhookSecret, `${nowSec}.${goodBody}`);
    const okRes = await fetchJson("/api/webhook/khqr", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-khqr-timestamp": String(nowSec),
        "x-khqr-signature": goodSig
      },
      body: goodBody
    });
    assert.equal(okRes.res.status, 200);
    assert.equal(okRes.body.data.received, true);

    const dupRes = await fetchJson("/api/webhook/khqr", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-khqr-timestamp": String(nowSec),
        "x-khqr-signature": goodSig
      },
      body: goodBody
    });
    assert.equal(dupRes.res.status, 200);
    assert.equal(dupRes.body.data.duplicate, true);
  });
}

async function runPhase3() {
  const testIp = `198.51.100.${Math.floor(Math.random() * 200) + 10}`;
  const jsonHdrs = { "content-type": "application/json", "cf-connecting-ip": testIp };

  const fixtures = [
    { vin: "JTDKN3DU4L1234567", expectedVerdict: "pass" },
    { vin: "2T2HK31U4G1234567", expectedVerdict: "fail" },
    { vin: "4T1BF3EK0J1234567", expectedVerdict: "warn" }
  ];

  let lastOrder = null;

  for (const fx of fixtures) {
    await check(`Full mock flow for ${fx.vin} -> verdict=${fx.expectedVerdict}`, async () => {
      const prev = await fetchJson(`/api/preview?vin=${fx.vin}`, { headers: { "cf-connecting-ip": testIp } });
      assert.equal(prev.res.status, 200);

      const co = await fetchJson("/api/checkout", {
        method: "POST",
        headers: jsonHdrs,
        body: JSON.stringify({ vin: fx.vin, lang: "km" })
      });
      assert.equal(co.res.status, 201);
      const ord = co.body.data;
      lastOrder = ord;

      const conf = await fetchJson(`/api/dev/confirm/${ord.orderId}`, {
        method: "POST",
        headers: { "x-order-token": ord.accessToken }
      });
      assert.equal(conf.res.status, 200);

      const st = await fetchJson(`/api/order/${ord.orderId}/status`, {
        headers: { "x-order-token": ord.accessToken }
      });
      assert.equal(st.res.status, 200);
      assert.equal(st.body.data.status, "FULFILLED");
      assert.equal(st.body.data.reportReady, true);

      const rep = await fetchJson(`/api/report/${ord.orderId}`, {
        headers: { "x-order-token": ord.accessToken }
      });
      assert.equal(rep.res.status, 200);
      assert.equal(rep.body.ok, true);
      assertNormalized(rep.body.data, { requireFlags: true, requireSummary: true, requireMeta: true });
      assert.equal(rep.body.data.verdict, fx.expectedVerdict);
      assert.equal(rep.body.data.meta.orderRef, ord.ref);
    });
  }

  await check("GET /api/report/:id with wrong token -> 401", async () => {
    const res = await fetchJson(`/api/report/${lastOrder.orderId}`, {
      headers: { "x-order-token": "bad-token" }
    });
    assert.equal(res.res.status, 401);
  });

  await check("POST /api/admin/fulfill/:id requires Bearer ADMIN_TOKEN", async () => {
    const unauth = await fetchJson(`/api/admin/fulfill/${lastOrder.orderId}`, { method: "POST" });
    assert.equal(unauth.res.status, 401);

    const adminToken = process.env.ADMIN_TOKEN || "dev-admin-token";
    const ok = await fetchJson(`/api/admin/fulfill/${lastOrder.orderId}`, {
      method: "POST",
      headers: { authorization: `Bearer ${adminToken}` }
    });
    assert.equal(ok.res.status, 200);
    assert.equal(ok.body.data.status, "FULFILLED");
  });
}

async function main() {
  console.log(`Running smoke tests against ${baseUrl} (up to phase ${targetPhase})...\n`);
  await runPhase0();
  if (targetPhase >= 1) await runPhase1();
  if (targetPhase >= 2) await runPhase2();
  if (targetPhase >= 3) await runPhase3();

  console.log(`\nSummary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
