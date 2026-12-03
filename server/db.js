/* ═══════════════════════════════════════════
   server/db.js — D1 helpers & repositories
   ═══════════════════════════════════════════ */

/** @param {any} db */
export async function checkDbHealth(db) {
  if (!db) return false;
  try {
    const row = await db.prepare("SELECT 1 AS ok").first();
    return row?.ok === 1;
  } catch {
    return false;
  }
}

/**
 * Best-effort log insert into api_logs. Never throws.
 * @param {any} db
 * @param {object} entry
 */
export async function insertApiLog(db, entry) {
  if (!db) return;
  try {
    await db
      .prepare(
        `INSERT INTO api_logs
          (ts, request_id, kind, route, method, vin, order_id, status, ok, cache_hit, duration_ms, cost_usd_micros, error_code, ip_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        entry.ts ?? Date.now(),
        entry.requestId ?? "unknown",
        entry.kind ?? "inbound",
        entry.route ?? "unknown",
        entry.method ?? null,
        entry.vin ?? null,
        entry.orderId ?? null,
        entry.status ?? null,
        entry.ok ? 1 : 0,
        entry.cacheHit === undefined || entry.cacheHit === null ? null : entry.cacheHit ? 1 : 0,
        entry.durationMs ?? null,
        entry.costUsdMicros ?? null,
        entry.errorCode ?? null,
        entry.ipHash ?? null
      )
      .run();
  } catch {
    // Logging failures must never break user requests.
  }
}
