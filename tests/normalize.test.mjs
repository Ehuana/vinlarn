import test from "node:test";
import assert from "node:assert/strict";
import mockProvider from "../server/providers/mock.js";
import { assertNormalized } from "../server/providers/contract.js";

const MOCK_VINS = [
  "JTDKN3DU4L1234567",
  "2T2HK31U4G1234567",
  "4T1BF3EK0J1234567"
];

test("all 3 mock fixtures normalize cleanly and pass assertNormalized (pre-flags)", async () => {
  for (const vin of MOCK_VINS) {
    const { raw, providerRef } = await mockProvider.fetchReport(vin, {});
    assert.ok(providerRef, `expected providerRef for ${vin}`);
    const normalized = mockProvider.normalize(raw, vin, { fetchedAt: 1764751200000 });
    assertNormalized(normalized, { requireFlags: false });
    assert.equal(normalized.vin, vin);
    assert.equal(normalized.schemaVersion, "1.0");
  }
});

test("null vs empty semantics preserved across fixtures", async () => {
  const { raw: priusRaw } = await mockProvider.fetchReport("JTDKN3DU4L1234567", {});
  const prius = mockProvider.normalize(priusRaw, "JTDKN3DU4L1234567");
  assert.equal(prius.damage.airbagDeployed, false);
  assert.deepEqual(prius.damage.events, []);
  assert.equal(prius.title.lien.status, "released");

  const { raw: lexusRaw } = await mockProvider.fetchReport("2T2HK31U4G1234567", {});
  const lexus = mockProvider.normalize(lexusRaw, "2T2HK31U4G1234567");
  assert.equal(lexus.damage.airbagDeployed, null);
  assert.equal(lexus.damage.totalLoss, true);
  assert.equal(lexus.damage.events.length, 1);
  assert.equal(lexus.damage.events[0].type, "flood");
  assert.equal(lexus.damage.events[0].airbagDeployed, null);
  assert.equal(lexus.damage.events[0].area, null);
});
