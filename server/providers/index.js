/* ═══════════════════════════════════════════
   server/providers/index.js
   Provider registry, circuit breaker, & failover orchestration
   ═══════════════════════════════════════════ */

import mockProvider, { createMockProvider, isDemoVin } from "./mock.js";

export { isDemoVin };
import {
  ProviderAuthError,
  ProviderBadResponseError,
  ProviderNoRecordsError,
  ProviderUnavailableError
} from "./contract.js";
import { countRecentProviderFailures } from "../db.js";

const CIRCUIT_BREAKER_THRESHOLD = 5;
const CIRCUIT_BREAKER_WINDOW_MS = 5 * 60 * 1000;

const defaultRegistry = {
  mock: mockProvider,
  mock2: createMockProvider("mock2", "Demo data (fallback)")
};

export function getProvider(id, registry = defaultRegistry) {
  return registry[id] || null;
}

function getOrderedProviders(config, registry = defaultRegistry, { includeDevMock = true } = {}) {
  const ids = [config.vinProviderPrimary, config.vinProviderFallback]
    .map((s) => String(s || "").trim())
    .filter(Boolean);
  // Outside production, the mock provider is always the last resort, so local
  // dev works with no broker configured or keys missing. Production never
  // gets this: env.js refuses to start with a mock provider there. Real
  // (non-demo) VINs opt out, so a failing broker is never answered by demo data.
  if (includeDevMock && config.appEnv !== "production" && !ids.some((id) => id.startsWith("mock")) && registry.mock) {
    ids.push("mock");
  }
  const unique = [...new Set(ids)];
  return unique.map((id) => ({ id, adapter: getProvider(id, registry) }));
}

/**
 * True when paid reports for real (non-demo) VINs can be fulfilled: a real,
 * registered broker adapter is configured and its API key is set.
 */
export function liveReportsAvailable(config, registry = defaultRegistry) {
  if (!config.vinPrimaryApiKey) return false;
  return [config.vinProviderPrimary, config.vinProviderFallback]
    .map((s) => String(s || "").trim())
    .some((id) => id && !id.startsWith("mock") && Boolean(registry[id]));
}

async function isCircuitOpen(db, providerId, now) {
  if (!db) return false;
  const failures = await countRecentProviderFailures(
    db,
    providerId,
    now - CIRCUIT_BREAKER_WINDOW_MS
  );
  return failures >= CIRCUIT_BREAKER_THRESHOLD;
}

/**
 * Checks VIN record availability across primary -> fallback providers.
 * @param {string} vin
 * @param {object} config
 * @param {any} db
 * @param {(entry: object) => void} log
 * @param {{ registry?: Record<string, any>, now?: number }} [opts]
 */
