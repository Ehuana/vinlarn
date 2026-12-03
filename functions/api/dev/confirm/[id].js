/* ═══════════════════════════════════════════
   functions/api/dev/confirm/[id].js
   POST /api/dev/confirm/:id — Simulates payment
   STRICTLY available only when PAYMENT_MODE=mock
   AND APP_ENV !== "production". Otherwise 404.
   ═══════════════════════════════════════════ */

import { ApiError, json } from "../../../../server/http.js";
import { sha256Hex, timingSafeEqual } from "../../../../server/crypto.js";
import { expireOrderIfPending, getOrderById, markOrderPaid } from "../../../../server/db.js";

export async function onRequestPost(context) {
  const { config, requestId, logMeta } = context.data;

  // Enforce both checks on the server; act as if route does not exist otherwise
  if (config.paymentMode !== "mock" || config.appEnv === "production") {
    throw new ApiError(404, "NOT_FOUND", "Not found");
  }

  const db = context.env?.DB;
  const orderId = String(context.params?.id || "").trim();
  const token = String(context.request.headers.get("x-order-token") || "").trim();

  if (!token) {
    throw new ApiError(401, "UNAUTHORIZED", "Missing order token");
  }

  const order = await getOrderById(db, orderId);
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
  if (order.status === "EXPIRED" || (order.status === "PENDING" && now > order.expires_at)) {
    if (order.status === "PENDING") {
      await expireOrderIfPending(db, order.id, now);
    }
    throw new ApiError(409, "ORDER_EXPIRED", "Order has expired");
  }

  if (order.status === "PENDING") {
    await markOrderPaid(db, {
      id: order.id,
      txnId: `mock_${order.id}`,
      paidAt: now
    });
  }

  return json({ confirmed: true, orderId: order.id, status: "PAID" }, { requestId });
}
