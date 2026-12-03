/* ═══════════════════════════════════════════
   functions/api/config.js — GET /api/config
   ═══════════════════════════════════════════ */

import { json } from "../../server/http.js";

export async function onRequestGet(context) {
  const c = context.data.config;
  return json(
    {
      demoMode: c.demoMode,
      paymentMode: c.paymentMode,
      price: {
        usdCents: c.priceUsdCents,
        khr: c.priceKhr,
        currency: "USD"
      },
      orderTtlSeconds: c.orderTtlSeconds
    },
    { requestId: context.data.requestId }
  );
}
