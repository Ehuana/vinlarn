import test from "node:test";
import assert from "node:assert/strict";
import { validateVin, normalizeVin, computeCheckDigit } from "../server/vin.js";

test("3 mock VINs pass validateVin", () => {
  const mockVins = [
    "JTDKN3DU4L1234567",
    "2T2HK31U4G1234567",
    "4T1BF3EK0J1234567"
  ];
  for (const vin of mockVins) {
    const res = validateVin(vin);
    assert.equal(res.ok, true, `expected ${vin} to be valid`);
    assert.equal(res.vin, vin);
  }
});

test("wrong length returns reason=length", () => {
  assert.deepEqual(validateVin("ABC"), { ok: false, vin: "ABC", reason: "length" });
  assert.deepEqual(validateVin(""), { ok: false, vin: "", reason: "length" });
  assert.deepEqual(validateVin("JTDKN3DU4L12345678"), {
    ok: false,
    vin: "JTDKN3DU4L12345678",
    reason: "length"
  });
});

test("VIN containing I, O, or Q returns reason=chars", () => {
  for (const badChar of ["I", "O", "Q"]) {
    const badVin = `JTDKN3DU4L123456${badChar}`;
    const res = validateVin(badVin);
    assert.equal(res.ok, false);
    assert.equal(res.reason, "chars");
  }
});

test("wrong 9th check digit returns reason=checkdigit", () => {
  const bad = "JTDKN3DU9L1234567"; // valid check digit is 4
  assert.equal(computeCheckDigit(bad), "4");
  assert.deepEqual(validateVin(bad), { ok: false, vin: bad, reason: "checkdigit" });
});

test("lowercase, spaces, and dashes normalize correctly", () => {
  assert.equal(normalizeVin("jtd-kn3du 4l123-4567"), "JTDKN3DU4L1234567");
  const res = validateVin("jtd-kn3du 4l123-4567");
  assert.equal(res.ok, true);
  assert.equal(res.vin, "JTDKN3DU4L1234567");
});
