/* ═══════════════════════════════════════════
   functions/api/report/[id].js — GET /api/report/:id
   Requires X-Order-Token; order must be FULFILLED.
   ═══════════════════════════════════════════ */

import { ApiError, json } from "../../../server/http.js";
import { sha256Hex, timingSafeEqual } from "../../../server/crypto.js";
import { getOrderById, getStoredReport } from "../../../server/db.js";

export async function onRequestGet(context) {
  const { requestId, logMeta } = context.data;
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

  if (order.status !== "FULFILLED") {
    throw new ApiError(409, "ORDER_NOT_PAID", `Report not ready (order status: ${order.status})`);
  }

  const reportRow = await getStoredReport(db, order.vin);
  if (!reportRow) {
    throw new ApiError(500, "INTERNAL", "Fulfilled report record is missing");
  }

  const base = JSON.parse(reportRow.report_json);
  const fullReport = {
    ...base,
    summary: {
      km: reportRow.summary_km,
      en: reportRow.summary_en,
      source: reportRow.summary_source,
      model: reportRow.summary_model ?? null
    },
    meta: {
      reportId: `rpt_${order.vin}`,
      orderRef: order.ref,
      generatedAt: new Date(order.fulfilled_at || Date.now()).toISOString()
    }
  };

  return json(fullReport, { requestId });
}
