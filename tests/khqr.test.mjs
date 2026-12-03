import test from "node:test";
import assert from "node:assert/strict";
import { md5Hex, hmacSha256Hex } from "../server/crypto.js";
import { buildKhqrPayload, crc16Ccitt, formatKhqrAmount, tlv } from "../server/payments/khqr.js";
import {
  WEBHOOK_SIGNATURE_HEADER,
  WEBHOOK_TIMESTAMP_HEADER,
  parseWebhookEvent,
  verifyWebhookSignature
} from "../server/payments/webhook.js";

test("pure-JS MD5 passes all RFC 1321 test vectors", () => {
  const vectors = [
    ["", "d41d8cd98f00b204e9800998ecf8427e"],
    ["a", "0cc175b9c0f1b6a831c399e269772661"],
    ["abc", "900150983cd24fb0d6963f7d28e17f72"],
    ["message digest", "f96b697d7cb7938d525a2f31aaf161d0"],
    ["abcdefghijklmnopqrstuvwxyz", "c3fcd3d76192e4007dfb496cca67e13b"],
    [
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",
      "d174ab98d277d9f5a5611c2c9f419d9f"
    ],
    [
      "12345678901234567890123456789012345678901234567890123456789012345678901234567890",
      "57edf4a22be3c955ac49da2e2107b67a"
    ]
  ];
  for (const [input, expected] of vectors) {
    assert.equal(md5Hex(input), expected, `MD5 mismatch for "${input}"`);
  }
});

test("CRC16-CCITT-FALSE matches standard check value for 123456789", () => {
  assert.equal(crc16Ccitt("123456789"), "29B1");
});

test("TLV encodes 2-digit lengths and amount formatting has no thousands separator", () => {
  assert.equal(tlv("00", "01"), "000201");
  assert.equal(tlv("59", "VinLarn"), "5907VinLarn");
  assert.equal(formatKhqrAmount(399, "USD"), "3.99");
  assert.equal(formatKhqrAmount(120050, "USD"), "1200.50");
  assert.equal(formatKhqrAmount(16000, "KHR"), "16000");
});

test("KHQR reproduces official NBC Bakong sample payload byte for byte", () => {
  // Official NBC Bakong KHQR sample (from nbc.gov.kh KHQR specification)
  const officialSample =
    "00020101021229200016test_bakong@devb520459995303116540410005802KH5917Lucky Supermarket6010Phnom Penh9917001316339234555826304D1EB";

  const built = buildKhqrPayload({
    accountId: "test_bakong@devb",
    accountType: "individual",
    mcc: "5999",
    currency: "KHR",
    amountMinor: 1000,
    merchantName: "Lucky Supermarket",
    merchantCity: "Phnom Penh",
    createdAtMs: 1633923455582,
    dynamic: true
  });

  assert.equal(built.payload, officialSample);
  assert.equal(built.crc, "D1EB");
});

test("KHQR dynamic USD payload is deterministic for fixed inputs", () => {
  const opts = {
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
  };
  const a = buildKhqrPayload(opts);
  const b = buildKhqrPayload(opts);
  assert.equal(a.payload, b.payload);
  assert.equal(a.md5, b.md5);
  assert.ok(a.payload.includes("5303840"));
  assert.ok(a.payload.includes("54043.99"));
  assert.ok(a.payload.includes("62130109VL-7K3Q9M"));
  assert.equal(a.md5.length, 32);
});

