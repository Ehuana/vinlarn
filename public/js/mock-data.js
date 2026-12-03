/* ═══════════════════════════════════════════
   js/mock-data.js — sample vehicle histories
   Shaped to mirror real wholesale VIN API
   payloads (NMVTIS-style title records,
   auction blocks, odometer readings) so the
   backend swap is a drop-in later.
   ═══════════════════════════════════════════ */

/**
 * Title brand codes as they appear in US NMVTIS feeds.
 * "brand" is the raw US code, "severity" drives our UI.
 */
export const TITLE_BRANDS = {
  CLEAN: { severity: "pass", us: "CLEAN" },
  SALVAGE: { severity: "fail", us: "SALVAGE" },
  FLOOD: { severity: "fail", us: "FLOOD" },
  JUNK: { severity: "fail", us: "JUNK" },
  REBUILT: { severity: "warn", us: "REBUILT" },
  LEMON: { severity: "warn", us: "LEMON" },
  HAIL: { severity: "warn", us: "HAIL" },
  ODOMETER: { severity: "fail", us: "ODOMETER" }
};

/* ── 1 · Clean 2020 Toyota Prius ─────────── */

const prius = {
  vin: "JTDKN3DU4L1234567",
  source: "NMVTIS · NHTSA vPIC",
  vehicle: {
    year: 2020,
    make: "Toyota",
    model: "Prius",
    trim: "LE",
    body: "Hatchback, 5-door",
    engine: "1.8L I4 hybrid",
    drive: "FWD",
    origin: "Japan (imported to US)",
    color: "Silver",
    mileage: 61240
  },
  verdict: "pass",
  title: {
    brand: "CLEAN",
    state: "California",
    issuedOn: "2020-07-14",
    owners: 2,
    lastOdometer: 61240,
    records: [
      { date: "2020-06-02", state: "CA", event: "Original title issued", brand: "CLEAN", odometer: 12 },
      { date: "2023-02-18", state: "CA", event: "Title transfer — owner 2", brand: "CLEAN", odometer: 28410 },
      { date: "2025-09-30", state: "CA", event: "Lien released", brand: "CLEAN", odometer: 60110 }
    ]
  },
  odometer: [
    { date: "2020-06-02", miles: 12, source: "Title" },
    { date: "2021-04-11", miles: 11840, source: "Service" },
    { date: "2022-08-27", miles: 24990, source: "Inspection" },
    { date: "2023-02-18", miles: 28410, source: "Title" },
    { date: "2024-06-05", miles: 47220, source: "Service" },
    { date: "2025-09-30", miles: 60110, source: "Title" },
    { date: "2025-11-20", miles: 61240, source: "Auction" }
  ],
  auction: {
    hasPhotos: true,
    photoCount: 18,
    lastSaleDate: "2025-11-22",
    lastSalePrice: 16400,
    location: "Los Angeles, CA",
    condition: "Run & Drive"
  },
  flags: [
    { key: "title", severity: "pass", usValue: "CLEAN", note: { km: "ចំណងជើងស្អាត គ្មានកំណត់ត្រាបុក ឬលិចទឹក", en: "Clean title, no collision or flood brands" } },
    { key: "salvage", severity: "pass", usValue: "NONE", note: { km: "មិនធ្លាប់កត់ត្រាជា Salvage", en: "Never reported as salvage" } },
    { key: "flood", severity: "pass", usValue: "NONE", note: { km: "គ្មានកំណត់ត្រាលិចទឹក (Flood)", en: "No flood damage reported" } },
    { key: "odometer", severity: "pass", usValue: "CONSISTENT", note: { km: "គីឡូកើនឡើងជាប់លាប់ គ្មានការកែគីឡូ", en: "Mileage increases consistently, no rollback" } },
    { key: "owners", severity: "pass", usValue: "2", note: { km: "ម្ចាស់ ២ នាក់ តាមកំណត់ត្រារដ្ឋ California", en: "2 owners per California records" } },
    { key: "lien", severity: "pass", usValue: "RELEASED", note: { km: "ឥណទានត្រូវបានដោះស្រាយហើយ", en: "Lien released" } }
  ],
  summary: {
    km: "រថយន្តនេះជា ឡានមូល។ ចំណងជើងស្អាត គ្មានកំណត់ត្រាបុកធ្ងន់ ឬលិចទឹក។ គីឡូម៉ែត្រកើនឡើងជាប់លាប់ គ្មានសញ្ញាកែគីឡូ។ មានរូបថតពីការដេញថ្លៃចុងក្រោយផងដែរ។",
    en: "This is a clean car. Title is clear with no major collision or flood brands. Mileage increases consistently with no rollback indicators. Auction photos from the last sale are available."
  }
};

