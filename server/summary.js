/* ═══════════════════════════════════════════
   server/summary.js
   Claude Messages API bilingual summary +
   anti-hallucination post-check + deterministic template fallback.
   ═══════════════════════════════════════════ */

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const ANTHROPIC_VERSION = "2026-10-21";
const ANTHROPIC_BETA = "server-side-fallback-2026-07-01";

const SUMMARY_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["km", "en"],
  properties: {
    km: { type: "string" },
    en: { type: "string" }
  }
};

const SYSTEM_PROMPT = [
  "You write concise US vehicle history summaries for used-car buyers in Cambodia.",
  "Return JSON matching the schema with both 'km' (Khmer) and 'en' (English).",
  "Rules:",
  "- Write 2 to 4 plain, factual sentences per language. Neutral inspection-sheet tone.",
  "- Use ONLY the facts provided in the user JSON. Never add any fact, number, year, mileage, or recommendation not present.",
  "- Explicitly name every fail and warn item.",
  "- Clearly state if key data is unknown.",
  "- In Khmer, use these terms where they apply: 'ឡានមូល' (ONLY if verdict is 'pass'), 'បុកធ្ងន់ / Salvage', 'លិចទឹក / Flood', 'កែគីឡូ'.",
  "- Keep English brand codes (SALVAGE, FLOOD, JUNK, REBUILT, ODOMETER) as-is inside Khmer text.",
  "- Write all numbers with Latin digits (0-9) and thousands separators (e.g. 88,600)."
].join("\n");

// Same wording as the frontend's flag.* i18n keys (public/js/i18n.js).
const FLAG_LABELS = {
  title: { km: "ប្រវត្តិចំណងជើង", en: "title history" },
  salvage: { km: "ប្រវត្តិ Salvage", en: "salvage history" },
  flood: { km: "ប្រវត្តិលិចទឹក", en: "flood history" },
  odometer: { km: "ប្រវត្តិគីឡូម៉ែត្រ", en: "odometer history" },
  airbag: { km: "ពោងសុវត្ថិភាព", en: "airbag deployment" },
  accident: { km: "ប្រវត្តិគ្រោះថ្នាក់", en: "accident history" },
  owners: { km: "ចំនួនម្ចាស់", en: "owner count" },
  lien: { km: "ឥណទានជាប់", en: "lien status" }
};

const FAIL_KEYWORDS = {
  title: ["salvage", "flood", "junk", "fire", "odometer", "brand", "total loss"],
  salvage: ["salvage", "junk", "total loss"],
  flood: ["flood"],
  odometer: ["odometer", "mileage", "rollback"],
  airbag: ["airbag"],
  accident: ["collision", "fire", "severe", "accident"]
};

/**
 * Builds the compact fact payload sent to Claude (never raw provider JSON).
 */
export function buildSummaryFacts(report, flags, verdict) {
  const v = report.vehicle || {};
  const vehicleName = [v.year, v.make, v.model, v.trim].filter(Boolean).join(" ") || report.vin;

  const failFlags = flags.filter((f) => f.severity === "fail").map((f) => ({
    key: f.key,
    usValue: f.usValue,
    en: f.note.en
  }));
  const warnFlags = flags.filter((f) => f.severity === "warn").map((f) => ({
    key: f.key,
    usValue: f.usValue,
    en: f.note.en
  }));
  const unknownKeys = flags.filter((f) => f.severity === "unknown").map((f) => f.key);

  const odoReadings = Array.isArray(report.odometer) ? report.odometer : [];
  const suspectReadings = odoReadings
    .filter((o) => o.suspect)
    .map((o) => ({ date: o.date, miles: o.miles }));

  return {
    vehicleName,
    verdict,
    titleBrands: report.title?.brands ?? [],
    titleState: report.title?.state ?? null,
    owners: report.title?.owners ?? null,
    odometer: {
      latestMiles: v.mileage ?? null,
      readingCount: odoReadings.length,
      suspectReadings
    },
    damage: report.damage
      ? {
          totalLoss: report.damage.totalLoss,
          airbagDeployed: report.damage.airbagDeployed,
          eventTypes: report.damage.events.map((e) => `${e.type}${e.severity ? ":" + e.severity : ""}`)
        }
      : null,
    auctionCondition: report.auction?.condition ?? null,
    auctionPhotoCount: report.auction?.photoCount ?? null,
    failFlags,
    warnFlags,
    unknownKeys,
    dataAsOf: report.dataAsOf
  };
}

/**
 * Deterministic bilingual template summary (never fails).
 */
