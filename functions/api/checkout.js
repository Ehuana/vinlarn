/* ═══════════════════════════════════════════
   functions/api/checkout.js — POST /api/checkout
   ═══════════════════════════════════════════ */

import { ApiError, json } from "../../server/http.js";
import { validateVin } from "../../server/vin.js";
import { getOrBuildPreview } from "../../server/preview.js";
import { generateAccessToken, generateOrderId, generateOrderRef } from "../../server/ids.js";
import { sha256Hex } from "../../server/crypto.js";
import { getPaymentAdapter } from "../../server/payments/index.js";
import { countRecentInboundRequests, createOrder, insertApiLog, isDbNotReadyError } from "../../server/db.js";

export async function onRequestPost(context) {
  const { config, requestId, ipHash, logMeta } = context.data;
  const db = context.env?.DB;
  const now = Date.now();

  // Rate limit checkout (same per-IP ceiling as preview)
  const recentCount = await countRecentInboundRequests(db, ipHash, "/api/checkout", now - 60_000);
  if (recentCount >= config.rateLimitPreviewPerMin) {
    throw new ApiError(429, "RATE_LIMITED", "Too many checkout requests; please wait a minute");
  }

  let body;
  try {
    body = await context.request.json();
  } catch {
    throw new ApiError(400, "BAD_REQUEST", "Request body must be valid JSON");
  }

  const rawVin = body?.vin;
  const lang = body?.lang === "en" ? "en" : "km";

  const checked = validateVin(rawVin);
  if (!checked.ok) {
    throw new ApiError(400, "INVALID_VIN", `Invalid VIN (${checked.reason})`, checked.reason);
  }
  const vin = checked.vin;
  logMeta.vin = vin;

  const upstreamLogs = [];
  const log = (entry) => {
    upstreamLogs.push({ ...entry, ts: entry.ts ?? Date.now(), requestId, ipHash });
  };

  const preview = await getOrBuildPreview(vin, { config, db, log, now });
  if (db && upstreamLogs.length) {
    const flush = Promise.all(upstreamLogs.map((e) => insertApiLog(db, e)));
    if (typeof context.waitUntil === "function") context.waitUntil(flush);
    else await flush;
  }

  if (preview.data.availability.hasRecords === false) {
    throw new ApiError(409, "NO_RECORDS", "No history records are available for this VIN");
  }
  // Real VIN, but no live broker connected (VIN_API_KEY / provider not set):
  // never create a KHQR charge for a report we cannot deliver.
  if (!preview.data.reportAvailable) {
    throw new ApiError(503, "REPORTS_NOT_CONNECTED", "Live paid reports are not connected yet");
  }

  const paymentAdapter = getPaymentAdapter(config.paymentMode);
  const accessToken = generateAccessToken();
  const accessTokenHash = await sha256Hex(accessToken);
  const expiresAt = now + config.orderTtlSeconds * 1000;
  const currency = "USD";

  // Retry up to 5 times in the unlikely event of a ref or md5 collision
  let orderId = null;
  let ref = null;
  let khqr = null;

  for (let attempt = 0; attempt < 5; attempt++) {
    orderId = generateOrderId();
    ref = generateOrderRef();
    khqr = paymentAdapter.createCharge(
      {
        ref,
        amountUsdCents: config.priceUsdCents,
        currency,
        createdAt: now + attempt,
        expiresAt
      },
      config
    );

    try {
      await createOrder(db, {
        id: orderId,
        ref,
        vin,
        amountUsdCents: config.priceUsdCents,
        amountKhr: config.priceKhr,
        currency,
        paymentMode: config.paymentMode,
        khqrPayload: khqr.payload,
        khqrMd5: khqr.md5,
        accessTokenHash,
        lang,
        ipHash,
        createdAt: now,
        expiresAt
      });
      break;
    } catch (err) {
      // Not a ref collision: the tables are missing. Let the middleware explain.
      if (isDbNotReadyError(err)) throw err;
      if (attempt === 4) {
        throw new ApiError(500, "INTERNAL", "Could not create order");
      }
    }
  }

  logMeta.orderId = orderId;

  return json(
    {
      orderId,
      ref,
      accessToken,
      amount: {
        usdCents: config.priceUsdCents,
        khr: config.priceKhr,
        currency
      },
      khqr: {
        payload: khqr.payload,
        md5: khqr.md5
      },
      expiresAt,
      paymentMode: config.paymentMode
    },
    { status: 201, requestId }
  );
}