/* ── 2 · Salvage / flood 2016 Lexus RX350 ── */

const lexus = {
  vin: "2T2HK31U4G1234567",
  source: "NMVTIS · Copart · NHTSA vPIC",
  vehicle: {
    year: 2016,
    make: "Lexus",
    model: "RX 350",
    trim: "Base",
    body: "SUV, 4-door",
    engine: "3.5L V6",
    drive: "AWD",
    origin: "Canada-built (imported to US)",
    color: "Pearl White",
    mileage: 118400
  },
  verdict: "fail",
  title: {
    brand: "SALVAGE",
    state: "Louisiana",
    issuedOn: "2021-09-08",
    owners: 1,
    lastOdometer: 118400,
    records: [
      { date: "2016-03-21", state: "TX", event: "Original title issued", brand: "CLEAN", odometer: 34 },
      { date: "2021-08-30", state: "LA", event: "Flood damage reported — insurance total loss", brand: "FLOOD", odometer: 97400 },
      { date: "2021-09-08", state: "LA", event: "Salvage title issued", brand: "SALVAGE", odometer: 97400 },
      { date: "2022-04-14", state: "LA", event: "Rebuilt title applied for", brand: "REBUILT", odometer: 118400 }
    ]
  },
  odometer: [
    { date: "2016-03-21", miles: 34, source: "Title" },
    { date: "2018-07-09", miles: 38220, source: "Service" },
    { date: "2020-01-15", miles: 69110, source: "Inspection" },
    { date: "2021-08-30", miles: 97400, source: "Insurance" },
    { date: "2022-04-14", miles: 118400, source: "Title" }
  ],
  auction: {
    hasPhotos: true,
    photoCount: 32,
    lastSaleDate: "2021-10-02",
    lastSalePrice: 6950,
    location: "New Orleans, LA",
    condition: "Flood / Does Not Run"
  },
  flags: [
    { key: "title", severity: "fail", usValue: "SALVAGE", note: { km: "ចំណងជើងជា Salvage — ធានារ៉ាប់រងចាត់ទុកជាខូចទាំងស្រុង", en: "Salvage title — insurer declared a total loss" } },
    { key: "flood", severity: "fail", usValue: "FLOOD", note: { km: "លិចទឹក (Flood) — បញ្ហាអគ្គិសនី និងច្រែះអាចលាក់កំបាំង", en: "Flood damage — hidden electrical and corrosion problems" } },
    { key: "salvage", severity: "fail", usValue: "SALVAGE", note: { km: "ធ្លាប់កត់ត្រាជា Salvage នៅរដ្ឋ Louisiana", en: "Recorded as salvage in Louisiana" } },
    { key: "odometer", severity: "warn", usValue: "CHECK", note: { km: "គីឡូលោតពី ៩៧,៤០០ ទៅ ១១៨,៤០០ ក្នុងរយៈពេលខ្លី — គួរផ្ទៀងផ្ទាត់", en: "Mileage jumped 97,400 → 118,400 in a short window — verify" } },
    { key: "owners", severity: "warn", usValue: "1", note: { km: "ម្ចាស់ ១ នាក់ ប៉ុន្តែឆ្លងកាត់ការខូចខាតធ្ងន់", en: "1 owner, but the car went through severe damage" } },
    { key: "lien", severity: "pass", usValue: "NONE", note: { km: "គ្មានឥណទានជាប់", en: "No outstanding lien" } }
  ],
  summary: {
    km: "រថយន្តនេះ បុកធ្ងន់ / Salvage ព្រោះលិចទឹក។ ធានារ៉ាប់រងបានចាត់ទុកជាខូចទាំងស្រុងនៅឆ្នាំ ២០២១។ បញ្ហាលិចទឹកអាចបង្កបញ្ហាអគ្គិសនី និងច្រែះដែលមើលមិនឃើញ។ មិនគួរទិញសម្រាប់ការប្រើប្រាស់ប្រចាំថ្ងៃ។",
    en: "This car is a major collision / salvage case caused by flood damage. The insurer declared it a total loss in 2021. Flood damage can hide electrical faults and corrosion. Not recommended for daily use."
  }
};

/* ── 3 · Odometer rollback 2018 Camry ────── */

