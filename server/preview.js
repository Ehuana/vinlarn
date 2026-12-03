/* ═══════════════════════════════════════════
   server/preview.js — Free VIN preview logic (§3.4)
   Shared by GET /api/preview and POST /api/checkout.
   Never leaks severities, brands, or paid results.
   ═══════════════════════════════════════════ */

import { validateVin } from "./vin.js";
import { ApiError } from "./http.js";
import { decodeVinNhtsa, decodeVinNhtsaChecked, mergeVehicleFields } from "./nhtsa.js";
import { checkAvailabilityWithFailover, isDemoVin, liveReportsAvailable } from "./providers/index.js";
import { PREVIEW_SECTIONS } from "./providers/contract.js";
import {
  getAnyPreview as dbGetAnyPreview,
  getFreshPreview as dbGetFreshPreview,
  getStoredReport as dbGetStoredReport,
  upsertPreview as dbUpsertPreview
} from "./db.js";

/* The D1 cache is an optimisation for the free preview. If D1 is missing or
   its tables are not migrated yet, carry on with NHTSA + the provider chain
   instead of failing the request. */
let warnedCache = false;
function cacheSafe(fn, fallback) {
  return async (...args) => {
    try {
      return await fn(...args);
    } catch (err) {
      if (!warnedCache) {
        warnedCache = true;
        console.warn(`[vinlarn] preview cache unavailable, continuing without it: ${err?.message ?? err}`);
      }
      return fallback;
    }
  };
}
const getStoredReport = cacheSafe(dbGetStoredReport, null);
const getFreshPreview = cacheSafe(dbGetFreshPreview, null);
const getAnyPreview = cacheSafe(dbGetAnyPreview, null);
const upsertPreview = cacheSafe(dbUpsertPreview, undefined);

function sanitizePreviewVehicle(v) {
  return {
    year: v?.year ?? null,
    make: v?.make ?? null,
    model: v?.model ?? null,
    trim: v?.trim ?? null,
    body: v?.body ?? null,
    engine: v?.engine ?? null,
    drive: v?.drive ?? null,
    fuel: v?.fuel ?? null,
    origin: v?.origin ?? null,
    mileage: v?.mileage ?? null
  };
}

function priceBlock(config) {
  return {
    usdCents: config.priceUsdCents,
    khr: config.priceKhr,
    currency: "USD"
  };
}

function buildPreviewFromStoredReport(vin, reportRow, config) {
  const parsed = JSON.parse(reportRow.report_json);
  const titleRecords = Array.isArray(parsed?.title?.records) ? parsed.title.records.length : null;
  const odometerReadings = Array.isArray(parsed?.odometer) ? parsed.odometer.length : null;
  const auctionSales = parsed?.auction ? 1 : 0;
  const photos = parsed?.auction?.photoCount ?? 0;

  return {
    vin,
    cached: true,
    vehicle: sanitizePreviewVehicle(parsed.vehicle),
    availability: {
      hasRecords: true,
      counts: {
        titleRecords,
        odometerReadings,
        auctionSales,
        photos
      },
      sections: [...PREVIEW_SECTIONS],
      source: "report_cache"
    },
    reportAvailable: true,
    price: priceBlock(config)
  };
}

function previewFromCacheRow(vin, row, config, reportAvailable) {
  const decoded = row.decoded_json ? JSON.parse(row.decoded_json) : null;
  return {
    vin,
    cached: true,
    vehicle: sanitizePreviewVehicle(decoded),
    availability: JSON.parse(row.availability_json),
    reportAvailable,
    price: priceBlock(config)
  };
}

/**
 * Free preview. Three paths:
 *
 * 1. Demo VIN (one of the 3 fixtures, demo mode on): NHTSA + the provider
 *    chain, exactly as before. Checkout and the demo report work end to end.
 * 2. Not a real vehicle: valid check digit, but NHTSA has no make or model
 *    year for it -> 400 INVALID_VIN (reason "notfound"). Checkout is blocked
 *    because checkout builds the same preview first.
 * 3. Real vehicle: NHTSA specs. If a live broker is connected, its record
 *    counts too; otherwise `availability.hasRecords` is null (unknown) and
 *    `reportAvailable` is false, so checkout explains that paid reports are
 *    not connected yet instead of taking money it cannot fulfil.
 *
 * @param {string} rawVin
 * @param {{ config: object, db: any, log?: (entry: object) => void, now?: number,
 *           fetchImpl?: typeof fetch, registry?: Record<string, any> }} ctx
 */
