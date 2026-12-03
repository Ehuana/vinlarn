/* ═══════════════════════════════════════════
   server/nhtsa.js — US NHTSA vPIC VIN decoder
   Soft-fails on network/timeout/bad JSON -> null.
   ═══════════════════════════════════════════ */

function clean(v) {
  const s = String(v ?? "").trim();
  if (!s || s.toLowerCase() === "not applicable") return null;
  return s;
}

/**
 * Decodes a VIN and says why it failed.
 * status: "ok"          make and model year decoded: a real vehicle pattern
 *         "notfound"    NHTSA answered but has no make or model year: not a real VIN
 *         "unavailable" NHTSA could not be reached or answered badly: unknown
 * @returns {Promise<{ status: "ok" | "notfound" | "unavailable", vehicle: object | null }>}
 */
export async function decodeVinNhtsaChecked(
  vin,
  config = {},
  log = () => {},
  { timeoutMs = 8000, fetchImpl = fetch } = {}
) {
  const startedAt = Date.now();
  const base = String(config.nhtsaBaseUrl || "https://vpic.nhtsa.dot.gov").replace(/\/$/, "");
  const url = `${base}/api/vehicles/decodevinvalues/${encodeURIComponent(vin)}?format=json`;

  let status = null;
  try {
    const res = await fetchImpl(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs)
    });
    status = res.status;
    if (!res.ok) {
      log({
        kind: "upstream",
        route: "nhtsa:decode",
        vin,
        status,
        ok: false,
        durationMs: Date.now() - startedAt,
        costUsdMicros: 0,
        errorCode: `HTTP_${status}`
      });
      return { status: "unavailable", vehicle: null };
    }

    const text = await res.text();
    if (text.length > 256 * 1024) {
      log({
        kind: "upstream",
        route: "nhtsa:decode",
        vin,
        status,
        ok: false,
        durationMs: Date.now() - startedAt,
        costUsdMicros: 0,
        errorCode: "PAYLOAD_TOO_LARGE"
      });
      return { status: "unavailable", vehicle: null };
    }

    const json = JSON.parse(text);
    const row = json?.Results?.[0];
    if (!row) {
      log({
        kind: "upstream",
        route: "nhtsa:decode",
        vin,
        status,
        ok: false,
        durationMs: Date.now() - startedAt,
        costUsdMicros: 0,
        errorCode: "EMPTY_RESULT"
      });
      return { status: "unavailable", vehicle: null };
    }

    const make = clean(row.Make);
    const model = clean(row.Model);
    const yearNum = Number.parseInt(String(row.ModelYear || ""), 10);
    const year = Number.isFinite(yearNum) && yearNum > 1900 ? yearNum : null;

    if (!make && !model && !year) {
      log({
        kind: "upstream",
        route: "nhtsa:decode",
        vin,
        status,
        ok: true,
        durationMs: Date.now() - startedAt,
        costUsdMicros: 0
      });
      return { status: "notfound", vehicle: null };
    }

    const dispNum = Number(row.DisplacementL);
    const disp = Number.isFinite(dispNum) && dispNum > 0 ? `${dispNum.toFixed(1)}L` : null;
    const cyl = clean(row.EngineCylinders);
    const engine = [disp, cyl ? `${cyl} cyl` : null].filter(Boolean).join(" ") || null;

    const decoded = {
      year,
      make,
      model,
      trim: clean(row.Trim),
      body: clean(row.BodyClass),
      engine,
      drive: clean(row.DriveType),
      fuel: clean(row.FuelTypePrimary),
      origin: clean(row.PlantCountry),
      color: null,
      mileage: null
    };

    log({
      kind: "upstream",
      route: "nhtsa:decode",
      vin,
      status,
      ok: true,
      durationMs: Date.now() - startedAt,
      costUsdMicros: 0
    });

    // A real vehicle needs at least a make and a model year.
    return { status: make && year ? "ok" : "notfound", vehicle: decoded };
  } catch (err) {
    log({
      kind: "upstream",
      route: "nhtsa:decode",
      vin,
      status,
      ok: false,
      durationMs: Date.now() - startedAt,
      costUsdMicros: 0,
      errorCode: err?.name === "TimeoutError" ? "TIMEOUT" : "NETWORK_ERROR"
    });
    return { status: "unavailable", vehicle: null };
  }
}

/**
 * Soft decode: the vehicle fields, or null on any failure.
 * @param {string} vin
 * @param {{ nhtsaBaseUrl?: string }} config
 * @param {(entry: object) => void} [log]
 * @param {{ timeoutMs?: number, fetchImpl?: typeof fetch }} [opts]
 */
export async function decodeVinNhtsa(vin, config = {}, log = () => {}, opts = {}) {
  const res = await decodeVinNhtsaChecked(vin, config, log, opts);
  return res.vehicle;
}

/**
 * Merges NHTSA decoded vehicle fields into a provider vehicle object
 * only where provider fields are null/empty.
 */
export function mergeVehicleFields(primary, nhtsa) {
  const keys = [
    "year",
    "make",
    "model",
    "trim",
    "body",
    "engine",
    "drive",
    "fuel",
    "origin",
    "color",
    "mileage"
  ];
  const out = {};
  for (const k of keys) {
    const p = primary?.[k];
    const n = nhtsa?.[k];
    out[k] = p !== undefined && p !== null && p !== "" ? p : n !== undefined && n !== "" ? n : null;
  }
  return out;
}
