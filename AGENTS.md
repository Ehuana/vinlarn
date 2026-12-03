# AGENTS.md — Project Constitution & Engineering Rules

## 1. Project Overview
A mobile-first, bilingual (Khmer `km` + English `en`) web utility allowing Cambodian used-car buyers to check US vehicle history (title brands, salvage/flood history, odometer rollbacks, auction photos) via 17-digit VIN and KHQR payment.
- **Current Phase:** Interactive Frontend Prototype / Design Mockup (zero backend, zero build step).
- **Target Deployment:** Static files on Cloudflare Pages (`index.html`, `css/`, `js/`, `assets/`).

## 1.1 Brand Identity & Local Voice
- **Product Name:** `VinLarn` (Khmer: `VIN ឡាន`)
- **Tagline:**
  - `km`: ឆែកប្រវត្តិរថយន្តនាំចូលពីអាមេរិកភ្លាមៗ
  - `en`: Instant US Vehicle History Check for Cambodia
- **Tone & Local Terminology:** Direct, neutral, factual—like a bank statement or mechanic's inspection sheet. Use authentic Cambodian car-buyer terms in Khmer summaries where relevant (`ឡានមូល` = clean/unwrecked, `បុកធ្ងន់ / Salvage` = major collision/salvage, `លិចទឹក / Flood` = flood damage, `កែគីឡូ` = odometer rollback, `ក្រដាសពន្ធ` = import tax paper).

## 2. Strict Anti-AI Design & UI Rules
- **NO AI visual clichés:** Strictly forbid purple/indigo gradients, mesh backgrounds, glassmorphism (`backdrop-blur`), glowing neon shadows, floating decorative blobs, or generic stock hero illustrations.
- **Minimalist Utility Aesthetic:** Model UI after clean financial/medical reports (Stripe / Apple Health / bank statements). Use a `#F8FAFC` light neutral canvas, `#FFFFFF` flat cards with `1px solid #E2E8F0` borders, and `#0F172A` high-contrast text.
- **Functional Color Only:**
  - Primary Action: Deep Slate `#0F172A` or Trust Navy `#1E3A8A`
  - Clean / Pass: `#15803D` (bg `#F0FDF4`, border `#BBF7D0`)
  - Salvage / Danger: `#B91C1C` (bg `#FEF2F2`, border `#FECACA`)
  - Caution / Warning: `#B45309` (bg `#FFFBEB`, border `#FDE68A`)
- **Responsive Layout (all screens):** The layout adapts to the screen via CSS media queries, not a fixed phone frame: one column on phones, a wider ~760px column on tablets (≥700px), and two columns inside a ~1140px container on desktops/laptops (≥1024px). Checkout stays one focused column on every size. Light mode only.

## 3. Khmer & English Typography Standards
- **Fonts (Google Fonts):** `Kantumruy Pro` (Khmer), `Inter` (English UI), and `JetBrains Mono` (17-character VINs, dates, odometer numbers).
- **Khmer Rendering Rules:**
  - Never apply `tight` line-height or uppercase transforms to Khmer text.
  - Enforce `line-height: 1.75` on Khmer body text and `1.5` on Khmer headings so top vowels (`ិ ី ឹ ឺ`) and subscript consonants (`ជើង`) never clip.
  - Keep bilingual switching (`km` default, `en` toggle) instant via `data-i18n` attributes without page reloads.

## 4. Technical Architecture & Code Boundaries
- **Zero-Build Stack:** Pure HTML5, Vanilla ES6+ JavaScript (ES modules), and Tailwind CSS via CDN (`https://cdn.tailwindcss.com`) + `css/styles.css`. Do NOT introduce React, Vue, Next.js, Vite, npm, or node_modules.
- **Backend & Dev Tooling (Cloudflare Pages Functions):** Static frontend files live under `public/` (`pages_build_output_dir = "./public"`). Backend Pages Functions live under `functions/`, shared pure JS modules under `server/`, and D1 SQL migrations under `migrations/`. The Wrangler CLI invoked via `npx wrangler@<pinned version>` and Node's built-in test runner (`node --test`) are allowed dev tools; the repository still has no `package.json` and no `node_modules/`.
- **Modular Separation:**
  - `js/i18n.js`: Complete `km` and `en` translation dictionary.
  - `js/vin-utils.js`: ISO 3779 17-character VIN validation + live `fetch()` to free US NHTSA vPIC API (`https://vpic.nhtsa.dot.gov/api/vehicles/decodevinvalues/{vin}?format=json`).
  - `js/mock-data.js`: Realistic mock vehicle history datasets (1 Clean Prius, 1 Salvage/Flood Lexus RX350, 1 Odometer Rollback Camry) designed to mirror real wholesale VIN API JSON schemas so backend swap is trivial later.
  - `js/app.js`: Clean UI state transitions (`search` -> `preview` -> `checkout` -> `report`) and `localStorage` persistence for recent unlocked reports.
- **No Unsolicited Marketing Fluff:** Keep copy concise, factual, and practical. Avoid cheesy startup slogans, fake customer testimonials, or unverified legal/affiliate claims.