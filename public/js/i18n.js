/* ═══════════════════════════════════════════
   js/i18n.js — bilingual dictionary (km / en)
   Khmer is the default. Switching is instant,
   driven by data-i18n / data-i18n-ph attributes.
   Khmer copy uses real Cambodian car-buyer
   vocabulary, not literal translations.
   ═══════════════════════════════════════════ */

export const DICT = {
  km: {
    "brand.short": "VIN ឡាន · ឆែកប្រវត្តិរថយន្ត",

    /* ── 1 search ───────────────────────── */
    "search.eyebrow": "ជំហានទី ១ — ឆែក VIN",
    "search.title": "ឆែកប្រវត្តិរថយន្តមុននឹងទិញ",
    "search.subtitle": "វាយ VIN ១៧ ខ្ទង់ ដើម្បីមើលប្រវត្តិពិតពីអាមេរិក។ ប្រើពេលតែប៉ុន្មានវិនាទី។",
    "search.label": "លេខ VIN (១៧ ខ្ទង់)",
    "search.placeholder": "ឧ. JTDKN3DU4L1234567",
    "search.hint": "មាននៅលើកញ្ចក់រថយន្ត ឬលើក្រដាសពន្ធ",
    "search.button": "ឆែកប្រវត្តិ",
    "search.checking": "កំពុងពិនិត្យ...",
    "search.examples": "ឧទាហរណ៍សាកល្បង",
    "search.clearRecent": "លុបបញ្ជី",
    "search.recent": "រថយន្តដែលបានឆែក",

    "search.err.length": "VIN ត្រូវមាន ១៧ ខ្ទង់ពិតប្រាកដ។",
    "search.err.chars": "VIN មិនអាចមានអក្សរ I, O ឬ Q ទេ។",
    "search.err.checkdigit": "លេខត្រួតពិនិត្យ VIN មិនត្រឹមត្រូវ — សូមពិនិត្យម្តងទៀត។",
    "search.err.notfound": "VIN នេះមិនត្រូវនឹងរថយន្តណាមួយក្នុងប្រព័ន្ធ NHTSA របស់អាមេរិកទេ (គ្មានម៉ាក ឬឆ្នាំផលិត)។ សូមពិនិត្យលេខម្តងទៀត។",
    "preview.sourceNhtsa": "ព័ត៌មានពី NHTSA",
    "preview.liveNotice": "របាយការណ៍ពេញលេញសម្រាប់ VIN ពិត មិនទាន់ភ្ជាប់នៅឡើយទេ ដូច្នេះមិនបានចាប់ផ្តើមការទូទាត់ទេ។ សាកល្បង VIN ឧទាហរណ៍ ដើម្បីមើលរបាយការណ៍គំរូពេញលេញ។",
    "search.err.unknown": "រកមិនឃើញទិន្នន័យសម្រាប់ VIN នេះទេ។ សូមសាកល្បងឧទាហរណ៍ខាងក្រោម។",

    "err.network": "មិនអាចភ្ជាប់ទៅម៉ាស៊ីនមេបានទេ — សូមពិនិត្យអ៊ីនធឺណិត ហើយព្យាយាមម្តងទៀត។",
    "err.rateLimited": "អ្នកបានឆែកច្រើនដងពេកក្នុងមួយនាទី — សូមរង់ចាំបន្តិច។",
    "err.upstream": "ប្រភពទិន្នន័យអាមេរិកកំពុងមានបញ្ហាបណ្តោះអាសន្ន — សូមព្យាយាមម្តងទៀត។",
    "err.noRecords": "គ្មានកំណត់ត្រាប្រវត្តិសម្រាប់ VIN នេះទេ។",
    "err.noRecordsFor": "VIN នេះជារបស់ {vehicle} ប៉ុន្តែរកមិនឃើញកំណត់ត្រាប្រវត្តិនៅអាមេរិកទេ។ មិនគិតប្រាក់ទេ។",
    "err.noRecordsDemo": "របៀបសាកល្បងមានទិន្នន័យតែសម្រាប់ VIN ឧទាហរណ៍ខាងក្រោមប៉ុណ្ណោះ។",
    "err.generic": "មានបញ្ហាបច្ចេកទេស — សូមព្យាយាមម្តងទៀត។",

    "trust.1": "ទិន្នន័យពីប្រភពអាមេរិក ដូចជា NMVTIS និងរដ្ឋាភិបាលរដ្ឋ។",
    "trust.2": "មិនរក្សាទុកព័ត៌មានផ្ទាល់ខ្លួនរបស់អ្នកទេ។",
    "trust.3": "បង់ប្រាក់តែម្តង មើលរបាយការណ៍បានគ្រប់ពេល។",

    /* ── 2 preview ──────────────────────── */
    "preview.eyebrow": "ជំហានទី ២ — មើលសង្ខេប",
    "preview.title": "រថយន្តនេះមានប្រវត្តិអ្វីខ្លះ?",
    "preview.records": "ចំណុចសំខាន់ក្នុងរបាយការណ៍",
    "preview.lockedHint": "មិនទាន់បើក — បង់ប្រាក់ដើម្បីមើលលម្អិត",
    "preview.priceLabel": "តម្លៃរបាយការណ៍",
    "preview.oneTime": "បង់តែម្តង",
    "preview.findings": "ចំណុច",
    "preview.pay": "បង់ប្រាក់ ដើម្បីបើករបាយការណ៍",
    "preview.paymentNote": "ទូទាត់តាម KHQR — គ្រប់ធនាគារកម្ពុជា",
    "preview.back": "ត្រឡប់ទៅវិញ",
    "preview.include.1": "ប្រវត្តិចំណងជើង និងស្ថានភាពផ្លូវច្បាប់",
    "preview.include.2": "ការបុកធ្ងន់ / Salvage / លិចទឹក",
    "preview.include.3": "ប្រវត្តិគីឡូម៉ែត្រ និងការកែគីឡូ",
    "preview.include.4": "ឈុតរូបថតពីការដេញថ្លៃ ប្រសិនបើមាន",
    "preview.include.5": "កំណត់ត្រាពោងសុវត្ថិភាព និងគ្រោះថ្នាក់ចរាចរណ៍",

    /* ── 3 checkout ─────────────────────── */
    "checkout.eyebrow": "ជំហានទី ៣ — ទូទាត់ប្រាក់",
    "checkout.title": "ស្កេនដើម្បីបើករបាយការណ៍",
    "checkout.ref": "លេខយោង",
    "checkout.expires": "ផុតកំណត់ក្នុង",
    "checkout.scan": "បើកកម្មវិធីធនាគាររបស់អ្នក រួចស្កេនកូដនេះ។ របាយការណ៍នឹងបើកភ្លាម។",
    "checkout.paid": "ខ្ញុំបានបង់ប្រាក់ហើយ",
    "checkout.simulate": "សាកល្បងបង់ប្រាក់ (Demo)",
    "checkout.checkStatus": "ពិនិត្យស្ថានភាពទូទាត់",
    "checkout.waiting": "កំពុងរង់ចាំការទូទាត់តាម KHQR...",
    "checkout.received": "បានទទួលការទូទាត់ហើយ — កំពុងរៀបចំរបាយការណ៍...",
    "checkout.preparing": "កំពុងទាញទិន្នន័យ និងរៀបចំរបាយការណ៍របស់អ្នក...",
    "checkout.expired": "កូដ KHQR នេះផុតកំណត់ហើយ។ សូមបង្កើតកូដថ្មី។",
    "checkout.newQr": "បង្កើតកូដ QR ថ្មី",
    "checkout.failed": "បានទទួលប្រាក់ ប៉ុន្តែមិនអាចទាញរបាយការណ៍បានទេ។ សូមរក្សាទុកលេខយោងនេះ៖",
    "checkout.cancel": "ត្រឡប់ទៅវិញ",
    "checkout.demo": "គំរូពិសោធន៍ — គ្មានការទូទាត់ពិតប្រាកដ",

    /* ── 4 report ──────────────────────── */
    "report.eyebrow": "ជំហានទី ៤ — របាយការណ៍",
    "report.title": "របាយការណ៍ប្រវត្តិរថយន្ត",
    "report.section.verdict": "សេចក្តីសន្និដ្ឋាន",
    "report.section.flags": "ចំណុចសំខាន់ៗ",
    "report.section.title": "ប្រវត្តិចំណងជើង",
    "report.section.odometer": "ប្រវត្តិគីឡូម៉ែត្រ",
    "report.section.auction": "ការដេញថ្លៃ",
    "report.section.summary": "សេចក្តីសង្ខេប",
    "report.section.meta": "ព័ត៌មានរបាយការណ៍",
    "report.newSearch": "ឆែក VIN មួយទៀត",
    "report.print": "រក្សាទុក / ព្រីន",

    "report.verdict.pass": "ឡានមូល — គ្មានបញ្ហាធ្ងន់ធ្ងរ",
    "report.verdict.fail": "បុកធ្ងន់ / Salvage — មិនគួរទិញ",
    "report.verdict.warn": "មានចំណុចត្រូវប្រុងប្រយ័ត្ន",
    "report.verdict.unknown": "ទិន្នន័យមិនគ្រប់គ្រាន់ — មិនអាចបញ្ជាក់បាន",

    "report.meta.vin": "VIN",
    "report.meta.source": "ប្រភពទិន្នន័យ",
    "report.meta.dataAsOf": "ទិន្នន័យគិតត្រឹម",
    "report.meta.generated": "បង្កើតនៅ",
    "report.meta.ref": "លេខយោង",
    "report.meta.lang": "ភាសារបាយការណ៍",
    "report.note.absence": "គ្មានកំណត់ត្រា មិនមែនមានន័យថាគ្មានហេតុការណ៍កើតឡើងទេ។ ទិន្នន័យអាស្រ័យលើអ្វីដែលរដ្ឋ និងក្រុមហ៊ុនធានារ៉ាប់រងអាមេរិកបានរាយការណ៍។",
    "report.summary.source.llm": "ប្រភពសេចក្តីសង្ខេប៖ AI (Claude)",
    "report.summary.source.template": "ប្រភពសេចក្តីសង្ខេប៖ ទម្រង់ស្វ័យប្រវត្តិ",

    "flag.clear": "គ្មានកំណត់ត្រា",

    "flag.title": "ប្រវត្តិចំណងជើង",
    "flag.salvage": "ប្រវត្តិ Salvage",
    "flag.flood": "ប្រវត្តិលិចទឹក",
    "flag.odometer": "ប្រវត្តិគីឡូម៉ែត្រ",
    "flag.airbag": "ពោងសុវត្ថិភាព",
    "flag.accident": "ប្រវត្តិគ្រោះថ្នាក់",
    "flag.owners": "ចំនួនម្ចាស់",
    "flag.lien": "ឥណទានជាប់",

    "auction.condition": "ស្ថានភាព",
    "auction.lastSale": "ថ្លៃលក់ចុងក្រោយ",
    "auction.photos": "ចំនួនរូបថត",
    "auction.saleDate": "កាលបរិច្ឆេទលក់",

    "table.date": "កាលបរិច្ឆេទ",
    "table.state": "រដ្ឋ",
    "table.event": "កំណត់ត្រា",
    "table.brand": "ស្លាក",
    "table.odometer": "ម៉ាយ",

    /* vehicle spec labels */
    "spec.year": "ឆ្នាំ",
    "spec.make": "ម៉ាក",
    "spec.model": "ម៉ូដែល",
    "spec.body": "ប្រភេទ",
    "spec.engine": "ម៉ាស៊ីន",
    "spec.drive": "ការបញ្ជូនកម្លាំង",
    "spec.origin": "ប្រភព",
    "spec.mileage": "គីឡូម៉ែត្រ",

    /* odometer */
    "odo.date": "កាលបរិច្ឆេទ",
    "odo.miles": "ម៉ាយ",

    /* ── redesign ───────────────────────── */
    "step.1": "ឆែក VIN",
    "step.2": "សង្ខេប",
    "step.3": "ទូទាត់",
    "step.4": "របាយការណ៍",
    "vin.group.wmi": "ក្រុមហ៊ុន",
    "vin.group.vds": "លក្ខណៈ",
    "vin.group.check": "ពិនិត្យ",
    "vin.group.vis": "លេខសេរី",
    "vin.checkOk": "លេខពិនិត្យត្រឹមត្រូវ",
    "vin.checkBad": "លេខពិនិត្យ (ខ្ទង់ទី ៩) មិនត្រូវ",
    "vin.left": "នៅសល់ {n} ខ្ទង់",
    "search.examplesAside": "ទិន្នន័យសាកល្បង",
    "recent.unlocked": "បានដោះសោ",
    "action.paste": "បិទភ្ជាប់",
    "action.clear": "លុប",
    "action.copy": "ចម្លង",
    "toast.copied": "បានចម្លង",
    "toast.copyFail": "មិនអាចចម្លងបានទេ",
    "toast.pasteFail": "សូមចុចសង្កត់លើប្រអប់ ហើយជ្រើស Paste",
    "toast.pasteEmpty": "មិនមាន VIN ក្នុង clipboard ទេ",
    "toast.paid": "បានទទួលការទូទាត់",
    "toast.reportReady": "របាយការណ៍រួចរាល់",
    "toast.qrSaved": "បានរក្សាទុក QR",
    "toast.recentCleared": "បានលុបបញ្ជី",
    "preview.sectionsFound": "{n} ផ្នែកមានកំណត់ត្រា",
    "checkout.saveQr": "រក្សាទុក QR ជារូបភាព",
    "checkout.saveHint": "បង់ពីទូរស័ព្ទនេះ? រក្សាទុក QR រួចបើកវាពីមុខងារ ស្កេនពីរូបភាព ក្នុងកម្មវិធីធនាគារ។",
    "checkout.paidTitle": "បានទូទាត់",
    "report.stat.mileage": "គីឡូចុងក្រោយ",
    "report.stat.state": "រដ្ឋ",
    "report.stat.records": "កំណត់ត្រា",
    "report.stat.issues": "ចំណុចត្រូវប្រយ័ត្ន",
    "report.odo.readings": "{n} ដង",
    "report.odo.suspect": "សង្ស័យកែគីឡូ",
    "report.copyVin": "ចម្លង VIN",

    "footer.note": "VinLarn គឺជាគំរូពិសោធន៍។ ទិន្នន័យទាំងអស់ជាទិន្នន័យសាកល្បង។"
  },

  en: {
    "brand.short": "US vehicle history checks",

    /* ── 1 search ───────────────────────── */
    "search.eyebrow": "Step 1 of 4 — VIN lookup",
    "search.title": "Check the history before you buy",
    "search.subtitle": "Enter the 17-character VIN to pull the real US history. Takes a few seconds.",
    "search.label": "VIN (17 characters)",
    "search.placeholder": "e.g. JTDKN3DU4L1234567",
    "search.hint": "On the windshield or the import tax paper",
    "search.button": "Check history",
    "search.checking": "Checking...",
    "search.examples": "Try an example",
    "search.clearRecent": "Clear",
    "search.recent": "Vehicles you checked",

    "search.err.length": "A VIN must be exactly 17 characters.",
    "search.err.chars": "A VIN cannot contain the letters I, O or Q.",
    "search.err.checkdigit": "This VIN's check digit doesn't validate — please re-check it.",
    "search.err.notfound": "This VIN doesn't match a vehicle in the US NHTSA database (no make or model year). Please re-check it.",
    "preview.sourceNhtsa": "Specs from NHTSA",
    "preview.liveNotice": "Live paid reports aren't connected yet, so no payment was started. Try a sample VIN to see a full demo report.",
    "search.err.unknown": "No data found for this VIN. Try one of the examples below.",

    "err.network": "Could not reach the server — check your connection and try again.",
    "err.rateLimited": "Too many requests in one minute — please wait a moment.",
    "err.upstream": "Vehicle history sources are temporarily unavailable — please try again.",
    "err.noRecords": "No history records found for this VIN.",
    "err.noRecordsFor": "This VIN is a {vehicle}, but no US history records were found. You have not been charged.",
    "err.noRecordsDemo": "Demo mode only has history for the sample VINs below.",
    "err.generic": "Something went wrong — please try again.",

    "trust.1": "Sourced from US records such as NMVTIS and state agencies.",
    "trust.2": "We don't store your personal information.",
    "trust.3": "Pay once, keep access to the report.",

    /* ── 2 preview ──────────────────────── */
    "preview.eyebrow": "Step 2 of 4 — Preview",
    "preview.title": "What does this car's history show?",
    "preview.records": "What's in the report",
    "preview.lockedHint": "Locked — pay to see the details",
    "preview.priceLabel": "Report price",
    "preview.oneTime": "One-time",
    "preview.findings": "findings",
    "preview.pay": "Pay to unlock the report",
    "preview.paymentNote": "Pay by KHQR — any Cambodian bank",
    "preview.back": "Go back",
    "preview.include.1": "Title history and legal status",
    "preview.include.2": "Major collision / salvage / flood",
    "preview.include.3": "Mileage history and rollback checks",
    "preview.include.4": "Auction photo set, where available",
    "preview.include.5": "Airbag deployment and accident records",

    /* ── 3 checkout ─────────────────────── */
    "checkout.eyebrow": "Step 3 of 4 — Payment",
    "checkout.title": "Scan to unlock the report",
    "checkout.ref": "Reference",
    "checkout.expires": "Expires in",
    "checkout.scan": "Open your banking app and scan this code. The report unlocks right away.",
    "checkout.paid": "I've paid",
    "checkout.simulate": "Simulate payment (demo)",
    "checkout.checkStatus": "Check payment status",
    "checkout.waiting": "Waiting for KHQR payment...",
    "checkout.received": "Payment received — preparing report...",
    "checkout.preparing": "Fetching history records and building your report...",
    "checkout.expired": "This KHQR code has expired. Generate a new code to continue.",
    "checkout.newQr": "Generate new QR",
    "checkout.failed": "Payment was received, but report delivery failed. Save this order reference:",
    "checkout.cancel": "Go back",
    "checkout.demo": "Demo mode — no real payment is taken",

    /* ── 4 report ──────────────────────── */
    "report.eyebrow": "Step 4 of 4 — Report",
    "report.title": "Vehicle history report",
    "report.section.verdict": "Verdict",
    "report.section.flags": "Key findings",
    "report.section.title": "Title history",
    "report.section.odometer": "Odometer history",
    "report.section.auction": "Auction",
    "report.section.summary": "Summary",
    "report.section.meta": "Report details",
    "report.newSearch": "Check another VIN",
    "report.print": "Save / print",

    "report.verdict.pass": "Clean car — no serious issues",
    "report.verdict.fail": "Major collision / salvage — do not buy",
    "report.verdict.warn": "Points to watch before buying",
    "report.verdict.unknown": "Incomplete records — cannot confirm clean",

    "report.meta.vin": "VIN",
    "report.meta.source": "Data source",
    "report.meta.dataAsOf": "Data as of",
    "report.meta.generated": "Generated",
    "report.meta.ref": "Reference",
    "report.meta.lang": "Report language",
    "report.note.absence": "No record does not guarantee no event. Records depend on what US states and insurers reported.",
    "report.summary.source.llm": "Summary source: AI (Claude)",
    "report.summary.source.template": "Summary source: rule-based template",

    "flag.clear": "No records",

    "flag.title": "Title history",
    "flag.salvage": "Salvage history",
    "flag.flood": "Flood history",
    "flag.odometer": "Odometer history",
    "flag.airbag": "Airbag deployment",
    "flag.accident": "Accident history",
    "flag.owners": "Owner count",
    "flag.lien": "Lien status",

    "auction.condition": "Condition",
    "auction.lastSale": "Last sale",
    "auction.photos": "Photos",
    "auction.saleDate": "Sale date",

    "table.date": "Date",
    "table.state": "State",
    "table.event": "Event",
    "table.brand": "Brand",
    "table.odometer": "Odometer",

    "spec.year": "Year",
    "spec.make": "Make",
    "spec.model": "Model",
    "spec.body": "Body",
    "spec.engine": "Engine",
    "spec.drive": "Drive",
    "spec.origin": "Origin",
    "spec.mileage": "Mileage",

    "odo.date": "Date",
    "odo.miles": "Miles",

    /* ── redesign ───────────────────────── */
    "step.1": "VIN",
    "step.2": "Preview",
    "step.3": "Pay",
    "step.4": "Report",
    "vin.group.wmi": "Maker",
    "vin.group.vds": "Vehicle",
    "vin.group.check": "Check",
    "vin.group.vis": "Serial",
    "vin.checkOk": "Check digit valid",
    "vin.checkBad": "Check digit (9th character) doesn't match",
    "vin.left": "{n} characters left",
    "search.examplesAside": "Sample data",
    "recent.unlocked": "Unlocked",
    "action.paste": "Paste",
    "action.clear": "Clear",
    "action.copy": "Copy",
    "toast.copied": "Copied",
    "toast.copyFail": "Couldn't copy",
    "toast.pasteFail": "Long-press the field and choose Paste",
    "toast.pasteEmpty": "No VIN found on the clipboard",
    "toast.paid": "Payment received",
    "toast.reportReady": "Report ready",
    "toast.qrSaved": "QR saved",
    "toast.recentCleared": "List cleared",
    "preview.sectionsFound": "{n} sections have records",
    "checkout.saveQr": "Save QR as image",
    "checkout.saveHint": "Paying on this phone? Save the QR, then open it with scan-from-gallery in your banking app.",
    "checkout.paidTitle": "Paid",
    "report.stat.mileage": "Last odometer",
    "report.stat.state": "Title state",
    "report.stat.records": "Records",
    "report.stat.issues": "Issues",
    "report.odo.readings": "{n} readings",
    "report.odo.suspect": "Possible rollback",
    "report.copyVin": "Copy VIN",

    "footer.note": "VinLarn is a prototype. All data shown is sample data."
  }
};

