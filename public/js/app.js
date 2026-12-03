/* ═══════════════════════════════════════════
   public/js/app.js — UI state machine & rendering
   Flow: search → preview → checkout → report
   Backed by /api/* Pages Functions.
   ═══════════════════════════════════════════ */

import { initI18n, t, getLang } from "./i18n.js";
import { normalizeVin, validateVin, decodeWmi, decodeYear } from "./vin-utils.js";
import { EXAMPLE_VINS } from "./examples.js";
import {
  ApiError,
  getConfig,
  getPreview,
  createCheckout,
  getOrderStatus,
  getReport,
  devConfirm
} from "./api.js";
import { renderQrSvg } from "./qr.js";
import { icon, SEVERITY_ICON, FLAG_ICON } from "./icons.js";
import { haptic, toast, transition, copyText, readClipboard, replayClass, downloadSvgAsPng } from "./ui.js";

/* ── constants ──────────────────────────── */

const LS_RECENT = "vinlarn.recent";
const LS_UNLOCKED = "vinlarn.unlocked";
const LS_PENDING = "vinlarn.pending";
const MAX_RECENT = 5;
const MAX_UNLOCKED = 20;
const POLL_INTERVAL_MS = 3000;
const SKELETON_DELAY_MS = 350;
const LOW_TIME_S = 120;
const VIN_GROUPS = [["wmi", 0, 3], ["vds", 3, 8], ["check", 8, 9], ["vis", 9, 17]];

const state = {
  step: 1,
  config: {
    demoMode: false,
    paymentMode: "mock",
    price: { usdCents: 399, khr: 16000, currency: "USD" },
    orderTtlSeconds: 600
  },
  vin: "",
  preview: null,
  report: null,
  order: null, // { vin, orderId, token, ref, khqr, amount, expiresAt, paymentMode, status }
  payTimer: null,
  pollTimer: null,
  pollInFlight: false,
  vinLoading: false,
  vinErrorKey: null,
  vinErrorVars: {},
  lastOrderStatus: null,
  prevVinLen: 0
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const tf = (key, vars = {}) => t(key).replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));

const usdFromCents = (cents) =>
  "$" + (Number(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usd = (n) =>
  "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (n) => Number(n).toLocaleString("en-US");
const khr = (n) => num(n) + " ៛";
const has = (v) => v !== null && v !== undefined && v !== "";
const compact = (n) => (n >= 1000 ? Math.round(n / 1000) + "k" : String(n));

/* ── storage & migration ────────────────── */

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked */
  }
}

function removeStorage(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

const getRecent = () => {
  const raw = readJson(LS_RECENT, []);
  return Array.isArray(raw) ? raw.filter((r) => r && typeof r.vin === "string") : [];
};

function addRecent(vin, vehicle) {
  const list = getRecent().filter((r) => r.vin !== vin);
  list.unshift({ vin, name: vehicleName(vehicle), at: Date.now() });
  writeJson(LS_RECENT, list.slice(0, MAX_RECENT));
}

/**
 * Loads vinlarn.unlocked as [{vin, orderId, token, ref, at}].
 * Migration: drops legacy V1 string entries automatically.
 */
function getUnlockedList() {
  const raw = readJson(LS_UNLOCKED, []);
  if (!Array.isArray(raw)) {
    writeJson(LS_UNLOCKED, []);
    return [];
  }
  const clean = raw.filter(
    (entry) =>
      entry &&
      typeof entry === "object" &&
      typeof entry.vin === "string" &&
      typeof entry.orderId === "string" &&
      typeof entry.token === "string"
  );
  if (clean.length !== raw.length) {
    writeJson(LS_UNLOCKED, clean.slice(0, MAX_UNLOCKED));
  }
  return clean;
}

function findUnlocked(vin) {
  return getUnlockedList().find((u) => u.vin === vin) || null;
}

function saveUnlocked({ vin, orderId, token, ref }) {
  const list = getUnlockedList().filter((u) => u.vin !== vin);
  list.unshift({ vin, orderId, token, ref, at: Date.now() });
  writeJson(LS_UNLOCKED, list.slice(0, MAX_UNLOCKED));
}

function removeUnlocked(vin) {
  const list = getUnlockedList().filter((u) => u.vin !== vin);
  writeJson(LS_UNLOCKED, list);
}

function getPendingOrder() {
  const p = readJson(LS_PENDING, null);
  if (!p || typeof p !== "object" || !p.orderId || !p.token || !p.vin) return null;
  return p;
}

function savePendingOrder(order) {
  writeJson(LS_PENDING, {
    vin: order.vin,
    orderId: order.orderId,
    token: order.token,
    ref: order.ref,
    khqr: order.khqr,
    amount: order.amount,
    expiresAt: order.expiresAt,
    paymentMode: order.paymentMode,
    at: Date.now()
  });
}

function clearPendingOrder() {
  removeStorage(LS_PENDING);
}

/* ── shared helpers ─────────────────────── */

function vehicleName(vehicle) {
  if (!vehicle) return "";
  return [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(" ");
}

function specCell(labelKey, value) {
  return `<div class="spec">
    <div class="spec-k">${esc(t(labelKey))}</div>
    <div class="spec-v">${esc(has(value) ? value : "—")}</div>
  </div>`;
}

function copyBtn(value, labelKey = "action.copy") {
  const label = t(labelKey);
  return `<button type="button" class="icon-btn" data-copy="${esc(value)}" aria-label="${esc(label)}" title="${esc(label)}">${icon("copy", "ico-sm")}</button>`;
}

function setBtn(btn, { label, loading = false, disabled = false } = {}) {
  if (!btn) return;
  btn.disabled = disabled || loading;
  btn.classList.toggle("is-loading", loading);
  btn.setAttribute("aria-busy", loading ? "true" : "false");
  if (label !== undefined) {
    const el = $(".btn-label", btn);
    if (el) {
      el.textContent = label;
      el.removeAttribute("data-i18n");
    } else btn.textContent = label;
  }
}

function mapApiErrorToKey(err) {
  if (!(err instanceof ApiError)) return "err.generic";
  if (err.code === "INVALID_VIN") {
    return (
      {
        length: "search.err.length",
        chars: "search.err.chars",
        checkdigit: "search.err.checkdigit",
        notfound: "search.err.notfound"
      }[err.reason] || "search.err.unknown"
    );
  }
  if (err.code === "NETWORK") return "err.network";
  if (err.code === "RATE_LIMITED") return "err.rateLimited";
  if (err.code === "UPSTREAM_UNAVAILABLE") return "err.upstream";
  if (err.code === "NO_RECORDS") return "err.noRecords";
  return "err.generic";
}

function formatDateTime(iso, lang) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString(lang === "km" ? "en-GB" : "en-US", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit"
  });
}

