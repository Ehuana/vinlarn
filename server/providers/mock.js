/* ═══════════════════════════════════════════
   server/providers/mock.js
   Mock VIN provider backed by raw-ish fixtures.
   Exercises real normalization logic.
   ═══════════════════════════════════════════ */

import priusRaw from "./fixtures/prius.json" with { type: "json" };
import lexusRaw from "./fixtures/lexus.json" with { type: "json" };
import camryRaw from "./fixtures/camry.json" with { type: "json" };
import {
  BRAND_CODES,
  SCHEMA_VERSION,
  ProviderNoRecordsError,
  ProviderUnavailableError
} from "./contract.js";

const FIXTURES = {
  [priusRaw.vin_number]: priusRaw,
  [lexusRaw.vin_number]: lexusRaw,
  [camryRaw.vin_number]: camryRaw
};

/** True for the 3 sample VINs that have demo history fixtures. */
export function isDemoVin(vin) {
  return Object.prototype.hasOwnProperty.call(FIXTURES, String(vin || "").toUpperCase());
}

const BRAND_SEVERITY_RANK = {
  JUNK: 100,
  SALVAGE: 90,
  FLOOD: 85,
  FIRE: 80,
  ODOMETER: 75,
  REBUILT: 50,
  LEMON: 45,
  HAIL: 40,
  OTHER: 30,
  CLEAN: 10
};

function mapBrand(raw) {
  if (raw === null || raw === undefined || raw === "") return null;
  const upper = String(raw).trim().toUpperCase();
  if (BRAND_CODES.includes(upper)) return upper;
  return "OTHER";
}

function mostSevereBrand(brands) {
  if (!brands.length) return null;
  let best = brands[0];
  let bestRank = BRAND_SEVERITY_RANK[best] ?? 0;
  for (const b of brands) {
    const r = BRAND_SEVERITY_RANK[b] ?? 0;
    if (r > bestRank) {
      best = b;
      bestRank = r;
    }
  }
  return best;
}

/**
 * Pure normalization function: raw fixture payload -> contract §5 (minus flags/verdict/summary/meta).
 * @param {any} raw
 * @param {string} vin
 * @param {{ fetchedAt?: number, providerId?: string, providerLabel?: string }} [opts]
 */
