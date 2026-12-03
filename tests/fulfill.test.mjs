import test from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../server/env.js";
import { fulfillOrder } from "../server/fulfill.js";
import mockProvider from "../server/providers/mock.js";
import { ProviderUnavailableError } from "../server/providers/contract.js";

function createFakeDb() {
  const reports = new Map();
  const orders = new Map();
  const previews = new Map();
  const logs = [];

  return {
    reports,
    orders,
    previews,
    logs,
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async first() {
              if (sql.includes("FROM vin_reports WHERE vin = ?")) {
                return reports.get(args[0]) ?? null;
              }
              if (sql.includes("FROM vin_previews WHERE vin = ?")) {
                return previews.get(args[0]) ?? null;
              }
              if (sql.includes("COUNT(*) AS cnt FROM api_logs")) {
                return { cnt: 0 };
              }
              return null;
            },
            async run() {
              if (sql.includes("INSERT OR IGNORE INTO vin_reports")) {
                const [
                  vin, schema_version, report_json, verdict, title_brand, provider, provider_ref,
                  raw_r2_key, summary_km, summary_en, summary_source, summary_model,
                  fetched_at, created_at, updated_at
                ] = args;
                if (!reports.has(vin)) {
                  reports.set(vin, {
                    vin, schema_version, report_json, verdict, title_brand, provider, provider_ref,
                    raw_r2_key, summary_km, summary_en, summary_source, summary_model,
                    fetched_at, created_at, updated_at
                  });
                }
                return { meta: { changes: 1 } };
              }
              if (sql.includes("UPDATE orders SET status = 'FULFILLED'")) {
                const [fulfilledAt, id] = args;
                const o = orders.get(id);
                if (o && o.status === "FULFILLING") {
                  o.status = "FULFILLED";
                  o.fulfilled_at = fulfilledAt;
                  return { meta: { changes: 1 } };
                }
                return { meta: { changes: 0 } };
              }
              if (sql.includes("UPDATE orders SET status = ?, last_error = ?")) {
                const [nextStatus, errCode, id] = args;
                const o = orders.get(id);
                if (o && o.status === "FULFILLING") {
                  o.status = nextStatus;
                  o.last_error = errCode;
                  return { meta: { changes: 1 } };
                }
                return { meta: { changes: 0 } };
              }
              return { meta: { changes: 0 } };
            }
          };
        }
      };
    }
  };
}

test("first fulfillment calls provider once; second order for same VIN calls provider zero times", async () => {
  const db = createFakeDb();
  let calls = 0;
  const countingProvider = {
    ...mockProvider,
    id: "counting",
    async fetchReport(vin, cfg) {
      calls++;
      return mockProvider.fetchReport(vin, cfg);
    }
  };
  const registry = { counting: countingProvider };
  const config = loadConfig({
    VIN_PROVIDER_PRIMARY: "counting",
    NHTSA_BASE_URL: "http://127.0.0.1:1"
  });

  const o1 = { id: "ord_1", vin: "JTDKN3DU4L1234567", status: "FULFILLING", fulfill_attempts: 1 };
  db.orders.set(o1.id, o1);
  const r1 = await fulfillOrder(o1, { config, db, registry });
  assert.equal(r1.ok, true);
  assert.equal(r1.cachedReport, false);
  assert.equal(calls, 1);
  assert.equal(o1.status, "FULFILLED");

  const o2 = { id: "ord_2", vin: "JTDKN3DU4L1234567", status: "FULFILLING", fulfill_attempts: 1 };
  db.orders.set(o2.id, o2);
  const r2 = await fulfillOrder(o2, { config, db, registry });
  assert.equal(r2.ok, true);
  assert.equal(r2.cachedReport, true);
  assert.equal(calls, 1);
  assert.equal(o2.status, "FULFILLED");
});

test("primary down fails over to fallback provider", async () => {
  const db = createFakeDb();
  let primaryCalls = 0;
  let fallbackCalls = 0;
  const registry = {
    primary_down: {
      ...mockProvider,
      id: "primary_down",
      async fetchReport() {
        primaryCalls++;
        throw new ProviderUnavailableError("down");
      }
    },
    fallback_ok: {
      ...mockProvider,
      id: "fallback_ok",
      async fetchReport(vin, cfg) {
        fallbackCalls++;
        return mockProvider.fetchReport(vin, cfg);
      }
    }
  };
  const config = loadConfig({
    VIN_PROVIDER_PRIMARY: "primary_down",
    VIN_PROVIDER_FALLBACK: "fallback_ok",
    NHTSA_BASE_URL: "http://127.0.0.1:1"
  });

  const order = { id: "ord_fo", vin: "2T2HK31U4G1234567", status: "FULFILLING", fulfill_attempts: 1 };
  db.orders.set(order.id, order);
  const res = await fulfillOrder(order, { config, db, registry });
  assert.equal(res.ok, true);
  assert.equal(primaryCalls, 1);
  assert.equal(fallbackCalls, 1);
  assert.equal(order.status, "FULFILLED");
  assert.equal(db.reports.get(order.vin).provider, "fallback_ok");
});

test("both providers down retries up to 3 attempts then marks order FAILED", async () => {
  const db = createFakeDb();
  const downProvider = {
    ...mockProvider,
    id: "down",
    async fetchReport() {
      throw new ProviderUnavailableError("all down");
    }
  };
  const registry = { p1: downProvider, p2: downProvider };
  const config = loadConfig({
    VIN_PROVIDER_PRIMARY: "p1",
    VIN_PROVIDER_FALLBACK: "p2",
    NHTSA_BASE_URL: "http://127.0.0.1:1"
  });

  const order = { id: "ord_fail3", vin: "4T1BF3EK0J1234567", status: "FULFILLING", fulfill_attempts: 1 };
  db.orders.set(order.id, order);

  // Attempt 1 -> reverts to PAID
  const r1 = await fulfillOrder(order, { config, db, registry });
  assert.equal(r1.ok, false);
  assert.equal(r1.failedPermanently, false);
  assert.equal(order.status, "PAID");

  // Attempt 2 -> reverts to PAID
  order.status = "FULFILLING";
  order.fulfill_attempts = 2;
  const r2 = await fulfillOrder(order, { config, db, registry });
  assert.equal(r2.ok, false);
  assert.equal(r2.failedPermanently, false);
  assert.equal(order.status, "PAID");

  // Attempt 3 -> FAILED
  order.status = "FULFILLING";
  order.fulfill_attempts = 3;
  const r3 = await fulfillOrder(order, { config, db, registry });
  assert.equal(r3.ok, false);
  assert.equal(r3.failedPermanently, true);
  assert.equal(order.status, "FAILED");
});
