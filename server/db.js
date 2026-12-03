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

/** Rate-limit counter over inbound requests for an IP + route. */
export async function countRecentInboundRequests(db, ipHash, route, sinceMs) {
  if (!db || !ipHash) return 0;
  try {
    const row = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM api_logs
         WHERE ip_hash = ? AND route = ? AND kind = 'inbound' AND ts > ?`
      )
      .bind(ipHash, route, sinceMs)
      .first();
    return Number(row?.cnt ?? 0);
  } catch {
    return 0;
  }
}

/** Provider circuit-breaker counter over recent upstream failures. */
export async function countRecentProviderFailures(db, providerId, sinceMs) {
  if (!db || !providerId) return 0;
  try {
    const row = await db
      .prepare(
        `SELECT COUNT(*) AS cnt FROM api_logs
         WHERE kind = 'upstream' AND route LIKE ? AND ok = 0 AND ts > ?`
      )
      .bind(`broker:${providerId}:%`, sinceMs)
      .first();
    return Number(row?.cnt ?? 0);
  } catch {
    return 0;
  }
}

/* ── vin_previews repository ─────────────── */

export async function getFreshPreview(db, vin, now = Date.now()) {
  if (!db) return null;
  return db
    .prepare(
      `SELECT vin, decoded_json, availability_json, has_records, provider, fetched_at, expires_at
       FROM vin_previews WHERE vin = ? AND expires_at > ?`
    )
    .bind(vin, now)
    .first();
}

export async function getAnyPreview(db, vin) {
  if (!db) return null;
  return db
    .prepare(
      `SELECT vin, decoded_json, availability_json, has_records, provider, fetched_at, expires_at
       FROM vin_previews WHERE vin = ?`
    )
    .bind(vin)
    .first();
}

export async function upsertPreview(db, row) {
  if (!db) return;
  await db
    .prepare(
      `INSERT INTO vin_previews
        (vin, decoded_json, availability_json, has_records, provider, fetched_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(vin) DO UPDATE SET
         decoded_json = excluded.decoded_json,
         availability_json = excluded.availability_json,
         has_records = excluded.has_records,
         provider = excluded.provider,
         fetched_at = excluded.fetched_at,
         expires_at = excluded.expires_at`
    )
    .bind(
      row.vin,
      row.decodedJson ?? null,
      row.availabilityJson,
      row.hasRecords ? 1 : 0,
      row.provider,
      row.fetchedAt,
      row.expiresAt
    )
    .run();
}

/* ── vin_reports repository ──────────────── */

export async function getStoredReport(db, vin) {
  if (!db) return null;
  return db
    .prepare(
      `SELECT vin, schema_version, report_json, verdict, title_brand, provider, provider_ref,
              raw_r2_key, summary_km, summary_en, summary_source, summary_model,
              fetched_at, created_at, updated_at
       FROM vin_reports WHERE vin = ?`
    )
    .bind(vin)
    .first();
}
