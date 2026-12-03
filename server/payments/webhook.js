/* ═══════════════════════════════════════════
   server/payments/webhook.js
   PSP/bank KHQR webhook signature verification & parsing
   ═══════════════════════════════════════════ */

import { hmacSha256Hex, timingSafeEqual } from "../crypto.js";

// TODO(provider-spec): adjust header names once the PSP/bank spec is supplied (PLAN §8 Q3)
export const WEBHOOK_SIGNATURE_HEADER = "x-khqr-signature";
export const WEBHOOK_TIMESTAMP_HEADER = "x-khqr-timestamp";
export const WEBHOOK_MAX_SKEW_SECONDS = 300; // ±5 minutes

/**
 * Verifies HMAC-SHA256 over `${timestamp}.${rawBody}` with ±5 min replay window.
 * @param {string} rawBody
 * @param {Headers | Record<string, string>} headers
 * @param {string} secret
 * @param {number} [nowMs]
 */
export async function verifyWebhookSignature(rawBody, headers, secret, nowMs = Date.now()) {
  if (!secret) {
    return { ok: false, reason: "missing_secret" };
  }
  const getHeader = (name) =>
    typeof headers.get === "function"
      ? headers.get(name)
      : headers[name] ?? headers[name.toLowerCase()] ?? null;

  const sig = String(getHeader(WEBHOOK_SIGNATURE_HEADER) || "").trim().toLowerCase();
  const tsRaw = String(getHeader(WEBHOOK_TIMESTAMP_HEADER) || "").trim();

  if (!sig || !tsRaw) {
    return { ok: false, reason: "missing_headers" };
  }

  const tsSec = Number.parseInt(tsRaw, 10);
  if (!Number.isFinite(tsSec)) {
    return { ok: false, reason: "invalid_timestamp" };
  }

  const nowSec = Math.floor(nowMs / 1000);
  if (Math.abs(nowSec - tsSec) > WEBHOOK_MAX_SKEW_SECONDS) {
    return { ok: false, reason: "stale_timestamp" };
  }

  // TODO(provider-spec): confirm whether provider signs `${ts}.${rawBody}` or rawBody alone
  const expected = await hmacSha256Hex(secret, `${tsSec}.${rawBody}`);
  if (!timingSafeEqual(sig, expected)) {
    return { ok: false, reason: "bad_signature" };
  }

  return { ok: true };
}

/**
 * Parses a PSP webhook JSON object into a normalized payment event.
 * Deliberately drops any payer PII (name, phone, account number).
 * @param {any} json
 */
export function parseWebhookEvent(json) {
  if (!json || typeof json !== "object") {
    return null;
  }

  const orderRef = json.orderRef ?? json.billNumber ?? json.ref ?? null;
  const md5 = json.md5 ?? json.khqrMd5 ?? null;
  const txnId = json.txnId ?? json.transactionId ?? json.hash ?? null;
  const currency = String(json.currency || "").toUpperCase();

  let amountCents = null;
  if (typeof json.amountCents === "number" && Number.isFinite(json.amountCents)) {
    amountCents = Math.round(json.amountCents);
  } else if (typeof json.amount === "number" && Number.isFinite(json.amount)) {
    amountCents = currency === "KHR" ? Math.round(json.amount) : Math.round(json.amount * 100);
  }

  const paidAt =
    typeof json.paidAt === "number" && Number.isFinite(json.paidAt) ? json.paidAt : Date.now();

  if ((!orderRef && !md5) || !txnId || amountCents === null || !currency) {
    return null;
  }

  return {
    orderRef: orderRef ? String(orderRef).trim() : null,
    md5: md5 ? String(md5).trim() : null,
    txnId: String(txnId).trim(),
    amountCents,
    currency,
    paidAt
  };
}
