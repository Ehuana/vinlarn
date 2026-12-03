/* ═══════════════════════════════════════════
   js/app.js — UI state machine & rendering
   Flow: search → preview → checkout → report
   ═══════════════════════════════════════════ */

import { initI18n, t, getLang } from "./i18n.js";
import { normalizeVin, validateVin, fetchVpic } from "./vin-utils.js";
import { EXAMPLE_VINS, getMockVehicle } from "./mock-data.js";

/* ── constants ──────────────────────────── */

const PRICE = { usd: 2.99, khr: 12000 };
const LS_RECENT = "vinlarn.recent";
const LS_UNLOCKED = "vinlarn.unlocked";
const MAX_RECENT = 5;
const PAY_WINDOW_SEC = 600;

const state = {
  step: 1,
  vin: "",
  vehicle: null,
  enriched: null,
  payTimer: null,
  payEndsAt: 0
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const usd = (n) => "$" + Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (n) => Number(n).toLocaleString("en-US");
const khr = (n) => num(n) + " ៛";

/* ── storage ────────────────────────────── */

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
    /* storage full or blocked — prototype can proceed without it */
  }
}

const getRecent = () => readJson(LS_RECENT, []);
const getUnlocked = () => readJson(LS_UNLOCKED, []);

function addRecent(vin, vehicle) {
  const list = getRecent().filter((r) => r.vin !== vin);
  list.unshift({ vin, name: vehicleName(vehicle), at: Date.now() });
  writeJson(LS_RECENT, list.slice(0, MAX_RECENT));
}

function markUnlocked(vin) {
  const list = getUnlocked();
  if (!list.includes(vin)) {
    list.push(vin);
    writeJson(LS_UNLOCKED, list);
  }
}

const isUnlocked = (vin) => getUnlocked().includes(vin);

/* ── shared render helpers ──────────────── */