export function generateTemplateSummary(report, flags, verdict) {
  const v = report.vehicle || {};
  const name = [v.year, v.make, v.model].filter(Boolean).join(" ") || report.vin;
  const failFlags = flags.filter((f) => f.severity === "fail");
  const warnFlags = flags.filter((f) => f.severity === "warn");
  const unknownFlags = flags.filter((f) => f.severity === "unknown");

  const enParts = [];
  const kmParts = [];

  if (verdict === "pass") {
    enParts.push(`${name} shows a clean history with no major title brands, flood, or rollback indicators.`);
    kmParts.push(`${name} ជា ឡានមូល គ្មានស្លាកខូចខាតធ្ងន់ គ្មានកំណត់ត្រាលិចទឹក និងគ្មានសញ្ញាកែគីឡូ។`);
  } else if (verdict === "fail") {
    const failNamesEn = failFlags.map((f) => f.note.en).join("; ");
    const failNotesKm = failFlags.map((f) => f.note.km).join("។ ");
    enParts.push(`${name} has severe history flags: ${failNamesEn}.`);
    kmParts.push(`${name} មានបញ្ហាធ្ងន់ធ្ងរ៖ ${failNotesKm}។`);
  } else if (verdict === "warn") {
    const warnNotesEn = warnFlags.map((f) => f.note.en).join("; ");
    const warnNotesKm = warnFlags.map((f) => f.note.km).join("។ ");
    enParts.push(`${name} has items to verify before buying: ${warnNotesEn}.`);
    kmParts.push(`${name} មានចំណុចត្រូវប្រុងប្រយ័ត្ន៖ ${warnNotesKm}។`);
  } else {
    enParts.push(`${name} has incomplete history records and cannot be confirmed clean.`);
    kmParts.push(`${name} មានទិន្នន័យប្រវត្តិមិនគ្រប់គ្រាន់ មិនអាចបញ្ជាក់ថាស្អាតបានទេ។`);
  }

  if (verdict === "fail" && warnFlags.length) {
    enParts.push(`Additional warnings: ${warnFlags.map((f) => f.note.en).join("; ")}.`);
    kmParts.push(`ចំណុចត្រូវពិនិត្យបន្ថែម៖ ${warnFlags.map((f) => f.note.km).join("។ ")}។`);
  }

  if (typeof report.title?.owners === "number") {
    enParts.push(`Recorded owners: ${report.title.owners}.`);
    kmParts.push(`ចំនួនម្ចាស់តាមកំណត់ត្រា៖ ${report.title.owners} នាក់។`);
  }

  if (unknownFlags.length) {
    const labelsEn = unknownFlags.map((f) => FLAG_LABELS[f.key]?.en ?? f.key).join(", ");
    const labelsKm = unknownFlags.map((f) => FLAG_LABELS[f.key]?.km ?? f.key).join(", ");
    enParts.push(`No data reported for: ${labelsEn}.`);
    kmParts.push(`គ្មានទិន្នន័យសម្រាប់៖ ${labelsKm}។`);
  }

  if (report.auction?.condition) {
    enParts.push(`Last auction condition: ${report.auction.condition}.`);
    kmParts.push(`ស្ថានភាពដេញថ្លៃចុងក្រោយ៖ ${report.auction.condition}។`);
  }

  return {
    km: kmParts.join(" "),
    en: enParts.join(" "),
    source: "template",
    model: null
  };
}

/**
 * Post-check against LLM hallucination (§7 Phase 3).
 */
export function postCheckSummary(parsed, facts, flags, verdict) {
  if (!parsed || typeof parsed !== "object") return { ok: false, reason: "not_object" };
  const { km, en } = parsed;
  if (typeof km !== "string" || typeof en !== "string") return { ok: false, reason: "bad_types" };
  if (!km.trim() || !en.trim()) return { ok: false, reason: "empty" };
  if (km.length >= 1200 || en.length >= 1200) return { ok: false, reason: "too_long" };

  // ឡានមូល must NOT appear unless verdict === "pass"
  if (verdict !== "pass" && km.includes("ឡានមូល")) {
    return { ok: false, reason: "forbidden_clean_term" };
  }

  // If verdict === "fail", en must mention at least one fail flag keyword
  if (verdict === "fail") {
    const enLower = en.toLowerCase();
    const failFlags = flags.filter((f) => f.severity === "fail");
    const matched = failFlags.some((f) => {
      const kws = FAIL_KEYWORDS[f.key] || [f.key];
      return kws.some((kw) => enLower.includes(kw));
    });
    if (!matched) return { ok: false, reason: "missing_fail_keyword" };
  }

  // Every number with >=3 digits in km or en must appear in facts.
  // Khmer digits (០-៩) are converted first so they cannot bypass the check.
  const factsStr = JSON.stringify(facts).replace(/,/g, "");
  const combined = `${km} ${en}`.replace(/[០-៩]/g, (d) =>
    String(d.charCodeAt(0) - 0x17e0)
  );
  const numMatches = combined.match(/\d[\d,]*/g) || [];
  for (const rawNum of numMatches) {
    const digits = rawNum.replace(/,/g, "");
    if (digits.length >= 3 && !factsStr.includes(digits)) {
      return { ok: false, reason: `invented_number:${digits}` };
    }
  }

  return { ok: true };
}

