/* ═══════════════════════════════════════════
   functions/api/webhook/khqr.js — POST /api/webhook/khqr
   PSP/bank callback that marks an order PAID.
   Drops payer PII, verifies HMAC + timestamp, idempotent.
   ═══════════════════════════════════════════ */

import { ApiError, json } from "../../../server/http.js";
import { verifyWebhookSignature, parseWebhookEvent } from "../../../server/payments/webhook.js";
import { getOrderByRefOrMd5, insertApiLog, markOrderPaid } from "../../../server/db.js";

export async function onRequestPost(context) {
  const { config, requestId, ipHash, logMeta } = context.data;
  const db = context.env?.DB;
  const now = Date.now();

  const rawBody = await context.request.text();
  if (rawBody.length > 64 * 1024) {
    throw new ApiError(400, "BAD_REQUEST", "Webhook payload too large");
  }

  const sigCheck = await verifyWebhookSignature(
    rawBody,
    context.request.headers,
    config.khqrWebhookSecret,
    now
  );

  if (!sigCheck.ok) {
    logMeta.errorCode = sigCheck.reason.toUpperCase();
    if (db) {
      await insertApiLog(db, {
        ts: now,
        requestId,
        kind: "payment",
        route: "webhook:khqr",
        status: 401,
        ok: false,
        errorCode: sigCheck.reason.toUpperCase(),
        ipHash
      });
    }
    throw new ApiError(401, "UNAUTHORIZED", `Webhook verification failed (${sigCheck.reason})`);
  }

  let parsedJson;
  try {
    parsedJson = JSON.parse(rawBody);
  } catch {
    throw new ApiError(400, "BAD_REQUEST", "Invalid JSON body");
  }

  const event = parseWebhookEvent(parsedJson);
  if (!event) {
    throw new ApiError(400, "BAD_REQUEST", "Missing required payment fields");
  }

  const order = await getOrderByRefOrMd5(db, { ref: event.orderRef, md5: event.md5 });
  if (!order) {
    logMeta.errorCode = "UNKNOWN_ORDER";
    if (db) {
      await insertApiLog(db, {
        ts: now,
        requestId,
        kind: "payment",
        route: "webhook:khqr",
        status: 404,
        ok: false,
        errorCode: "UNKNOWN_ORDER",
        ipHash
      });
    }
    throw new ApiError(404, "NOT_FOUND", "Order not found");
  }

  logMeta.orderId = order.id;
  logMeta.vin = order.vin;

  const expectedMinor = order.currency === "KHR" ? order.amount_khr : order.amount_usd_cents;
  if (event.currency !== order.currency || event.amountCents !== expectedMinor) {
    logMeta.errorCode = "AMOUNT_MISMATCH";
    if (db) {
      await insertApiLog(db, {
        ts: now,
        requestId,
        kind: "payment",
        route: "webhook:khqr",
        orderId: order.id,
        vin: order.vin,
        status: 400,
        ok: false,
        errorCode: "AMOUNT_MISMATCH",
        ipHash
      });
    }
    throw new ApiError(400, "BAD_REQUEST", "Payment amount or currency mismatch");
  }

  // Idempotent repeat if already PAID / FULFILLING / FULFILLED
  if (order.status === "PAID" || order.status === "FULFILLING" || order.status === "FULFILLED") {
    return json({ received: true, duplicate: true }, { requestId });
  }

  const isLate = order.status === "EXPIRED" || now > order.expires_at;

  try {
    await markOrderPaid(db, {
      id: order.id,
      txnId: event.txnId,
      paidAt: event.paidAt,
      allowLate: isLate
    });
  } catch (err) {
    // Unique constraint on provider_txn_id (replay against another order)
    logMeta.errorCode = "DUPLICATE_TXN_ID";
    if (db) {
      await insertApiLog(db, {
        ts: now,
        requestId,
        kind: "payment",
        route: "webhook:khqr",
        orderId: order.id,
        vin: order.vin,
        status: 409,
        ok: false,
        errorCode: "DUPLICATE_TXN_ID",
        ipHash
      });
    }
    throw new ApiError(409, "CONFLICT", "Transaction ID already used");
  }

  if (db) {
    await insertApiLog(db, {
      ts: now,
      requestId,
      kind: "payment",
      route: "webhook:khqr",
      orderId: order.id,
      vin: order.vin,
      status: 200,
      ok: true,
      errorCode: isLate ? "paid_late" : null,
      ipHash
    });
  }

  return json({ received: true, paidLate: isLate }, { requestId });
}
