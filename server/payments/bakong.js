/* ═══════════════════════════════════════════
   server/payments/bakong.js
   Direct Bakong Open API poll adapter (check_transaction_by_md5)
   Drops payer PII before returning/logging.
   ═══════════════════════════════════════════ */

import { buildKhqrPayload } from "./khqr.js";
import { ApiError } from "../http.js";

export default {
  mode: "bakong",

  createCharge({ ref, amountUsdCents, currency, createdAt, expiresAt }, config) {
    if (!config.khqrAccountId) {
      throw new ApiError(500, "CONFIG_ERROR", "KHQR_ACCOUNT_ID is required for Bakong mode");
    }
    return buildKhqrPayload({
      accountId: config.khqrAccountId,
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

  /**
   * Polls Bakong Open API POST /v1/check_transaction_by_md5.
   * @param {object} order
   * @param {object} config
   * @param {(entry: object) => void} log
   * @param {{ fetchImpl?: typeof fetch }} [opts]
   */
  async checkPayment(order, config, log = () => {}, { fetchImpl = fetch } = {}) {
    if (!config.bakongApiToken) {
      log({
        kind: "payment",
        route: "bakong:check",
        orderId: order.id,
        ok: false,
        durationMs: 0,
        errorCode: "MISSING_BAKONG_TOKEN"
      });
      return { paid: false };
    }

    const startedAt = Date.now();
    const base = String(config.bakongBaseUrl || "https://api-bakong.nbc.gov.kh").replace(/\/$/, "");
    const url = `${base}/v1/check_transaction_by_md5`;

    try {
      const res = await fetchImpl(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${config.bakongApiToken}`
        },
        body: JSON.stringify({ md5: order.khqr_md5 }),
        signal: AbortSignal.timeout(10000)
      });

      const text = await res.text();
      if (!res.ok || text.length > 64 * 1024) {
        log({
          kind: "payment",
          route: "bakong:check",
          orderId: order.id,
          status: res.status,
          ok: false,
          durationMs: Date.now() - startedAt,
          errorCode: `HTTP_${res.status}`
        });
        return { paid: false };
      }

      const json = JSON.parse(text);
      const code = json?.responseCode ?? json?.status?.code;
      const data = json?.data;

      if (code !== 0 || !data) {
        log({
          kind: "payment",
          route: "bakong:check",
          orderId: order.id,
          status: res.status,
          ok: true,
          durationMs: Date.now() - startedAt
        });
        return { paid: false };
      }

      // Verify exact currency and amount match; ignore payer PII (fromAccountId, etc.)
      const txCurrency = String(data.currency || "").toUpperCase();
      const txAmountMinor =
        txCurrency === "KHR"
          ? Math.round(Number(data.amount))
          : Math.round(Number(data.amount) * 100);
      const expectedMinor =
        order.currency === "KHR" ? order.amount_khr : order.amount_usd_cents;

      if (txCurrency !== order.currency || txAmountMinor !== expectedMinor) {
        log({
          kind: "payment",
          route: "bakong:check",
          orderId: order.id,
          status: res.status,
          ok: false,
          durationMs: Date.now() - startedAt,
          errorCode: "AMOUNT_OR_CURRENCY_MISMATCH"
        });
        return { paid: false };
      }

      const txnId = String(data.hash || data.externalRef || "").trim();
      if (!txnId) {
        return { paid: false };
      }

      log({
        kind: "payment",
        route: "bakong:check",
        orderId: order.id,
        status: res.status,
        ok: true,
        durationMs: Date.now() - startedAt
      });

      return {
        paid: true,
        txnId,
        paidAt: Number(data.acknowledgedDateMs) || Date.now()
      };
    } catch (err) {
      log({
        kind: "payment",
        route: "bakong:check",
        orderId: order.id,
        ok: false,
        durationMs: Date.now() - startedAt,
        errorCode: err?.name === "TimeoutError" ? "TIMEOUT" : "NETWORK_ERROR"
      });
      return { paid: false };
    }
  }
};
