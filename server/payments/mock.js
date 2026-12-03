/* ═══════════════════════════════════════════
   server/payments/mock.js — Mock payment adapter
   ═══════════════════════════════════════════ */

import { buildKhqrPayload } from "./khqr.js";

export default {
  mode: "mock",

  createCharge({ ref, amountUsdCents, currency, createdAt, expiresAt }, config) {
    return buildKhqrPayload({
      accountId: config.khqrAccountId || "vinlarn@mock",
      accountType: config.khqrAccountType || "individual",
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
    // Mock payments are confirmed explicitly via POST /api/dev/confirm/:id
    return { paid: false };
  }
};