/* ── navigation ─────────────────────────── */

const PANELS = { search: 1, preview: 2, checkout: 3, report: 4 };

/** Switches panel. State changes are synchronous; the DOM swap is animated. */
function goTo(step) {
  const from = state.step;
  state.step = step;

  if (step !== 3) {
    stopPayTimer();
    stopPolling();
  }

  return transition(() => {
    const cur = state.step;
    Object.entries(PANELS).forEach(([name, n]) => {
      const panel = $(`#panel-${name}`);
      if (panel) panel.hidden = n !== cur;
    });

    $$("#progress .step").forEach((el, i) => {
      const n = i + 1;
      el.classList.toggle("is-done", n < cur);
      el.classList.toggle("is-active", n === cur);
      if (n === cur) el.setAttribute("aria-current", "step");
      else el.removeAttribute("aria-current");
    });

    if (from !== step) window.scrollTo(0, 0);
  });
}

/* ── search screen ──────────────────────── */

function buildPlate() {
  VIN_GROUPS.forEach(([g, a, b]) => {
    const cells = $(`.vin-group[data-g="${g}"] .vin-cells`);
    cells.innerHTML = Array.from({ length: b - a }, (_, i) => `<span class="vin-cell" data-i="${a + i}"></span>`).join("");
  });
}

function updateVinUi() {
  const vin = normalizeVin($("#vin-input").value);
  const len = vin.length;
  const cells = $$(".vin-cell");

  cells.forEach((cell, i) => {
    const ch = vin[i] || "";
    if (cell.textContent !== ch) {
      cell.textContent = ch;
      cell.classList.toggle("is-filled", !!ch);
      if (ch && i === len - 1 && len > state.prevVinLen) replayClass(cell, "is-pop");
    }
  });

  const plate = $("#vin-plate");
  const field = $("#vin-field");
  const hint = $("#vin-hint");
  const count = $("#vin-count");
  const result = len === 17 ? validateVin(vin) : null;

  plate.classList.toggle("is-ok", !!result?.ok);
  plate.classList.toggle("is-bad", !!result && !result.ok);
  field.classList.toggle("is-valid", !!result?.ok);
  if (!state.vinErrorKey) field.classList.toggle("is-invalid", !!result && !result.ok);

  count.textContent = `${len}/17`;
  count.classList.toggle("is-ok", !!result?.ok);

  // Live decode from the VIN itself: maker from WMI, year from position 10.
  const wmi = len >= 3 ? decodeWmi(vin) : null;
  const year = len >= 10 ? decodeYear(vin) : null;
  const decoded = [year, wmi?.make, wmi?.country].filter(Boolean).join(" · ");

  hint.className = "vin-hint";
  if (result && result.ok) {
    hint.classList.add("is-ok");
    hint.innerHTML = icon("check", "ico-sm") + `<span>${esc(decoded || t("vin.checkOk"))}</span>`;
  } else if (result && result.reason === "checkdigit") {
    hint.classList.add("is-bad");
    hint.innerHTML = icon("alert", "ico-sm") + `<span>${esc(t("vin.checkBad"))}</span>`;
  } else if (decoded) {
    hint.innerHTML = `<span>${esc(decoded)}</span>`;
  } else {
    hint.innerHTML = `<span>${esc(t("search.hint"))}</span>`;
  }

  $("#vin-clear").hidden = len === 0;
  $("#vin-paste").hidden = len > 0;

  if (len === 17 && state.prevVinLen < 17) haptic(result?.ok ? "success" : "warn");
  state.prevVinLen = len;
}

// Kept for callers that predate the anatomy strip.
const updateVinCount = updateVinUi;

function renderExamples() {
  const block = $("#examples-block");
  if (!state.config.demoMode) {
    block.hidden = true;
    return;
  }
  block.hidden = false;
  const lang = getLang();
  $("#example-chips").innerHTML = EXAMPLE_VINS.map((ex) => {
    const [name, tag] = String(ex.label[lang] ?? ex.label.en).split(" · ");
    return `<button class="chip" type="button" data-vin="${esc(ex.vin)}">
      <span class="chip-top"><span class="chip-vin">${esc(ex.vin)}</span><span class="dot is-${esc(ex.tone || "unknown")}" aria-hidden="true"></span></span>
      <span class="chip-name">${esc(name)}</span>
      ${tag ? `<span class="pill pill-${esc(ex.tone || "neutral")}">${esc(tag)}</span>` : ""}
    </button>`;
  }).join("");
}

