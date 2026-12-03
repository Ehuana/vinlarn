/* ═══════════════════════════════════════════
   functions/api/preview.js — GET /api/preview?vin=
   ═══════════════════════════════════════════ */

import { ApiError, json } from "../../server/http.js";
import { countRecentInboundRequests, insertApiLog } from "../../server/db.js";
import { getOrBuildPreview } from "../../server/preview.js";

export async function onRequestGet(context) {
  const { config, requestId, ipHash, logMeta } = context.data;
  const db = context.env?.DB;
  const now = Date.now();

  // Per-IP rate limit (default 20/min)
  const recentCount = await countRecentInboundRequests(db, ipHash, "/api/preview", now - 60_000);
  if (recentCount >= config.rateLimitPreviewPerMin) {
    throw new ApiError(429, "RATE_LIMITED", "Too many preview requests; please wait a minute");
  }

  const url = new URL(context.request.url);
  const rawVin = url.searchParams.get("vin") || "";

  const upstreamLogs = [];
  const log = (entry) => {
    upstreamLogs.push({
      ...entry,
      ts: entry.ts ?? Date.now(),
      requestId,
      ipHash
    });
  };

  try {
    const result = await getOrBuildPreview(rawVin, { config, db, log, now });
    logMeta.vin = result.vin;
    logMeta.cacheHit = result.cacheHit;

    // Flush upstream logs asynchronously via waitUntil
    if (db && upstreamLogs.length) {
      const flush = Promise.all(upstreamLogs.map((e) => insertApiLog(db, e)));
      if (typeof context.waitUntil === "function") {
        context.waitUntil(flush);
      } else {
        await flush;
      }
    }

    return json(result.data, { requestId });
  } catch (err) {
    if (db && upstreamLogs.length) {
      const flush = Promise.all(upstreamLogs.map((e) => insertApiLog(db, e)));
      if (typeof context.waitUntil === "function") {
        context.waitUntil(flush);
      } else {
        await flush;
      }
    }
    throw err;
  }
}
