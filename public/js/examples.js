/* ═══════════════════════════════════════════
   public/js/examples.js — Demo VIN chips
   Shown only when server config has demoMode=true.
   ═══════════════════════════════════════════ */

export const EXAMPLE_VINS = [
  { vin: "JTDKN3DU4L1234567", tone: "pass", label: { km: "Toyota Prius 2020 · ឡានមូល", en: "2020 Toyota Prius · clean" } },
  { vin: "2T2HK31U4G1234567", tone: "fail", label: { km: "Lexus RX 350 2016 · លិចទឹក", en: "2016 Lexus RX 350 · flood" } },
  { vin: "4T1BF3EK0J1234567", tone: "warn", label: { km: "Toyota Camry 2018 · កែគីឡូ", en: "2018 Toyota Camry · rollback" } }
];
