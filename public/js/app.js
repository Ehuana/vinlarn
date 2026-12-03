/* ═══════════════════════════════════════════
   public/js/app.js — UI state machine & rendering
   Flow: search → preview → checkout → report
   Backed by /api/* Pages Functions.
   ═══════════════════════════════════════════ */

import { initI18n, t, getLang } from "./i18n.js";
import { normalizeVin, validateVin } from "./vin-utils.js";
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

/* ── constants ──────────────────────────── */

const LS_RECENT = "vinlarn.recent";
const LS_UNLOCKED = "vinlarn.unlocked";
const LS_PENDING = "vinlarn.pending";
const MAX_RECENT = 5;
const MAX_UNLOCKED = 20;
const POLL_INTERVAL_MS = 3000;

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
  vinErrorKey: null
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const usdFromCents = (cents) =>
  "$" + (Number(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usd = (n) =>
  "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (n) => Number(n).toLocaleString("en-US");
const khr = (n) => num(n) + " ៛";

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
  return `<div class="veh-cell">
    <div class="veh-cell-k">${esc(t(labelKey))}</div>
    <div class="veh-cell-v">${esc(value !== null && value !== undefined && value !== "" ? value : "—")}</div>
  </div>`;
}

function mapApiErrorToKey(err) {
  if (!(err instanceof ApiError)) return "err.generic";
  if (err.code === "INVALID_VIN") {
    return (
      {
        length: "search.err.length",
        chars: "search.err.chars",
        checkdigit: "search.err.checkdigit"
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

function goTo(step) {
  state.step = step;
  Object.entries(PANELS).forEach(([name, n]) => {
    const panel = $(`#panel-${name}`);
    if (panel) panel.hidden = n !== step;
  });

  $$(".progress-seg").forEach((seg, i) => {
    const n = i + 1;
    seg.classList.toggle("is-done", n < step);
    seg.classList.toggle("is-active", n === step);
  });

  $("#progress").setAttribute("aria-valuenow", String(step));
  window.scrollTo(0, 0);

  if (step !== 3) {
    stopPayTimer();
    stopPolling();
  }
}

/* ── search screen ──────────────────────── */

function renderExamples() {
  const block = $("#examples-block");
  if (!state.config.demoMode) {
    block.hidden = true;
    return;
  }
  block.hidden = false;
  const lang = getLang();
  const wrap = $("#example-chips");
  wrap.innerHTML = EXAMPLE_VINS.map(
    (ex) => `<button class="chip" type="button" data-vin="${esc(ex.vin)}">
      <span class="chip-vin">${esc(ex.vin)}</span>
      <span class="chip-name">${esc(ex.label[lang] ?? ex.label.en)}</span>
    </button>`
  ).join("");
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
    .map(
      (r) => `<li>
        <button class="recent-item" type="button" data-vin="${esc(r.vin)}">
          <span class="recent-main">
            <span class="recent-vin">${esc(r.vin)}</span>
            <span class="recent-name">${esc(r.name || "")}</span>
          </span>
          <span class="recent-arrow">${findUnlocked(r.vin) ? "→" : "›"}</span>
        </button>
      </li>`
    )
    .join("");
}

function setVinErrorKey(key) {
  state.vinErrorKey = key || null;
  const msg = $("#vin-msg");
  const input = $("#vin-input");
  if (!key) {
    msg.textContent = "";
    input.setAttribute("aria-invalid", "false");
    return;
  }
  msg.textContent = t(key);
  input.setAttribute("aria-invalid", "true");
}

function setSubmitLoading(loading) {
  state.vinLoading = loading;
  const btn = $("#vin-submit");
  btn.disabled = loading;
  btn.classList.toggle("is-loading", loading);
  btn.textContent = t(loading ? "search.checking" : "search.button");
}

function updateVinCount() {
  const el = $("#vin-count");
  const len = normalizeVin($("#vin-input").value).length;
  el.textContent = `${len}/17`;
  el.classList.toggle("is-ok", len === 17);
  el.classList.toggle("is-bad", len > 0 && len !== 17);
}

/* ── preview screen ─────────────────────── */

function renderPreview() {
  const p = state.preview;
  if (!p) return;

  const vv = p.vehicle || {};
  const sections = Array.isArray(p.availability?.sections) ? p.availability.sections : [];
  const price = p.price || state.config.price;

  $("#preview-vehicle").innerHTML = `<div class="veh">
    <div class="veh-top">
      <div class="veh-title">
        <span class="veh-name">${esc(vehicleName(vv) || p.vin)}</span>
        <span class="veh-vin">${esc(p.vin)}</span>
      </div>
      <span class="pill pill-neutral">${esc(sections.length)} ${esc(t("preview.findings"))}</span>
    </div>
    <div class="veh-grid">
      ${specCell("spec.year", vv.year)}
      ${specCell("spec.body", vv.body)}
      ${specCell("spec.engine", vv.engine)}
      ${specCell("spec.drive", vv.drive)}
      ${specCell("spec.origin", vv.origin)}
      ${specCell("spec.mileage", vv.mileage !== null && vv.mileage !== undefined ? num(vv.mileage) + " " + t("odo.miles") : "—")}
    </div>
  </div>`;

  $("#preview-count").textContent = String(sections.length);

  $("#preview-locked").innerHTML = sections
    .map(
      (secKey) => `<li>
        <div class="locked-item">
          <span class="lock-icon" aria-hidden="true">▮</span>
          <span class="locked-text">
            <span class="locked-name">${esc(t(`flag.${secKey}`))}</span>
            <span class="locked-sub">${esc(t("preview.lockedHint"))}</span>
          </span>
        </div>
      </li>`
    )
    .join("");

  $("#preview-includes").innerHTML = [1, 2, 3, 4, 5]
    .map((i) => `<li>${esc(t(`preview.include.${i}`))}</li>`)
    .join("");

  $("#price-usd").textContent = usdFromCents(price.usdCents);
  $("#price-khr").textContent = price.khr ? khr(price.khr) : "";
}

async function openPreview(vin, previewData = null) {
  state.vin = vin;

  // If this VIN is already unlocked in localStorage, fetch the report from server
  const unlocked = findUnlocked(vin);
  if (unlocked) {
    try {
      const rep = await getReport(unlocked.orderId, unlocked.token);
      state.report = rep;
      renderReport();
      goTo(4);
      return;
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 404)) {
        removeUnlocked(vin);
      } else {
        setVinErrorKey(mapApiErrorToKey(err));
        goTo(1);
        return;
      }
    }
  }

  let data = previewData;
  if (!data) {
    setSubmitLoading(true);
    try {
      data = await getPreview(vin);
    } catch (err) {
      setVinErrorKey(mapApiErrorToKey(err));
      goTo(1);
      return;
    } finally {
      setSubmitLoading(false);
    }
  }

  if (!data.availability?.hasRecords) {
    setVinErrorKey("err.noRecords");
    goTo(1);
    return;
  }

  state.preview = data;
  addRecent(vin, data.vehicle);
  renderRecent();
  renderPreview();
  goTo(2);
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
  const tick = () => {
    const left = Math.max(0, Math.round((expiresAt - Date.now()) / 1000));
    const mm = String(Math.floor(left / 60)).padStart(2, "0");
    const ss = String(left % 60).padStart(2, "0");
    const el = $("#pay-timer");
    if (el) el.textContent = `${mm}:${ss}`;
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

function renderCheckoutState() {
  const o = state.order;
  if (!o) return;

  const statusEl = $("#pay-status");
  const scanEl = $("#pay-scan");
  const btn = $("#pay-done");
  const demoNote = $("#checkout-demo-note");

  demoNote.hidden = o.paymentMode !== "mock";

  statusEl.className = "pay-status";
  statusEl.hidden = false;

  if (o.status === "PENDING") {
    scanEl.hidden = false;
    statusEl.textContent = t("checkout.waiting");
    btn.disabled = false;
    btn.classList.remove("is-loading");
    const canSimulate = state.config.demoMode && o.paymentMode === "mock";
    btn.textContent = t(canSimulate ? "checkout.simulate" : "checkout.checkStatus");
  } else if (o.status === "PAID" || o.status === "FULFILLING") {
    scanEl.hidden = true;
    statusEl.textContent = t(o.status === "PAID" ? "checkout.received" : "checkout.preparing");
    btn.disabled = true;
    btn.classList.add("is-loading");
    btn.textContent = t("checkout.preparing");
  } else if (o.status === "EXPIRED") {
    scanEl.hidden = true;
    statusEl.classList.add("is-warn");
    statusEl.textContent = t("checkout.expired");
    btn.disabled = false;
    btn.classList.remove("is-loading");
    btn.textContent = t("checkout.newQr");
  } else if (o.status === "FULFILLED") {
    // Report is ready but loading it failed (e.g. network): let the user retry.
    scanEl.hidden = true;
    btn.disabled = false;
    btn.classList.remove("is-loading");
    btn.textContent = t("checkout.checkStatus");
  } else if (o.status === "FAILED") {
    scanEl.hidden = true;
    statusEl.classList.add("is-fail");
    statusEl.textContent = `${t("checkout.failed")} ${o.ref}`;
    btn.disabled = true;
    btn.classList.remove("is-loading");
    btn.textContent = t("checkout.checkStatus");
  }
}

function renderCheckoutView(order) {
  $("#pay-usd").textContent = usdFromCents(order.amount.usdCents);
  $("#pay-khr").textContent = order.amount.khr ? khr(order.amount.khr) : "";
  $("#pay-ref").textContent = order.ref;
  $("#qr-code").innerHTML = renderQrSvg(order.khqr.payload, { quietZone: 4 });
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
    if (state.step === 3) {
      const statusEl = $("#pay-status");
      statusEl.hidden = false;
      statusEl.className = "pay-status is-warn";
      statusEl.textContent = t(mapApiErrorToKey(err));
    }
  } finally {
    state.pollInFlight = false;
  }
}

function startPolling() {
  stopPolling();
  state.pollTimer = setInterval(pollOrderStatusOnce, POLL_INTERVAL_MS);
}

async function openCheckout() {
  const goBtn = $("#go-checkout");
  if (!state.vin) return;

  goBtn.disabled = true;
  goBtn.classList.add("is-loading");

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
    setVinErrorKey(mapApiErrorToKey(err));
    goTo(1);
  } finally {
    goBtn.disabled = false;
    goBtn.classList.remove("is-loading");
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

/* ── report screen ──────────────────────── */

function renderFlags(v, lang) {
  return v.flags
    .map(
      (f) => `<li>
        <div class="flag-item">
          <span class="flag-dot is-${esc(f.severity)}" aria-hidden="true"></span>
          <span class="flag-body">
            <span class="flag-title">
              <span>${esc(f.note[lang] ?? f.note.en)}</span>
              <span class="flag-val is-${esc(f.severity)}">${esc(f.usValue)}</span>
            </span>
          </span>
        </div>
      </li>`
    )
    .join("");
}

function renderTitleTable(v) {
  const records = v.title?.records || [];
  if (!records.length) {
    return `<p class="locked-hint">${esc(t("flag.clear"))}</p>`;
  }
  return `<div class="dt-wrap">
    <table class="dt">
      <thead>
        <tr>
          <th>${esc(t("table.date"))}</th>
          <th>${esc(t("table.state"))}</th>
          <th>${esc(t("table.event"))}</th>
          <th>${esc(t("table.brand"))}</th>
          <th>${esc(t("table.odometer"))}</th>
        </tr>
      </thead>
      <tbody>
        ${records
          .map(
            (r) => `<tr>
              <td class="mono">${esc(r.date)}</td>
              <td>${esc(r.state ?? "—")}</td>
              <td>${esc(r.event)}</td>
              <td>${esc(r.brand ?? "—")}</td>
              <td class="mono">${esc(r.odometer !== null && r.odometer !== undefined ? num(r.odometer) : "—")}</td>
            </tr>`
          )
          .join("")}
      </tbody>
    </table>
  </div>`;
}

function renderOdometer(v) {
  const readings = v.odometer || [];
  if (!readings.length) {
    return `<p class="flag-note">${esc(t("flag.clear"))}</p>`;
  }
  const max = Math.max(...readings.map((o) => o.miles), 1);
  return `<div class="odo">
    ${readings
      .map((o) => {
        const pct = Math.max(2, Math.round((o.miles / max) * 100));
        return `<div class="odo-row ${o.suspect ? "is-bad" : ""}">
          <span class="odo-date mono">${esc(o.date)}</span>
          <span class="odo-bar"><span class="odo-fill ${o.suspect ? "is-bad" : ""}" style="width:${pct}%"></span></span>
          <span class="odo-mi"><span class="mono">${esc(num(o.miles))}</span> <span class="odo-unit">${esc(t("odo.miles"))}</span></span>
        </div>`;
      })
      .join("")}
  </div>`;
}

function renderAuctionSection(v) {
  if (!v.auction) return "";
  return `<div class="rep-section">
    <p class="rep-section-title">${esc(t("report.section.auction"))}</p>
    <div class="card">
      <div class="veh-grid">
        ${specCell("auction.condition", v.auction.condition)}
        ${specCell("auction.lastSale", v.auction.lastSalePrice !== null && v.auction.lastSalePrice !== undefined ? usd(v.auction.lastSalePrice) : "—")}
        ${specCell("auction.photos", v.auction.photoCount !== null && v.auction.photoCount !== undefined ? String(v.auction.photoCount) : "—")}
        ${specCell("auction.saleDate", v.auction.lastSaleDate)}
      </div>
    </div>
  </div>`;
}

function renderReport() {
  const v = state.report;
  if (!v) return;

  const lang = getLang();
  const vv = v.vehicle || {};
  const verdictKey =
    {
      pass: "report.verdict.pass",
      fail: "report.verdict.fail",
      warn: "report.verdict.warn",
      unknown: "report.verdict.unknown"
    }[v.verdict] || "report.verdict.unknown";
  const icon = { pass: "✓", fail: "!", warn: "!", unknown: "?" }[v.verdict] || "?";
  const ref = v.meta?.orderRef || "—";
  const generated = formatDateTime(v.meta?.generatedAt, lang);
  const dataAsOf = formatDateTime(v.dataAsOf, lang);
  const summarySourceKey =
    v.summary?.source === "llm" ? "report.summary.source.llm" : "report.summary.source.template";

  const mileageStr =
    vv.mileage !== null && vv.mileage !== undefined ? num(vv.mileage) + " " + t("odo.miles") : "—";

  $("#report-body").innerHTML = `
    <div class="panel-head rep-head">
      <p class="eyebrow">${esc(t("report.eyebrow"))}</p>
      <h1 class="h1">${esc(t("report.title"))}</h1>
    </div>

    <div class="rep-banner is-${esc(v.verdict)}">
      <span class="rep-banner-icon" aria-hidden="true">${esc(icon)}</span>
      <span class="rep-banner-body">
        <span class="rep-banner-title">${esc(t(verdictKey))}</span>
        <span class="rep-banner-sub">${esc(vehicleName(vv) || v.vin)} · ${esc(v.vin)}</span>
      </span>
    </div>

    <div class="card">
      <div class="veh">
        <div class="veh-grid">
          ${specCell("spec.make", vv.make)}
          ${specCell("spec.model", [vv.model, vv.trim].filter(Boolean).join(" ") || null)}
          ${specCell("spec.year", vv.year)}
          ${specCell("spec.body", vv.body)}
          ${specCell("spec.engine", vv.engine)}
          ${specCell("spec.drive", vv.drive)}
          ${specCell("spec.origin", vv.origin)}
          ${specCell("spec.mileage", mileageStr)}
        </div>
      </div>
    </div>

    <div class="rep-section">
      <p class="rep-section-title">${esc(t("report.section.flags"))}</p>
      <div class="card card-flush">
        <ul class="flag-list">${renderFlags(v, lang)}</ul>
      </div>
    </div>

    <div class="rep-section">
      <p class="rep-section-title">
        <span>${esc(t("report.section.title"))}</span>
        <span class="mono">${esc(v.title?.state || "—")}</span>
      </p>
      <div class="card card-flush">${renderTitleTable(v)}</div>
    </div>

    <div class="rep-section">
      <p class="rep-section-title">
        <span>${esc(t("report.section.odometer"))}</span>
        <span>${vv.mileage !== null && vv.mileage !== undefined ? `<span class="mono">${esc(num(vv.mileage))}</span> ${esc(t("odo.miles"))}` : "—"}</span>
      </p>
      <div class="card">${renderOdometer(v)}</div>
    </div>

    ${renderAuctionSection(v)}

    <div class="rep-section">
      <p class="rep-section-title">${esc(t("report.section.summary"))}</p>
      <div class="card">
        <p class="summary-text">${esc(v.summary?.[lang] ?? v.summary?.en ?? "")}</p>
        <p class="summary-source">${esc(t(summarySourceKey))}</p>
      </div>
    </div>

    <p class="rep-note">${esc(t("report.note.absence"))}</p>

    <div class="rep-meta">
      <div class="rep-meta-row"><span>${esc(t("report.meta.vin"))}</span><span class="mono">${esc(v.vin)}</span></div>
      <div class="rep-meta-row"><span>${esc(t("report.meta.source"))}</span><span class="mono">${esc(v.source)}</span></div>
      <div class="rep-meta-row"><span>${esc(t("report.meta.dataAsOf"))}</span><span class="mono">${esc(dataAsOf)}</span></div>
      <div class="rep-meta-row"><span>${esc(t("report.meta.ref"))}</span><span class="mono">${esc(ref)}</span></div>
      <div class="rep-meta-row"><span>${esc(t("report.meta.generated"))}</span><span class="mono">${esc(generated)}</span></div>
    </div>

    <div class="rep-actions">
      <button class="btn btn-primary" type="button" id="report-new">${esc(t("report.newSearch"))}</button>
      <button class="btn btn-ghost" type="button" id="report-print">${esc(t("report.print"))}</button>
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
  updateVinCount();

  // If already unlocked locally, openPreview handles fetching the report directly
  if (findUnlocked(result.vin)) {
    await openPreview(result.vin);
    return;
  }

  setSubmitLoading(true);
  try {
    const preview = await getPreview(result.vin);
    if (!preview.availability?.hasRecords) {
      setVinErrorKey("err.noRecords");
      return;
    }
    await openPreview(result.vin, preview);
  } catch (err) {
    setVinErrorKey(mapApiErrorToKey(err));
  } finally {
    setSubmitLoading(false);
  }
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

  if (state.config.demoMode && o.paymentMode === "mock") {
    const btn = $("#pay-done");
    btn.disabled = true;
    btn.classList.add("is-loading");
    try {
      await devConfirm(o.orderId, o.token);
      o.status = "PAID";
      renderCheckoutState();
      await pollOrderStatusOnce();
    } catch (err) {
      const statusEl = $("#pay-status");
      statusEl.hidden = false;
      statusEl.className = "pay-status is-warn";
      statusEl.textContent = t(mapApiErrorToKey(err));
      btn.disabled = false;
      btn.classList.remove("is-loading");
    }
  } else {
    await pollOrderStatusOnce();
  }
}

async function init() {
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
  updateVinCount();
  goTo(1);

  const input = $("#vin-input");
  const form = $("#vin-form");

  input.addEventListener("input", () => {
    const cleaned = normalizeVin(input.value);
    if (cleaned !== input.value) {
      input.value = cleaned;
      input.setSelectionRange(cleaned.length, cleaned.length);
    }
    updateVinCount();
    if (input.getAttribute("aria-invalid") === "true") setVinErrorKey(null);
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    submitVin();
  });

  $("#example-chips").addEventListener("click", (e) => {
    const chip = e.target.closest("[data-vin]");
    if (!chip) return;
    $("#vin-input").value = chip.dataset.vin;
    updateVinCount();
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
  });

  $("#go-checkout").addEventListener("click", openCheckout);
  $("#pay-done").addEventListener("click", handlePayAction);

  document.addEventListener("click", (e) => {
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
      $("#vin-input").value = "";
      updateVinCount();
      setVinErrorKey(null);
      renderRecent();
      state.vin = "";
      state.preview = null;
      state.report = null;
      goTo(1);
      $("#vin-input").focus();
      return;
    }

    if (e.target.closest("#report-print")) {
      window.print();
    }
  });

  document.addEventListener("vinlarn:langchange", () => {
    renderExamples();
    renderRecent();
    if (state.vinLoading) $("#vin-submit").textContent = t("search.checking");
    if (state.vinErrorKey) $("#vin-msg").textContent = t(state.vinErrorKey);
    if (state.step === 2 && state.preview) renderPreview();
    if (state.step === 3 && state.order) renderCheckoutState();
    if (state.step === 4 && state.report) renderReport();
  });

  // Resume pending checkout after page reload
  const pending = getPendingOrder();
  if (pending) {
    await resumePendingOrder(pending);
  }
}

init();