function renderRecent() {
  const card = $("#recent-card");
  const list = $("#recent-list");
  const recent = getRecent();

  if (!recent.length) {
    card.hidden = true;
    return;
  }

  card.hidden = false;
  list.innerHTML = recent
    .map((r) => {
      const unlocked = !!findUnlocked(r.vin);
      return `<li>
        <button class="recent-item" type="button" data-vin="${esc(r.vin)}">
          <span class="recent-main">
            <span class="recent-name">${esc(r.name || r.vin)}</span>
            <span class="recent-vin">${esc(r.vin)}</span>
          </span>
          ${unlocked ? `<span class="pill pill-pass">${icon("unlock", "ico-sm")}${esc(t("recent.unlocked"))}</span>` : ""}
          ${icon("chevron", "ico-sm")}
        </button>
      </li>`;
    })
    .join("");
}

function vinErrorText() {
  const base = tf(state.vinErrorKey, state.vinErrorVars);
  if (state.vinErrorKey === "err.noRecordsFor" && state.config.demoMode) return `${base} ${t("err.noRecordsDemo")}`;
  return base;
}

function setVinErrorKey(key, vars = {}) {
  state.vinErrorKey = key || null;
  state.vinErrorVars = vars;
  const msg = $("#vin-msg");
  const input = $("#vin-input");
  const field = $("#vin-field");
  if (!key) {
    msg.innerHTML = "";
    input.setAttribute("aria-invalid", "false");
    field.classList.remove("is-invalid");
    return;
  }
  msg.innerHTML = icon("alert", "ico-sm") + `<span>${esc(vinErrorText())}</span>`;
  input.setAttribute("aria-invalid", "true");
  field.classList.add("is-invalid");
  replayClass(field, "shake");
  haptic("error");
}

function setSubmitLoading(loading) {
  state.vinLoading = loading;
  setBtn($("#vin-submit"), { label: t(loading ? "search.checking" : "search.button"), loading });
}

/* ── preview screen ─────────────────────── */

function renderPreviewSkeleton() {
  $("#preview-vehicle").innerHTML = `<div class="veh" aria-busy="true">
    <span class="skel skel-title"></span>
    <span class="skel skel-line" style="width:45%"></span>
    <div class="spec-grid">${'<span class="skel skel-spec"></span>'.repeat(6)}</div>
  </div>`;
  $("#preview-count").textContent = "–";
  $("#preview-locked").innerHTML = Array.from({ length: 4 }, () =>
    `<li><div class="locked-item"><span class="skel" style="width:28px;height:28px;border-radius:8px"></span><span class="skel skel-line" style="width:60%"></span></div></li>`
  ).join("");
  renderPreviewStatic(state.config.price);
}

function renderPreviewStatic(price) {
  $("#preview-locked-hint").innerHTML = icon("lock", "ico-sm") + `<span>${esc(t("preview.lockedHint"))}</span>`;
  $("#preview-includes").innerHTML = [1, 2, 3, 4, 5]
    .map((i) => `<li>${icon("check", "ico-sm")}<span>${esc(t(`preview.include.${i}`))}</span></li>`)
    .join("");
  $("#preview-fineprint").innerHTML = icon("bank", "ico-sm") + `<span>${esc(t("preview.paymentNote"))}</span>`;
  $("#price-usd").textContent = usdFromCents(price.usdCents);
  $("#price-khr").textContent = price.khr ? "≈ " + khr(price.khr) : "";
}

function renderPreview() {
  const p = state.preview;
  if (!p) return;

  const vv = p.vehicle || {};
  const sections = Array.isArray(p.availability?.sections) ? p.availability.sections : [];
  const price = p.price || state.config.price;

  $("#preview-vehicle").innerHTML = `<div class="veh">
    <div class="veh-top">
      <div>
        <span class="veh-name">${esc(vehicleName(vv) || p.vin)}</span>
        <span class="veh-vin-row"><span class="veh-vin">${esc(p.vin)}</span>${copyBtn(p.vin, "report.copyVin")}</span>
      </div>
      ${p.availability?.source === "nhtsa"
        ? `<span class="pill pill-neutral">${esc(t("preview.sourceNhtsa"))}</span>`
        : `<span class="pill pill-accent">${esc(sections.length)} ${esc(t("preview.findings"))}</span>`}
    </div>
    <div class="spec-grid">
      ${specCell("spec.year", vv.year)}
      ${specCell("spec.body", vv.body)}
      ${specCell("spec.engine", vv.engine)}
      ${specCell("spec.drive", vv.drive)}
      ${specCell("spec.origin", vv.origin)}
      ${specCell("spec.mileage", has(vv.mileage) ? num(vv.mileage) + " " + t("odo.miles") : "—")}
    </div>
  </div>`;

  $("#preview-count").textContent = String(sections.length);

  $("#preview-locked").innerHTML = sections
    .map(
      (secKey) => `<li>
        <div class="locked-item">
          <span class="lock-icon" aria-hidden="true">${icon(FLAG_ICON[secKey] || "lock", "ico-sm")}</span>
          <span class="locked-name">${esc(t(`flag.${secKey}`))}</span>
        </div>
      </li>`
    )
    .join("");

  renderPreviewStatic(price);
}

