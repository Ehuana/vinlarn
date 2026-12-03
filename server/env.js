/* ═══════════════════════════════════════════
   server/env.js — config parsing & fail-closed validation
   ═══════════════════════════════════════════ */

import { ApiError } from "./http.js";

function parseBool(v, fallback = false) {
  if (v === undefined || v === null || v === "") return fallback;
  return String(v).toLowerCase() === "true";
}

function parseIntSafe(v, fallback) {
  if (v === undefined || v === null || v === "") return fallback;
  const n = Number.parseInt(String(v), 10);
  return Number.isFinite(n) ? n : fallback;
}

/**
 * Parses environment bindings and enforces fail-closed rules.
 * @param {Record<string, any>} raw
 */
export function loadConfig(raw = {}) {
  const appEnv = String(raw.APP_ENV || "development").trim();
  const paymentMode = String(raw.PAYMENT_MODE || "mock").trim();
  const demoMode = parseBool(raw.DEMO_MODE, appEnv !== "production");

  const config = {
    appEnv,
    paymentMode,
    vinProviderPrimary: String(raw.VIN_PROVIDER_PRIMARY || "mock").trim(),
    vinProviderFallback: String(raw.VIN_PROVIDER_FALLBACK || "").trim(),
    fallbackOnEmpty: parseBool(raw.FALLBACK_ON_EMPTY, false),
    priceUsdCents: parseIntSafe(raw.PRICE_USD_CENTS, 399),
    priceKhr: parseIntSafe(raw.PRICE_KHR, 16000),
    orderTtlSeconds: parseIntSafe(raw.ORDER_TTL_SECONDS, 600),
    previewTtlDays: parseIntSafe(raw.PREVIEW_TTL_DAYS, 30),
    llmEnabled: parseBool(raw.LLM_ENABLED, false),
    llmModel: String(raw.LLM_MODEL || "claude-opus-5-5").trim(),
    demoMode,
    khqrMerchantName: String(raw.KHQR_MERCHANT_NAME || "VinLarn").trim(),
    khqrMerchantCity: String(raw.KHQR_MERCHANT_CITY || "Phnom Penh").trim(),
    khqrAccountId: String(raw.KHQR_ACCOUNT_ID || "").trim(),
    khqrAccountType: String(raw.KHQR_ACCOUNT_TYPE || "individual").trim(),
    khqrMcc: String(raw.KHQR_MCC || "5999").trim(),
    rateLimitPreviewPerMin: parseIntSafe(raw.RATE_LIMIT_PREVIEW_PER_MIN, 20),

    // Optional test/dev overrides
    nhtsaBaseUrl: String(raw.NHTSA_BASE_URL || "https://vpic.nhtsa.dot.gov").trim(),
    bakongBaseUrl: String(raw.BAKONG_BASE_URL || "https://api-bakong.nbc.gov.kh").trim(),
    mockFail: String(raw.MOCK_FAIL || "").trim(),

    // Secrets
    anthropicApiKey: String(raw.ANTHROPIC_API_KEY || "").trim(),
    vinPrimaryApiKey: String(raw.VIN_PRIMARY_API_KEY || "").trim(),
    vinFallbackApiKey: String(raw.VIN_FALLBACK_API_KEY || "").trim(),
    bakongApiToken: String(raw.BAKONG_API_TOKEN || "").trim(),
    khqrWebhookSecret: String(raw.KHQR_WEBHOOK_SECRET || "").trim(),
    ipHashSalt: String(raw.IP_HASH_SALT || "").trim(),
    adminToken: String(raw.ADMIN_TOKEN || "").trim()
  };

  if (!["development", "preview", "production"].includes(config.appEnv)) {
    throw new ApiError(500, "CONFIG_ERROR", "Invalid APP_ENV");
  }
  if (!["mock", "bakong", "psp"].includes(config.paymentMode)) {
    throw new ApiError(500, "CONFIG_ERROR", "Invalid PAYMENT_MODE");
  }

  // Fail closed in production
  if (config.appEnv === "production") {
    if (config.paymentMode === "mock") {
      throw new ApiError(500, "CONFIG_ERROR", "PAYMENT_MODE=mock is forbidden in production");
    }
    if (config.demoMode) {
      throw new ApiError(500, "CONFIG_ERROR", "DEMO_MODE=true is forbidden in production");
    }
    if (!config.ipHashSalt) {
      throw new ApiError(500, "CONFIG_ERROR", "IP_HASH_SALT is required in production");
    }
    if (!config.adminToken) {
      throw new ApiError(500, "CONFIG_ERROR", "ADMIN_TOKEN is required in production");
    }
    if (!config.khqrAccountId) {
      throw new ApiError(500, "CONFIG_ERROR", "KHQR_ACCOUNT_ID is required in production");
    }
  }

  return config;
}