export function normalizeMockPayload(
  raw,
  vin,
  { fetchedAt = Date.now(), providerId = "mock", providerLabel = "Demo data" } = {}
) {
  const specs = raw.specs || {};
  const titleSummary = raw.title_summary || {};
  const rawTitleEvents = Array.isArray(raw.title_events) ? raw.title_events : [];
  const rawMileageLog = Array.isArray(raw.mileage_log) ? raw.mileage_log : [];

  const records = rawTitleEvents.map((ev) => ({
    date: ev.event_date,
    state: ev.jurisdiction ?? null,
    event: String(ev.description ?? ""),
    brand: mapBrand(ev.raw_brand),
    brandRaw: ev.raw_brand ?? null,
    odometer: typeof ev.odometer_miles === "number" ? ev.odometer_miles : null
  }));

  const brands = [];
  for (const r of records) {
    if (r.brand && !brands.includes(r.brand)) brands.push(r.brand);
  }

  // Chronological odometer readings
  const odometer = rawMileageLog
    .map((m) => ({
      date: m.recorded_on,
      miles: Number(m.reading_mi),
      source: m.reporter ?? null,
      suspect: false
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const latestMileage = odometer.length ? odometer[odometer.length - 1].miles : null;

  const damageRaw = raw.loss_and_damage;
  const damage =
    damageRaw === null || damageRaw === undefined
      ? null
      : {
          totalLoss: typeof damageRaw.is_total_loss === "boolean" ? damageRaw.is_total_loss : null,
          airbagDeployed:
            typeof damageRaw.airbag_deployed === "boolean" ? damageRaw.airbag_deployed : null,
          events: Array.isArray(damageRaw.incidents)
            ? damageRaw.incidents.map((inc) => ({
                date: inc.incident_date,
                type: inc.category || "other",
                severity: inc.severity ?? null,
                area: inc.impact_area ?? null,
                airbagDeployed:
                  typeof inc.airbag_deployed === "boolean" ? inc.airbag_deployed : null,
                source: inc.reporter ?? null
              }))
            : []
        };

  const aucRaw = raw.auction_history;
  const auction =
    aucRaw === null || aucRaw === undefined
      ? null
      : {
          hasPhotos: (aucRaw.photo_count ?? 0) > 0,
          photoCount: typeof aucRaw.photo_count === "number" ? aucRaw.photo_count : null,
          lastSaleDate: aucRaw.last_sale_date ?? null,
          lastSalePrice: typeof aucRaw.last_sale_usd === "number" ? aucRaw.last_sale_usd : null,
          location: aucRaw.yard_location ?? null,
          condition: aucRaw.run_condition ?? null,
          photos: Array.isArray(aucRaw.photo_urls)
            ? aucRaw.photo_urls.map((u) => ({ url: String(u), r2Key: null }))
            : []
        };

  const feedSources = Array.isArray(raw.feed_sources)
    ? raw.feed_sources.map((s) => ({ id: s.code, label: s.name }))
    : [{ id: providerId, label: providerLabel }];

  const sources = [...feedSources, { id: "nhtsa_vpic", label: "NHTSA vPIC" }];
  const source = sources.map((s) => s.label).join(" · ");

  return {
    schemaVersion: SCHEMA_VERSION,
    vin,
    dataAsOf: new Date(fetchedAt).toISOString(),
    source,
    sources,
    vehicle: {
      year: typeof specs.model_year === "number" ? specs.model_year : null,
      make: specs.make_name ?? null,
      model: specs.model_name ?? null,
      trim: specs.trim_level ?? null,
      body: specs.body_style ?? null,
      engine: specs.engine_desc ?? null,
      drive: specs.drivetrain ?? null,
      fuel: specs.fuel_type ?? null,
      origin: specs.assembly_origin ?? null,
      color: specs.exterior_color ?? null,
      mileage: latestMileage
    },
    title: {
      brand: mostSevereBrand(brands),
      brands,
      state: titleSummary.current_state ?? null,
      issuedOn: titleSummary.latest_issue_date ?? null,
      owners: typeof titleSummary.owner_count === "number" ? titleSummary.owner_count : null,
      lastOdometer: latestMileage,
      lien: {
        status: titleSummary.lien_state ?? null
      },
      records
    },
    odometer,
    damage,
    auction
  };
}

/**
 * Creates a mock provider instance. Only id === "mock" honors config.mockFail so
 * "mock2" can serve as a healthy fallback in failover tests.
 */
export function createMockProvider(id = "mock", label = "Demo data") {
  return {
    id,
    label,
    costs: { availabilityMicros: 0, reportMicros: 0 },

    async checkAvailability(vin, config) {
      if (id === "mock" && (config?.mockFail === "availability" || config?.mockFail === "all")) {
        throw new ProviderUnavailableError("Simulated availability failure (MOCK_FAIL)");
      }

      const raw = FIXTURES[vin];
      if (!raw) {
        return {
          hasRecords: false,
          counts: {
            titleRecords: 0,
            odometerReadings: 0,
            auctionSales: 0,
            photos: 0
          },
          vehicleHint: null
        };
      }

      const mileageLog = Array.isArray(raw.mileage_log) ? raw.mileage_log : [];
      const latestMileage = mileageLog.length
        ? Number(mileageLog[mileageLog.length - 1].reading_mi)
        : null;

      return {
        hasRecords: true,
        counts: {
          titleRecords: Array.isArray(raw.title_events) ? raw.title_events.length : null,
          odometerReadings: mileageLog.length,
          auctionSales: raw.auction_history?.sale_count ?? 0,
          photos: raw.auction_history?.photo_count ?? 0
        },
        vehicleHint: {
          year: raw.specs?.model_year ?? null,
          make: raw.specs?.make_name ?? null,
          model: raw.specs?.model_name ?? null,
          trim: raw.specs?.trim_level ?? null,
          body: raw.specs?.body_style ?? null,
          engine: raw.specs?.engine_desc ?? null,
          drive: raw.specs?.drivetrain ?? null,
          fuel: raw.specs?.fuel_type ?? null,
          origin: raw.specs?.assembly_origin ?? null,
          mileage: latestMileage
        }
      };
    },

    async fetchReport(vin, config) {
      if (id === "mock" && (config?.mockFail === "report" || config?.mockFail === "all")) {
        throw new ProviderUnavailableError("Simulated report failure (MOCK_FAIL)");
      }
      const raw = FIXTURES[vin];
      if (!raw) {
        throw new ProviderNoRecordsError(`No mock records for ${vin}`);
      }
      return {
        raw,
        providerRef: raw.broker_report_id || null
      };
    },

    normalize(raw, vin, opts = {}) {
      return normalizeMockPayload(raw, vin, { ...opts, providerId: id, providerLabel: label });
    }
  };
}

export default createMockProvider("mock", "Demo data");