async function openPreview(vin, previewData = null) {
  state.vin = vin;

  // If this VIN is already unlocked in localStorage, fetch the report from server
  const unlocked = findUnlocked(vin);
  if (unlocked) {
    setSubmitLoading(true);
    try {
      const rep = await getReport(unlocked.orderId, unlocked.token);
      state.report = rep;
      renderReport();
      goTo(4);
      verdictHaptic(rep.verdict);
      return;
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
        removeUnlocked(vin);
      } else {
        setVinErrorKey(mapApiErrorToKey(err));
        goTo(1);
        return;
      }
    } finally {
      setSubmitLoading(false);
    }
  }

  let data = previewData;
  if (!data) {
    setSubmitLoading(true);
    // Only show the skeleton if the lookup is not near-instant, to avoid a flash.
    const skel = setTimeout(() => {
      renderPreviewSkeleton();
      goTo(2);
    }, SKELETON_DELAY_MS);
    try {
      data = await getPreview(vin);
    } catch (err) {
      clearTimeout(skel);
      setVinErrorKey(mapApiErrorToKey(err));
      goTo(1);
      return;
    } finally {
      clearTimeout(skel);
      setSubmitLoading(false);
    }
  }

  if (data.availability?.hasRecords === false) {
    const name = vehicleName(data.vehicle);
    if (name) setVinErrorKey("err.noRecordsFor", { vehicle: name });
    else setVinErrorKey("err.noRecords");
    goTo(1);
    return;
  }

  state.preview = data;
  $("#checkout-notice").hidden = true; // reset per VIN; survives a language switch
  addRecent(vin, data.vehicle);
  renderRecent();
  renderPreview();
  if (state.step !== 2) goTo(2);
  else replayClass($("#panel-preview"), "is-entering");
}

/* ── checkout screen ────────────────────── */

function stopPayTimer() {
  if (state.payTimer) {
    clearInterval(state.payTimer);
    state.payTimer = null;
  }
}

function stopPolling() {
  if (state.pollTimer) {
    clearInterval(state.pollTimer);
    state.pollTimer = null;
  }
  state.pollInFlight = false;
}

function startPayTimer(expiresAt) {
  stopPayTimer();
  const total = Math.max(60, Number(state.config.orderTtlSeconds) || 600);
  let warned = false;
  const tick = () => {
    const left = Math.max(0, Math.round((expiresAt - Date.now()) / 1000));
    const mm = String(Math.floor(left / 60)).padStart(2, "0");
    const ss = String(left % 60).padStart(2, "0");
    const el = $("#pay-timer");
    if (el) el.textContent = `${mm}:${ss}`;
    const fill = $("#timebar-fill");
    if (fill) fill.style.transform = `scaleX(${Math.min(1, left / total)})`;
    const low = left > 0 && left <= LOW_TIME_S;
    $("#timebar")?.classList.toggle("is-low", low);
    if (low && !warned && state.step === 3) {
      warned = true;
      if (left < LOW_TIME_S - 1) return; // resumed late: no buzz
      haptic("warn");
    }
    if (left <= 0) {
      stopPayTimer();
      if (state.order && state.order.status === "PENDING") {
        state.order.status = "EXPIRED";
        renderCheckoutState();
      }
    }
  };
  tick();
  state.payTimer = setInterval(tick, 1000);
}

function setPayStatus(kind, text) {
  const el = $("#pay-status");
  el.className = "pay-status" + (kind ? ` is-${kind}` : "");
  el.hidden = false;
  $("#pay-status-text").textContent = text;
}

function renderCheckoutState() {
  const o = state.order;
  if (!o) return;

  const scanEl = $("#pay-scan");
  const btn = $("#pay-done");
  const frame = $("#qr-frame");
  const done = $("#qr-done");
  const timebar = $("#timebar");
  const saveBtn = $("#save-qr");
  const saveHint = $("#save-hint");

  $("#checkout-demo-note").hidden = o.paymentMode !== "mock";

  const pending = o.status === "PENDING";
  const paid = o.status === "PAID" || o.status === "FULFILLING" || o.status === "FULFILLED";
  scanEl.hidden = !pending;
  timebar.hidden = !pending;
  saveBtn.hidden = !pending;
  saveHint.hidden = !pending;
  frame.classList.toggle("is-dim", !pending);
  done.hidden = !paid;
  if (paid && !done.innerHTML) done.innerHTML = icon("check");
  if (!paid) done.innerHTML = "";

  if (pending) {
    setPayStatus("", t("checkout.waiting"));
    const canSimulate = state.config.demoMode && o.paymentMode === "mock";
    setBtn(btn, { label: t(canSimulate ? "checkout.simulate" : "checkout.checkStatus") });
  } else if (o.status === "PAID" || o.status === "FULFILLING") {
    setPayStatus("ok", t(o.status === "PAID" ? "checkout.received" : "checkout.preparing"));
    setBtn(btn, { label: t("checkout.preparing"), loading: true });
  } else if (o.status === "EXPIRED") {
    setPayStatus("warn", t("checkout.expired"));
    setBtn(btn, { label: t("checkout.newQr") });
  } else if (o.status === "FULFILLED") {
    // Report is ready but loading it failed (e.g. network): let the user retry.
    setPayStatus("ok", t("toast.reportReady"));
    setBtn(btn, { label: t("checkout.checkStatus") });
  } else if (o.status === "FAILED") {
    setPayStatus("fail", `${t("checkout.failed")} ${o.ref}`);
    setBtn(btn, { label: t("checkout.checkStatus"), disabled: true });
  }

  // Feedback only on transitions, not on every poll.
  if (state.lastOrderStatus !== o.status) {
    const prev = state.lastOrderStatus;
    state.lastOrderStatus = o.status;
    if (prev === "PENDING" && paid) {
      haptic("success");
      toast(t("toast.paid"), { kind: "ok" });
    } else if (prev && o.status === "EXPIRED") {
      haptic("warn");
    } else if (prev && o.status === "FAILED") {
      haptic("error");
    }
  }
}

function renderCheckoutView(order) {
  $("#pay-usd").textContent = usdFromCents(order.amount.usdCents);
  $("#pay-khr").textContent = order.amount.khr ? "≈ " + khr(order.amount.khr) : "";
  $("#pay-ref").textContent = order.ref;
  $("#copy-ref").dataset.copy = order.ref;
  $("#pay-mode-pill").textContent = order.paymentMode === "mock" ? "DEMO" : "KHQR";
  $("#qr-code").innerHTML = renderQrSvg(order.khqr.payload, { quietZone: 4 });
  state.lastOrderStatus = null;
  renderCheckoutState();
}

