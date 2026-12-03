/* ═══════════════════════════════════════════
   js/vin-utils.js — VIN validation & lookup
   ISO 3779: 17 chars, no I/O/Q, check digit
   at position 9 (mod-11 with transliteration).
   ═══════════════════════════════════════════ */

const TRANSLIT = {
  A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8,
  J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9,
  S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9
};

const WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

const VIN_LEN = 17;

/** Normalise raw input: strip spaces/dashes, uppercase, drop I/O/Q lookalikes. */
export function normalizeVin(raw) {
  return String(raw ?? "")
    .toUpperCase()
    .replace(/[\s\-.]/g, "")
    .replace(/[^0-9A-Z]/g, "");
}

/** Mod-11 check digit for position 9. Returns "0"–"9" or "X". */
export function computeCheckDigit(vin) {
  const v = vin.toUpperCase();
  if (v.length !== VIN_LEN) return null;

  let sum = 0;
  for (let i = 0; i < VIN_LEN; i++) {
    const ch = v[i];
    let value;
    if (ch >= "0" && ch <= "9") value = Number(ch);
    else value = TRANSLIT[ch];
    if (value === undefined) return null;
    sum += value * WEIGHTS[i];
  }

  const rem = sum % 11;
  return rem === 10 ? "X" : String(rem);
}

/**
 * Full structural validation.
 * @returns {{ ok: boolean, vin: string, reason?: string }}
 *   reason: "length" | "chars" | "checkdigit"
 */
export function validateVin(raw) {
  const vin = normalizeVin(raw);

  if (vin.length !== VIN_LEN) {
    return { ok: false, vin, reason: "length" };
  }

  if (/[IOQ]/.test(vin)) {
    return { ok: false, vin, reason: "chars" };
  }

  if (!/^[0-9A-HJ-NPR-Z]{17}$/.test(vin)) {
    return { ok: false, vin, reason: "chars" };
  }

  const expected = computeCheckDigit(vin);
  if (expected && vin[8] !== expected) {
    return { ok: false, vin, reason: "checkdigit" };
  }

  return { ok: true, vin };
}

/** ISO 3779 World Manufacturer Identifier decoding for the first 3 chars. */
const WMI = {
  "JTD": { make: "Toyota",      country: "Japan",         origin: "Japan (imported to US)" },
  "JTM": { make: "Toyota",      country: "Japan",         origin: "Japan (imported to US)" },
  "1HG": { make: "Honda",       country: "United States", origin: "US-built" },
  "2T2": { make: "Lexus",       country: "Canada",        origin: "Canada-built" },
  "4T1": { make: "Toyota",      country: "United States", origin: "US-built" },
  "5TD": { make: "Toyota",      country: "United States", origin: "US-built" },
  "1G1": { make: "Chevrolet",   country: "United States", origin: "US-built" },
  "1FT": { make: "Ford",        country: "United States", origin: "US-built" },
  "5FN": { make: "Honda",       country: "United States", origin: "US-built" }
};

export function decodeWmi(vin) {
  return WMI[String(vin).slice(0, 3).toUpperCase()] ?? null;
}

/** Decode model year from position 10. */
const YEAR_CODES = {
  A: 1980, B: 1981, C: 1982, D: 1983, E: 1984, F: 1985, G: 1986, H: 1987,
  J: 1988, K: 1989, L: 1990, M: 1991, N: 1992, P: 1993, R: 1994, S: 1995,
  T: 1996, V: 1997, W: 1998, X: 1999, Y: 2000,
  1: 2001, 2: 2002, 3: 2003, 4: 2004, 5: 2005, 6: 2006, 7: 2007, 8: 2008, 9: 2009,
  "0": 2010
};

export function decodeYear(vin) {
  const code = String(vin)[9]?.toUpperCase();
  const base = YEAR_CODES[code];
  if (!base) return null;

  // Year codes repeat on a 30-year cycle; take the most recent plausible one.
  const latest = new Date().getFullYear() + 1;
  let year = base;
  while (year + 30 <= latest) year += 30;
  return year;
}

/**
 * Live decode via US NHTSA vPIC.
 * Free, no key. Fails soft: callers fall back to mock data.
 */
export async function fetchVpic(vin, { timeoutMs = 8000 } = {}) {
  const url =
    "https://vpic.nhtsa.dot.gov/api/vehicles/decodevinvalues/" +
    encodeURIComponent(vin) +
    "?format=json";

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: "application/json" } });
    if (!res.ok) return null;

    const json = await res.json();
    const row = json?.Results?.[0];
    if (!row) return null;

    const make = (row.Make || "").trim();
    const model = (row.Model || "").trim();
    if (!make && !model) return null;

    return {
      vin,
      make,
      model,
      year: Number(row.ModelYear) || null,
      bodyClass: row.BodyClass || "",
      engine: [row.DisplacementL ? `${Number(row.DisplacementL).toFixed(1)}L` : "", row.EngineCylinders ? `${row.EngineCylinders} cyl` : ""]
        .filter(Boolean)
        .join(" "),
      fuel: row.FuelTypePrimary || "",
      driveType: row.DriveType || "",
      plantCountry: row.PlantCountry || "",
      source: "NHTSA vPIC"
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
