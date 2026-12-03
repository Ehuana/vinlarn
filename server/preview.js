/* ═══════════════════════════════════════════
   server/preview.js — Free VIN preview logic (§3.4)
   Shared by GET /api/preview and POST /api/checkout.
   Never leaks severities, brands, or paid results.
   ═══════════════════════════════════════════ */

import { validateVin } from "./vin.js";
import { ApiError } from "./http.js";
import { decodeVinNhtsa, mergeVehicleFields } from "./nhtsa.js";
import { checkAvailabilityWithFailover } from "./providers/index.js";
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
    price: priceBlock(config)
  };
}

/**
 * @param {string} rawVin
 * @param {{ config: object, db: any, log: (entry: object) => void, now?: number }} ctx
 */
export async function getOrBuildPreview(rawVin, { config, db, log = () => {}, now = Date.now() }) {
  const checked = validateVin(rawVin);
  if (!checked.ok) {
    throw new ApiError(400, "INVALID_VIN", `Invalid VIN (${checked.reason})`, checked.reason);
  }
  const vin = checked.vin;

  // 1. If a full report already exists in vin_reports, build preview from it ($0)
  const storedReport = await getStoredReport(db, vin);
  if (storedReport) {
    return {
      vin,
      cacheHit: true,
      data: buildPreviewFromStoredReport(vin, storedReport, config)
    };
  }

  // 2. Check fresh preview cache
  const cachedRow = await getFreshPreview(db, vin, now);
  if (cachedRow) {
    const decoded = cachedRow.decoded_json ? JSON.parse(cachedRow.decoded_json) : null;
    const availability = JSON.parse(cachedRow.availability_json);
    return {
      vin,
      cacheHit: true,
      data: {
        vin,
        cached: true,
        vehicle: sanitizePreviewVehicle(decoded),
        availability,
        price: priceBlock(config)
      }
    };
  }

  // 3. Cache miss: run NHTSA decode + provider availability in parallel
  const [nhtsaRes, availRes] = await Promise.allSettled([
    decodeVinNhtsa(vin, config, log),
    checkAvailabilityWithFailover(vin, config, db, log, { now })
  ]);

  const nhtsaVehicle = nhtsaRes.status === "fulfilled" ? nhtsaRes.value : null;

  if (availRes.status === "rejected") {
    // Fall back to stale preview cache if one exists
    const stale = await getAnyPreview(db, vin);
    if (stale) {
      const decoded = stale.decoded_json ? JSON.parse(stale.decoded_json) : null;
      const availability = JSON.parse(stale.availability_json);
      return {
        vin,
        cacheHit: true,
        data: {
          vin,
          cached: true,
          vehicle: sanitizePreviewVehicle(decoded),
          availability,
          price: priceBlock(config)
        }
      };
    }
    throw new ApiError(502, "UPSTREAM_UNAVAILABLE", "VIN data providers are currently unavailable");
  }

  const { providerId, result } = availRes.value;
  const mergedVehicle = sanitizePreviewVehicle(
    mergeVehicleFields(result.vehicleHint, nhtsaVehicle)
  );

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
      price: priceBlock(config)
    }
  };
}