export async function getOrBuildPreview(
  rawVin,
  { config, db, log = () => {}, now = Date.now(), fetchImpl, registry } = {}
) {
  const checked = validateVin(rawVin);
  if (!checked.ok) {
    throw new ApiError(400, "INVALID_VIN", `Invalid VIN (${checked.reason})`, checked.reason);
  }
  const vin = checked.vin;
  const demo = Boolean(config.demoMode) && isDemoVin(vin);
  const live = !demo && liveReportsAvailable(config, registry);
  const providerOpts = { now, includeDevMock: demo, ...(registry ? { registry } : {}) };
  const nhtsaOpts = fetchImpl ? { fetchImpl } : {};

  // A stored full report can always be sold again from cache ($0 broker, $0 LLM).
  const storedReport = await getStoredReport(db, vin);
  if (storedReport) {
    return {
      vin,
      cacheHit: true,
      data: buildPreviewFromStoredReport(vin, storedReport, config)
    };
  }

  // Cached previews: demo rows only for demo VINs, broker rows only while a
  // broker is connected. Rows from earlier demo-only runs never answer a real VIN.
  const usableRow = (row) => {
    if (!row) return false;
    const fromMock = String(row.provider || "").startsWith("mock");
    return demo ? fromMock : live && !fromMock;
  };

  const cachedRow = await getFreshPreview(db, vin, now);
  if (usableRow(cachedRow)) {
    const data = previewFromCacheRow(vin, cachedRow, config, false);
    data.reportAvailable = Boolean(data.availability?.hasRecords);
    return { vin, cacheHit: true, data };
  }

  /* ── path 1: demo VIN ─────────────────── */
  if (demo) {
    const [nhtsaRes, availRes] = await Promise.allSettled([
      decodeVinNhtsa(vin, config, log, nhtsaOpts),
      checkAvailabilityWithFailover(vin, config, db, log, providerOpts)
    ]);
    const nhtsaVehicle = nhtsaRes.status === "fulfilled" ? nhtsaRes.value : null;
    if (availRes.status === "rejected") {
      return staleOrUnavailable(vin, db, config, usableRow);
    }
    return buildProviderPreview(vin, availRes.value, nhtsaVehicle, { config, db, now });
  }

  /* ── paths 2 and 3: NHTSA decides whether this is a real vehicle ── */
  const nhtsa = await decodeVinNhtsaChecked(vin, config, log, nhtsaOpts);

  if (nhtsa.status === "unavailable") {
    // We cannot tell real from fake right now: say so, never "invalid".
    return staleOrUnavailable(vin, db, config, usableRow);
  }
  if (nhtsa.status === "notfound") {
    throw new ApiError(
      400,
      "INVALID_VIN",
      "VIN does not match a vehicle in the US NHTSA database",
      "notfound"
    );
  }

  if (live) {
    let avail;
    try {
      avail = await checkAvailabilityWithFailover(vin, config, db, log, providerOpts);
    } catch {
      return staleOrUnavailable(vin, db, config, usableRow);
    }
    return buildProviderPreview(vin, avail, nhtsa.vehicle, { config, db, now });
  }

  // Real vehicle, no broker connected: specs only. Not cached, so it is
  // re-checked once a broker is connected (NHTSA is free).
  return {
    vin,
    cacheHit: false,
    data: {
      vin,
      cached: false,
      vehicle: sanitizePreviewVehicle(nhtsa.vehicle),
      availability: {
        hasRecords: null,
        counts: { titleRecords: null, odometerReadings: null, auctionSales: null, photos: null },
        sections: [...PREVIEW_SECTIONS],
        source: "nhtsa"
      },
      reportAvailable: false,
      price: priceBlock(config)
    }
  };
}

async function staleOrUnavailable(vin, db, config, usableRow) {
  const stale = await getAnyPreview(db, vin);
  if (usableRow(stale)) {
    const data = previewFromCacheRow(vin, stale, config, false);
    data.reportAvailable = Boolean(data.availability?.hasRecords);
    return { vin, cacheHit: true, data };
  }
  throw new ApiError(502, "UPSTREAM_UNAVAILABLE", "VIN data providers are currently unavailable");
}

async function buildProviderPreview(vin, { providerId, result }, nhtsaVehicle, { config, db, now }) {
  const mergedVehicle = sanitizePreviewVehicle(mergeVehicleFields(result.vehicleHint, nhtsaVehicle));

  const availability = {
    hasRecords: Boolean(result.hasRecords),
    counts: {
      titleRecords: result.counts?.titleRecords ?? null,
      odometerReadings: result.counts?.odometerReadings ?? null,
      auctionSales: result.counts?.auctionSales ?? null,
      photos: result.counts?.photos ?? null
    },
    sections: result.hasRecords ? [...PREVIEW_SECTIONS] : [],
    source: "provider"
  };

  const expiresAt = now + config.previewTtlDays * 24 * 60 * 60 * 1000;
  await upsertPreview(db, {
    vin,
    decodedJson: JSON.stringify(mergedVehicle),
    availabilityJson: JSON.stringify(availability),
    hasRecords: availability.hasRecords,
    provider: providerId,
    fetchedAt: now,
    expiresAt
  });

  return {
    vin,
    cacheHit: false,
    data: {
      vin,
      cached: false,
      vehicle: mergedVehicle,
      availability,
      reportAvailable: availability.hasRecords,
      price: priceBlock(config)
    }
  };
}
