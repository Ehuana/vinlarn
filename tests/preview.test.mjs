import test from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "../server/env.js";
import { getOrBuildPreview } from "../server/preview.js";

function createFakeDb() {
  const previews = new Map();
  const reports = new Map();
  const logs = [];

  return {
    previews,
    reports,
    logs,
    prepare(sql) {
      return {
        bind(...args) {
          return {
            async first() {
              if (sql.includes("FROM vin_reports WHERE vin = ?")) {
                return reports.get(args[0]) ?? null;
              }
              if (sql.includes("FROM vin_previews WHERE vin = ? AND expires_at > ?")) {
                const row = previews.get(args[0]);
                return row && row.expires_at > args[1] ? row : null;
              }
              if (sql.includes("FROM vin_previews WHERE vin = ?")) {
                return previews.get(args[0]) ?? null;
              }
              if (sql.includes("COUNT(*) AS cnt FROM api_logs") && sql.includes("route LIKE")) {
                const prefix = String(args[0]).replace(/%$/, "");
                const since = args[1];
                const cnt = logs.filter(
                  (l) => l.kind === "upstream" && l.route.startsWith(prefix) && !l.ok && l.ts > since
                ).length;
                return { cnt };
              }
              return null;
            },
            async run() {
              if (sql.includes("INSERT INTO vin_previews")) {
                const [vin, decoded_json, availability_json, has_records, provider, fetched_at, expires_at] = args;
                previews.set(vin, {
                  vin,
                  decoded_json,
                  availability_json,
                  has_records,
                  provider,
                  fetched_at,
                  expires_at
                });
                return { meta: { changes: 1 } };
              }
              return { meta: { changes: 0 } };
            }
          };
        }
      };
    }
  };
}

test("preview succeeds when NHTSA is unreachable (dead port)", async () => {
  const db = createFakeDb();
  const config = loadConfig({
    NHTSA_BASE_URL: "http://127.0.0.1:1",
    VIN_PROVIDER_PRIMARY: "mock"
  });
  const logs = [];
  const res = await getOrBuildPreview("2T2HK31U4G1234567", {
    config,
    db,
    log: (e) => logs.push(e)
  });

  assert.equal(res.cacheHit, false);
  assert.equal(res.data.availability.hasRecords, true);
  assert.equal(res.data.vehicle.make, "Lexus");
  assert.equal(res.data.vehicle.year, 2016);
  const nhtsaLog = logs.find((l) => l.route === "nhtsa:decode");
  assert.ok(nhtsaLog && nhtsaLog.ok === false, "expected failed nhtsa log");
});

test("preview fails over from primary mock to fallback mock2 when MOCK_FAIL=availability", async () => {
  const db = createFakeDb();
  const config = loadConfig({
    NHTSA_BASE_URL: "http://127.0.0.1:1",
    VIN_PROVIDER_PRIMARY: "mock",
    VIN_PROVIDER_FALLBACK: "mock2",
    MOCK_FAIL: "availability"
  });
  const logs = [];
  const res = await getOrBuildPreview("JTDKN3DU4L1234567", {
    config,
    db,
    log: (e) => logs.push(e)
  });

  assert.equal(res.data.availability.hasRecords, true);
  const primaryAttempt = logs.find((l) => l.route === "broker:mock:availability");
  const fallbackAttempt = logs.find((l) => l.route === "broker:mock2:availability");
  assert.ok(primaryAttempt && primaryAttempt.ok === false);
  assert.ok(fallbackAttempt && fallbackAttempt.ok === true);
});

test("second preview call hits cache with zero new upstream calls", async () => {
  const db = createFakeDb();
  const config = loadConfig({ NHTSA_BASE_URL: "http://127.0.0.1:1" });

  const logs1 = [];
  const first = await getOrBuildPreview("4T1BF3EK0J1234567", {
    config,
    db,
    log: (e) => logs1.push(e)
  });
  assert.equal(first.cacheHit, false);
  assert.equal(first.data.cached, false);
  assert.ok(logs1.length >= 2);

  const logs2 = [];
  const second = await getOrBuildPreview("4T1BF3EK0J1234567", {
    config,
    db,
    log: (e) => logs2.push(e)
  });
  assert.equal(second.cacheHit, true);
  assert.equal(second.data.cached, true);
  assert.equal(logs2.length, 0);
});

test("fail-closed config rejects production + mock or missing secrets", () => {
  assert.throws(
    () => loadConfig({ APP_ENV: "production", PAYMENT_MODE: "mock", DEMO_MODE: "false", IP_HASH_SALT: "x", ADMIN_TOKEN: "y", KHQR_ACCOUNT_ID: "a@b" }),
    /CONFIG_ERROR|forbidden/
  );
  assert.throws(
    () => loadConfig({ APP_ENV: "production", PAYMENT_MODE: "bakong", DEMO_MODE: "true", IP_HASH_SALT: "x", ADMIN_TOKEN: "y", KHQR_ACCOUNT_ID: "a@b" }),
    /CONFIG_ERROR|forbidden/
  );
  assert.throws(
    () => loadConfig({ APP_ENV: "production", PAYMENT_MODE: "bakong", DEMO_MODE: "false" }),
    /CONFIG_ERROR|required/
  );
});