async function pollOrderStatusOnce() {
  const o = state.order;
  if (!o || state.step !== 3 || state.pollInFlight) return;
  state.pollInFlight = true;

  try {
    const st = await getOrderStatus(o.orderId, o.token);
    if (!state.order || state.order.orderId !== o.orderId || state.step !== 3) return;

    o.status = st.status;
    renderCheckoutState();

    if (st.status === "FULFILLED" && st.reportReady) {
      stopPolling();
      stopPayTimer();
      clearPendingOrder();
      saveUnlocked({ vin: o.vin, orderId: o.orderId, token: o.token, ref: o.ref });
      const rep = await getReport(o.orderId, o.token);
      state.report = rep;
      renderRecent();
      renderReport();
      goTo(4);
      toast(t("toast.reportReady"), { kind: "ok" });
      verdictHaptic(rep.verdict);
      return;
    }

    if (st.status === "EXPIRED") {
      stopPayTimer();
      // A KHQR paid just before expiry can still be confirmed by the bank a
      // little later: keep polling until the server's grace window ends.
      const inGrace = o.paymentMode === "bakong" && st.lateGraceUntil && Date.now() < st.lateGraceUntil;
      if (!inGrace) {
        stopPolling();
        clearPendingOrder();
      }
    } else if (st.status === "FAILED") {
      stopPolling();
      stopPayTimer();
    }
  } catch (err) {
    // Keep polling on transient network hiccups, surface message in status bar
    if (state.step === 3) setPayStatus("warn", t(mapApiErrorToKey(err)));
  } finally {
    state.pollInFlight = false;
  }
}

function startPolling() {
  stopPolling();
  state.pollTimer = setInterval(pollOrderStatusOnce, POLL_INTERVAL_MS);
}

