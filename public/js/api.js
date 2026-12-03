/* ═══════════════════════════════════════════
   public/js/api.js — /api/* fetch wrappers
   Unwraps { ok, data / error } envelope and throws ApiError.
   ═══════════════════════════════════════════ */

export class ApiError extends Error {
  constructor(code, message, { reason = null, status = 0 } = {}) {
    super(message || code);
    this.name = "ApiError";
    this.code = code;
    this.reason = reason;
    this.status = status;
  }
}

let cachedConfig = null;

async function request(path, { method = "GET", body, token, timeoutMs = 15000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  const headers = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers["X-Order-Token"] = token;

  try {
    const res = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctrl.signal
    });

    let payload = null;
    try {
      payload = await res.json();
    } catch {
      throw new ApiError("INTERNAL", "Invalid server response", { status: res.status });
    }

    if (!res.ok || !payload?.ok) {
      const err = payload?.error || {};
      throw new ApiError(err.code || "INTERNAL", err.message || "Request failed", {
        reason: err.reason ?? null,
        status: res.status
      });
    }

    return payload.data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError("NETWORK", "Network error or request timed out", { status: 0 });
  } finally {
    clearTimeout(timer);
  }
}

export async function getConfig() {
  if (cachedConfig) return cachedConfig;
  cachedConfig = await request("/api/config", { timeoutMs: 15000 });
  return cachedConfig;
}

export async function getPreview(vin) {
  return request(`/api/preview?vin=${encodeURIComponent(vin)}`, { timeoutMs: 20000 });
}

export async function createCheckout(vin, lang) {
  return request("/api/checkout", {
    method: "POST",
    body: { vin, lang },
    timeoutMs: 15000
  });
}

export async function getOrderStatus(orderId, token) {
  return request(`/api/order/${encodeURIComponent(orderId)}/status`, {
    token,
    timeoutMs: 90000
  });
}

export async function getReport(orderId, token) {
  return request(`/api/report/${encodeURIComponent(orderId)}`, {
    token,
    timeoutMs: 15000
  });
}

export async function devConfirm(orderId, token) {
  return request(`/api/dev/confirm/${encodeURIComponent(orderId)}`, {
    method: "POST",
    token,
    timeoutMs: 15000
  });
}