test("preview still works when D1 tables are missing (migrations not applied)", async () => {
  const config = loadConfig({ NHTSA_BASE_URL: "http://127.0.0.1:1" });
  const missingTables = {
    prepare() {
      const fail = async () => {
        throw new Error("D1_ERROR: no such table: vin_reports: SQLITE_ERROR");
      };
      return { bind: () => ({ first: fail, run: fail, all: fail }) };
    }
  };
  const res = await getOrBuildPreview("JTDKN3DU4L1234567", { config, db: missingTables });
  assert.equal(res.data.availability.hasRecords, true);
  assert.equal(res.cacheHit, false);
});

test("outside production, mock is the last resort when the broker is unconfigured", async () => {
  const { checkAvailabilityWithFailover } = await import("../server/providers/index.js");
  const dev = loadConfig({ VIN_PROVIDER_PRIMARY: "nmvtis_vinaudit" });
  const res = await checkAvailabilityWithFailover("JTDKN3DU4L1234567", dev, null);
  assert.equal(res.providerId, "mock");

  // Production never falls back to demo data (env.js also refuses mock there).
  const prodLike = { ...dev, appEnv: "production" };
  await assert.rejects(() => checkAvailabilityWithFailover("JTDKN3DU4L1234567", prodLike, null));
});

/* ── 3 VIN paths ─────────────────────────── */

function fakeNhtsa(row) {
  return async () =>
    new Response(JSON.stringify({ Results: [row] }), { status: 200, headers: { "content-type": "application/json" } });
}
const REAL = { Make: "HONDA", Model: "Accord", ModelYear: "2003", BodyClass: "Sedan/Saloon" };
const FAKE = { Make: "", Model: "", ModelYear: "", ErrorCode: "7" };

test("path 1: demo VIN keeps the full demo flow", async () => {
  const config = loadConfig({ NHTSA_BASE_URL: "http://127.0.0.1:1" });
  const res = await getOrBuildPreview("2T2HK31U4G1234567", { config, db: createFakeDb() });
  assert.equal(res.data.availability.hasRecords, true);
  assert.equal(res.data.reportAvailable, true);
});

test("path 2: valid check digit but no make/year at NHTSA -> INVALID_VIN notfound", async () => {
  const config = loadConfig({});
  await assert.rejects(
    () => getOrBuildPreview("11111111111111111", { config, db: createFakeDb(), fetchImpl: fakeNhtsa(FAKE) }),
    (err) => err.code === "INVALID_VIN" && err.reason === "notfound"
  );
});

test("path 3: real VIN without a live broker -> NHTSA specs, report not available", async () => {
  const config = loadConfig({});
  const db = createFakeDb();
  const res = await getOrBuildPreview("1HGCM82633A004352", { config, db, fetchImpl: fakeNhtsa(REAL) });
  assert.equal(res.data.vehicle.make, "HONDA");
  assert.equal(res.data.vehicle.year, 2003);
  assert.equal(res.data.availability.hasRecords, null);
  assert.equal(res.data.availability.source, "nhtsa");
  assert.equal(res.data.reportAvailable, false);
  assert.equal(db.previews.size, 0, "NHTSA-only previews are not cached");
});

test("path 3: a stale demo-provider cache row never answers a real VIN", async () => {
  const config = loadConfig({});
  const db = createFakeDb();
  db.previews.set("1HGCM82633A004352", {
    vin: "1HGCM82633A004352",
    decoded_json: "{}",
    availability_json: JSON.stringify({ hasRecords: false, counts: {}, sections: [], source: "provider" }),
    has_records: 0,
    provider: "mock",
    fetched_at: 1,
    expires_at: Date.now() + 1e9
  });
  const res = await getOrBuildPreview("1HGCM82633A004352", { config, db, fetchImpl: fakeNhtsa(REAL) });
  assert.equal(res.data.availability.hasRecords, null);
});

test("real VIN while NHTSA is down -> UPSTREAM_UNAVAILABLE, never 'invalid'", async () => {
  const config = loadConfig({ NHTSA_BASE_URL: "http://127.0.0.1:1" });
  await assert.rejects(
    () => getOrBuildPreview("1HGCM82633A004352", { config, db: createFakeDb() }),
    (err) => err.code === "UPSTREAM_UNAVAILABLE"
  );
});

test("live reports need a real registered broker and VIN_API_KEY", async () => {
  const { liveReportsAvailable } = await import("../server/providers/index.js");
  assert.equal(liveReportsAvailable(loadConfig({})), false);
  assert.equal(liveReportsAvailable(loadConfig({ VIN_API_KEY: "k" })), false, "mock is not a live broker");
  const registry = { nmvtis_test: {} };
  assert.equal(liveReportsAvailable(loadConfig({ VIN_PROVIDER_PRIMARY: "nmvtis_test" }), registry), false, "no key");
  assert.equal(liveReportsAvailable(loadConfig({ VIN_PROVIDER_PRIMARY: "nmvtis_test", VIN_API_KEY: "k" }), registry), true);
});