const LS_KEY = "vinlarn.lang";

export function getLang() {
  const saved = localStorage.getItem(LS_KEY);
  return saved === "en" || saved === "km" ? saved : "km";
}

export function setLang(lang) {
  if (lang !== "km" && lang !== "en") return;
  localStorage.setItem(LS_KEY, lang);
  document.documentElement.setAttribute("lang", lang);
  document.documentElement.setAttribute("data-lang", lang);
  apply();
  document.dispatchEvent(new CustomEvent("vinlarn:langchange", { detail: { lang } }));
}

export function t(key, lang = getLang()) {
  const table = DICT[lang] || DICT.km;
  return table[key] ?? DICT.km[key] ?? key;
}

export function apply(lang = getLang()) {
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    const val = t(key, lang);
    if (val !== key) el.textContent = val;
  });

  document.querySelectorAll("[data-i18n-ph]").forEach((el) => {
    const key = el.getAttribute("data-i18n-ph");
    const val = t(key, lang);
    if (val !== key) el.setAttribute("placeholder", val);
  });

  document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    const key = el.getAttribute("data-i18n-aria");
    const val = t(key, lang);
    if (val !== key) {
      el.setAttribute("aria-label", val);
      el.setAttribute("title", val);
    }
  });

  document.querySelectorAll("[data-lang-btn]").forEach((btn) => {
    const active = btn.getAttribute("data-lang-btn") === lang;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

export function initI18n() {
  const lang = getLang();
  document.documentElement.setAttribute("lang", lang);
  document.documentElement.setAttribute("data-lang", lang);
  apply(lang);

  document.querySelectorAll("[data-lang-btn]").forEach((btn) => {
    btn.addEventListener("click", () => setLang(btn.getAttribute("data-lang-btn")));
  });
}