test("webhook HMAC signature verification accepts valid, rejects bad & stale", async () => {
  const secret = "test-webhook-secret";
  const rawBody = JSON.stringify({ orderRef: "VL-ABC123", txnId: "tx_1", amountCents: 399, currency: "USD" });
  const nowMs = 1764751000000;
  const tsSec = Math.floor(nowMs / 1000);
  const validSig = await hmacSha256Hex(secret, `${tsSec}.${rawBody}`);

  const ok = await verifyWebhookSignature(
    rawBody,
    { [WEBHOOK_SIGNATURE_HEADER]: validSig, [WEBHOOK_TIMESTAMP_HEADER]: String(tsSec) },
    secret,
    nowMs
  );
  assert.equal(ok.ok, true);

  const badSig = await verifyWebhookSignature(
    rawBody,
    { [WEBHOOK_SIGNATURE_HEADER]: "0".repeat(64), [WEBHOOK_TIMESTAMP_HEADER]: String(tsSec) },
    secret,
    nowMs
  );
  assert.equal(badSig.ok, false);
  assert.equal(badSig.reason, "bad_signature");

  const staleTs = tsSec - 600;
  const staleSig = await hmacSha256Hex(secret, `${staleTs}.${rawBody}`);
  const stale = await verifyWebhookSignature(
    rawBody,
    { [WEBHOOK_SIGNATURE_HEADER]: staleSig, [WEBHOOK_TIMESTAMP_HEADER]: String(staleTs) },
    secret,
    nowMs
  );
  assert.equal(stale.ok, false);
  assert.equal(stale.reason, "stale_timestamp");
});

test("parseWebhookEvent extracts payment fields and drops payer PII", () => {
  const evt = parseWebhookEvent({
    orderRef: "VL-7K3Q9M",
    txnId: "txn_99",
    amount: 3.99,
    currency: "USD",
    payerName: "Sok Dara",
    payerPhone: "+85512345678",
    fromAccountId: "sok@aba"
  });
  assert.deepEqual(Object.keys(evt).sort(), ["amountCents", "currency", "md5", "orderRef", "paidAt", "txnId"]);
  assert.equal(evt.amountCents, 399);
  assert.equal(evt.currency, "USD");
  assert.equal("payerName" in evt, false);
});

test("dev/confirm returns 404 in bakong mode or production env", async () => {
  const { onRequestPost } = await import("../functions/api/dev/confirm/[id].js");
  const { loadConfig } = await import("../server/env.js");

  await assert.rejects(
    () =>
      onRequestPost({
        data: { config: loadConfig({ PAYMENT_MODE: "bakong" }), requestId: "req_1", logMeta: {} },
        params: { id: "ord_1" },
        request: new Request("http://localhost/api/dev/confirm/ord_1", { method: "POST" }),
        env: {}
      }),
    (err) => err.status === 404 && err.code === "NOT_FOUND"
  );

  await assert.rejects(
    () =>
      onRequestPost({
        data: {
          config: { appEnv: "production", paymentMode: "mock" },
          requestId: "req_2",
          logMeta: {}
        },
        params: { id: "ord_1" },
        request: new Request("http://localhost/api/dev/confirm/ord_1", { method: "POST" }),
        env: {}
      }),
    (err) => err.status === 404 && err.code === "NOT_FOUND"
  );
});

test("expired order transitions to EXPIRED and rejects dev/confirm with 409 ORDER_EXPIRED", async () => {
  const { onRequestPost } = await import("../functions/api/dev/confirm/[id].js");
  const { loadConfig } = await import("../server/env.js");
  const { sha256Hex } = await import("../server/crypto.js");

  const token = "secret-order-token";
  const tokenHash = await sha256Hex(token);
  const orderRow = {
    id: "ord_expired_test",
    vin: "JTDKN3DU4L1234567",
    status: "PENDING",
    access_token_hash: tokenHash,
    expires_at: Date.now() - 10_000
  };
  const fakeDb = {
    prepare(sql) {
      return {
        bind() {
          return {
            async first() {
              return orderRow;
            },
            async run() {
              if (sql.includes("SET status = 'EXPIRED'")) orderRow.status = "EXPIRED";
              return { meta: { changes: 1 } };
            }
          };
        }
      };
    }
  };

  await assert.rejects(
    () =>
      onRequestPost({
        data: { config: loadConfig({ PAYMENT_MODE: "mock" }), requestId: "req_3", logMeta: {} },
        params: { id: orderRow.id },
        request: new Request("http://localhost/api/dev/confirm/ord_expired_test", {
          method: "POST",
          headers: { "x-order-token": token }
        }),
        env: { DB: fakeDb }
      }),
    (err) => err.status === 409 && err.code === "ORDER_EXPIRED"
  );
  assert.equal(orderRow.status, "EXPIRED");
});
