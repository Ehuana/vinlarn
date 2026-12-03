/* ═══════════════════════════════════════════
   server/providers/contract.js
   Normalized report contract (v1.0) & provider errors
   ═══════════════════════════════════════════ */

export const SCHEMA_VERSION = "1.0";

export const BRAND_CODES = [
  "CLEAN",
  "SALVAGE",
  "FLOOD",
  "JUNK",
  "REBUILT",
  "LEMON",
  "HAIL",
  "ODOMETER",
  "FIRE",
  "OTHER"
];

export const FLAG_KEYS = [
  "title",
  "salvage",
  "flood",
  "odometer",
  "airbag",
  "accident",
  "owners",
  "lien"
];

export const PREVIEW_SECTIONS = [
  "title",
  "salvage",
  "flood",
  "odometer",
  "owners",
  "lien",
  "airbag",
  "accident"
];

export const SEVERITIES = ["pass", "warn", "fail", "unknown"];
export const DAMAGE_TYPES = ["flood", "collision", "fire", "hail", "theft", "other"];
export const DAMAGE_SEVERITIES = ["minor", "moderate", "severe"];
export const LIEN_STATUSES = ["none", "active", "released"];

export class ProviderError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "ProviderError";
    this.code = code;
  }
}

export class ProviderUnavailableError extends ProviderError {
  constructor(message = "Provider unavailable") {
    super("PROVIDER_UNAVAILABLE", message);
    this.name = "ProviderUnavailableError";
  }
}

export class ProviderNoRecordsError extends ProviderError {
  constructor(message = "No records found") {
    super("PROVIDER_NO_RECORDS", message);
    this.name = "ProviderNoRecordsError";
  }
}

export class ProviderAuthError extends ProviderError {
  constructor(message = "Provider authentication failed") {
    super("PROVIDER_AUTH", message);
    this.name = "ProviderAuthError";
  }
}

