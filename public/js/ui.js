/* ═══════════════════════════════════════════
   public/js/ui.js — feedback primitives
   toasts · haptics · view transitions · clipboard
   ═══════════════════════════════════════════ */

import { icon } from "./icons.js";

const reducedMotion = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ── haptics ────────────────────────────── */

const PATTERNS = {
  tap: 8,
  select: 12,
  success: [12, 60, 24],
  warn: [20, 60, 20],
  error: [30, 50, 30, 50, 30]
};

let iosSwitch = null;

/** iOS Safari has no Vibration API; toggling a native switch inside a
    user gesture produces the system tick (iOS 18+). Harmless elsewhere. */
function iosTick() {
  if (!iosSwitch) {
    const label = document.createElement("label");
    label.setAttribute("aria-hidden", "true");
    label.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden;left:-9px;top:0";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    input.tabIndex = -1;
    label.appendChild(input);
    document.body.appendChild(label);
    iosSwitch = label;
  }
  iosSwitch.click();
}

const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export function haptic(kind = "tap") {
  if (reducedMotion()) return;
  try {
    // Browsers block vibration until the user has tapped the page; skip quietly.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    if (typeof navigator.vibrate === "function") {
      navigator.vibrate(PATTERNS[kind] ?? PATTERNS.tap);
    } else if (isIOS) {
      iosTick();
      if (kind === "success" || kind === "error" || kind === "warn") setTimeout(iosTick, 90);
    }
  } catch {
    /* not available */
  }
}

/* ── toasts ─────────────────────────────── */

let toastRoot = null;
const TOAST_ICON = { ok: "check", error: "x", warn: "alert", info: "info" };

export function toast(message, { kind = "info", ms = 2600 } = {}) {
  if (!toastRoot) {
    toastRoot = document.createElement("div");
    toastRoot.className = "toasts";
    toastRoot.setAttribute("role", "status");
    toastRoot.setAttribute("aria-live", "polite");
    document.body.appendChild(toastRoot);
  }
  // Keep at most two on screen.
  while (toastRoot.children.length >= 2) toastRoot.firstElementChild.remove();

  const el = document.createElement("div");
  el.className = `toast is-${kind}`;
  el.innerHTML = icon(TOAST_ICON[kind] || "info");
  const span = document.createElement("span");
  span.textContent = message;
  el.appendChild(span);
  toastRoot.appendChild(el);

  setTimeout(() => {
    el.classList.add("is-leaving");
    el.addEventListener("animationend", () => el.remove(), { once: true });
    setTimeout(() => el.remove(), 400);
  }, ms);
}

/* ── view transitions ───────────────────── */

/** Runs a DOM update inside a View Transition when supported. */
export function transition(update) {
  if (typeof document.startViewTransition === "function" && !reducedMotion() && !document.hidden) {
    try {
      const vt = document.startViewTransition(update);
      // An aborted animation is harmless: the DOM update still runs.
      vt.ready.catch(() => {});
      vt.finished.catch(() => {});
      return vt.updateCallbackDone.catch(() => {});
    } catch {
      /* fall through */
    }
  }
  update();
  return Promise.resolve();
}

/* ── clipboard ──────────────────────────── */

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for non-secure contexts
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch {
      ok = false;
    }
    ta.remove();
    return ok;
  }
}

export async function readClipboard() {
  try {
    return await navigator.clipboard.readText();
  } catch {
    return null;
  }
}

/* ── misc ───────────────────────────────── */

/** Re-trigger a CSS animation class on an element. */
export function replayClass(el, cls) {
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
  el.addEventListener("animationend", () => el.classList.remove(cls), { once: true });
}

/** Rasterise an SVG string to a PNG download. */
export async function downloadSvgAsPng(svgString, filename, size = 720) {
  const blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = "async";
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = url;
    });
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 0, 0, size, size);
    const png = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!png) return false;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(png);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    return true;
  } catch {
    return false;
  } finally {
    URL.revokeObjectURL(url);
  }
}