function vehicleName(vehicle) {
  if (!vehicle) return "";
  return [vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(" ");
}

function specCell(labelKey, value) {
  return `<div class="veh-cell">
    <div class="veh-cell-k">${esc(t(labelKey))}</div>
    <div class="veh-cell-v">${esc(value || "—")}</div>
  </div>`;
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

  if (step !== 3) stopPayTimer();
}

/* ── search screen ──────────────────────── */

function renderExamples() {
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
  const recent = getRecent().filter((r) => getMockVehicle(r.vin));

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
          <span class="recent-arrow">${isUnlocked(r.vin) ? "→" : "›"}</span>
        </button>
      </li>`
    )
    .join("");
}

function setVinMessage(reason) {
  const msg = $("#vin-msg");
  const input = $("#vin-input");
  if (!reason) {
    msg.textContent = "";
    input.setAttribute("aria-invalid", "false");
    return;
  }
  const key = { length: "search.err.length", chars: "search.err.chars", checkdigit: "search.err.checkdigit", unknown: "search.err.unknown" }[reason];
  msg.textContent = key ? t(key) : "";
  input.setAttribute("aria-invalid", "true");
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
  const v = state.vehicle;
  const vv = { ...v.vehicle, ...(state.enriched || {}) };

  $("#preview-vehicle").innerHTML = `<div class="veh">
    <div class="veh-top">
      <div class="veh-title">
        <span class="veh-name">${esc(vehicleName(vv))}</span>
        <span class="veh-vin">${esc(v.vin)}</span>
      </div>
      <span class="pill pill-neutral">${esc(v.flags.length)} ${esc(t("preview.findings"))}</span>
    </div>
    <div class="veh-grid">
      ${specCell("spec.year", vv.year)}
      ${specCell("spec.body", vv.body)}
      ${specCell("spec.engine", vv.engine)}
      ${specCell("spec.drive", vv.drive)}
      ${specCell("spec.origin", vv.origin)}
      ${specCell("spec.mileage", num(vv.mileage) + " " + t("odo.miles"))}
    </div>
  </div>`;

  $("#preview-count").textContent = String(v.flags.length);

  $("#preview-locked").innerHTML = v.flags
    .map(
      (f) => `<li>
        <div class="locked-item">
          <span class="lock-icon" aria-hidden="true">▮</span>
          <span class="locked-text">
            <span class="locked-name">${esc(t(`flag.${f.key}`))}</span>
            <span class="locked-sub">${esc(t("preview.lockedHint"))}</span>
          </span>
        </div>
      </li>`
    )
    .join("");

  $("#preview-includes").innerHTML = [1, 2, 3, 4].map((i) => `<li>${esc(t(`preview.include.${i}`))}</li>`).join("");

  $("#price-usd").textContent = usd(PRICE.usd);
  $("#price-khr").textContent = khr(PRICE.khr);
}

async function openPreview(vin, { skipEnrich = false } = {}) {
  const vehicle = getMockVehicle(vin);
  if (!vehicle) {
    setVinMessage("unknown");
    goTo(1);
    return;
  }

  state.vin = vin;
  state.vehicle = vehicle;
  state.enriched = null;

  if (isUnlocked(vin)) {
    renderReport();
    goTo(4);
    return;
  }

  renderPreview();
  goTo(2);

  if (!skipEnrich) enrichVehicle(vin);
}

async function enrichVehicle(vin) {
  const decoded = await fetchVpic(vin);
  if (!decoded || state.vin !== vin || state.step !== 2) return;

  const mock = state.vehicle.vehicle;
  const sameCar =
    (!decoded.make || decoded.make.toLowerCase() === String(mock.make).toLowerCase()) &&
    (!decoded.year || Number(decoded.year) === Number(mock.year));

  if (!sameCar) return;

  state.enriched = {
    body: decoded.bodyClass || mock.body,
    engine: decoded.engine || mock.engine,
    drive: decoded.driveType || mock.drive
  };
  renderPreview();
}

/* ── checkout screen ────────────────────── */

function renderQr(payload) {
  const host = $("#qr-code");
  const size = 41;
  const cells = [];
  let h = 2166136261;

  for (let i = 0; i < payload.length; i++) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }

  const inFinder = (x, y) =>
    (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (inFinder(x, y)) {
        const lx = x >= size - 7 ? x - (size - 7) : x;
        const ly = y >= size - 7 ? y - (size - 7) : y;
        const ring = lx === 0 || lx === 6 || ly === 0 || ly === 6;
        const core = lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4;
        if (ring || core) cells.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`);
        continue;
      }
      h ^= h << 13;
      h ^= h >>> 17;
      h ^= h << 5;
      h >>>= 0;
      if (h % 100 < 46) cells.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`);
    }
  }

  host.innerHTML = `<svg viewBox="0 0 ${size} ${size}" role="img" aria-label="KHQR payment code" shape-rendering="crispEdges">
    <rect width="${size}" height="${size}" fill="#FFFFFF"/>
    <g fill="#0F172A">${cells.join("")}</g>
  </svg>`;
}

function startPayTimer() {
  stopPayTimer();
  state.payEndsAt = Date.now() + PAY_WINDOW_SEC * 1000;

  const tick = () => {
    const left = Math.max(0, Math.round((state.payEndsAt - Date.now()) / 1000));
    const mm = String(Math.floor(left / 60)).padStart(2, "0");
    const ss = String(left % 60).padStart(2, "0");
    const el = $("#pay-timer");
    if (el) el.textContent = `${mm}:${ss}`;
    if (left <= 0) stopPayTimer();
  };

  tick();
  state.payTimer = setInterval(tick, 1000);
}

function stopPayTimer() {
  if (state.payTimer) {
    clearInterval(state.payTimer);
    state.payTimer = null;
  }
}

function openCheckout() {
  const ref = "VL-" + Date.now().toString(36).toUpperCase().slice(-6);

  $("#pay-usd").textContent = usd(PRICE.usd);
  $("#pay-khr").textContent = khr(PRICE.khr);
  $("#pay-ref").textContent = ref;
  renderQr(`vinlarn://pay?ref=${ref}&vin=${state.vin}&amount=${PRICE.usd}USD`);

  goTo(3);
  startPayTimer();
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
        ${v.title.records
          .map(
            (r) => `<tr>
              <td class="mono">${esc(r.date)}</td>
              <td>${esc(r.state)}</td>
              <td>${esc(r.event)}</td>
              <td>${esc(r.brand)}</td>
              <td class="mono">${esc(num(r.odometer))}</td>
            </tr>`
          )
          .join("")}
      </tbody>
    </table>
  </div>`;
}

function renderOdometer(v) {
  const max = Math.max(...v.odometer.map((o) => o.miles), 1);
  return `<div class="odo">
    ${v.odometer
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

function renderReport() {
  const v = state.vehicle;
  if (!v) return;

  const lang = getLang();
  const vv = v.vehicle;
  const verdictKey = { pass: "report.verdict.pass", fail: "report.verdict.fail", warn: "report.verdict.warn" }[v.verdict];
  const icon = { pass: "✓", fail: "!", warn: "!" }[v.verdict];
  const ref = "VL-" + v.vin.slice(-5);
  const generated = new Date().toLocaleString(lang === "km" ? "en-GB" : "en-US", {
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit"
  });

  $("#report-body").innerHTML = `
    <div class="panel-head rep-head">
      <p class="eyebrow">${esc(t("report.eyebrow"))}</p>
      <h1 class="h1">${esc(t("report.title"))}</h1>
    </div>

    <div class="rep-banner is-${esc(v.verdict)}">
      <span class="rep-banner-icon" aria-hidden="true">${esc(icon)}</span>
      <span class="rep-banner-body">
        <span class="rep-banner-title">${esc(t(verdictKey))}</span>
        <span class="rep-banner-sub">${esc(vehicleName(vv))} · ${esc(v.vin)}</span>
      </span>
    </div>

    <div class="card">
      <div class="veh">
        <div class="veh-grid">
          ${specCell("spec.make", vv.make)}
          ${specCell("spec.model", vv.model + (vv.trim ? " " + vv.trim : ""))}
          ${specCell("spec.year", vv.year)}
          ${specCell("spec.body", vv.body)}
          ${specCell("spec.engine", vv.engine)}
          ${specCell("spec.drive", vv.drive)}
          ${specCell("spec.origin", vv.origin)}
          ${specCell("spec.mileage", num(vv.mileage) + " " + t("odo.miles"))}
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
        <span class="mono">${esc(v.title.state)}</span>
      </p>
      <div class="card card-flush">${renderTitleTable(v)}</div>
    </div>

    <div class="rep-section">
      <p class="rep-section-title">
        <span>${esc(t("report.section.odometer"))}</span>
        <span><span class="mono">${esc(num(v.vehicle.mileage))}</span> ${esc(t("odo.miles"))}</span>
      </p>
      <div class="card">${renderOdometer(v)}</div>
    </div>

    <div class="rep-section">
      <p class="rep-section-title">${esc(t("report.section.auction"))}</p>
      <div class="card">
        <div class="veh-grid">
          ${specCell("auction.condition", v.auction.condition)}
          ${specCell("auction.lastSale", usd(v.auction.lastSalePrice))}
          ${specCell("auction.photos", String(v.auction.photoCount))}
          ${specCell("auction.saleDate", v.auction.lastSaleDate)}
        </div>
      </div>
    </div>

    <div class="rep-section">
      <p class="rep-section-title">${esc(t("report.section.summary"))}</p>
      <div class="card">
        <p class="summary-text">${esc(v.summary[lang] ?? v.summary.en)}</p>
      </div>
    </div>

    <div class="rep-meta">
      <div class="rep-meta-row"><span>${esc(t("report.meta.vin"))}</span><span class="mono">${esc(v.vin)}</span></div>
      <div class="rep-meta-row"><span>${esc(t("report.meta.source"))}</span><span class="mono">${esc(v.source)}</span></div>
      <div class="rep-meta-row"><span>${esc(t("report.meta.ref"))}</span><span class="mono">${esc(ref)}</span></div>
      <div class="rep-meta-row"><span>${esc(t("report.meta.generated"))}</span><span class="mono">${esc(generated)}</span></div>
    </div>

    <div class="rep-actions">
      <button class="btn btn-primary" type="button" id="report-new">${esc(t("report.newSearch"))}</button>
      <button class="btn btn-ghost" type="button" id="report-print">${esc(t("report.print"))}</button>
    </div>`;
}

/* ── event wiring ───────────────────────── */

function submitVin(rawVin) {
  const raw = rawVin ?? $("#vin-input").value;
  const result = validateVin(raw);

  if (!result.ok) {
    setVinMessage(result.reason);
    $("#vin-input").focus();
    return;
  }

  setVinMessage(null);
  $("#vin-input").value = result.vin;

  const vehicle = getMockVehicle(result.vin);
  if (!vehicle) {
    setVinMessage("unknown");
    return;
  }

  addRecent(result.vin, vehicle.vehicle);
  openPreview(result.vin);
}

function init() {
  initI18n();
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
    if (input.getAttribute("aria-invalid") === "true") setVinMessage(null);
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

  $("#pay-done").addEventListener("click", () => {
    if (!state.vin) return;
    markUnlocked(state.vin);
    stopPayTimer();
    renderReport();
    goTo(4);
  });

  document.addEventListener("click", (e) => {
    const back = e.target.closest("[data-back]");
    if (back) {
      const target = back.dataset.back;
      if (target === "search") {
        renderRecent();
        goTo(1);
      } else if (target === "preview") {
        renderPreview();
        goTo(2);
      }
      return;
    }

    if (e.target.closest("#report-new")) {
      $("#vin-input").value = "";
      updateVinCount();
      setVinMessage(null);
      renderRecent();
      state.vin = "";
      state.vehicle = null;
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
    if (state.step === 2 && state.vehicle) renderPreview();
    if (state.step === 4 && state.vehicle) renderReport();
  });
}

init();
