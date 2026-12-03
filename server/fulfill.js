/* ═══════════════════════════════════════════
   server/fulfill.js
   PAID -> FULFILLING -> FULFILLED state machine (§3.8)
   ═══════════════════════════════════════════ */

import {
  getAnyPreview,
  getStoredReport,
  insertStoredReport,
  markOrderFulfilled,
  markOrderFulfillFailure
} from "./db.js";
import { fetchFullReportWithFailover } from "./providers/index.js";
import { assertNormalized, SCHEMA_VERSION } from "./providers/contract.js";
import { decodeVinNhtsa, mergeVehicleFields } from "./nhtsa.js";
import { evaluateFlags } from "./flags.js";
import { generateSummary } from "./summary.js";

const MAX_REPORT_JSON_BYTES = 512 * 1024;
const MAX_FULFILL_ATTEMPTS = 3;

const encoder = new TextEncoder();

/**
 * Runs fulfillment for an order already atomically claimed as FULFILLING.
 * @param {object} order
 * @param {{
 *   config: object,
 *   db: any,
 *   env?: any,
 *   log?: (entry: object) => void,
 *   now?: number,
 *   registry?: Record<string, any>,
 *   fetchImpl?: typeof fetch
 * }} ctx
 */
export async function fulfillOrder(
  order,
  { config, db, env = {}, log = () => {}, now = Date.now(), registry, fetchImpl } = {}
) {
  const vin = order.vin;

  try {
    // 1. Permanent report cache check ($0 broker + $0 LLM on repeat VIN)
    let stored = await getStoredReport(db, vin);

    if (!stored) {
      // 2. Fetch full report via primary -> fallback
      const { providerId, adapter, raw, providerRef } = await fetchFullReportWithFailover(
        vin,
        config,
        db,
        log,
        { registry, now }
      );

      // Normalize provider payload -> contract §5 (minus flags/verdict/summary/meta)
      const normalized = adapter.normalize(raw, vin, { fetchedAt: now });

      // Merge NHTSA decode where provider vehicle fields are null
      let nhtsaVehicle = null;
      const previewRow = await getAnyPreview(db, vin);
      if (previewRow?.decoded_json) {
        try {
          nhtsaVehicle = JSON.parse(previewRow.decoded_json);
        } catch {
          nhtsaVehicle = null;
        }
      }
      if (!nhtsaVehicle) {
        nhtsaVehicle = await decodeVinNhtsa(vin, config, log, { fetchImpl });
      }
      if (nhtsaVehicle) {
        normalized.vehicle = mergeVehicleFields(normalized.vehicle, nhtsaVehicle);
      }

      // Deterministic red-flag rules engine
      const { flags, verdict } = evaluateFlags(normalized);
      normalized.flags = flags;
      normalized.verdict = verdict;

      // Strict contract validation before storing
      assertNormalized(normalized, { requireFlags: true, requireSummary: false, requireMeta: false });

      const reportJson = JSON.stringify(normalized);
      if (encoder.encode(reportJson).length > MAX_REPORT_JSON_BYTES) {
        throw Object.assign(new Error("Normalized report exceeds 512 KB cap"), {
          code: "REPORT_TOO_LARGE"
        });
      }

      // Bilingual summary (Claude or deterministic template fallback; never throws)
      const summary = await generateSummary(normalized, flags, verdict, config, log, {
        fetchImpl
      });

      // Optional R2 raw payload archival
      let rawR2Key = null;
      if (env?.MEDIA && typeof env.MEDIA.put === "function") {
        try {
          rawR2Key = `raw/${providerId}/${vin}/${now}.json`;
          await env.MEDIA.put(rawR2Key, JSON.stringify(raw), {
            httpMetadata: { contentType: "application/json" }
          });
        } catch {
          rawR2Key = null;
        }
      }

      const ts = Date.now();
      await insertStoredReport(db, {
        vin,
        schemaVersion: SCHEMA_VERSION,
        reportJson,
        verdict,
        titleBrand: normalized.title?.brand ?? null,
        provider: providerId,
        providerRef: providerRef ?? null,
        rawR2Key,
        summaryKm: summary.km,
        summaryEn: summary.en,
        summarySource: summary.source,
        summaryModel: summary.model ?? null,
        fetchedAt: now,
        createdAt: ts,
        updatedAt: ts
      });
    }

    // 3. Mark order FULFILLED
    await markOrderFulfilled(db, { id: order.id, fulfilledAt: Date.now() });
    return { ok: true, cachedReport: Boolean(stored) };
  } catch (err) {
    const errorCode = err?.code || "FULFILL_ERROR";
    const attempts = Number(order.fulfill_attempts || 1);
    const failedPermanently = attempts >= MAX_FULFILL_ATTEMPTS;

    await markOrderFulfillFailure(db, {
      id: order.id,
      errorCode,
      failedPermanently
    });

    log({
      kind: "upstream",
      route: "fulfill:order",
      vin,
      orderId: order.id,
      ok: false,
      errorCode
    });

    return { ok: false, errorCode, failedPermanently };
  }
}
