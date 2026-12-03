/* ═══════════════════════════════════════════
   server/http.js — JSON envelope & ApiError
   ═══════════════════════════════════════════ */

export class ApiError extends Error {
  /**
   * @param {number} status
   * @param {string} code
   * @param {string} message
   * @param {string|null} [reason]
   */
  constructor(status, code, message, reason = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.reason = reason;
  }
}

/**
 * @param {unknown} data
 * @param {{ status?: number, requestId?: string, headers?: Record<string, string> }} [opts]
 */
export function json(data, { status = 200, requestId, headers = {} } = {}) {
  const h = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...headers
  });
  if (requestId) h.set("x-request-id", requestId);
  return new Response(JSON.stringify({ ok: true, data }), { status, headers: h });
}

/**
 * @param {number} status
 * @param {string} code
 * @param {string} message
 * @param {{ reason?: string|null, requestId?: string, headers?: Record<string, string> }} [opts]
 */
export function errorResponse(status, code, message, { reason = null, requestId, headers = {} } = {}) {
  const h = new Headers({
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    ...headers
  });
  if (requestId) h.set("x-request-id", requestId);
  const errObj = reason ? { code, reason, message } : { code, message };
  return new Response(JSON.stringify({ ok: false, error: errObj }), { status, headers: h });
}

export function generateRequestId() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return "req_" + hex;
}
