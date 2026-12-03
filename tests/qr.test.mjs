import test from "node:test";
import assert from "node:assert/strict";
import { encodeQrMatrix, renderQrSvg } from "../public/js/qr.js";
import { buildKhqrPayload } from "../server/payments/khqr.js";

test("QR encoder produces valid matrix with finder patterns for a full KHQR payload", () => {
  const { payload } = buildKhqrPayload({
    accountId: "vinlarn@mock",
    accountType: "individual",
    mcc: "5999",
    currency: "USD",
    amountMinor: 399,
    merchantName: "VinLarn",
    merchantCity: "Phnom Penh",
    billNumber: "VL-7K3Q9M",
    createdAtMs: 1764750600000,
    expiresAtMs: 1764751200000,
    dynamic: true
  });

  const qr = encodeQrMatrix(payload);
  assert.ok(qr.version >= 6 && qr.version <= 10, `unexpected QR version ${qr.version}`);
  assert.equal(qr.size, qr.version * 4 + 17);

  // Verify top-left 7x7 finder pattern outer ring & 3x3 center
  for (let i = 0; i < 7; i++) {
    assert.equal(qr.modules[0][i], 1);
    assert.equal(qr.modules[6][i], 1);
    assert.equal(qr.modules[i][0], 1);
    assert.equal(qr.modules[i][6], 1);
  }
  assert.equal(qr.modules[3][3], 1);
  // Dark module at (4*version + 9, 8)
  assert.equal(qr.modules[4 * qr.version + 9][8], 1);

  const svg = renderQrSvg(payload, { quietZone: 4 });
  const expectedTotal = qr.size + 8;
  assert.ok(svg.includes(`viewBox="0 0 ${expectedTotal} ${expectedTotal}"`));
  assert.ok(svg.includes('fill="#0F172A"'));
  assert.ok(svg.includes('fill="#FFFFFF"'));
});
