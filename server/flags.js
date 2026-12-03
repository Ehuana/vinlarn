/* ═══════════════════════════════════════════
   server/flags.js
   Deterministic red-flag rules engine (§5.4).
   No LLM. Always emits the 8 flags in fixed order.
   ═══════════════════════════════════════════ */

const FAIL_TITLE_BRANDS = ["SALVAGE", "FLOOD", "JUNK", "FIRE", "ODOMETER"];
const WARN_TITLE_BRANDS = ["REBUILT", "LEMON", "HAIL", "OTHER"];

const ROLLBACK_DROP_THRESHOLD = 500;
const HIGH_MILEAGE_RATE_PER_YEAR = 30000;

function fmtNum(n) {
  return Number(n).toLocaleString("en-US");
}

function daysBetween(dateA, dateB) {
  const a = Date.parse(dateA + "T00:00:00Z");
  const b = Date.parse(dateB + "T00:00:00Z");
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return (b - a) / (24 * 60 * 60 * 1000);
}

/**
 * Evaluates a normalized report (mutates `odometer[].suspect` flags)
 * and returns `{ flags, verdict }`.
 * @param {any} report
 */
export function evaluateFlags(report) {
  const title = report.title || {};
  const records = Array.isArray(title.records) ? title.records : [];
  const brands = Array.isArray(title.brands) ? title.brands : [];
  const hasTitleData = records.length > 0;
  const odometer = Array.isArray(report.odometer) ? report.odometer : [];
  const damage = report.damage ?? null;
  const damageEvents = Array.isArray(damage?.events) ? damage.events : [];

  // Reset suspect markers before evaluating
  for (const o of odometer) o.suspect = false;

  // ── 1. title ────────────────────────────
  let titleFlag;
  const failBrand = FAIL_TITLE_BRANDS.find((b) => brands.includes(b));
  const warnBrand = WARN_TITLE_BRANDS.find((b) => brands.includes(b));

  if (failBrand) {
    const labelMap = {
      SALVAGE: {
        km: "ចំណងជើងជា Salvage — ធានារ៉ាប់រងចាត់ទុកជាខូចទាំងស្រុង",
        en: "Salvage title: insurer declared a total loss"
      },
      FLOOD: {
        km: "ចំណងជើងជា Flood — មានកំណត់ត្រាលិចទឹក",
        en: "Flood title brand recorded"
      },
      JUNK: {
        km: "ចំណងជើងជា Junk — រថយន្តមិនអាចប្រើប្រាស់តាមផ្លូវបាន",
        en: "Junk title brand recorded"
      },
      FIRE: {
        km: "ចំណងជើងជា Fire — មានកំណត់ត្រាឆេះ",
        en: "Fire damage title brand recorded"
      },
      ODOMETER: {
        km: "ចំណងជើងមានស្លាក ODOMETER — គីឡូម៉ែត្រមិនពិតប្រាកដ",
        en: "Odometer brand recorded on title (not actual mileage)"
      }
    };
    titleFlag = {
      key: "title",
      severity: "fail",
      usValue: failBrand,
      note: labelMap[failBrand]
    };
  } else if (warnBrand) {
    titleFlag = {
      key: "title",
      severity: "warn",
      usValue: warnBrand,
      note: {
        km: `ចំណងជើងមានស្លាក ${warnBrand} — គួរពិនិត្យលម្អិតមុននឹងទិញ`,
        en: `Title carries a ${warnBrand} brand — verify before buying`
      }
    };
  } else if (hasTitleData && brands.every((b) => b === "CLEAN")) {
    titleFlag = {
      key: "title",
      severity: "pass",
      usValue: "CLEAN",
      note: {
        km: "ចំណងជើងស្អាត (CLEAN) គ្មានស្លាកខូចខាតធ្ងន់",
        en: "Clean title with no severe brands recorded"
      }
    };
  } else {
    titleFlag = {
      key: "title",
      severity: "unknown",
      usValue: "NO DATA",
      note: {
        km: "គ្មានទិន្នន័យចំណងជើងពីប្រភពអាមេរិក",
        en: "No title records returned by provider"
      }
    };
  }

  // ── 2. salvage ──────────────────────────
  let salvageFlag;
  const hasSalvageOrJunk = brands.includes("SALVAGE") || brands.includes("JUNK");
  if (hasSalvageOrJunk || damage?.totalLoss === true) {
    const val = brands.includes("JUNK") ? "JUNK" : "SALVAGE";
    salvageFlag = {
      key: "salvage",
      severity: "fail",
      usValue: val,
      note: {
        km: title.state
          ? `បុកធ្ងន់ / Salvage — ធ្លាប់កត់ត្រាជាខូចទាំងស្រុងនៅរដ្ឋ ${title.state}`
          : "បុកធ្ងន់ / Salvage — ធ្លាប់កត់ត្រាជាខូចទាំងស្រុង",
        en: title.state
          ? `Recorded as salvage / total loss in ${title.state}`
          : "Recorded as salvage / total loss"
      }
    };
  } else if (hasTitleData) {
    salvageFlag = {
      key: "salvage",
      severity: "pass",
      usValue: "NONE",
      note: {
        km: "មិនធ្លាប់កត់ត្រាជា Salvage ឬខូចទាំងស្រុង",
        en: "Never reported as salvage or total loss"
      }
    };
  } else {
    salvageFlag = {
      key: "salvage",
      severity: "unknown",
      usValue: "NO DATA",
      note: {
        km: "គ្មានទិន្នន័យដើម្បីផ្ទៀងផ្ទាត់ប្រវត្តិ Salvage",
        en: "No title data available to verify salvage history"
      }
    };
  }

  // ── 3. flood ────────────────────────────
  let floodFlag;
  const hasFlood =
    brands.includes("FLOOD") || damageEvents.some((ev) => ev.type === "flood");
  if (hasFlood) {
    floodFlag = {
      key: "flood",
      severity: "fail",
      usValue: "FLOOD",
      note: {
        km: "លិចទឹក / Flood — អាចមានបញ្ហាអគ្គិសនី និងច្រែះលាក់កំបាំង",
        en: "Flood damage recorded — risk of hidden electrical and corrosion faults"
      }
    };
  } else if (hasTitleData && damage !== null) {
    floodFlag = {
      key: "flood",
      severity: "pass",
      usValue: "NONE",
      note: {
        km: "គ្មានកំណត់ត្រាលិចទឹក (Flood)",
        en: "No flood damage reported"
      }
    };
  } else {
    floodFlag = {
      key: "flood",
      severity: "unknown",
      usValue: "NO DATA",
      note: {
        km: "គ្មានទិន្នន័យគ្រប់គ្រាន់សម្រាប់ផ្ទៀងផ្ទាត់ការលិចទឹក",
        en: "Insufficient data to confirm flood history"
      }
    };
  }

  // ── 4. odometer ─────────────────────────
  let odometerFlag;
  let rollbackInfo = null;
  let highRateInfo = null;

  // Readings must be chronological; providers do not guarantee order.
  odometer.sort((a, b) => String(a.date).localeCompare(String(b.date)));

  // A rollback is any reading well below the highest reading seen before it,
  // not just below its immediate neighbour (e.g. 88,600 → 51,200 → 60,000:
  // both later readings are suspect).
  let maxSoFar = odometer.length ? odometer[0].miles : 0;
  for (let i = 1; i < odometer.length; i++) {
    const prev = odometer[i - 1];
    const curr = odometer[i];
    const diff = curr.miles - prev.miles;

    if (curr.miles < maxSoFar - ROLLBACK_DROP_THRESHOLD) {
      curr.suspect = true;
      if (!rollbackInfo) {
        rollbackInfo = {
          from: maxSoFar,
          to: curr.miles,
          year: String(curr.date).slice(0, 4)
        };
      }
    } else if (diff > 0 && !prev.suspect) {
      const days = daysBetween(prev.date, curr.date);
      if (days > 0) {
        const ratePerYear = diff / (days / 365.25);
        if (ratePerYear > HIGH_MILEAGE_RATE_PER_YEAR && !highRateInfo) {
          highRateInfo = {
            from: prev.miles,
            to: curr.miles
          };
        }
      }
    }
    maxSoFar = Math.max(maxSoFar, curr.miles);
  }

  if (brands.includes("ODOMETER")) {
    odometerFlag = {
      key: "odometer",
      severity: "fail",
      usValue: "ODOMETER",
      note: {
        km: "កែគីឡូ / ODOMETER — មានស្លាកផ្លូវការថាគីឡូមិនពិតប្រាកដ",
        en: "Official ODOMETER brand: mileage is not actual or exceeds limits"
      }
    };
  } else if (rollbackInfo) {
    odometerFlag = {
      key: "odometer",
      severity: "warn",
      usValue: "ROLLBACK SUSPECT",
      note: {
        km: `កែគីឡូ — គីឡូធ្លាក់ពី ${fmtNum(rollbackInfo.from)} មក ${fmtNum(rollbackInfo.to)} នៅឆ្នាំ ${rollbackInfo.year}`,
        en: `Possible rollback — ${fmtNum(rollbackInfo.from)} dropped to ${fmtNum(rollbackInfo.to)} in ${rollbackInfo.year}`
      }
    };
  } else if (highRateInfo) {
    odometerFlag = {
      key: "odometer",
      severity: "warn",
      usValue: "CHECK",
      note: {
        km: `គីឡូកើនលឿនពី ${fmtNum(highRateInfo.from)} ទៅ ${fmtNum(highRateInfo.to)} — គួរផ្ទៀងផ្ទាត់`,
        en: `High mileage jump from ${fmtNum(highRateInfo.from)} to ${fmtNum(highRateInfo.to)} — verify`
      }
    };
  } else if (odometer.length >= 2) {
    odometerFlag = {
      key: "odometer",
      severity: "pass",
      usValue: "CONSISTENT",
      note: {
        km: "គីឡូកើនឡើងជាប់លាប់ គ្មានសញ្ញាកែគីឡូ",
        en: "Mileage increases consistently with no rollback"
      }
    };
  } else {
    odometerFlag = {
      key: "odometer",
      severity: "unknown",
      usValue: "NO DATA",
      note: {
        km: "កំណត់ត្រាគីឡូម៉ែត្រតិចពេក មិនអាចផ្ទៀងផ្ទាត់បាន",
        en: "Too few odometer readings to verify progression"
      }
    };
  }

  // ── 5. airbag ───────────────────────────
  let airbagFlag;
  const anyAirbagDeployed =
    damage?.airbagDeployed === true ||
    damageEvents.some((ev) => ev.airbagDeployed === true);

  if (anyAirbagDeployed) {
    airbagFlag = {
      key: "airbag",
      severity: "fail",
      usValue: "DEPLOYED",
      note: {
        km: "ពោងសុវត្ថិភាពធ្លាប់ផ្ទុះ (Airbag deployed)",
        en: "Airbag deployment recorded"
      }
    };
  } else if (damage?.airbagDeployed === false) {
    airbagFlag = {
      key: "airbag",
      severity: "pass",
      usValue: "NONE",
      note: {
        km: "គ្មានកំណត់ត្រាផ្ទុះពោងសុវត្ថិភាព",
        en: "No airbag deployment reported"
      }
    };
  } else {
    airbagFlag = {
      key: "airbag",
      severity: "unknown",
      usValue: "NO DATA",
      note: {
        km: "គ្មានទិន្នន័យអំពីពោងសុវត្ថិភាព",
        en: "No airbag deployment data reported"
      }
    };
  }

  // ── 6. accident ─────────────────────────
  let accidentFlag;
  const severeCollisionOrFire = damageEvents.find(
    (ev) => (ev.type === "collision" || ev.type === "fire") && ev.severity === "severe"
  );
  const anyCollision = damageEvents.find((ev) => ev.type === "collision");

  if (severeCollisionOrFire) {
    accidentFlag = {
      key: "accident",
      severity: "fail",
      usValue: "SEVERE",
      note: {
        km: "មានកំណត់ត្រាបុកធ្ងន់ ឬឆេះធ្ងន់ធ្ងរ",
        en: "Severe collision or fire damage recorded"
      }
    };
  } else if (anyCollision) {
    accidentFlag = {
      key: "accident",
      severity: "warn",
      usValue: "REPORTED",
      note: {
        km: "មានកំណត់ត្រាបុកប៉ះ — គួរពិនិត្យតួរថយន្តផ្ទាល់",
        en: "Collision event reported — inspect body and frame"
      }
    };
  } else if (damage !== null) {
    accidentFlag = {
      key: "accident",
      severity: "pass",
      usValue: "NONE",
      note: {
        km: "គ្មានកំណត់ត្រាគ្រោះថ្នាក់ចរាចរណ៍",
        en: "No collision events reported"
      }
    };
  } else {
    accidentFlag = {
      key: "accident",
      severity: "unknown",
      usValue: "NO DATA",
      note: {
        km: "គ្មានទិន្នន័យគ្រោះថ្នាក់ពីប្រភពទិន្នន័យ",
        en: "No accident/damage dataset returned"
      }
    };
  }

  // ── 7. owners ───────────────────────────
  let ownersFlag;
  const owners = title.owners;
  if (typeof owners === "number" && owners >= 3) {
    ownersFlag = {
      key: "owners",
      severity: "warn",
      usValue: String(owners),
      note: {
        km: `ម្ចាស់ ${owners} នាក់ តាមកំណត់ត្រារដ្ឋ`,
        en: `${owners} owners recorded`
      }
    };
  } else if (typeof owners === "number" && owners >= 1) {
    ownersFlag = {
      key: "owners",
      severity: "pass",
      usValue: String(owners),
      note: {
        km: `ម្ចាស់ ${owners} នាក់ តាមកំណត់ត្រារដ្ឋ`,
        en: owners === 1 ? "1 owner recorded" : `${owners} owners recorded`
      }
    };
  } else {
    ownersFlag = {
      key: "owners",
      severity: "unknown",
      usValue: "NO DATA",
      note: {
        km: "គ្មានទិន្នន័យចំនួនម្ចាស់",
        en: "Owner count not reported"
      }
    };
  }

  // ── 8. lien ─────────────────────────────
  let lienFlag;
  const lienStatus = title.lien?.status ?? null;
  if (lienStatus === "active") {
    lienFlag = {
      key: "lien",
      severity: "warn",
      usValue: "ACTIVE",
      note: {
        km: "មានឥណទានជាប់ (Active lien) — គួរផ្ទៀងផ្ទាត់ឯកសារដោះស្រាយ",
        en: "Active lien on record — verify payoff documentation"
      }
    };
  } else if (lienStatus === "released") {
    lienFlag = {
      key: "lien",
      severity: "pass",
      usValue: "RELEASED",
      note: {
        km: "ឥណទានត្រូវបានដោះស្រាយហើយ",
        en: "Lien released"
      }
    };
  } else if (lienStatus === "none") {
    lienFlag = {
      key: "lien",
      severity: "pass",
      usValue: "NONE",
      note: {
        km: "គ្មានឥណទានជាប់",
        en: "No outstanding lien"
      }
    };
  } else {
    lienFlag = {
      key: "lien",
      severity: "unknown",
      usValue: "NO DATA",
      note: {
        km: "គ្មានទិន្នន័យអំពីឥណទានជាប់",
        en: "Lien status not reported"
      }
    };
  }

  const flags = [
    titleFlag,
    salvageFlag,
    floodFlag,
    odometerFlag,
    airbagFlag,
    accidentFlag,
    ownersFlag,
    lienFlag
  ];

  // Overall verdict (§5.4)
  const coreUnknownKeys = new Set(["title", "salvage", "flood", "odometer"]);
  let verdict = "pass";
  if (flags.some((f) => f.severity === "fail")) {
    verdict = "fail";
  } else if (flags.some((f) => f.severity === "warn")) {
    verdict = "warn";
  } else if (flags.some((f) => coreUnknownKeys.has(f.key) && f.severity === "unknown")) {
    verdict = "unknown";
  }

  return { flags, verdict };
}
