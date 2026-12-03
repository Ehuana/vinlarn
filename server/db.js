/* ═══════════════════════════════════════════
   server/db.js — D1 helpers & repositories
   ═══════════════════════════════════════════ */

export const MIGRATE_HINT = "npx wrangler@4.170.0 d1 migrations apply vinlarn --local";

/** True when D1 is reachable but the migrations have not been applied. */
export function isDbNotReadyError(err) {
  return /no such table/i.test(String(err?.message ?? err ?? ""));
}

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
         WHERE kind = 'upstream' AND route LIKE ? AND ok = 0 AND ts > ?
           AND COALESCE(error_code, '') NOT IN ('CIRCUIT_OPEN', 'PROVIDER_NO_RECORDS')`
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

export async function insertStoredReport(db, row) {
  if (!db) return;
  await db
    .prepare(
      `INSERT OR IGNORE INTO vin_reports
        (vin, schema_version, report_json, verdict, title_brand, provider, provider_ref,
         raw_r2_key, summary_km, summary_en, summary_source, summary_model,
         fetched_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      row.vin,
      row.schemaVersion,
      row.reportJson,
      row.verdict,
      row.titleBrand ?? null,
      row.provider,
      row.providerRef ?? null,
      row.rawR2Key ?? null,
      row.summaryKm,
      row.summaryEn,
      row.summarySource,
      row.summaryModel ?? null,
      row.fetchedAt,
      row.createdAt,
      row.updatedAt
    )
    .run();
}

/* ── orders repository ───────────────────── */

export async function createOrder(db, order) {
  await db
    .prepare(
      `INSERT INTO orders
        (id, ref, vin, status, amount_usd_cents, amount_khr, currency, payment_mode,
         khqr_payload, khqr_md5, access_token_hash, lang, ip_hash, created_at, expires_at)
       VALUES (?, ?, ?, 'PENDING', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      order.id,
      order.ref,
      order.vin,
      order.amountUsdCents,
      order.amountKhr ?? null,
      order.currency,
      order.paymentMode,
      order.khqrPayload,
      order.khqrMd5,
      order.accessTokenHash,
      order.lang,
      order.ipHash ?? null,
      order.createdAt,
      order.expiresAt
    )
    .run();
}

export async function getOrderById(db, id) {
  if (!db) return null;
  return db.prepare(`SELECT * FROM orders WHERE id = ?`).bind(id).first();
}

export async function getOrderByRefOrMd5(db, { ref = null, md5 = null }) {
  if (!db) return null;
  if (ref) {
    const byRef = await db.prepare(`SELECT * FROM orders WHERE ref = ?`).bind(ref).first();
    if (byRef) return byRef;
  }
  if (md5) {
    return db.prepare(`SELECT * FROM orders WHERE khqr_md5 = ?`).bind(md5).first();
  }
  return null;
}

export async function expireOrderIfPending(db, id, now) {
  const res = await db
    .prepare(`UPDATE orders SET status = 'EXPIRED' WHERE id = ? AND status = 'PENDING' AND expires_at < ?`)
    .bind(id, now)
    .run();
  return (res?.meta?.changes ?? 0) > 0;
}

export async function updateLastPaymentCheck(db, id, now) {
  await db
    .prepare(`UPDATE orders SET last_payment_check_at = ? WHERE id = ?`)
    .bind(now, id)
    .run();
}

export async function markOrderPaid(db, { id, txnId, paidAt, allowLate = false }) {
  const sql = allowLate
    ? `UPDATE orders SET status = 'PAID', provider_txn_id = ?, paid_at = ?
       WHERE id = ? AND status IN ('PENDING', 'EXPIRED')`
    : `UPDATE orders SET status = 'PAID', provider_txn_id = ?, paid_at = ?
       WHERE id = ? AND status = 'PENDING'`;
  const res = await db.prepare(sql).bind(txnId, paidAt, id).run();
  return (res?.meta?.changes ?? 0) > 0;
}

/**
 * Atomically claims a PAID (or stale FULFILLING) order for fulfillment.
 * Returns true iff this caller won the lock (meta.changes === 1).
 */
export async function claimOrderForFulfillment(db, { id, now, staleBefore }) {
  const res = await db
    .prepare(
      `UPDATE orders
       SET status = 'FULFILLING', fulfill_started_at = ?, fulfill_attempts = fulfill_attempts + 1
       WHERE id = ? AND (status = 'PAID' OR (status = 'FULFILLING' AND fulfill_started_at < ?))`
    )
    .bind(now, id, staleBefore)
    .run();
  return (res?.meta?.changes ?? 0) === 1;
}

export async function markOrderFulfilled(db, { id, fulfilledAt }) {
  const res = await db
    .prepare(
      `UPDATE orders SET status = 'FULFILLED', fulfilled_at = ?, last_error = NULL
       WHERE id = ? AND status = 'FULFILLING'`
    )
    .bind(fulfilledAt, id)
    .run();
  return (res?.meta?.changes ?? 0) === 1;
}

export async function markOrderFulfillFailure(db, { id, errorCode, failedPermanently }) {
  const nextStatus = failedPermanently ? "FAILED" : "PAID";
  const res = await db
    .prepare(
      `UPDATE orders SET status = ?, last_error = ?
       WHERE id = ? AND status = 'FULFILLING'`
    )
    .bind(nextStatus, errorCode ?? "FULFILL_ERROR", id)
    .run();
  return (res?.meta?.changes ?? 0) === 1;
}
