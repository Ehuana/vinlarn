/* ═══════════════════════════════════════════
   functions/api/admin/fulfill/[id].js
   POST /api/admin/fulfill/:id — Admin retry for stuck/FAILED orders
   Requires Authorization: Bearer ADMIN_TOKEN
   ═══════════════════════════════════════════ */

import { ApiError, json } from "../../../../server/http.js";
import { timingSafeEqual } from "../../../../server/crypto.js";
import {
  claimOrderForFulfillment,
  getOrderById,
  insertApiLog
} from "../../../../server/db.js";
import { fulfillOrder } from "../../../../server/fulfill.js";

export async function onRequestPost(context) {
  const { config, requestId, ipHash, logMeta } = context.data;
  const db = context.env?.DB;

  if (!config.adminToken) {
    throw new ApiError(401, "UNAUTHORIZED", "Admin token not configured");
  }

  const auth = String(context.request.headers.get("authorization") || "");
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match || !timingSafeEqual(match[1].trim(), config.adminToken)) {
    throw new ApiError(401, "UNAUTHORIZED", "Invalid admin token");
  }

  const orderId = String(context.params?.id || "").trim();
  let order = await getOrderById(db, orderId);
  if (!order) {
    throw new ApiError(404, "NOT_FOUND", "Order not found");
  }

  logMeta.orderId = order.id;
  logMeta.vin = order.vin;

  if (order.status === "FULFILLED") {
    return json({ orderId: order.id, status: "FULFILLED", retried: false }, { requestId });
  }

  if (order.status === "PENDING" || order.status === "EXPIRED") {
    throw new ApiError(409, "ORDER_NOT_PAID", `Cannot fulfill order in status ${order.status}`);
  }

  const now = Date.now();
  // Allow admin retry from FAILED or stuck FULFILLING by resetting to PAID first
  if (order.status === "FAILED" || order.status === "FULFILLING") {
    await db
      .prepare(`UPDATE orders SET status = 'PAID', fulfill_attempts = 0 WHERE id = ?`)
      .bind(order.id)
      .run();
  }

  const claimed = await claimOrderForFulfillment(db, {
    id: order.id,
    now,
    staleBefore: now
  });

  if (!claimed) {
    throw new ApiError(409, "CONFLICT", "Could not claim order for fulfillment");
  }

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

  const freshOrder = await getOrderById(db, order.id);
  const result = await fulfillOrder(freshOrder, {
    config,
    db,
    env: context.env,
    log,
    now: Date.now()
  });

  if (db && extraLogs.length) {
    const flush = Promise.all(extraLogs.map((e) => insertApiLog(db, e)));
    if (typeof context.waitUntil === "function") context.waitUntil(flush);
    else await flush;
  }

  const updated = await getOrderById(db, order.id);
  return json(
    {
      orderId: updated.id,
      status: updated.status,
      fulfillAttempts: updated.fulfill_attempts,
      ok: result.ok
    },
    { requestId }
  );
}
