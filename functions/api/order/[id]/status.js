/* ═══════════════════════════════════════════
   functions/api/order/[id]/status.js
   GET /api/order/:id/status (driver for payment check + fulfillment)
   ═══════════════════════════════════════════ */

import { ApiError, json } from "../../../../server/http.js";
import { sha256Hex, timingSafeEqual } from "../../../../server/crypto.js";
import {
  claimOrderForFulfillment,
  expireOrderIfPending,
  getOrderById,
  insertApiLog,
  markOrderPaid,
  updateLastPaymentCheck
} from "../../../../server/db.js";
import { getPaymentAdapter } from "../../../../server/payments/index.js";
import { fulfillOrder } from "../../../../server/fulfill.js";

const PAYMENT_POLL_MIN_INTERVAL_MS = 5000;
const FULFILL_STALE_LOCK_MS = 120_000;
// Keep checking Bakong for this long after an order expires (late confirmations).
const LATE_PAYMENT_GRACE_MS = 5 * 60_000;

export async function onRequestGet(context) {
  const { config, requestId, ipHash, logMeta } = context.data;
  const db = context.env?.DB;
  const orderId = String(context.params?.id || "").trim();
  const token = String(context.request.headers.get("x-order-token") || "").trim();

  if (!token) {
    throw new ApiError(401, "UNAUTHORIZED", "Missing order token");
  }

  let order = await getOrderById(db, orderId);
  if (!order) {
    throw new ApiError(404, "NOT_FOUND", "Order not found");
  }

  const tokenHash = await sha256Hex(token);
  if (!timingSafeEqual(tokenHash, order.access_token_hash)) {
    throw new ApiError(401, "UNAUTHORIZED", "Invalid order token");
  }

  logMeta.orderId = order.id;
  logMeta.vin = order.vin;

  const now = Date.now();
  const extraLogs = [];
  const log = (entry) => {
    extraLogs.push({
      ...entry,
      ts: entry.ts ?? Date.now(),
      requestId,
      orderId: order.id,
      vin: order.vin,
      ipHash
    });
  };

  // 1. PAYMENT_MODE=bakong: poll Bakong (at most once per 5s). This also runs
  //    for orders that are past expiry or already EXPIRED but still inside the
  //    late-payment grace window: a payment made seconds before expiry can be
  //    confirmed by Bakong afterwards, and the money must not be lost.
  const pastExpiry = now > order.expires_at;
  const inLateGrace = now <= order.expires_at + LATE_PAYMENT_GRACE_MS;
  const pollable =
    order.status === "PENDING" || (order.status === "EXPIRED" && inLateGrace);
  if (
    pollable &&
    config.paymentMode === "bakong" &&
    (!order.last_payment_check_at || now - order.last_payment_check_at > PAYMENT_POLL_MIN_INTERVAL_MS)
  ) {
    await updateLastPaymentCheck(db, order.id, now);
    const adapter = getPaymentAdapter("bakong");
    const check = await adapter.checkPayment(order, config, log);
    if (check.paid) {
      await markOrderPaid(db, {
        id: order.id,
        txnId: check.txnId,
        paidAt: check.paidAt,
        allowLate: pastExpiry
      });
      order = await getOrderById(db, order.id);
    }
  }

  // 2. Expire if still PENDING and past expires_at
  if (order.status === "PENDING" && pastExpiry) {
    const expired = await expireOrderIfPending(db, order.id, now);
    if (expired) order.status = "EXPIRED";
  }

  // 3. If PAID (or stale FULFILLING > 120s), atomically claim lock and fulfill inline
  if (
    order.status === "PAID" ||
    (order.status === "FULFILLING" &&
      order.fulfill_started_at &&
      order.fulfill_started_at < now - FULFILL_STALE_LOCK_MS)
  ) {
    const claimed = await claimOrderForFulfillment(db, {
      id: order.id,
      now,
      staleBefore: now - FULFILL_STALE_LOCK_MS
    });

    if (claimed) {
      const freshOrder = await getOrderById(db, order.id);
      await fulfillOrder(freshOrder, {
        config,
        db,
        env: context.env,
        log,
        now: Date.now()
      });
      order = await getOrderById(db, order.id);
    } else {
      order = await getOrderById(db, order.id);
    }
  }

  if (db && extraLogs.length) {
    const flush = Promise.all(extraLogs.map((e) => insertApiLog(db, e)));
    if (typeof context.waitUntil === "function") context.waitUntil(flush);
    else await flush;
  }

  return json(
    {
      status: order.status,
      expiresAt: order.expires_at,
      paidAt: order.paid_at,
      ref: order.ref,
      reportReady: order.status === "FULFILLED",
      // Client keeps polling an EXPIRED order until this time (late payments).
      lateGraceUntil: order.expires_at + LATE_PAYMENT_GRACE_MS
    },
    { requestId }
  );
}
