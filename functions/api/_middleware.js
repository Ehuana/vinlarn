/* ═══════════════════════════════════════════
   functions/api/_middleware.js
   Request ID, fail-closed env check, error envelope,
   IP hashing, and inbound api_logs recording.
   ═══════════════════════════════════════════ */

import { loadConfig } from "../../server/env.js";
import { ApiError, errorResponse, generateRequestId } from "../../server/http.js";
import { sha256Hex } from "../../server/crypto.js";
import { insertApiLog, isDbNotReadyError, MIGRATE_HINT } from "../../server/db.js";

function extractClientIp(request) {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "127.0.0.1"
  );
}

export async function onRequest(context) {
  const startedAt = Date.now();
  const requestId = generateRequestId();
  const url = new URL(context.request.url);
  const route = url.pathname;
  const method = context.request.method;

  context.data.requestId = requestId;
  context.data.logMeta = {
    vin: null,
    orderId: null,
    cacheHit: null,
    errorCode: null
  };

  let config;
  let ipHash = null;

  try {
    config = loadConfig(context.env);
    context.data.config = config;

    const ip = extractClientIp(context.request);
    const salt = config.ipHashSalt || "dev-local-salt";
    ipHash = await sha256Hex(`${salt}:${ip}`);
    context.data.ipHash = ipHash;
  } catch (err) {
    const status = err instanceof ApiError ? err.status : 500;
    const code = err instanceof ApiError ? err.code : "CONFIG_ERROR";
    const msg = err instanceof ApiError ? err.message : "Server configuration error";
    const res = errorResponse(status, code, msg, {
      reason: err instanceof ApiError ? err.reason : null,
      requestId
    });
    if (context.env?.DB && typeof context.waitUntil === "function") {
      context.waitUntil(
        insertApiLog(context.env.DB, {
          ts: startedAt,
          requestId,
          kind: "inbound",
          route,
          method,
          status,
          ok: false,
          durationMs: Date.now() - startedAt,
          errorCode: code,
          ipHash
        })
      );
    }
    return res;
  }

  let response;
  let errorCode = null;
  try {
    response = await context.next();
    if (!response.headers.has("x-request-id")) {
      const cloned = new Response(response.body, response);
      cloned.headers.set("x-request-id", requestId);
      response = cloned;
    }
    errorCode = context.data.logMeta.errorCode;
  } catch (err) {
    if (err instanceof ApiError) {
      errorCode = err.code;
      response = errorResponse(err.status, err.code, err.message, {
        reason: err.reason,
        requestId
      });
    } else if (isDbNotReadyError(err)) {
      errorCode = "DB_NOT_READY";
      console.error(`[vinlarn] ${route}: D1 tables missing. Run: ${MIGRATE_HINT}`);
      response = errorResponse(503, "DB_NOT_READY", "Database is not initialised", { requestId });
    } else {
      errorCode = "INTERNAL";
      console.error(`[vinlarn] ${method} ${route} failed (${requestId}):`, err?.stack || err);
      response = errorResponse(500, "INTERNAL", "Internal server error", { requestId });
    }
  }

  const logEntry = {
    ts: startedAt,
    requestId,
    kind: "inbound",
    route,
    method,
    vin: context.data.logMeta.vin,
    orderId: context.data.logMeta.orderId,
    status: response.status,
    ok: response.status >= 200 && response.status < 400,
    cacheHit: context.data.logMeta.cacheHit,
    durationMs: Date.now() - startedAt,
    errorCode,
    ipHash
  };

  if (context.env?.DB) {
    if (typeof context.waitUntil === "function") {
      context.waitUntil(insertApiLog(context.env.DB, logEntry));
    } else {
      await insertApiLog(context.env.DB, logEntry);
    }
  }

  return response;
}