export async function checkAvailabilityWithFailover(
  vin,
  config,
  db,
  log = () => {},
  { registry = defaultRegistry, now = Date.now(), includeDevMock = isDemoVin(vin) } = {}
) {
  const chain = getOrderedProviders(config, registry, { includeDevMock });
  if (!chain.length) {
    throw new ProviderUnavailableError("No VIN provider configured");
  }

  let lastErr = null;
  for (let i = 0; i < chain.length; i++) {
    const { id, adapter } = chain[i];
    const hasNext = i < chain.length - 1;
    const route = `broker:${id}:availability`;

    if (!adapter) {
      lastErr = new ProviderAuthError(`Unknown provider "${id}"`);
      log({
        kind: "upstream",
        route,
        vin,
        ok: false,
        durationMs: 0,
        costUsdMicros: 0,
        errorCode: "PROVIDER_UNKNOWN"
      });
      continue;
    }

    // Circuit breaker: skip primary if >=5 failures in last 5 min and a fallback exists
    if (i === 0 && hasNext && (await isCircuitOpen(db, id, now))) {
      log({
        kind: "upstream",
        route,
        vin,
        ok: false,
        durationMs: 0,
        costUsdMicros: 0,
        errorCode: "CIRCUIT_OPEN"
      });
      continue;
    }

    const startedAt = Date.now();
    try {
      const result = await adapter.checkAvailability(vin, config, log);
      log({
        kind: "upstream",
        route,
        vin,
        status: 200,
        ok: true,
        durationMs: Date.now() - startedAt,
        costUsdMicros: adapter.costs?.availabilityMicros ?? 0
      });

      if (!result.hasRecords && config.fallbackOnEmpty && hasNext) {
        continue;
      }

      return { providerId: id, adapter, result };
    } catch (err) {
      lastErr = err;
      const errorCode = err?.code || "PROVIDER_ERROR";
      log({
        kind: "upstream",
        route,
        vin,
        ok: false,
        durationMs: Date.now() - startedAt,
        costUsdMicros: 0,
        errorCode
      });

      if (err instanceof ProviderNoRecordsError) {
        if (config.fallbackOnEmpty && hasNext) continue;
        return {
          providerId: id,
          adapter,
          result: {
            hasRecords: false,
            counts: { titleRecords: 0, odometerReadings: 0, auctionSales: 0, photos: 0 },
            vehicleHint: null
          }
        };
      }

      if (
        err instanceof ProviderUnavailableError ||
        err instanceof ProviderAuthError ||
        err instanceof ProviderBadResponseError
      ) {
        continue;
      }

      // Unexpected error -> still allow failover
      continue;
    }
  }

  throw lastErr || new ProviderUnavailableError("All VIN providers failed");
}

/**
 * Fetches a full report across primary -> fallback providers.
 * @param {string} vin
 * @param {object} config
 * @param {any} db
 * @param {(entry: object) => void} log
 * @param {{ registry?: Record<string, any>, now?: number }} [opts]
 */
export async function fetchFullReportWithFailover(
  vin,
  config,
  db,
  log = () => {},
  { registry = defaultRegistry, now = Date.now(), includeDevMock = isDemoVin(vin) } = {}
) {
  const chain = getOrderedProviders(config, registry, { includeDevMock });
  if (!chain.length) {
    throw new ProviderUnavailableError("No VIN provider configured");
  }

  let lastErr = null;
  for (let i = 0; i < chain.length; i++) {
    const { id, adapter } = chain[i];
    const hasNext = i < chain.length - 1;
    const route = `broker:${id}:report`;

    if (!adapter) {
      lastErr = new ProviderAuthError(`Unknown provider "${id}"`);
      log({
        kind: "upstream",
        route,
        vin,
        ok: false,
        durationMs: 0,
        costUsdMicros: 0,
        errorCode: "PROVIDER_UNKNOWN"
      });
      continue;
    }

    if (i === 0 && hasNext && (await isCircuitOpen(db, id, now))) {
      log({
        kind: "upstream",
        route,
        vin,
        ok: false,
        durationMs: 0,
        costUsdMicros: 0,
        errorCode: "CIRCUIT_OPEN"
      });
      continue;
    }

    const startedAt = Date.now();
    try {
      const { raw, providerRef } = await adapter.fetchReport(vin, config, log);
      log({
        kind: "upstream",
        route,
        vin,
        status: 200,
        ok: true,
        durationMs: Date.now() - startedAt,
        costUsdMicros: adapter.costs?.reportMicros ?? 0
      });
      return { providerId: id, adapter, raw, providerRef: providerRef ?? null };
    } catch (err) {
      lastErr = err;
      log({
        kind: "upstream",
        route,
        vin,
        ok: false,
        durationMs: Date.now() - startedAt,
        costUsdMicros: 0,
        errorCode: err?.code || "PROVIDER_ERROR"
      });

      if (err instanceof ProviderNoRecordsError) {
        if (config.fallbackOnEmpty && hasNext) continue;
        throw err;
      }

      if (
        err instanceof ProviderUnavailableError ||
        err instanceof ProviderAuthError ||
        err instanceof ProviderBadResponseError
      ) {
        continue;
      }
      continue;
    }
  }

  throw lastErr || new ProviderUnavailableError("All VIN providers failed");
}
