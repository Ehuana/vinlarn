/* ═══════════════════════════════════════════
   server/providers/_template.js
   Skeleton adapter for a real wholesale VIN broker.
   Implement only after docs, credentials, and pricing
   are supplied (PLAN §8, Q2).
   ═══════════════════════════════════════════ */

import { ProviderAuthError } from "./contract.js";

export default {
  id: "template_broker",
  label: "NMVTIS (via <broker>)",
  costs: {
    availabilityMicros: 0, // TODO: set from broker pricing sheet
    reportMicros: 0        // TODO: set from broker pricing sheet
  },

  /**
   * Checks whether the broker has history records for `vin`.
   * Must throw ProviderUnavailableError on network/5xx/429/timeout (15s),
   * ProviderAuthError on 401/403, ProviderBadResponseError on invalid JSON.
   */
  async checkAvailability(_vin, _config, _log) {
    throw new ProviderAuthError("not configured");
  },

  /**
   * Fetches the full raw history payload for `vin`.
   * Returns `{ raw, providerRef }`.
   */
  async fetchReport(_vin, _config, _log) {
    throw new ProviderAuthError("not configured");
  },

  /**
   * Pure function mapping the broker's raw JSON to PLAN §5 contract
   * (minus `flags`, `verdict`, `summary`, and `meta`).
   * - Map unmapped brands to "OTHER" and keep original text in `brandRaw`.
   * - Use `null` for unknown/missing fields, `[]` only for known-empty lists.
   */
  normalize(_raw, _vin) {
    throw new ProviderAuthError("not configured");
  }
};
