/* ═══════════════════════════════════════════
   functions/api/health.js — GET /api/health
   ═══════════════════════════════════════════ */

import { json } from "../../server/http.js";
import { checkDbHealth } from "../../server/db.js";
import { validateVin } from "../../server/vin.js";

export async function onRequestGet(context) {
  const db = await checkDbHealth(context.env?.DB);
  // Exercise import from server/vin.js -> public/js/vin-utils.js
  const vinCheck = validateVin("JTDKN3DU4L1234567").ok;
  return json(
    {
      ok: db && vinCheck,
      db,
      env: context.data.config.appEnv
    },
    { requestId: context.data.requestId }
  );
}
