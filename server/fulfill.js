/* ═══════════════════════════════════════════
   server/fulfill.js — Phase 2 stub
   Replaced in Phase 3 with real provider fetch,
   flags engine, summary, and vin_reports cache.
   ═══════════════════════════════════════════ */

import { markOrderFulfilled } from "./db.js";

/**
 * Phase 2 stub: immediately marks a claimed FULFILLING order as FULFILLED.
 */
export async function fulfillOrder(order, { db, now = Date.now() }) {
  await markOrderFulfilled(db, { id: order.id, fulfilledAt: now });
  return { ok: true, stub: true };
}
