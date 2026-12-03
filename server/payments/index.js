/* ═══════════════════════════════════════════
   server/payments/index.js — Payment mode selector
   ═══════════════════════════════════════════ */

import mockAdapter from "./mock.js";
import bakongAdapter from "./bakong.js";
import { buildKhqrPayload } from "./khqr.js";
import { ApiError } from "../http.js";

const pspAdapter = {
  mode: "psp",
  createCharge({ ref, amountUsdCents, currency, createdAt, expiresAt }, config) {
    if (!config.khqrAccountId) {
      throw new ApiError(500, "CONFIG_ERROR", "KHQR_ACCOUNT_ID is required for PSP mode");
    }
    return buildKhqrPayload({
      accountId: config.khqrAccountId,
      accountType: config.khqrAccountType || "merchant",
      mcc: config.khqrMcc || "5999",
      currency,
      amountMinor: amountUsdCents,
      merchantName: config.khqrMerchantName || "VinLarn",
      merchantCity: config.khqrMerchantCity || "Phnom Penh",
      billNumber: ref,
      createdAtMs: createdAt,
      expiresAtMs: expiresAt,
      dynamic: true
    });
  },
  async checkPayment() {
    // PSP mode confirms payments asynchronously via POST /api/webhook/khqr
    return { paid: false };
  }
};

export function getPaymentAdapter(mode) {
  if (mode === "mock") return mockAdapter;
  if (mode === "bakong") return bakongAdapter;
  if (mode === "psp") return pspAdapter;
  throw new ApiError(500, "CONFIG_ERROR", `Unsupported PAYMENT_MODE: ${mode}`);
}