function estimateClaudeCostMicros(usage) {
  if (!usage) return 0;
  const inTok = Number(usage.input_tokens || 0);
  const outTok = Number(usage.output_tokens || 0);
  // Claude Opus 5.5 list price: $4/M input, $20/M output -> 4 and 20 micros per token.
  // Update if LLM_MODEL changes.
  return Math.round(inTok * 4 + outTok * 20);
}

/**
 * Generates bilingual summary via Claude Messages API, falling back to template on any failure.
 */
export async function generateSummary(
  report,
  flags,
  verdict,
  config = {},
  log = () => {},
  { fetchImpl = fetch } = {}
) {
  const template = generateTemplateSummary(report, flags, verdict);

  if (!config.llmEnabled || !config.anthropicApiKey) {
    return template;
  }

  const facts = buildSummaryFacts(report, flags, verdict);
  const model = config.llmModel || "claude-opus-5-5";
  const startedAt = Date.now();

  try {
    const res = await fetchImpl(ANTHROPIC_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": config.anthropicApiKey,
        "anthropic-version": ANTHROPIC_VERSION,
        "anthropic-beta": ANTHROPIC_BETA
      },
      body: JSON.stringify({
        model,
        max_tokens: 16000,
        fallbacks: "default",
        output_config: {
          effort: "medium",
          format: { type: "json_schema", schema: SUMMARY_SCHEMA }
        },
        system: SYSTEM_PROMPT,
        messages: [{ role: "user", content: JSON.stringify(facts) }]
      }),
      signal: AbortSignal.timeout(45000)
    });

    const durationMs = Date.now() - startedAt;
    if (!res.ok) {
      log({
        kind: "upstream",
        route: "llm:summary",
        vin: report.vin,
        status: res.status,
        ok: false,
        durationMs,
        costUsdMicros: 0,
        errorCode: `HTTP_${res.status}`
      });
      return template;
    }

    const body = await res.json();
    const costUsdMicros = estimateClaudeCostMicros(body?.usage);

    if (body?.stop_reason === "refusal" || body?.stop_reason === "max_tokens") {
      log({
        kind: "upstream",
        route: "llm:summary",
        vin: report.vin,
        status: res.status,
        ok: false,
        durationMs,
        costUsdMicros,
        errorCode: `LLM_${String(body.stop_reason).toUpperCase()}`
      });
      return template;
    }

    const blocks = Array.isArray(body?.content) ? body.content : [];
    const textBlock = blocks.find((b) => b && b.type === "text" && typeof b.text === "string");
    if (!textBlock) {
      log({
        kind: "upstream",
        route: "llm:summary",
        vin: report.vin,
        status: res.status,
        ok: false,
        durationMs,
        costUsdMicros,
        errorCode: "LLM_NO_TEXT"
      });
      return template;
    }

    let parsed;
    try {
      parsed = JSON.parse(textBlock.text);
    } catch {
      log({
        kind: "upstream",
        route: "llm:summary",
        vin: report.vin,
        status: res.status,
        ok: false,
        durationMs,
        costUsdMicros,
        errorCode: "LLM_BAD_JSON"
      });
      return template;
    }

    const check = postCheckSummary(parsed, facts, flags, verdict);
    if (!check.ok) {
      log({
        kind: "upstream",
        route: "llm:summary",
        vin: report.vin,
        status: res.status,
        ok: false,
        durationMs,
        costUsdMicros,
        errorCode: "LLM_POSTCHECK"
      });
      return template;
    }

    log({
      kind: "upstream",
      route: "llm:summary",
      vin: report.vin,
      status: res.status,
      ok: true,
      durationMs,
      costUsdMicros
    });

    return {
      km: parsed.km.trim(),
      en: parsed.en.trim(),
      source: "llm",
      model: body?.model || model
    };
  } catch (err) {
    log({
      kind: "upstream",
      route: "llm:summary",
      vin: report.vin,
      ok: false,
      durationMs: Date.now() - startedAt,
      costUsdMicros: 0,
      errorCode: err?.name === "TimeoutError" ? "LLM_TIMEOUT" : "LLM_NETWORK_ERROR"
    });
    return template;
  }
}
