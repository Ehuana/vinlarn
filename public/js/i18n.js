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
    "search.title": "ឆែកប្រវត្តិឡាន មុននឹងទិញ",
    "search.subtitle": "វាយលេខ VIN ១៧ ខ្ទង់ ពីឡានដែលអ្នកចង់ទិញ។ យើងនឹងប្រាប់អ្នកថា ឡាននេះធ្លាប់បុក លិចទឹក ឬកែគីឡូដែរឬទេ។",
    "search.label": "លេខ VIN របស់ឡាន",
    "search.placeholder": "ឧ. JTDKN3DU4L1234567",
    "search.hint": "មាននៅលើកញ្ចក់រថយន្ត ឬលើក្រដាសពន្ធ",
    "search.button": "ឆែកឥឡូវនេះ",
    "search.checking": "កំពុងឆែក...",
    "search.examples": "សាកល្បងជាមួយឡានគំរូ",
    "search.clearRecent": "លុបបញ្ជី",
    "search.recent": "ឡានដែលអ្នកបានឆែក",
    "search.err.length": "លេខ VIN ត្រូវមាន ១៧ ខ្ទង់។ សូមរាប់ម្តងទៀត។",
    "search.err.chars": "លេខ VIN គ្មានអក្សរ I, O ឬ Q ទេ។ ប្រហែលជាលេខ 1 ឬ 0?",
    "search.err.checkdigit": "លេខ VIN នេះមានខ្ទង់ខុស — សូមពិនិត្យម្តងទៀតម្តងមួយខ្ទង់ៗ។",
    "search.err.notfound": "រកមិនឃើញឡាន ដែលមានលេខ VIN នេះនៅអាមេរិកទេ។ សូមពិនិត្យលេខម្តងទៀត។",
    "preview.sourceNhtsa": "ព័ត៌មានពីរដ្ឋាភិបាលអាមេរិក (NHTSA)",
    "preview.liveNotice": "សុំទោស — របាយការណ៍ពេញលេញសម្រាប់ឡាននេះ មិនទាន់អាចប្រើបាននៅឡើយទេ។ មិនបានយកលុយពីអ្នកទេ។ អ្នកអាចសាកល្បងជាមួយឡានគំរូ នៅទំព័រដើម។",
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
    "preview.title": "យើងរកឃើញឡាននេះ",
    "preview.records": "ចំណុចសំខាន់ក្នុងរបាយការណ៍",
    "preview.lockedHint": "មិនទាន់បើក — បង់ប្រាក់ដើម្បីមើលលម្អិត",
    "preview.priceLabel": "តម្លៃ",
    "preview.oneTime": "បង់តែម្តង",
    "preview.findings": "ចំណុច",
    "preview.pay": "បង់ប្រាក់ ដើម្បីបើករបាយការណ៍",
    "preview.paymentNote": "បង់តាម KHQR — ប្រើបានគ្រប់ធនាគារនៅកម្ពុជា",
    "preview.back": "ត្រឡប់ទៅវិញ",
    "preview.include.1": "ប្រវត្តិចំណងជើង និងស្ថានភាពផ្លូវច្បាប់",
    "preview.include.2": "ការបុកធ្ងន់ / Salvage / លិចទឹក",
    "preview.include.3": "ប្រវត្តិគីឡូម៉ែត្រ និងការកែគីឡូ",
    "preview.include.4": "ឈុតរូបថតពីការដេញថ្លៃ ប្រសិនបើមាន",
    "preview.include.5": "កំណត់ត្រាពោងសុវត្ថិភាព និងគ្រោះថ្នាក់ចរាចរណ៍",

    /* ── 3 checkout ─────────────────────── */
    "checkout.eyebrow": "ជំហានទី ៣ — ទូទាត់ប្រាក់",
    "checkout.title": "ស្កេន QR ដើម្បីបង់ប្រាក់",
    "checkout.ref": "លេខយោង",
    "checkout.expires": "ផុតកំណត់ក្នុង",
    "checkout.scan": "បើកកម្មវិធីធនាគាររបស់អ្នក រួចស្កេនកូដនេះ។ របាយការណ៍នឹងបើកភ្លាម។",
    "checkout.paid": "ខ្ញុំបានបង់ប្រាក់ហើយ",
    "checkout.simulate": "សាកល្បងបង់ប្រាក់ (Demo)",
    "checkout.checkStatus": "ពិនិត្យស្ថានភាពទូទាត់",
    "checkout.waiting": "កំពុងរង់ចាំការបង់ប្រាក់របស់អ្នក...",
    "checkout.received": "បានទទួលការទូទាត់ហើយ — កំពុងរៀបចំរបាយការណ៍...",
    "checkout.preparing": "កំពុងទាញទិន្នន័យ និងរៀបចំរបាយការណ៍របស់អ្នក...",
    "checkout.expired": "កូដ QR នេះហួសពេលហើយ។ សូមចុចប៊ូតុងខាងក្រោម ដើម្បីយកកូដថ្មី។",
    "checkout.newQr": "បង្កើតកូដ QR ថ្មី",
    "checkout.failed": "បានទទួលប្រាក់ ប៉ុន្តែមិនអាចទាញរបាយការណ៍បានទេ។ សូមរក្សាទុកលេខយោងនេះ៖",
    "checkout.cancel": "ត្រឡប់ទៅវិញ",
    "checkout.demo": "គំរូពិសោធន៍ — គ្មានការទូទាត់ពិតប្រាកដ",

    /* ── 4 report ──────────────────────── */
    "report.eyebrow": "ជំហានទី ៤ — របាយការណ៍",
    "report.title": "លទ្ធផលឆែកឡាន",
    "report.section.verdict": "សេចក្តីសន្និដ្ឋាន",
    "report.section.flags": "ចំណុចសំខាន់ៗ",
    "report.section.title": "ប័ណ្ណកម្មសិទ្ធិ (Title)",
    "report.section.odometer": "ចំនួនគីឡូដែលបានបើក",
    "report.section.auction": "ការដេញថ្លៃ",
    "report.section.summary": "សង្ខេបជាភាសាងាយ",
    "report.section.meta": "ព័ត៌មានរបាយការណ៍",
    "report.newSearch": "ឆែក VIN មួយទៀត",
    "report.print": "រក្សាទុក / ព្រីន",

    "report.verdict.pass": "ឡានមូល — មិនឃើញបញ្ហាធ្ងន់ធ្ងរ",
    "report.verdict.fail": "មានបញ្ហាធ្ងន់ធ្ងរ — មិនគួរទិញ",
    "report.verdict.warn": "មានចំណុចខ្លះ ត្រូវពិនិត្យ",
    "report.verdict.unknown": "ទិន្នន័យមិនគ្រប់គ្រាន់",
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

    "flag.title": "ប័ណ្ណកម្មសិទ្ធិ (Title)",
    "flag.salvage": "បុកធ្ងន់ / Salvage",
    "flag.flood": "លិចទឹក",
    "flag.odometer": "ការកែគីឡូ",
    "flag.airbag": "ពោងសុវត្ថិភាព",
    "flag.accident": "គ្រោះថ្នាក់",
    "flag.owners": "ចំនួនម្ចាស់",
    "flag.lien": "នៅជំពាក់ប្រាក់កម្ចី",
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
    "spec.body": "ប្រភេទឡាន",
    "spec.engine": "ម៉ាស៊ីន",
    "spec.drive": "ការបញ្ជូនកម្លាំង",
    "spec.origin": "ផលិតនៅ",
    "spec.mileage": "ចំនួនម៉ាយ",
    /* odometer */
    "odo.date": "កាលបរិច្ឆេទ",
    "odo.miles": "ម៉ាយ",

    /* ── redesign ───────────────────────── */
    "step.1": "បញ្ចូលលេខ VIN",
    "step.2": "មើលព័ត៌មានឡាន",
    "step.3": "បង់ប្រាក់",
    "step.4": "របាយការណ៍",
    "vin.group.wmi": "ក្រុមហ៊ុន",
    "vin.group.vds": "លក្ខណៈ",
    "vin.group.check": "ពិនិត្យ",
    "vin.group.vis": "លេខសេរី",
    "vin.checkOk": "លេខពិនិត្យត្រឹមត្រូវ",
    "vin.checkBad": "លេខ VIN នេះមានខ្ទង់ខុស — សូមពិនិត្យម្តងទៀត",
    "vin.left": "នៅសល់ {n} ខ្ទង់",
    "search.examplesAside": "ចុចលើឡានណាមួយ ដើម្បីមើលរបៀបដំណើរការ",
    "recent.unlocked": "បានបង់រួច",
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
    "checkout.saveHint": "បង់នៅលើទូរស័ព្ទនេះ? រក្សាទុករូប QR រួចបើកវាក្នុងកម្មវិធីធនាគារ (ស្កេនពីរូបភាព)។",
    "checkout.paidTitle": "បានទូទាត់",
    "report.stat.mileage": "គីឡូចុងក្រោយ",
    "report.stat.state": "រដ្ឋ",
    "report.stat.records": "កំណត់ត្រា",
    "report.stat.issues": "ចំណុចត្រូវប្រយ័ត្ន",
    "report.odo.readings": "{n} ដង",
    "report.odo.suspect": "សង្ស័យកែគីឡូ",
    "report.copyVin": "ចម្លង VIN",

    "search.help.title": "រកលេខ VIN នៅឯណា?",
    "search.help.1": "នៅលើកញ្ចក់មុខ ជ្រុងខាងក្រោម ខាងអ្នកបើកបរ (មើលពីខាងក្រៅ)។",
    "search.help.2": "នៅលើស្លាកក្បែរទ្វារអ្នកបើកបរ (បើកទ្វារ ទើបឃើញ)។",
    "search.help.3": "នៅលើក្រដាសពន្ធ ឬកាតគ្រីឡាន។",
    "step.of": "ជំហាន {n} នៃ ៤ — {name}",
    "vin.typed": "បានវាយ {n} / ១៧ ខ្ទង់",
    "vin.ok": "លេខ VIN ត្រឹមត្រូវ",
    "preview.questions": "របាយការណ៍ពេញលេញនឹងប្រាប់អ្នកថា៖",
    "preview.q.1": "ធ្លាប់បុកធ្ងន់ (Salvage) ឬអត់?",
    "preview.q.2": "ធ្លាប់លិចទឹកឬអត់?",
    "preview.q.3": "ធ្លាប់កែគីឡូឬអត់?",
    "preview.q.4": "ពោងសុវត្ថិភាពធ្លាប់ផ្ទុះឬអត់?",
    "preview.q.5": "មានម្ចាស់ប៉ុន្មាននាក់?",
    "preview.q.6": "រូបថតពីការដេញថ្លៃ (បើមាន)",
    "preview.payWith": "បង់ {price} មើលរបាយការណ៍ពេញ",
    "checkout.step.1": "បើកកម្មវិធីធនាគារ នៅលើទូរស័ព្ទរបស់អ្នក។",
    "checkout.step.2": "ចុច «ស្កេន» ហើយស្កេនកូដ QR ខាងលើ។",
    "checkout.step.3": "បង់ប្រាក់ រួចរង់ចាំ — របាយការណ៍នឹងបើកដោយខ្លួនឯង។",
    "checkout.validFor": "កូដនេះប្រើបានរយៈពេល",
    "status.pass": "ល្អ",
    "status.warn": "ត្រូវពិនិត្យ",
    "status.fail": "មានបញ្ហា",
    "status.unknown": "គ្មានទិន្នន័យ",
    "report.advice.pass": "មិនឃើញបញ្ហាធ្ងន់ធ្ងរក្នុងកំណត់ត្រាអាមេរិកទេ។ ទោះយ៉ាងណា សូមឲ្យជាងពិនិត្យឡានផ្ទាល់ មុននឹងទិញ។",
    "report.advice.fail": "ឡាននេះធ្លាប់ខូចខាតធ្ងន់។ យើងណែនាំកុំទិញ ឬសួរអ្នកលក់ឲ្យច្បាស់ ហើយឲ្យជាងពិនិត្យយ៉ាងល្អិតល្អន់។",
    "report.advice.warn": "មានចំណុចខ្លះត្រូវពិនិត្យ។ សូមអានចំណុចពណ៌លឿងខាងក្រោម ហើយសួរអ្នកលក់មុនទិញ។",
    "report.advice.unknown": "មានកំណត់ត្រាតិចពេក មិនអាចបញ្ជាក់ថាឡានមូលបានទេ។ សូមឲ្យជាងពិនិត្យឡានផ្ទាល់។",
    "report.problems": "ចំណុចមានបញ្ហា",
    "report.lastMileage": "គីឡូចុងក្រោយ",
    "report.odo.ok": "គីឡូឡើងជាធម្មតា — មិនឃើញសញ្ញាកែគីឡូទេ។",
    "report.odo.bad": "នៅ {date} គីឡូបានធ្លាក់ចុះពី {from} មក {to} ម៉ាយ — ប្រហែលជាត្រូវបានកែគីឡូ។",
    "report.odo.none": "គ្មានកំណត់ត្រាគីឡូទេ។",
    "report.more": "ព័ត៌មានលម្អិតបន្ថែម",
    "report.title.none": "គ្មានកំណត់ត្រាប័ណ្ណកម្មសិទ្ធិទេ។",
    "unit.mi": "ម៉ាយ",
    "unit.km": "គ.ម",
    "brand.CLEAN": "ស្អាត",
    "brand.SALVAGE": "បុកធ្ងន់ (Salvage)",
    "brand.FLOOD": "លិចទឹក",
    "brand.REBUILT": "ជួសជុលឡើងវិញ",
    "brand.ODOMETER": "កែគីឡូ",
    "brand.JUNK": "ឡានខូចចោល",
    "brand.FIRE": "ឆេះ",
    "brand.HAIL": "ព្រឹលធ្លាក់ខូច",
    "brand.LEMON": "ឡានខូចពីរោងចក្រ (Lemon)",
    "brand.OTHER": "ផ្សេងៗ",
    "months": "មករា,កុម្ភៈ,មីនា,មេសា,ឧសភា,មិថុនា,កក្កដា,សីហា,កញ្ញា,តុលា,វិច្ឆិកា,ធ្នូ",
    "nav.about": "អំពីយើង",
    "nav.contact": "ទំនាក់ទំនង",
    "nav.back": "ត្រឡប់ទៅវិញ",
    "about.title": "អំពី VinLarn",
    "about.lede": "VinLarn ជួយអ្នកទិញឡាននៅកម្ពុជា ឆែកប្រវត្តិឡានដែលនាំចូលពីអាមេរិក មុននឹងសម្រេចចិត្តទិញ។",
    "about.why.title": "ហេតុអ្វីត្រូវឆែក?",
    "about.why.body": "ឡានជាច្រើននៅកម្ពុជា ត្រូវបានទិញពីការដេញថ្លៃនៅអាមេរិក។ ខ្លះធ្លាប់បុកធ្ងន់ លិចទឹក ឬកែគីឡូ ហើយត្រូវបានជួសជុលឲ្យមើលទៅដូចថ្មី។ កំណត់ត្រានៅអាមេរិក អាចប្រាប់រឿងដែលភ្នែកមើលមិនឃើញ។",
    "about.how.title": "ដំណើរការយ៉ាងដូចម្តេច?",
    "about.how.1": "វាយលេខ VIN ១៧ ខ្ទង់ របស់ឡាន។",
    "about.how.2": "មើលព័ត៌មានឡានដោយឥតគិតថ្លៃ ដើម្បីប្រាកដថាជាឡានត្រឹមត្រូវ។",
    "about.how.3": "បង់ប្រាក់តាម KHQR ពីកម្មវិធីធនាគារណាមួយ។",
    "about.how.4": "អានរបាយការណ៍ ជាភាសាខ្មែរ ឬអង់គ្លេស។",
    "about.data.title": "ទិន្នន័យមកពីណា?",
    "about.data.body": "ព័ត៌មានឡានដោយឥតគិតថ្លៃ មកពី NHTSA ដែលជាស្ថាប័នរដ្ឋាភិបាលអាមេរិក។ របាយការណ៍ពេញលេញ មកពីកំណត់ត្រានៅអាមេរិក ដូចជាប័ណ្ណកម្មសិទ្ធិ (Title) ធានារ៉ាប់រង និងការដេញថ្លៃ។",
    "about.limits.title": "អ្វីដែលរបាយការណ៍មិនអាចប្រាប់បាន",
    "about.limits.body": "របាយការណ៍បង្ហាញតែអ្វីដែលបានរាយការណ៍នៅអាមេរិកប៉ុណ្ណោះ។ ការខូចខាតក្រោយពេលឡានមកដល់កម្ពុជា មិនមាននៅក្នុងនោះទេ។ សូមឲ្យជាងដែលអ្នកទុកចិត្ត ពិនិត្យឡានផ្ទាល់ជានិច្ច មុននឹងទិញ។",
    "about.cta": "ឆែកឡានឥឡូវនេះ",
    "contact.title": "ទំនាក់ទំនងយើង",
    "contact.lede": "មានសំណួរ ឬបញ្ហាជាមួយការបង់ប្រាក់? អ្នកអាចទាក់ទងមកយើងបាន។",
    "contact.telegram": "Telegram",
    "contact.phone": "ទូរស័ព្ទ",
    "contact.email": "អ៊ីមែល",
    "contact.hours": "ម៉ោងឆ្លើយតប",
    "contact.none": "ព័ត៌មានទំនាក់ទំនង នឹងដាក់បង្ហាញឆាប់ៗនេះ។",
    "contact.paid.title": "បង់ប្រាក់ហើយ តែមិនឃើញរបាយការណ៍?",
    "contact.paid.body": "សូមផ្ញើលេខយោង (ឧ. VL-XXXXXX) និងរូបថតវិក្កយបត្រពីកម្មវិធីធនាគារ មកយើង។ យើងនឹងពិនិត្យ ហើយជួយអ្នក។",
    "contact.lastRef": "លេខយោងចុងក្រោយរបស់អ្នក",
    "footer.note": "VinLarn គឺជាគំរូពិសោធន៍។ ទិន្នន័យទាំងអស់ជាទិន្នន័យសាកល្បង។"
  },

  en: {
    "brand.short": "US vehicle history checks",

    /* ── 1 search ───────────────────────── */
    "search.eyebrow": "Step 1 of 4 — VIN lookup",
    "search.title": "Check a car's history before you buy",
    "search.subtitle": "Type the 17-character VIN of the car you want to buy. We'll tell you if it was ever badly crashed, flooded, or had its mileage rolled back.",
    "search.label": "The car's VIN",
    "search.placeholder": "e.g. JTDKN3DU4L1234567",
    "search.hint": "On the windshield or the import tax paper",
    "search.button": "Check now",
    "search.checking": "Checking...",
    "search.examples": "Try a sample car",
    "search.clearRecent": "Clear",
    "search.recent": "Cars you checked",
    "search.err.length": "A VIN has exactly 17 characters. Please count again.",
    "search.err.chars": "A VIN never has the letters I, O or Q. Did you mean 1 or 0?",
    "search.err.checkdigit": "This VIN has a typo — please check it again, one character at a time.",
    "search.err.notfound": "We couldn't find a car with this VIN in US records. Please check the number again.",
    "preview.sourceNhtsa": "Details from the US government (NHTSA)",
    "preview.liveNotice": "Sorry — the full report for this car isn't available yet. You have not been charged. You can try a sample car on the first page.",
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
    "preview.title": "We found this car",
    "preview.records": "What's in the report",
    "preview.lockedHint": "Locked — pay to see the details",
    "preview.priceLabel": "Price",
    "preview.oneTime": "One-time",
    "preview.findings": "findings",
    "preview.pay": "Pay to unlock the report",
    "preview.paymentNote": "Pay by KHQR — works with every bank in Cambodia",
    "preview.back": "Go back",
    "preview.include.1": "Title history and legal status",
    "preview.include.2": "Major collision / salvage / flood",
    "preview.include.3": "Mileage history and rollback checks",
    "preview.include.4": "Auction photo set, where available",
    "preview.include.5": "Airbag deployment and accident records",

    /* ── 3 checkout ─────────────────────── */
    "checkout.eyebrow": "Step 3 of 4 — Payment",
    "checkout.title": "Scan the QR code to pay",
    "checkout.ref": "Reference",
    "checkout.expires": "Expires in",
    "checkout.scan": "Open your banking app and scan this code. The report unlocks right away.",
    "checkout.paid": "I've paid",
    "checkout.simulate": "Simulate payment (demo)",
    "checkout.checkStatus": "Check payment status",
    "checkout.waiting": "Waiting for your payment...",
    "checkout.received": "Payment received — preparing report...",
    "checkout.preparing": "Fetching history records and building your report...",
    "checkout.expired": "This QR code has run out of time. Tap the button below for a new one.",
    "checkout.newQr": "Generate new QR",
    "checkout.failed": "Payment was received, but report delivery failed. Save this order reference:",
    "checkout.cancel": "Go back",
    "checkout.demo": "Demo mode — no real payment is taken",

    /* ── 4 report ──────────────────────── */
    "report.eyebrow": "Step 4 of 4 — Report",
    "report.title": "Your car check result",
    "report.section.verdict": "Verdict",
    "report.section.flags": "Main checks",
    "report.section.title": "Title (ownership papers)",
    "report.section.odometer": "Mileage history",
    "report.section.auction": "Auction",
    "report.section.summary": "Summary in plain words",
    "report.section.meta": "Report details",
    "report.newSearch": "Check another VIN",
    "report.print": "Save / print",

    "report.verdict.pass": "Clean car — no serious problems found",
    "report.verdict.fail": "Serious problems — not recommended",
    "report.verdict.warn": "Some things to check",
    "report.verdict.unknown": "Not enough records",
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

    "flag.title": "Title (ownership papers)",
    "flag.salvage": "Salvage / major crash",
    "flag.flood": "Flood",
    "flag.odometer": "Mileage rollback",
    "flag.airbag": "Airbags",
    "flag.accident": "Accidents",
    "flag.owners": "Number of owners",
    "flag.lien": "Unpaid loan (lien)",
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
    "spec.body": "Body type",
    "spec.engine": "Engine",
    "spec.drive": "Drive",
    "spec.origin": "Made in",
    "spec.mileage": "Mileage",
    "odo.date": "Date",
    "odo.miles": "Miles",

    /* ── redesign ───────────────────────── */
    "step.1": "Enter the VIN",
    "step.2": "See the car",
    "step.3": "Pay",
    "step.4": "Report",
    "vin.group.wmi": "Maker",
    "vin.group.vds": "Vehicle",
    "vin.group.check": "Check",
    "vin.group.vis": "Serial",
    "vin.checkOk": "Check digit valid",
    "vin.checkBad": "This VIN has a typo — please check it again",
    "vin.left": "{n} characters left",
    "search.examplesAside": "Tap one to see how it works",
    "recent.unlocked": "Paid",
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

    "search.help.title": "Where do I find the VIN?",
    "search.help.1": "On the windshield, bottom corner on the driver's side (look from outside).",
    "search.help.2": "On the sticker by the driver's door (open the door to see it).",
    "search.help.3": "On the import tax paper or the registration card.",
    "step.of": "Step {n} of 4 — {name}",
    "vin.typed": "{n} of 17 characters",
    "vin.ok": "VIN looks correct",
    "preview.questions": "The full report answers:",
    "preview.q.1": "Was it ever badly crashed (salvage)?",
    "preview.q.2": "Was it ever flooded?",
    "preview.q.3": "Was the mileage rolled back?",
    "preview.q.4": "Did the airbags ever go off?",
    "preview.q.5": "How many owners has it had?",
    "preview.q.6": "Auction photos (if available)",
    "preview.payWith": "Unlock full report · {price}",
    "checkout.step.1": "Open your bank app on your phone.",
    "checkout.step.2": "Tap Scan and scan the QR code above.",
    "checkout.step.3": "Pay, then wait — the report opens by itself.",
    "checkout.validFor": "This code works for",
    "status.pass": "OK",
    "status.warn": "Check",
    "status.fail": "Problem",
    "status.unknown": "No data",
    "report.advice.pass": "No serious problems in the US records. Still have a mechanic check the car before you buy.",
    "report.advice.fail": "This car has a serious damage history. We advise you not to buy it, or to ask the seller and have a mechanic inspect it very carefully.",
    "report.advice.warn": "Some points need checking. Read the yellow items below and ask the seller before you buy.",
    "report.advice.unknown": "There aren't enough records to confirm the car is clean. Have a mechanic check it in person.",
    "report.problems": "Problems found",
    "report.lastMileage": "Last mileage",
    "report.odo.ok": "Mileage went up normally — no sign of rollback.",
    "report.odo.bad": "On {date} the reading dropped from {from} to {to} miles — the odometer may have been rolled back.",
    "report.odo.none": "No mileage records.",
    "report.more": "More details",
    "report.title.none": "No title records.",
    "unit.mi": "mi",
    "unit.km": "km",
    "brand.CLEAN": "Clean",
    "brand.SALVAGE": "Salvage (badly crashed)",
    "brand.FLOOD": "Flood",
    "brand.REBUILT": "Rebuilt",
    "brand.ODOMETER": "Mileage not actual",
    "brand.JUNK": "Junk",
    "brand.FIRE": "Fire",
    "brand.HAIL": "Hail damage",
    "brand.LEMON": "Lemon (factory defect)",
    "brand.OTHER": "Other",
    "months": "Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec",
    "nav.about": "About",
    "nav.contact": "Contact",
    "nav.back": "Go back",
    "about.title": "About VinLarn",
    "about.lede": "VinLarn helps car buyers in Cambodia check the history of cars imported from the US before they decide to buy.",
    "about.why.title": "Why check?",
    "about.why.body": "Many cars in Cambodia were bought at US auctions. Some were badly crashed, flooded, or had their mileage rolled back, then repaired to look like new. US records can show what your eyes cannot.",
    "about.how.title": "How it works",
    "about.how.1": "Type the car's 17-character VIN.",
    "about.how.2": "See the car's basic details for free, to make sure it's the right car.",
    "about.how.3": "Pay by KHQR from any bank app.",
    "about.how.4": "Read the report in Khmer or English.",
    "about.data.title": "Where the data comes from",
    "about.data.body": "The free car details come from NHTSA, a US government agency. Full reports come from US records such as title, insurance and auction records.",
    "about.limits.title": "What a report can't tell you",
    "about.limits.body": "A report only shows what was reported in the US. Damage after the car arrived in Cambodia is not included. Always have a mechanic you trust inspect the car before you buy.",
    "about.cta": "Check a car now",
    "contact.title": "Contact us",
    "contact.lede": "Have a question or a problem with a payment? Get in touch.",
    "contact.telegram": "Telegram",
    "contact.phone": "Phone",
    "contact.email": "Email",
    "contact.hours": "Reply hours",
    "contact.none": "Contact details will be added soon.",
    "contact.paid.title": "Paid but didn't get your report?",
    "contact.paid.body": "Send us your reference number (e.g. VL-XXXXXX) and a screenshot of the receipt from your bank app. We'll check it and help you.",
    "contact.lastRef": "Your latest reference",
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
