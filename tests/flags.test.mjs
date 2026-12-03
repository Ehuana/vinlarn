import test from "node:test";
import assert from "node:assert/strict";
import mockProvider from "../server/providers/mock.js";
import { evaluateFlags } from "../server/flags.js";
import { assertNormalized } from "../server/providers/contract.js";

async function evalFixture(vin) {
  const { raw } = await mockProvider.fetchReport(vin, {});
  const norm = mockProvider.normalize(raw, vin, { fetchedAt: 1764751200000 });
  const { flags, verdict } = evaluateFlags(norm);
  norm.flags = flags;
  norm.verdict = verdict;
  assertNormalized(norm, { requireFlags: true });
  return norm;
}

test("Prius fixture evaluates to pass", async () => {
  const prius = await evalFixture("JTDKN3DU4L1234567");
  assert.equal(prius.verdict, "pass");
  assert.equal(prius.flags.length, 8);
  assert.ok(prius.flags.every((f) => f.severity === "pass"));
});

test("Lexus fixture evaluates to fail with flood/salvage and unknown airbag", async () => {
  const lexus = await evalFixture("2T2HK31U4G1234567");
  assert.equal(lexus.verdict, "fail");
  const byKey = Object.fromEntries(lexus.flags.map((f) => [f.key, f]));
  assert.equal(byKey.title.severity, "fail");
  assert.equal(byKey.salvage.severity, "fail");
  assert.equal(byKey.flood.severity, "fail");
  assert.equal(byKey.odometer.severity, "warn");
  assert.equal(byKey.odometer.usValue, "CHECK");
  assert.equal(byKey.airbag.severity, "unknown");
  assert.equal(byKey.owners.severity, "pass");
});

test("Camry fixture evaluates to warn with ROLLBACK SUSPECT on 2022 reading", async () => {
  const camry = await evalFixture("4T1BF3EK0J1234567");
  assert.equal(camry.verdict, "warn");
  const byKey = Object.fromEntries(camry.flags.map((f) => [f.key, f]));
  assert.equal(byKey.odometer.severity, "warn");
  assert.equal(byKey.odometer.usValue, "ROLLBACK SUSPECT");
  assert.equal(byKey.owners.severity, "warn");

  const r2022 = camry.odometer.find((o) => o.date === "2022-09-08");
  assert.ok(r2022, "expected 2022-09-08 odometer reading");
  assert.equal(r2022.suspect, true);
  assert.equal(camry.odometer.filter((o) => o.suspect).length, 1);
});

test("odometer edge cases: 0 readings, 1 reading, equal, 500 mi drop, 501 mi drop", () => {
  const base = {
    title: { brands: ["CLEAN"], records: [{ date: "2020-01-01", brand: "CLEAN" }], owners: 1, lien: { status: "none" } },
    damage: { totalLoss: false, airbagDeployed: false, events: [] },
    odometer: []
  };

  // 0 readings -> unknown
  const r0 = evaluateFlags({ ...base, odometer: [] });
  assert.equal(r0.flags.find((f) => f.key === "odometer").severity, "unknown");
  assert.equal(r0.verdict, "unknown");

  // 1 reading -> unknown
  const r1 = evaluateFlags({
    ...base,
    odometer: [{ date: "2020-01-01", miles: 1000, source: "Title", suspect: false }]
  });
  assert.equal(r1.flags.find((f) => f.key === "odometer").severity, "unknown");

  // Equal reading -> pass, not suspect
  const eq = [
    { date: "2020-01-01", miles: 10000, source: "Title", suspect: false },
    { date: "2021-01-01", miles: 10000, source: "Service", suspect: false }
  ];
  const rEq = evaluateFlags({ ...base, odometer: eq });
  assert.equal(rEq.flags.find((f) => f.key === "odometer").severity, "pass");
  assert.equal(eq[1].suspect, false);

  // 500 mi drop -> not suspect (threshold is > 500)
  const drop500 = [
    { date: "2020-01-01", miles: 10000, source: "Title", suspect: false },
    { date: "2021-01-01", miles: 9500, source: "Service", suspect: false }
  ];
  const r500 = evaluateFlags({ ...base, odometer: drop500 });
  assert.equal(r500.flags.find((f) => f.key === "odometer").severity, "pass");
  assert.equal(drop500[1].suspect, false);

  // 501 mi drop -> suspect & ROLLBACK SUSPECT
  const drop501 = [
    { date: "2020-01-01", miles: 10000, source: "Title", suspect: false },
    { date: "2021-01-01", miles: 9499, source: "Service", suspect: false }
  ];
  const r501 = evaluateFlags({ ...base, odometer: drop501 });
  const f501 = r501.flags.find((f) => f.key === "odometer");
  assert.equal(f501.severity, "warn");
  assert.equal(f501.usValue, "ROLLBACK SUSPECT");
  assert.equal(drop501[1].suspect, true);
});