function showLiveNotice() {
  const notice = $("#checkout-notice");
  notice.hidden = false;
  replayClass(notice, "is-entering");
  haptic("warn");
  notice.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

async function openCheckout() {
  const goBtn = $("#go-checkout");
  if (!state.vin) return;

  // Real VIN with no live broker: no order, no KHQR, just a clear notice.
  if (state.preview?.vin === state.vin && state.preview.reportAvailable === false) {
    showLiveNotice();
    return;
  }

  setBtn(goBtn, { loading: true });

  try {
    const created = await createCheckout(state.vin, getLang());
    const order = {
      vin: state.vin,
      orderId: created.orderId,
      token: created.accessToken,
      ref: created.ref,
      khqr: created.khqr,
      amount: created.amount,
      expiresAt: created.expiresAt,
      paymentMode: created.paymentMode,
      status: "PENDING"
    };
    state.order = order;
    savePendingOrder(order);
    renderCheckoutView(order);
    goTo(3);
    startPayTimer(order.expiresAt);
    startPolling();
  } catch (err) {
    if (err instanceof ApiError && err.code === "REPORTS_NOT_CONNECTED") {
      showLiveNotice();
      return;
    }
    setVinErrorKey(mapApiErrorToKey(err));
    goTo(1);
  } finally {
    setBtn(goBtn, { loading: false });
  }
}

async function resumePendingOrder(pending) {
  state.vin = pending.vin;
  state.order = {
    ...pending,
    status: Date.now() > pending.expiresAt ? "EXPIRED" : "PENDING"
  };
  renderCheckoutView(state.order);
  goTo(3);
  startPayTimer(state.order.expiresAt);
  startPolling();
  await pollOrderStatusOnce();
}

async function saveQrImage() {
  const o = state.order;
  if (!o?.khqr?.payload) return;
  const svg = renderQrSvg(o.khqr.payload, { quietZone: 4 });
  const ok = await downloadSvgAsPng(svg, `VinLarn-${o.ref || "KHQR"}.png`);
  if (ok) {
    haptic("success");
    toast(t("toast.qrSaved"), { kind: "ok" });
  } else {
    haptic("error");
    toast(t("err.generic"), { kind: "error" });
  }
}

/* ── report screen ──────────────────────── */

function verdictHaptic(verdict) {
  haptic({ pass: "success", fail: "error", warn: "warn" }[verdict] || "tap");
}

function renderFlags(v, lang) {
  return v.flags
    .map(
      (f) => `<li>
        <div class="flag-item">
          <span class="flag-icon is-${esc(f.severity)}" aria-hidden="true">${icon(SEVERITY_ICON[f.severity] || "help")}</span>
          <span class="flag-body">
            <span class="flag-head">
              <span class="flag-name">${esc(t(`flag.${f.key}`))}</span>
              ${has(f.usValue) ? `<span class="pill pill-${esc(f.severity)}">${esc(f.usValue)}</span>` : ""}
            </span>
            <span class="flag-note">${esc(f.note?.[lang] ?? f.note?.en ?? "")}</span>
          </span>
        </div>
      </li>`
    )
    .join("");
}

function brandTone(brand) {
  if (!has(brand)) return "pass";
  const b = String(brand).toLowerCase();
  if (b === "clean" || b === "none") return "pass";
  if (/salvage|flood|junk|total|dismantl|non-?repairable|odometer|not actual/.test(b)) return "fail";
  return "warn";
}

function renderTitleTimeline(v) {
  const records = (v.title?.records || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
  if (!records.length) {
    return `<p class="flag-note">${esc(t("flag.clear"))}</p>`;
  }
  return `<ol class="timeline">
    ${records
      .map((r) => {
        const tone = brandTone(r.brand);
        const meta = [r.state, has(r.odometer) ? `${num(r.odometer)} ${t("odo.miles")}` : null].filter(Boolean).join(" · ");
        return `<li class="tl-item">
          <span class="tl-dot is-${tone}" aria-hidden="true"></span>
          <div>
            <div class="tl-top">
              <span class="tl-date">${esc(r.date)}</span>
              ${has(r.brand) ? `<span class="pill pill-${tone}">${esc(r.brand)}</span>` : ""}
            </div>
            <p class="tl-event">${esc(r.event)}</p>
            ${meta ? `<p class="tl-meta">${esc(meta)}</p>` : ""}
          </div>
        </li>`;
      })
      .join("")}
  </ol>`;
}

function odometerChart(readings) {
  const W = 400;
  const H = 170;
  const pad = { l: 34, r: 12, t: 18, b: 24 };
  const pts = readings
    .map((o) => ({ ...o, ts: new Date(o.date).getTime() }))
    .filter((o) => Number.isFinite(o.ts))
    .sort((a, b) => a.ts - b.ts);
  if (!pts.length) return "";

  const maxMi = Math.max(...pts.map((p) => p.miles), 1);
  const yMax = Math.ceil((maxMi * 1.1) / 10000) * 10000 || 10000;
  const t0 = pts[0].ts;
  const t1 = pts[pts.length - 1].ts;
  const span = Math.max(1, t1 - t0);
  const x = (ts) => (pts.length === 1 ? (pad.l + W - pad.r) / 2 : pad.l + ((ts - t0) / span) * (W - pad.l - pad.r));
  const y = (mi) => pad.t + (1 - mi / yMax) * (H - pad.t - pad.b);

  const grid = [0, 0.5, 1]
    .map((f) => {
      const gy = y(yMax * f);
      return `<line class="odo-grid" x1="${pad.l}" x2="${W - pad.r}" y1="${gy}" y2="${gy}"/>
        <text x="${pad.l - 6}" y="${gy + 4}" text-anchor="end">${compact(yMax * f)}</text>`;
    })
    .join("");

  const segs = pts
    .slice(1)
    .map((p, i) => {
      const a = pts[i];
      const cls = p.suspect ? "odo-line is-bad" : "odo-line";
      return `<line class="${cls}" x1="${x(a.ts)}" y1="${y(a.miles)}" x2="${x(p.ts)}" y2="${y(p.miles)}"${p.suspect ? ' style="stroke:var(--fail);stroke-dasharray:4 4"' : ""}/>`;
    })
    .join("");

  const dots = pts
    .map((p) => {
      const cx = x(p.ts);
      const cy = y(p.miles);
      return p.suspect
        ? `<circle class="odo-ring" cx="${cx}" cy="${cy}" r="9"/><circle class="odo-pt is-bad" cx="${cx}" cy="${cy}" r="4"/>
           <text class="is-bad" x="${Math.min(W - pad.r, Math.max(pad.l, cx))}" y="${cy - 14}" text-anchor="middle">${esc(num(p.miles))}</text>`
        : `<circle class="odo-pt" cx="${cx}" cy="${cy}" r="3.5"/>`;
    })
    .join("");

  const y0 = new Date(t0).getFullYear();
  const y1 = new Date(t1).getFullYear();
  const xLabels = `<text x="${pad.l}" y="${H - 6}" text-anchor="start">${y0}</text>${
    y1 !== y0 ? `<text x="${W - pad.r}" y="${H - 6}" text-anchor="end">${y1}</text>` : ""
  }`;

  return `<div class="odo-chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t("report.section.odometer"))}">${grid}${segs}${dots}${xLabels}</svg></div>`;
}

function renderOdometer(v) {
  const readings = v.odometer || [];
  if (!readings.length) {
    return `<p class="flag-note">${esc(t("flag.clear"))}</p>`;
  }
  const rows = readings
    .slice()
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .map(
      (o) => `<div class="odo-row ${o.suspect ? "is-bad" : ""}">
        <span class="odo-date mono">${esc(o.date)}</span>
        <span class="odo-src">${o.suspect ? `<span class="pill pill-fail">${esc(t("report.odo.suspect"))}</span>` : esc(o.source || "")}</span>
        <span class="odo-mi">${esc(num(o.miles))}</span>
      </div>`
    )
    .join("");
  return `${odometerChart(readings)}<div class="odo-list">${rows}</div>`;
}

function renderAuctionSection(v) {
  if (!v.auction) return "";
  return `<section class="rep-section">
    <p class="section-label">${esc(t("report.section.auction"))}</p>
    <div class="card">
      <div class="spec-grid">
        ${specCell("auction.condition", v.auction.condition)}
        ${specCell("auction.lastSale", has(v.auction.lastSalePrice) ? usd(v.auction.lastSalePrice) : "—")}
        ${specCell("auction.photos", has(v.auction.photoCount) ? String(v.auction.photoCount) : "—")}
        ${specCell("auction.saleDate", v.auction.lastSaleDate)}
      </div>
    </div>
  </section>`;
}

function renderReport() {
  const v = state.report;
  if (!v) return;

  const lang = getLang();
  const vv = v.vehicle || {};
  const verdict = ["pass", "fail", "warn", "unknown"].includes(v.verdict) ? v.verdict : "unknown";
  const verdictIcon = { pass: "shield", fail: "shieldX", warn: "alert", unknown: "help" }[verdict];
  const ref = v.meta?.orderRef || "—";
  const generated = formatDateTime(v.meta?.generatedAt, lang);
  const dataAsOf = formatDateTime(v.dataAsOf, lang);
  const summarySourceKey =
    v.summary?.source === "llm" ? "report.summary.source.llm" : "report.summary.source.template";

  const flags = Array.isArray(v.flags) ? v.flags : [];
  const issues = flags.filter((f) => f.severity === "fail" || f.severity === "warn").length;
  const records = v.title?.records?.length ?? 0;
  const readings = v.odometer?.length ?? 0;
  const mileageStr = has(vv.mileage) ? num(vv.mileage) : "—";

  $("#report-body").innerHTML = `
    <div class="panel-head">
      <h1 class="h1">${esc(t("report.title"))}</h1>
    </div>

    <div class="verdict is-${verdict}">
      <div class="verdict-top">
        <span class="verdict-icon" aria-hidden="true">${icon(verdictIcon)}</span>
        <div>
          <span class="verdict-title">${esc(t(`report.verdict.${verdict}`))}</span>
          <span class="verdict-sub">${esc(vehicleName(vv) || v.vin)}</span>
          <span class="veh-vin-row"><span class="veh-vin">${esc(v.vin)}</span>${copyBtn(v.vin, "report.copyVin")}</span>
        </div>
      </div>
      <div class="stats">
        <div class="stat"><div class="stat-k">${esc(t("report.stat.issues"))}</div><div class="stat-v">${esc(issues)}</div></div>
        <div class="stat"><div class="stat-k">${esc(t("report.stat.mileage"))}</div><div class="stat-v">${esc(mileageStr)}</div></div>
        <div class="stat"><div class="stat-k">${esc(t("report.stat.state"))}</div><div class="stat-v">${esc(v.title?.state || "—")}</div></div>
        <div class="stat"><div class="stat-k">${esc(t("report.stat.records"))}</div><div class="stat-v">${esc(records)}</div></div>
      </div>
    </div>

    <section class="rep-section">
      <p class="section-label">${esc(t("report.section.flags"))}<span class="aside mono">${esc(flags.length)}</span></p>
      <div class="card card-flush">
        <ul class="flag-list">${renderFlags(v, lang)}</ul>
      </div>
    </section>

    <section class="rep-section">
      <p class="section-label">${esc(t("report.section.odometer"))}<span class="aside">${esc(tf("report.odo.readings", { n: readings }))}</span></p>
      <div class="card">${renderOdometer(v)}</div>
    </section>

    <section class="rep-section">
      <p class="section-label">${esc(t("report.section.title"))}<span class="aside mono">${esc(v.title?.state || "—")}</span></p>
      <div class="card">${renderTitleTimeline(v)}</div>
    </section>

    ${renderAuctionSection(v)}

    <section class="rep-section">
      <p class="section-label">${esc(t("report.section.summary"))}</p>
      <div class="card">
        <p class="summary-text">${esc(v.summary?.[lang] ?? v.summary?.en ?? "")}</p>
        <p class="summary-source">${icon(v.summary?.source === "llm" ? "sparkle" : "doc", "ico-sm")}<span>${esc(t(summarySourceKey))}</span></p>
      </div>
      <p class="rep-note">${icon("info", "ico-sm")}<span>${esc(t("report.note.absence"))}</span></p>
    </section>

    <section class="rep-section">
      <p class="section-label">${esc(t("report.section.meta"))}</p>
      <div class="card">
        <div class="spec-grid">
          ${specCell("spec.make", vv.make)}
          ${specCell("spec.model", [vv.model, vv.trim].filter(Boolean).join(" ") || null)}
          ${specCell("spec.year", vv.year)}
          ${specCell("spec.body", vv.body)}
          ${specCell("spec.engine", vv.engine)}
          ${specCell("spec.drive", vv.drive)}
          ${specCell("spec.origin", vv.origin)}
          ${specCell("spec.mileage", has(vv.mileage) ? num(vv.mileage) + " " + t("odo.miles") : "—")}
        </div>
        <div class="rep-meta">
          <div class="rep-meta-row"><span>${esc(t("report.meta.source"))}</span><span class="mono">${esc(v.source)}</span></div>
          <div class="rep-meta-row"><span>${esc(t("report.meta.dataAsOf"))}</span><span class="mono">${esc(dataAsOf)}</span></div>
          <div class="rep-meta-row"><span>${esc(t("report.meta.ref"))}</span><span class="mono">${esc(ref)}</span></div>
          <div class="rep-meta-row"><span>${esc(t("report.meta.generated"))}</span><span class="mono">${esc(generated)}</span></div>
        </div>
      </div>
    </section>

    <div class="rep-actions">
      <button class="btn btn-primary" type="button" id="report-new">${icon("search")}<span>${esc(t("report.newSearch"))}</span></button>
      <button class="btn btn-secondary" type="button" id="report-print">${icon("print")}<span>${esc(t("report.print"))}</span></button>
    </div>`;
}

/* ── event wiring ───────────────────────── */

async function submitVin(rawVin) {
  if (state.vinLoading) return;
  const raw = rawVin ?? $("#vin-input").value;
  const result = validateVin(raw);

  if (!result.ok) {
    setVinErrorKey(`search.err.${result.reason}`);
    $("#vin-input").focus();
    return;
  }

  setVinErrorKey(null);
  $("#vin-input").value = result.vin;
  updateVinUi();
  $("#vin-input").blur();

  // openPreview loads the report directly when the VIN is already unlocked.
  await openPreview(result.vin);
}

async function handlePayAction() {
  const o = state.order;
  if (!o) return;

  if (o.status === "FULFILLED") {
    // Already unlocked; openPreview loads the report via vinlarn.unlocked.
    await openPreview(o.vin);
    return;
  }

  if (o.status === "EXPIRED") {
    clearPendingOrder();
    await openCheckout();
    return;
  }

  const btn = $("#pay-done");
  if (state.config.demoMode && o.paymentMode === "mock") {
    setBtn(btn, { loading: true });
    try {
      await devConfirm(o.orderId, o.token);
      o.status = "PAID";
      renderCheckoutState();
      await pollOrderStatusOnce();
    } catch (err) {
      setPayStatus("warn", t(mapApiErrorToKey(err)));
      haptic("error");
      setBtn(btn, { loading: false });
    }
  } else {
    setBtn(btn, { loading: true });
    await pollOrderStatusOnce();
    if (state.order?.status === "PENDING") setBtn(btn, { loading: false });
  }
}

async function handlePaste() {
  const text = await readClipboard();
  if (text === null) {
    toast(t("toast.pasteFail"), { kind: "info" });
    $("#vin-input").focus();
    return;
  }
  const vin = normalizeVin(text).slice(0, 17);
  if (!vin) {
    toast(t("toast.pasteEmpty"), { kind: "warn" });
    return;
  }
  $("#vin-input").value = vin;
  setVinErrorKey(null);
  updateVinUi();
}

async function handleCopy(btn) {
  const ok = await copyText(btn.dataset.copy || "");
  if (ok) {
    toast(t("toast.copied"), { kind: "ok", ms: 1600 });
    const prev = btn.innerHTML;
    btn.classList.add("is-done");
    btn.innerHTML = icon("check", "ico-sm");
    setTimeout(() => {
      btn.classList.remove("is-done");
      btn.innerHTML = prev;
    }, 1400);
  } else {
    haptic("error");
    toast(t("toast.copyFail"), { kind: "error" });
  }
}

/** Static icons in index.html are injected once, before i18n runs. */
function mountStaticIcons() {
  $$("#trust-list li[data-icon]").forEach((li) => li.insertAdjacentHTML("afterbegin", icon(li.dataset.icon)));
  $("#vin-clear").innerHTML = icon("clear");
  $("#vin-paste").innerHTML = icon("paste");
  $("#copy-ref").innerHTML = icon("copy", "ico-sm");
  $("#checkout-notice").insertAdjacentHTML("afterbegin", icon("info", "ico-sm"));
  $("#save-qr").innerHTML = `${icon("download")}<span data-i18n="checkout.saveQr"></span>`;
  $$("[data-back]").forEach((b) => {
    const key = b.getAttribute("data-i18n");
    b.removeAttribute("data-i18n");
    b.innerHTML = `${icon("back", "ico-sm")}<span data-i18n="${key}"></span>`;
  });
}

async function init() {
  mountStaticIcons();
  buildPlate();
  initI18n();
  // Trigger localStorage migration early
  getUnlockedList();

  try {
    state.config = await getConfig();
  } catch {
    // Server down at boot: keep defaults, hide demo chips until reachable
    state.config.demoMode = false;
  }

  renderExamples();
  renderRecent();
  updateVinUi();
  goTo(1);

  const input = $("#vin-input");
  const form = $("#vin-form");

  input.addEventListener("input", () => {
    const cleaned = normalizeVin(input.value);
    if (cleaned !== input.value) {
      input.value = cleaned;
      input.setSelectionRange(cleaned.length, cleaned.length);
    }
    if (state.vinErrorKey) setVinErrorKey(null);
    updateVinUi();
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    submitVin();
  });

  $("#vin-paste").addEventListener("click", handlePaste);
  $("#vin-clear").addEventListener("click", () => {
    input.value = "";
    setVinErrorKey(null);
    updateVinUi();
    input.focus();
  });

  $("#example-chips").addEventListener("click", (e) => {
    const chip = e.target.closest("[data-vin]");
    if (!chip) return;
    input.value = chip.dataset.vin;
    updateVinUi();
    submitVin(chip.dataset.vin);
  });

  $("#recent-list").addEventListener("click", (e) => {
    const item = e.target.closest("[data-vin]");
    if (!item) return;
    openPreview(item.dataset.vin);
  });

  $("#clear-recent").addEventListener("click", () => {
    writeJson(LS_RECENT, []);
    renderRecent();
    toast(t("toast.recentCleared"), { kind: "info", ms: 1600 });
  });

  $("#go-checkout").addEventListener("click", openCheckout);
  $("#pay-done").addEventListener("click", handlePayAction);
  $("#save-qr").addEventListener("click", saveQrImage);

  // Light tap feedback on every control.
  document.addEventListener(
    "pointerdown",
    (e) => {
      const el = e.target.closest(".btn, .chip, .recent-item, .icon-btn, .lang-btn, .link-btn");
      if (el && !el.disabled) haptic(el.classList.contains("lang-btn") ? "select" : "tap");
    },
    { passive: true }
  );

  document.addEventListener("click", (e) => {
    const copy = e.target.closest("[data-copy]");
    if (copy) {
      handleCopy(copy);
      return;
    }

    const back = e.target.closest("[data-back]");
    if (back) {
      const target = back.dataset.back;
      if (target === "search") {
        renderRecent();
        goTo(1);
      } else if (target === "preview") {
        if (state.preview) {
          renderPreview();
          goTo(2);
        } else {
          goTo(1);
        }
      }
      return;
    }

    if (e.target.closest("#report-new")) {
      input.value = "";
      setVinErrorKey(null);
      updateVinUi();
      renderRecent();
      state.vin = "";
      state.preview = null;
      state.report = null;
      Promise.resolve(goTo(1)).then(() => input.focus());
      return;
    }

    if (e.target.closest("#report-print")) {
      window.print();
    }
  });

  document.addEventListener("vinlarn:langchange", () => {
    renderExamples();
    renderRecent();
    updateVinUi();
    setBtn($("#vin-submit"), { label: t(state.vinLoading ? "search.checking" : "search.button"), loading: state.vinLoading });
    if (state.vinErrorKey) $("#vin-msg").innerHTML = icon("alert", "ico-sm") + `<span>${esc(vinErrorText())}</span>`;
    renderPreviewStatic(state.preview?.price || state.config.price);
    if (state.preview) renderPreview();
    if (state.order) renderCheckoutState();
    if (state.report) renderReport();
  });

  // Resume pending checkout after page reload
  const pending = getPendingOrder();
  if (pending) {
    await resumePendingOrder(pending);
  }
}

init();