export class ProviderBadResponseError extends ProviderError {
  constructor(message = "Provider returned an invalid response") {
    super("PROVIDER_BAD_RESPONSE", message);
    this.name = "ProviderBadResponseError";
  }
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

function fail(path, msg) {
  throw new Error(`Contract violation at ${path}: ${msg}`);
}

function assertNullableString(v, path) {
  if (v !== null && typeof v !== "string") fail(path, "expected string or null");
}

function assertNullableNumber(v, path) {
  if (v !== null && (typeof v !== "number" || !Number.isFinite(v))) {
    fail(path, "expected finite number or null");
  }
}

function assertNullableBool(v, path) {
  if (v !== null && typeof v !== "boolean") fail(path, "expected boolean or null");
}

function assertDateString(v, path) {
  if (typeof v !== "string" || !DATE_RE.test(v)) fail(path, "expected YYYY-MM-DD");
}

/**
 * Validates a normalized report against PLAN §5 (v1.0).
 * Throws Error on any violation.
 * @param {any} obj
 * @param {{ requireFlags?: boolean, requireSummary?: boolean, requireMeta?: boolean }} [opts]
 */
export function assertNormalized(
  obj,
  { requireFlags = true, requireSummary = false, requireMeta = false } = {}
) {
  if (!obj || typeof obj !== "object") fail("root", "expected object");
  if (obj.schemaVersion !== SCHEMA_VERSION) fail("schemaVersion", `expected "${SCHEMA_VERSION}"`);
  if (typeof obj.vin !== "string" || obj.vin.length !== 17) fail("vin", "expected 17-char string");
  if (typeof obj.dataAsOf !== "string" || !ISO_RE.test(obj.dataAsOf)) {
    fail("dataAsOf", "expected ISO-8601 UTC timestamp");
  }
  if (typeof obj.source !== "string") fail("source", "expected string");
  if (!Array.isArray(obj.sources)) fail("sources", "expected array");
  for (let i = 0; i < obj.sources.length; i++) {
    const s = obj.sources[i];
    if (!s || typeof s.id !== "string" || typeof s.label !== "string") {
      fail(`sources[${i}]`, "expected { id: string, label: string }");
    }
  }

  // vehicle
  const veh = obj.vehicle;
  if (!veh || typeof veh !== "object") fail("vehicle", "expected object");
  assertNullableNumber(veh.year, "vehicle.year");
  assertNullableString(veh.make, "vehicle.make");
  assertNullableString(veh.model, "vehicle.model");
  assertNullableString(veh.trim, "vehicle.trim");
  assertNullableString(veh.body, "vehicle.body");
  assertNullableString(veh.engine, "vehicle.engine");
  assertNullableString(veh.drive, "vehicle.drive");
  assertNullableString(veh.fuel, "vehicle.fuel");
  assertNullableString(veh.origin, "vehicle.origin");
  assertNullableString(veh.color, "vehicle.color");
  assertNullableNumber(veh.mileage, "vehicle.mileage");

  // title
  const t = obj.title;
  if (!t || typeof t !== "object") fail("title", "expected object");
  if (t.brand !== null && !BRAND_CODES.includes(t.brand)) {
    fail("title.brand", `invalid brand "${t.brand}"`);
  }
  if (!Array.isArray(t.brands)) fail("title.brands", "expected array");
  for (let i = 0; i < t.brands.length; i++) {
    if (!BRAND_CODES.includes(t.brands[i])) fail(`title.brands[${i}]`, `invalid brand "${t.brands[i]}"`);
  }
  assertNullableString(t.state, "title.state");
  if (t.issuedOn !== null) assertDateString(t.issuedOn, "title.issuedOn");
  assertNullableNumber(t.owners, "title.owners");
  assertNullableNumber(t.lastOdometer, "title.lastOdometer");
  if (!t.lien || typeof t.lien !== "object") fail("title.lien", "expected object");
  if (t.lien.status !== null && !LIEN_STATUSES.includes(t.lien.status)) {
    fail("title.lien.status", `invalid lien status "${t.lien.status}"`);
  }
  if (!Array.isArray(t.records)) fail("title.records", "expected array");
  for (let i = 0; i < t.records.length; i++) {
    const r = t.records[i];
    if (!r || typeof r !== "object") fail(`title.records[${i}]`, "expected object");
    assertDateString(r.date, `title.records[${i}].date`);
    assertNullableString(r.state, `title.records[${i}].state`);
    if (typeof r.event !== "string") fail(`title.records[${i}].event`, "expected string");
    if (r.brand !== null && !BRAND_CODES.includes(r.brand)) {
      fail(`title.records[${i}].brand`, `invalid brand "${r.brand}"`);
    }
    assertNullableString(r.brandRaw, `title.records[${i}].brandRaw`);
    assertNullableNumber(r.odometer, `title.records[${i}].odometer`);
  }

  // odometer
  if (!Array.isArray(obj.odometer)) fail("odometer", "expected array");
  for (let i = 0; i < obj.odometer.length; i++) {
    const o = obj.odometer[i];
    if (!o || typeof o !== "object") fail(`odometer[${i}]`, "expected object");
    assertDateString(o.date, `odometer[${i}].date`);
    if (typeof o.miles !== "number" || !Number.isFinite(o.miles) || o.miles < 0) {
      fail(`odometer[${i}].miles`, "expected non-negative number");
    }
    assertNullableString(o.source, `odometer[${i}].source`);
    if (typeof o.suspect !== "boolean") fail(`odometer[${i}].suspect`, "expected boolean");
  }

  // damage
  if (obj.damage !== null) {
    const d = obj.damage;
    if (typeof d !== "object") fail("damage", "expected object or null");
    assertNullableBool(d.totalLoss, "damage.totalLoss");
    assertNullableBool(d.airbagDeployed, "damage.airbagDeployed");
    if (!Array.isArray(d.events)) fail("damage.events", "expected array");
    for (let i = 0; i < d.events.length; i++) {
      const ev = d.events[i];
      if (!ev || typeof ev !== "object") fail(`damage.events[${i}]`, "expected object");
      assertDateString(ev.date, `damage.events[${i}].date`);
      if (!DAMAGE_TYPES.includes(ev.type)) fail(`damage.events[${i}].type`, `invalid type "${ev.type}"`);
      if (ev.severity !== null && !DAMAGE_SEVERITIES.includes(ev.severity)) {
        fail(`damage.events[${i}].severity`, `invalid severity "${ev.severity}"`);
      }
      assertNullableString(ev.area, `damage.events[${i}].area`);
      assertNullableBool(ev.airbagDeployed, `damage.events[${i}].airbagDeployed`);
      assertNullableString(ev.source, `damage.events[${i}].source`);
    }
  }

  // auction
  if (obj.auction !== null) {
    const a = obj.auction;
    if (typeof a !== "object") fail("auction", "expected object or null");
    if (typeof a.hasPhotos !== "boolean") fail("auction.hasPhotos", "expected boolean");
    assertNullableNumber(a.photoCount, "auction.photoCount");
    if (a.lastSaleDate !== null) assertDateString(a.lastSaleDate, "auction.lastSaleDate");
    assertNullableNumber(a.lastSalePrice, "auction.lastSalePrice");
    assertNullableString(a.location, "auction.location");
    assertNullableString(a.condition, "auction.condition");
    if (!Array.isArray(a.photos)) fail("auction.photos", "expected array");
    for (let i = 0; i < a.photos.length; i++) {
      const p = a.photos[i];
      if (!p || typeof p.url !== "string") fail(`auction.photos[${i}].url`, "expected string");
      assertNullableString(p.r2Key, `auction.photos[${i}].r2Key`);
    }
  }

  // flags + verdict
  if (requireFlags) {
    if (!SEVERITIES.includes(obj.verdict)) fail("verdict", `invalid verdict "${obj.verdict}"`);
    if (!Array.isArray(obj.flags) || obj.flags.length !== FLAG_KEYS.length) {
      fail("flags", `expected exactly ${FLAG_KEYS.length} flags`);
    }
    for (let i = 0; i < FLAG_KEYS.length; i++) {
      const f = obj.flags[i];
      if (!f || typeof f !== "object") fail(`flags[${i}]`, "expected object");
      if (f.key !== FLAG_KEYS[i]) {
        fail(`flags[${i}].key`, `expected "${FLAG_KEYS[i]}", got "${f.key}"`);
      }
      if (!SEVERITIES.includes(f.severity)) {
        fail(`flags[${i}].severity`, `invalid severity "${f.severity}"`);
      }
      if (typeof f.usValue !== "string") fail(`flags[${i}].usValue`, "expected string");
      if (!f.note || typeof f.note.km !== "string" || typeof f.note.en !== "string") {
        fail(`flags[${i}].note`, "expected { km: string, en: string }");
      }
    }
  }

  if (requireSummary) {
    if (!obj.summary || typeof obj.summary !== "object") fail("summary", "expected object");
    if (typeof obj.summary.km !== "string" || !obj.summary.km) fail("summary.km", "expected non-empty string");
    if (typeof obj.summary.en !== "string" || !obj.summary.en) fail("summary.en", "expected non-empty string");
    if (!["llm", "template"].includes(obj.summary.source)) {
      fail("summary.source", "expected 'llm' or 'template'");
    }
    assertNullableString(obj.summary.model, "summary.model");
  }

  if (requireMeta) {
    if (!obj.meta || typeof obj.meta !== "object") fail("meta", "expected object");
    if (typeof obj.meta.reportId !== "string") fail("meta.reportId", "expected string");
    if (typeof obj.meta.orderRef !== "string") fail("meta.orderRef", "expected string");
    if (typeof obj.meta.generatedAt !== "string" || !ISO_RE.test(obj.meta.generatedAt)) {
      fail("meta.generatedAt", "expected ISO-8601 UTC timestamp");
    }
  }

  return true;
}