const camry = {
  vin: "4T1BF3EK0J1234567",
  source: "NMVTIS · NHTSA vPIC",
  vehicle: {
    year: 2018,
    make: "Toyota",
    model: "Camry",
    trim: "SE",
    body: "Sedan, 4-door",
    engine: "2.5L I4",
    drive: "FWD",
    origin: "US-built (Kentucky)",
    color: "Midnight Black",
    mileage: 143900
  },
  verdict: "warn",
  title: {
    brand: "CLEAN",
    state: "Texas",
    issuedOn: "2018-05-19",
    owners: 3,
    lastOdometer: 143900,
    records: [
      { date: "2018-05-19", state: "TX", event: "Original title issued", brand: "CLEAN", odometer: 8 },
      { date: "2021-11-03", state: "TX", event: "Title transfer — owner 2", brand: "CLEAN", odometer: 88600 },
      { date: "2023-06-27", state: "TX", event: "Title transfer — owner 3", brand: "CLEAN", odometer: 104200 },
      { date: "2025-08-11", state: "TX", event: "Odometer discrepancy flagged", brand: "ODOMETER", odometer: 143900 }
    ]
  },
  odometer: [
    { date: "2018-05-19", miles: 8, source: "Title" },
    { date: "2020-02-14", miles: 44100, source: "Service" },
    { date: "2021-11-03", miles: 88600, source: "Title" },
    { date: "2022-09-08", miles: 51200, source: "Inspection", suspect: true },
    { date: "2023-06-27", miles: 104200, source: "Title" },
    { date: "2025-08-11", miles: 143900, source: "Inspection" }
  ],
  auction: {
    hasPhotos: true,
    photoCount: 24,
    lastSaleDate: "2025-08-20",
    lastSalePrice: 11200,
    location: "Houston, TX",
    condition: "Run & Drive"
  },
  flags: [
    { key: "title", severity: "pass", usValue: "CLEAN", note: { km: "ចំណងជើងស្អាត តែមានកំណត់ត្រាគីឡូមិនស៊ីគ្នា", en: "Clean title, but a mileage inconsistency is on record" } },
    { key: "salvage", severity: "pass", usValue: "NONE", note: { km: "មិនធ្លាប់កត់ត្រាជា Salvage", en: "Never reported as salvage" } },
    { key: "flood", severity: "pass", usValue: "NONE", note: { km: "គ្មានកំណត់ត្រាលិចទឹក (Flood)", en: "No flood damage reported" } },
    { key: "odometer", severity: "warn", usValue: "ROLLBACK SUSPECT", note: { km: "កែគីឡូ — ៨៨,៦០០ ធ្លាក់មក ៥១,២០០ នៅឆ្នាំ ២០២២", en: "Possible rollback — 88,600 dropped to 51,200 in 2022" } },
    { key: "owners", severity: "warn", usValue: "3", note: { km: "ម្ចាស់ ៣ នាក់ ក្នុងរយៈពេលខ្លី", en: "3 owners in a short period" } },
    { key: "lien", severity: "pass", usValue: "RELEASED", note: { km: "ឥណទានត្រូវបានដោះស្រាយហើយ", en: "Lien released" } }
  ],
  summary: {
    km: "រថយន្តនេះមានចំណុចត្រូវប្រុងប្រយ័ត្ន — កែគីឡូ។ ចំណងជើងស្អាត តែកំណត់ត្រាបង្ហាញថាគីឡូធ្លាក់ចុះនៅឆ្នាំ ២០២២។ មានម្ចាស់ ៣ នាក់។ គួរពិនិត្យរថយន្តផ្ទាល់ និងសួរអំពីប្រវត្តិគីឡូមុននឹងទិញ។",
    en: "This car has a point to watch — an odometer rollback. The title is clean, but records show mileage dropping in 2022. It has had 3 owners. Inspect the car in person and ask about the mileage history before buying."
  }
};

export const MOCK_VEHICLES = {
  [prius.vin]: prius,
  [lexus.vin]: lexus,
  [camry.vin]: camry
};

/** Ordered list for the example chips on the search screen. */
export const EXAMPLE_VINS = [
  { vin: prius.vin, label: { km: "Toyota Prius 2020 · ឡានមូល", en: "2020 Toyota Prius · clean" } },
  { vin: lexus.vin, label: { km: "Lexus RX 350 2016 · លិចទឹក", en: "2016 Lexus RX 350 · flood" } },
  { vin: camry.vin, label: { km: "Toyota Camry 2018 · កែគីឡូ", en: "2018 Toyota Camry · rollback" } }
];

export function getMockVehicle(vin) {
  return MOCK_VEHICLES[String(vin ?? "").toUpperCase()] ?? null;
}
