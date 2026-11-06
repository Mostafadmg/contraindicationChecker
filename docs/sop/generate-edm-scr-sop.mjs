/**
 * EveryDayMeds SCR SOP (EDM-SCR-01) — branded, clinic-complete, no keyword dump.
 * Live rule indexes are generated from src/conditions; full term lists stay in rules.json.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const OUT_DIR = __dirname;
const TODAY = "28 August 2026";
const REVIEW = "28 August 2027";
const VERSION = "1.1";

const esc = (s = "") =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const loadJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
const registry = loadJson("src/conditions/registry.json");
const packs = Object.fromEntries(
  registry.map((c) => {
    const rules = loadJson(c.rulesFile);
    const meta = loadJson(c.metaFile);
    return [c.id, { ...c, rules, meta }];
  }),
);

const logoDataUri = `data:image/png;base64,${fs.readFileSync(path.join(OUT_DIR, "everydaymeds-logo.png")).toString("base64")}`;

const outcomeOf = (r) => {
  if (r.outcome) return r.outcome;
  if (r.action) return String(r.action).replaceAll("_", " ").toLowerCase();
  if (r.fail_if_found === false) return "review";
  return "reject";
};

const outcomeBadge = (o) => {
  const v = String(o || "").toLowerCase();
  if (v.includes("reject") || v.includes("service")) return "reject";
  if (v.includes("counsel") || v === "none") return "counsel";
  return "flag";
};

function table(headers, rows, caption = "") {
  const cap = caption ? `<caption>${esc(caption)}</caption>` : "";
  return `<table>${cap}<thead><tr>${headers.map((h) => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows
    .map((row) => `<tr>${row.map((c) => `<td>${c}</td>`).join("")}</tr>`)
    .join("")}</tbody></table>`;
}

function ruleIndex(id, extra = 4) {
  const pack = packs[id];
  return table(
    ["Rule", "What the scanner looks for", "Action", "Terms"],
    pack.rules.map((r) => {
      const o = outcomeOf(r);
      const kws = r.keywords || [];
      const sample = kws.slice(0, extra).map(esc).join("; ");
      const more = kws.length > extra ? ` <span class="muted">+${kws.length - extra}</span>` : "";
      return [
        `<code>${esc(r.id)}</code>`,
        `${esc(r.name)}${r.category ? ` <span class="muted">(${esc(r.category)})</span>` : ""}`,
        `<span class="badge ${outcomeBadge(o)}">${esc(o)}</span>`,
        kws.length ? `${sample}${more}` : "<span class='muted'>numeric / observation</span>",
      ];
    }),
    `${pack.label} — ${pack.rules.length} live rules (canonical list: ${pack.rulesFile})`,
  );
}

function guideRows(id) {
  const guide = packs[id].meta.ruleGuide || [];
  return table(
    ["Rule", "Finding", "Prescriber meaning"],
    guide.map((g) => [
      `<code>${esc(g.id)}</code>`,
      esc(g.name),
      esc(g.summary || ""),
    ]),
  );
}

const css = `
:root { --forest:#0B4131; --forest-mid:#0f5240; --lime:#BFDF72; --ink:#1a2e23; --muted:#4b5c54; --line:#c8d4cc; --mist:#eef4ef; --reject:#8f2034; --reject-bg:#fff4f4; --flag:#8a5a12; --flag-bg:#fff7e8; --counsel:#0f5240; --counsel-bg:#eef6e8; }
* { box-sizing: border-box; }
html { font-size: 10.5pt; }
body { margin:0; color:var(--ink); font-family:Calibri,"Segoe UI",Arial,Helvetica,sans-serif; line-height:1.45; background:#fff; }
.page-wrap { max-width:210mm; margin:0 auto; padding:8mm 12mm 14mm; }
h1,h2,h3,h4 { color:var(--forest); }
h1 { font-size:22pt; line-height:1.2; margin:0 0 4mm; }
h2 { font-size:14pt; margin:7mm 0 3mm; padding-bottom:1.5mm; border-bottom:2pt solid var(--forest); }
h3 { font-size:11.5pt; margin:4.5mm 0 2mm; color:var(--forest-mid); }
p { margin:0 0 2.4mm; }
ul,ol { margin:0 0 3mm; padding-left:5.5mm; }
li { margin-bottom:0.9mm; }
a { color:var(--forest); }
code { font-family:Consolas,"Courier New",monospace; font-size:8.5pt; color:var(--forest); }
.muted { color:var(--muted); }
.cover { padding:4mm 2mm 8mm; }
.topline { display:flex; justify-content:space-between; border-bottom:1.25pt solid var(--forest); padding-bottom:3mm; margin-bottom:8mm; font-size:8pt; font-weight:700; color:var(--forest-mid); letter-spacing:.04em; text-transform:uppercase; }
.brand img { width:78mm; height:auto; display:block; }
.org { margin:3mm 0 0; font-weight:700; color:var(--forest); }
.kicker { font-size:9pt; font-weight:700; letter-spacing:.22em; text-transform:uppercase; color:var(--forest-mid); margin:0 0 2mm; }
.code { font-size:13pt; font-weight:700; color:var(--forest); margin:2mm 0 6mm; }
.lime-bar { height:4mm; background:linear-gradient(90deg,var(--forest) 0 62%,var(--lime) 62% 100%); margin:0 0 8mm; border-radius:2px; }
table { width:100%; border-collapse:collapse; margin:0 0 4.5mm; font-size:9pt; }
caption { caption-side:top; text-align:left; font-weight:700; color:var(--forest); margin:0 0 1.5mm; font-size:9.5pt; }
th,td { border:0.5pt solid #b0bdb6; padding:1.8mm 2.2mm; vertical-align:top; text-align:left; }
th { background:var(--forest); color:#fff; font-weight:700; }
tr:nth-child(even) td { background:#f7faf8; }
.callout { border-left:4pt solid var(--forest); background:var(--mist); padding:3mm 4mm; margin:0 0 4mm; }
.callout.critical { border-left-color:#8f2034; background:#fff4f4; }
.callout.warn { border-left-color:#c48a1a; background:#fff7e8; }
.callout.lime { border-left-color:var(--lime); background:#f4fbe8; }
.callout h3 { margin-top:0; border:0; padding:0; font-size:11pt; }
.badge { display:inline-block; padding:.3mm 2mm; border-radius:8px; font-size:8pt; font-weight:700; letter-spacing:.04em; text-transform:uppercase; white-space:nowrap; }
.badge.reject { background:var(--reject-bg); color:var(--reject); }
.badge.flag { background:var(--flag-bg); color:var(--flag); }
.badge.counsel { background:var(--counsel-bg); color:var(--counsel); }
.toc { margin-bottom:8mm; padding-bottom:6mm; border-bottom:1pt solid var(--line); }
.flow { display:grid; grid-template-columns:1fr auto 1fr auto 1fr auto 1fr; gap:2mm; align-items:stretch; margin:0 0 5mm; }
.flow .box { background:var(--forest); color:#fff; padding:3mm; border-radius:6px; font-size:8.5pt; font-weight:700; text-align:center; }
.flow .box.lime { background:var(--forest-mid); }
.flow .arrow { display:flex; align-items:center; color:var(--forest); font-weight:700; }
.footer-note { margin-top:8mm; padding-top:3mm; border-top:0.5pt solid var(--line); font-size:8pt; color:var(--muted); text-align:center; letter-spacing:.08em; text-transform:uppercase; }
@media print { body { print-color-adjust:exact; -webkit-print-color-adjust:exact; } a { text-decoration:none; color:inherit; } }
`;

const html = `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8"/>
<title>EDM-SCR-01 — Summary Care Record Access, Screening and Keyword Management</title>
<style>${css}</style>
</head>
<body>
<div class="page-wrap">

<section class="cover">
  <div class="topline">
    <span>OVIO LTD t/a EveryDayMeds</span>
    <span>Version ${VERSION} · ${TODAY}</span>
    <span>Confidential — Internal use only</span>
  </div>
  <div class="brand">
    <img src="${logoDataUri}" alt="EverydayMeds — Everyday Care. Expertly Delivered."/>
    <p class="org">Registered pharmacy · GPhC 9012878</p>
  </div>
  <div class="lime-bar"></div>
  <p class="kicker">Standard Operating Procedure</p>
  <h1>Summary Care Record Access, Screening and Keyword Management</h1>
  <p class="code">EDM-SCR-01 · Version ${VERSION}</p>
  <p>This is EveryDayMeds’ own SCR SOP. It tells staff <strong>when they may open an NHS Summary Care Record</strong>, how Permission to View and data protection apply, how the <strong>EveryDayMeds SCR Pre-Screen</strong> Chrome extension is used as a <strong>read-only assistive tool</strong>, and how each live clinic pack is screened. It is not a copy of another pharmacy’s procedure.</p>
  ${table(
    ["Field", "Detail"],
    [
      ["SOP reference", "EDM-SCR-01"],
      ["Document type", "Controlled clinical and information-governance SOP"],
      ["Applies to", "Independent Prescribers, pharmacist clinical checkers, Senior Prescribers, Responsible Pharmacist, Clinical Lead, Superintendent Pharmacist, appointed SCR governance / privacy officer, and trained clinical support"],
      ["Clinics in scope (all live Pre-Screen packs)", "Weight Management (injectable and oral); Erectile Dysfunction; Premature Ejaculation; Hair Loss; Period Delay; Migraine"],
      ["Systems", "RxPortal (rx.everydaymeds.co.uk); NHS National Care Records Service / Spine; EveryDayMeds SCR Pre-Screen extension v2.3.x"],
      ["Companion documents", "Clinic protocols EDM-WM-01, EDM-WM-CI-01, EDM-ORL-01, EDM-ED-01, EDM-PE-01, EDM-HL-01, EDM-PD-01, EDM-MIG-01; Prescribing and Dispensing Policy; Privacy Policy; Patient Safety and Safeguarding Policy; Clinical Escalation SOP"],
      ["Aligned to", "UK GDPR and Data Protection Act 2018; NHS SCR Permission to View, legitimate relationship and pharmacy IG; Caldicott principles; NHS Care Record Guarantee; GPhC Standards and February 2025 distance-selling guidance; Human Medicines Regulations 2012"],
      ["Clinical owner", "Mostafa Damghani (Clinical Lead, GPhC 2231704)"],
      ["Approved by", "Mahommed Zunaid Ayub Patel (Superintendent Pharmacist, GPhC 2217101); Mostafa Damghani (Clinical Lead)"],
      ["Effective date", TODAY],
      ["Review date", REVIEW],
      ["Status", `Version ${VERSION} — issued for authorisation`],
      ["Organisation", "OVIO LTD trading as EveryDayMeds · data controller · ICO ZB897471"],
      ["Registered pharmacy", "GPhC 9012878 · 54 Thurcaston Road, Leicester LE4 5PF"],
      ["Registered office", "109 Coleman Road, Leicester LE5 4LE"],
    ],
    "Document control",
  )}
  <div class="callout critical">
    <h3>Confidential</h3>
    <p>Internal use only. Do not publish keyword libraries or Spine operating detail outside the registered pharmacy.</p>
  </div>
  <p class="footer-note">OVIO LTD t/a EveryDayMeds · Everyday Care. Expertly Delivered. · GPhC 9012878</p>
</section>

<section class="toc">
  <h2>Contents</h2>
  <ol>
    <li>Purpose</li>
    <li>Scope — every live clinic</li>
    <li>Lawful access: SCR rules, Caldicott and UK GDPR</li>
    <li>Roles</li>
    <li>When an SCR may be opened</li>
    <li>How to access NHS Spine</li>
    <li>Permission to view, no SCR, limited SCR, multiple matches</li>
    <li>The EveryDayMeds SCR Pre-Screen extension (assistive, read-only, local)</li>
    <li>Keyword management</li>
    <li>Five-category decision framework</li>
    <li>Clinic packs — what we look for</li>
    <li>Height and weight (weight-management only)</li>
    <li>Repeat screens</li>
    <li>Documentation</li>
    <li>Wrongful access</li>
    <li>Escalation, rejection and summary</li>
  </ol>
  <p><strong>Appendices</strong> — A: compact live-rule index · B: macros · C: what the patient is told · D: version history</p>
</section>

<section>
  <h2>1. Purpose</h2>
  <p>EveryDayMeds is a GPhC-registered distance-selling pharmacy. We prescribe from a structured consultation. The NHS Summary Care Record is used as an <strong>independent safety check</strong> — medicines, allergies, coded diagnoses and Additional Information — so we do not rely on self-report alone for high-risk private supply.</p>
  <p>This SOP also governs the Chrome extension used at the chair-side. The extension <strong>does not replace</strong> the prescriber, <strong>does not write</strong> to the SCR, and <strong>does not send</strong> the record to EveryDayMeds’ servers. It highlights terms that match the clinic pack the prescriber selected.</p>
  <div class="callout warn">
    <h3>What SCR is not</h3>
    <ul>
      <li>Not a substitute for ID, consultation, or (where required) weight verification.</li>
      <li>Not used to prove weight-related co-morbidities — those are often absent from SCR.</li>
      <li>Not a browsing or training database. No legitimate relationship = do not open the record.</li>
    </ul>
  </div>
</section>

<section>
  <h2>2. Scope — every live clinic</h2>
  <p>This SOP applies to <strong>every</strong> condition pack in the Pre-Screen tool. Select the pack that matches the order <em>before</em> scanning. Using the wrong pack is a clinical and IG failure (you will search for the wrong exclusions).</p>
  ${table(
    ["Clinic", "Protocol", "Tool pack", "Products"],
    [
      ["Weight Management (injectable and oral)", "EDM-WM-01, EDM-WM-CI-01, EDM-ORL-01", "<code>weight-loss</code>", "Mounjaro, Wegovy, oral GLP-1 / Wegovy pill, Orlistat, Mysimba"],
      ["Erectile Dysfunction", "EDM-ED-01", "<code>erectile-dysfunction</code>", "Sildenafil, tadalafil, vardenafil, avanafil"],
      ["Premature Ejaculation", "EDM-PE-01", "<code>premature-ejaculation</code>", "Dapoxetine (Priligy)"],
      ["Hair Loss", "EDM-HL-01", "<code>hair-loss</code>", "Finasteride 1 mg; minoxidil 5% solution/foam"],
      ["Period Delay", "EDM-PD-01", "<code>period-delay</code>", "Norethisterone 5 mg (Utovlan / Primolut N / Wockhardt)"],
      ["Migraine", "EDM-MIG-01", "<code>migraine</code>", "Sumatriptan, zolmitriptan, rizatriptan; rimegepant (Vydura) acute only"],
    ],
    "2.1 Live clinics — none of these is optional or “appendix only”",
  )}
  <p>Oral GLP-1 and orlistat use the <strong>same</strong> <code>weight-loss</code> pack as injectable GLP-1. Period Delay and Migraine have their own packs and must be selected in the side panel when those orders are screened.</p>
</section>

<section>
  <h2>3. Lawful access: SCR rules, Caldicott and UK GDPR</h2>
  <p>Opening an SCR is processing of special-category health data. It is lawful at EveryDayMeds only when the NHS rules <em>and</em> UK data-protection law are both met. The extension does not create a second lawful basis — it only runs after Spine has already displayed a record the clinician was entitled to see.</p>

  <h3>3.1 NHS Summary Care Record rules</h3>
  <p>NHS England Digital requires, for pharmacy SCR access:</p>
  <ul>
    <li><strong>Authentication and role-based access</strong> — the clinician logs in as themselves (smartcard / NHS Identity). Shared logins are prohibited.</li>
    <li><strong>Legitimate relationship</strong> — you are providing care for this patient on this order, at this moment. Spine will ask you to confirm that.</li>
    <li><strong>Permission to view (PTV)</strong> — the patient has agreed that we may view their SCR for this care. EveryDayMeds records PTV on the consultation (opt-out box). Confirm PTV on Spine before the Clinical tab. Emergency Access is <strong>not</strong> used for this private service; we are not an emergency provider.</li>
    <li><strong>Audit</strong> — every view creates an alert for the appointed SCR governance person (privacy officer) to sample against orders and opening hours. Unauthorised access will be noticed.</li>
  </ul>
  <p>NHS guidance allows PTV each time, or <strong>extended PTV</strong> for ongoing care if the patient was told it would cover future views and can withdraw. Our consultation wording is extended PTV for the duration of treatment with EveryDayMeds; withdrawal = no further Spine access and, where an SCR exists, no further supply (Macro 11).</p>

  <h3>3.2 Caldicott principles (how we behave in the record)</h3>
  <ol>
    <li>Justify the purpose — safe private prescribing of this request, nothing else.</li>
    <li>Do not use identifiable data unless it is necessary.</li>
    <li>Use the minimum necessary — medicines, allergies, diagnoses/problems, and coded height/weight only where the clinic SOP requires it.</li>
    <li>Access on a need-to-know basis — named registered professionals with Spine rights.</li>
    <li>Everyone understands their responsibilities — this SOP and training.</li>
    <li>Comply with the law — UK GDPR, DPA 2018, common-law duty of confidence, GPhC standards.</li>
    <li>The duty to share for care does not authorise browsing or marketing.</li>
    <li>Inform the patient — consultation PTV and the Privacy Policy.</li>
  </ol>

  <h3>3.3 UK GDPR / DPA 2018</h3>
  ${table(
    ["Question", "EveryDayMeds position"],
    [
      ["Controller", "OVIO Ltd t/a EveryDayMeds (ICO ZB897471). The extension is a local aid used by our staff; it is not a separate controller and not a consumer app."],
      ["Article 6", "6(1)(b) contract (assessing and supplying the ordered treatment) and 6(1)(c) where pharmacy record-keeping is a legal obligation."],
      ["Article 9 (health data)", "9(2)(h) — healthcare under the responsibility of a registered professional, with the professional obligation of secrecy. We do not use health data for marketing."],
      ["What we tell patients", "Prescribing and Dispensing Policy: prescribers may access the SCR with consent. Consultation: permission to access NHS SCR. Privacy Policy: health data used for suitability, prescribing and dispensing; access limited to authorised clinical staff."],
      ["GPhC distance-selling", "February 2025 guidance: get the information needed for a safe supply, including from the person’s medical records (for example their SCR), and manage the risk when the record is missing or limited."],
      ["Retention of clinical decisions", "Prescribing rationale is recorded in RxPortal (pharmacy records, minimum 8 years). That is not the same as storing a copy of the SCR."],
    ],
  )}
  <div class="callout critical">
    <h3>Do not copy the SCR into RxPortal</h3>
    <p>Record the clinically relevant finding, the date on the record, and the decision. Pasting the whole SCR (or screenshots of unrelated pages) is excessive processing and a confidentiality risk. The extension must not be used as a way to export the record off Spine.</p>
  </div>
</section>

<section>
  <h2>4. Roles</h2>
  ${table(
    ["Role", "Duty"],
    [
      ["Prescriber", "Eligibility first; correct clinic pack; PTV; Spine access in own name; mandatory manual read; decision and documentation."],
      ["Clinical checker", "Confirm the screen supports supply. Return to re-review if the note or pack is wrong."],
      ["Senior Prescriber", "Ambiguous findings; rejection follow-up calls; first review of keyword-change proposals."],
      ["Clinical Lead", "Owner of this SOP and of live keyword packs."],
      ["Superintendent Pharmacist", "Accountable officer for the registered pharmacy and Spine access."],
      ["SCR governance person (privacy officer)", "Reviews Spine access alerts against orders. Investigates anomalous views."],
      ["Clinical support", "Must not open Clinical tabs or confirm PTV unless they hold an authorised Spine role and have been trained."],
    ],
  )}
</section>

<section>
  <h2>5. When an SCR may be opened</h2>
  <p>All five must be true. If any fails, stop.</p>
  <ol>
    <li>There is a current eligible order (or documented clinical safety follow-up) for this patient.</li>
    <li>ID has passed — and, for weight-management, weight/BMI verification has passed.</li>
    <li>PTV is recorded on the consultation (patient has not declined).</li>
    <li>You have a legitimate relationship and will log in as yourself.</li>
    <li>The clinic pack in the side panel matches this order.</li>
  </ol>
  <div class="callout critical">
    <h3>Eligibility before Spine</h3>
    <p>Opening SCR before ID (and required weight checks) is wrongful access — Section 15. Do not use anything already seen until the incident is logged and a Senior Prescriber says how to proceed.</p>
  </div>
</section>

<section>
  <h2>6. How to access NHS Spine</h2>
  <ol>
    <li>From RxPortal / the extension, open NHS Spine (National Care Records Service) with <strong>Open NHS site</strong>.</li>
    <li>Sign in with your own NHS Identity / EveryDayMeds clinical credentials and authenticator. Never share.</li>
    <li>Choose your own clinical role. Advanced search: gender, name, date of birth as a <strong>single date</strong>.</li>
    <li>Match at least three identifiers (name, DOB, address or NHS number) before opening. Several people with the same name and DOB: use address; do not open the wrong record.</li>
    <li>Clinical tab. Confirm PTV = Yes only if it is on the order.</li>
    <li>Read acute and repeat medicines, diagnoses, problems/issues, allergies. Weight-management: coded height/weight if present.</li>
    <li>Let the extension highlight matches, then finish the <strong>manual</strong> read. Document in RxPortal. Return to Find patient.</li>
  </ol>
</section>

<section>
  <h2>7. Permission to view, no SCR, limited SCR, multiple matches</h2>
  ${table(
    ["Situation", "Action"],
    [
      ["PTV granted, SCR found", "Screen using the correct pack. Document."],
      ["PTV declined, an SCR would exist", "Do not open Spine. Macro 11. Written grant later → document then screen. Continued refusal → reject and refund."],
      ["No person found / no English SCR", "Document “SCR unavailable” (new registration, bad demographics, Wales/Scotland/NI, practice not uploading, not GP-registered, enhanced privacy). Prescribe from the consultation only if the clinic SOP allows and you are satisfied. Escalate if photos, tags or pregnancy answers raise doubt."],
      ["Limited or locked SCR", "Document “SCR checked but limited”. Act on what is visible. Do not bypass a lock."],
      ["Duplicate name and DOB", "Third identifier (address / NHS number) before any Clinical tab."],
    ],
  )}
  <p>Patients in the devolved nations do not have an English SCR. That is unavailability, not a PTV refusal. Use two-way communication if independent verification is still required.</p>
</section>

<section>
  <h2>8. The EveryDayMeds SCR Pre-Screen extension</h2>
  <p>The extension (EveryDayMeds SCR Pre-Screen) is an <strong>assistive clinical check</strong> for staff who already have lawful Spine access. It is not an NHS product, not a second copy of the care record, and not a decision engine.</p>

  <h3>8.1 What it does</h3>
  <div class="flow">
    <div class="box">Select clinic pack</div>
    <div class="arrow">→</div>
    <div class="box lime">Spine already open after PTV</div>
    <div class="arrow">→</div>
    <div class="box">Read the page locally</div>
    <div class="arrow">→</div>
    <div class="box lime">Highlight matches for you to judge</div>
  </div>
  <ul>
    <li>It reads the SCR <strong>already displayed in the browser</strong> after you have confirmed PTV. It does not call NHS APIs to pull extra records, and it cannot open a record you were not shown.</li>
    <li>Matching runs <strong>on the clinician’s device</strong> against the selected clinic’s <code>rules.json</code> (keywords and stems). Findings are listed in a results tab so you can jump to the relevant lines.</li>
    <li>It may surface coded height and weight when present. You still confirm those figures on the Spine page.</li>
    <li>It can help fill Find Patient demographics from the order so the <em>correct</em> person is searched — reducing wrong-record risk. You still verify identifiers before opening.</li>
  </ul>

  <h3>8.2 What it must not do — and does not do</h3>
  ${table(
    ["Risk people worry about", "How this tool is built"],
    [
      ["Uploading the SCR to EveryDayMeds or a cloud AI", "Scan results and pending patient details are written to <code>chrome.storage.session</code> on that browser profile only. The scan path does not POST the record to rx.everydaymeds.co.uk or any other host. Results are cleared when the results tab unloads and when the browser session ends."],
      ["Keeping a shadow medical record", "Session storage is temporary. The clinical record of the decision lives in RxPortal as a short note — not as an SCR extract. Condition choice (<code>edmSelectedCondition</code>) in local storage is a clinic name only, not patient data."],
      ["Wider web tracking", "Host permissions are limited to RxPortal and NHS Spine / NHS Identity URLs. The extension is not injected into unrelated sites."],
      ["Changing or writing the NHS record", "Read-only of page content. No write-back to Spine."],
      ["Replacing the prescriber", "A “pass” from the tool is not a prescription. Manual review is mandatory even if no keyword hits. A “fail” is a prompt to apply this SOP and the clinic protocol, not an automatic reject by software."],
      ["Giving staff extra Spine rights", "If you cannot log into Spine, the extension cannot show you an SCR. Access control remains NHS Identity + PTV + legitimate relationship."],
    ],
  )}

  <h3>8.3 Why this is consistent with UK GDPR</h3>
  <p>The processing purpose is unchanged: a registered professional reviewing the SCR they have already been permitted to view, in order to prescribe safely. Local highlighting is <strong>the same data, same purpose, same people</strong>, with less risk of a missed contraindication. It is not a new disclosure, not overseas processing of the SCR, not profiling for marketing, and not automated decision-making under UK GDPR Article 22 — a human always issues or refuses the prescription.</p>
  <p>Article 5 principles in practice:</p>
  <ul>
    <li><strong>Lawfulness, fairness, transparency</strong> — PTV and published policies; patients are told we may access SCR.</li>
    <li><strong>Purpose limitation</strong> — screening this order only.</li>
    <li><strong>Data minimisation</strong> — session-only working copy; no wholesale export; notes limited to the decision.</li>
    <li><strong>Accuracy</strong> — you read the source record; the tool can false-positive (stems) or miss free text — that is why the human read is mandatory.</li>
    <li><strong>Storage limitation</strong> — session storage; pharmacy notes retained under professional record-keeping, not as duplicate SCRs.</li>
    <li><strong>Integrity and confidentiality</strong> — device login, Spine RBAC, no shared extension profiles, privacy-officer audit of Spine views.</li>
    <li><strong>Accountability</strong> — this SOP, training, keyword change control, incident reporting.</li>
  </ul>
  <div class="callout lime">
    <h3>Assistive tool — one-line rule</h3>
    <p>If you would not be allowed to look at the SCR without the extension, you are not allowed to look at it with the extension. The software only helps you read what you are already authorised to see, on your machine, without sending that record onwards.</p>
  </div>
  <p>If a device is lost or a session is left unlocked, treat it as a confidentiality incident. Close Spine and the results tab when you leave the desk. Do not screenshot full SCRs into chat, email or personal drives.</p>
</section>

<section>
  <h2>9. Keyword management</h2>
  <p>Each clinic has its own folder. Never mix packs. Source of truth: <code>src/conditions/&lt;clinic&gt;/rules.json</code>, listed in <code>registry.json</code>.</p>
  <p>A keyword, stem, retirement or outcome change is allowed only if all five are true:</p>
  <ol>
    <li>Clinical need — it would change a decision or force a review if missed.</li>
    <li>Specificity — not a noisy three-letter trap without a recorded false-positive review.</li>
    <li>Clinic isolation — only the pack whose protocol requires it.</li>
    <li>Outcome mapped — reject / flag / counsel / product-specific action, and Section 10 category A–E updated if the default action changes.</li>
    <li>Authorised — Clinical Lead (or Senior Pharmacist with Clinical Lead confirmation). No ad-hoc live edits.</li>
  </ol>
  <p>Raise missed or noisy terms with the duty SP (clinic, wording as seen, no extra identifiers). Approved changes: update <code>rules.json</code> and this SOP’s clinic index together, reload the extension, log the version. Audit live files against Section 11 at least fortnightly.</p>
</section>

<section>
  <h2>10. Five-category decision framework</h2>
  <p>Use this for <strong>every</strong> clinic. Classify each hit, then act. Do not treat a hair-loss flag as a GLP-1 reject.</p>
  ${table(
    ["Category", "Default", "Meaning"],
    [
      ["A — Absolute", "Reject (or product-specific reject)", "Coded mention is enough, unless that clinic defines a time window (then B)."],
      ["B — Time-sensitive", "Reject inside the window", "If the date is missing, hold and ask once."],
      ["C — Clinical details", "Hold / message", "Need a fact: stage, eGFR, operation, which product is affected."],
      ["D — Patient assessment", "Hold / judgement", "Need current status: oncology, pregnancy, mood, alcohol, support at home."],
      ["E — Knowledge / counsel", "Often prescribe with counselling, or escalate", "Context only — not an automatic stop."],
    ],
  )}
  <p>Bundle every question into one RxPortal message. Unsure → Senior Prescriber, do not guess.</p>
</section>

<section>
  <h2>11. Clinic packs — what we look for</h2>
  <p>The tables below are the <strong>working index</strong> (rule name, action, example terms). The full term list is in each pack’s <code>rules.json</code> — that file is what the scanner uses. Do not maintain a second 100-page dictionary in this SOP.</p>

  <h3>11.1 Weight Management — injectable and oral (<code>weight-loss</code>)</h3>
  <p>Protocols EDM-WM-01 / EDM-WM-CI-01 / EDM-ORL-01. Same pack for Mounjaro, Wegovy, oral GLP-1, Orlistat and Mysimba. Oral orders still need this pack selected — not ED or migraine.</p>
  ${table(
    ["Cat.", "Typical findings"],
    [
      ["A", "Pancreatitis; coded eating disorder; T1DM; cirrhosis/transplant/end-stage liver; MEN2/MTC; insulin on repeat; listed NTI or oral diabetes drugs on repeat; NYHA IV; long QT; IBD/stoma/gastroparesis; secondary endocrine obesity; NAION/maculopathy; sickle cell; PKD; current suicidal thoughts."],
      ["B", "Bariatric surgery or cholecystectomy &lt;12 months; acute insulin/NTI/oral diabetes drug &lt;3 months; orlistat concurrent with new GLP-1; SI/attempt or alcohol dependence in last 12 months; new mood code or antidepressant change &lt;3 months."],
      ["C", "Gallstones without proven cholecystectomy; HF without stage; CKD without eGFR (reject if &lt;30); retinopathy type / whether under eye clinic."],
      ["D", "Cancer other than MEN2/MTC; pregnancy/breastfeeding/TTC; dementia/support; malabsorption."],
      ["E", "Knowledge-base items in EDM-WM-CI-01 (stable IHD, treated hypothyroidism, etc.). Existing GLP-1 on a transfer is usually PUE/dose, not auto-reject. Orlistat interacting medicines: follow EDM-ORL-01 as well as this pack."],
    ],
  )}
  ${ruleIndex("weight-loss", 5)}

  <h3>11.2 Erectile Dysfunction (<code>erectile-dysfunction</code>)</h3>
  <p>Protocol EDM-ED-01. Many cardiac, BP, nitrate and CYP3A4 findings are <strong>service-level rejects</strong> because we cannot examine or monitor remotely. Diabetes is counsel, not a barrier. Ulcers, unstable mental health and some context rules are flag/review.</p>
  ${guideRows("erectile-dysfunction")}
  ${ruleIndex("erectile-dysfunction", 4)}

  <h3>11.3 Premature Ejaculation (<code>premature-ejaculation</code>)</h3>
  <p>Protocol EDM-PE-01. Dapoxetine is the only PE medicine — a reject is a whole-service decline. Finasteride 1 mg for hair loss is <strong>not</strong> an exclusion. Alcohol is counsel. Isolated vasovagal syncope with a trigger is flag; recurrent unexplained syncope is reject. Family-history wording usually downgrades reject → flag except glaucoma family history (stays reject).</p>
  ${ruleIndex("premature-ejaculation", 4)}

  <h3>11.4 Hair Loss (<code>hair-loss</code>)</h3>
  <p>Protocol EDM-HL-01. Route by product: <span class="badge reject">reject service</span> closes both; <span class="badge reject">reject finasteride</span> leaves minoxidil open if suitable; <span class="badge reject">reject minoxidil</span> leaves finasteride open. Mental-health and sexual-function rules are <strong>12-month</strong> windows; undated hits flag. Hypertension including “well controlled” still rejects minoxidil. SI on SCR within 12 months overrides a reassuring questionnaire. Offer the remaining product positively when only one pathway closes.</p>
  ${ruleIndex("hair-loss", 4)}

  <h3>11.5 Period Delay (<code>period-delay</code>)</h3>
  <p>Protocol EDM-PD-01. Norethisterone is not supplied where SmPC or service exclusions apply. Pregnancy, VTE, arterial disease, significant liver disease, hormone-sensitive cancer, undiagnosed bleeding, and migraine <strong>with aura</strong> are hard stops. Existing hormonal contraception, anticoagulants, enzyme inducers, many AEDs, and HIV/HCV therapy are medication rejects. Diabetes / BP / lipid medicines on SCR are a consultation-alignment screen — follow EDM-PD-01, do not ignore them.</p>
  ${guideRows("period-delay")}
  ${ruleIndex("period-delay", 5)}

  <h3>11.6 Migraine (<code>migraine</code>)</h3>
  <p>Protocol EDM-MIG-01. Acute treatment only (not prevention). Continuation service: doctor-diagnosed migraine required. Part A (triptans) carries cardiovascular exclusions; Part B (rimegepant) is non-vasoconstrictive but has CYP3A4 / P-gp rules. Red flags and excluded subtypes (hemiplegic, basilar/brainstem, ophthalmoplegic) are not “treat anyway”. Pregnancy/TTC/breastfeeding is a whole-service decline. Our own triptans or rimegepant already on SCR, and a coded migraine diagnosis, are <strong>review/context</strong> — they must not fail the scan as if they were contraindications.</p>
  ${guideRows("migraine")}
  ${ruleIndex("migraine", 4)}
</section>

<section>
  <h2>12. Height and weight (weight-management only)</h2>
  <p>If the SCR (or the tool) shows height/weight, confirm on the page. Height within 3 cm is consistent; 3–5 cm recalculate BMI; &gt;5 cm message (Macro 14). Weight: use EDM-WM-01 variance-by-time. Out of range → Macro 15; SCR weight &gt;12 months old and &gt;15 kg different → Macro 17 and escalate. On 6-month repeats do not re-litigate accepted old values unless new data changes eligibility. BMI &lt;21 on SCR — review and reject where the protocol requires.</p>
</section>

<section>
  <h2>13. Repeat screens</h2>
  <p>A completed screen is valid for <strong>6 months</strong> for that clinic unless a new safety signal appears. At repeat: read previous notes first; look for <em>new</em> medicines, diagnoses, pregnancy or mental-health entries; apply tightened guidance and tell the patient if our rules have changed; PSI if a previous supply now looks mistaken.</p>
</section>

<section>
  <h2>14. Documentation</h2>
  ${table(
    ["Outcome", "Note"],
    [
      ["Clear after tool + manual read", "Normal: SCR pass — no contraindications to [clinic/product]. ID (and weight if WM) verified. Issued."],
      ["Tool flagged, you judged noise", "Normal: keyword reviewed as historical / family history / wrong context. Issued."],
      ["Absolute CI", "Critical: [condition] [date if on SCR]. Rejected. Macro 12/13 or 115/116 as appropriate."],
      ["Need information", "Normal: further information — message [link]. Tag awaiting customer response."],
      ["No / limited SCR", "Normal: unavailable or limited, with reason. Proceeding per clinic SOP or escalated."],
    ],
  )}
</section>

<section>
  <h2>15. Wrongful access</h2>
  <div class="callout critical">
    <h3>Report immediately (PharmSmart / ReportSmart)</h3>
    <ul>
      <li>SCR opened before ID / required weight checks.</li>
      <li>Wrong patient; no PTV; no current eligible order; someone else’s Spine login.</li>
    </ul>
    <p>Leave the wrong record at once. Do not use information obtained in error. Escalate duty of candour / privacy with Clinical Lead and Superintendent — do not handle that alone.</p>
  </div>
</section>

<section>
  <h2>16. Escalation, rejection and summary</h2>
  <p><strong>Escalate</strong> when macros have been used and you still cannot decide, when a line may or may not be a CI for this clinic, when height/weight variance needs a second clinician, or when safeguarding applies (follow the safeguarding policy, do not only reject).</p>
  <p><strong>Reject</strong> in RxPortal, send Macro 12/13 if the decision is SCR-led or 115/116 if it is consultation/evidence-led, critical note, Docman GP notice where treatment stops. Prefer the SCR macro when both sources show the same problem and SCR was the documented basis.</p>
  <p><strong>Worked sequence:</strong> eligibility and ID → PTV → correct pack → Spine in your name → extension highlight → mandatory manual read → classify A–E for that clinic → one message or reject → short note. The extension only helps you read; it never authorises a view you should not have, and it never sends the record away from your device.</p>
</section>

<section>
  <h2>Appendix A — Where the full keyword lists live</h2>
  <p>Section 11 is the working index (rule, action, example terms). The scanner’s complete dictionaries are the authorised files — not a second copy in this PDF:</p>
  <ul>
    <li><code>src/conditions/weight-loss/rules.json</code></li>
    <li><code>src/conditions/erectile-dysfunction/rules.json</code></li>
    <li><code>src/conditions/premature-ejaculation/rules.json</code></li>
    <li><code>src/conditions/hair-loss/rules.json</code></li>
    <li><code>src/conditions/period-delay/rules.json</code></li>
    <li><code>src/conditions/migraine/rules.json</code></li>
  </ul>
  <p>If a case and Section 11 disagree, <code>rules.json</code> after Clinical Lead approval wins, and Section 11 is updated the same day.</p>
</section>

<section>
  <h2>Appendix B — Macros</h2>
  <p>RxPortal templates, EveryDayMeds sign-off. Full body text sits in the macro library.</p>
  ${table(
    ["No.", "Use"],
    [
      ["1", "Time-sensitive finding, date not on SCR"],
      ["2", "Gallbladder / cholecystectomy not evidenced"],
      ["3", "Cancer other than MEN2/MTC"],
      ["4 / 5", "Heart failure stage / CKD eGFR"],
      ["6 / 7 / 8", "Pregnancy · dementia/support · malabsorption"],
      ["9 / 10", "Mental health · alcohol"],
      ["11", "PTV not granted — do not open Spine"],
      ["12 / 13", "Reject repeat / new — SCR-led"],
      ["14–17", "Height/weight variance (WM)"],
      ["115 / 116", "Reject repeat / new — consultation or other evidence, not SCR-led"],
    ],
  )}
  <div class="callout">
    <h3>Macro 11 — permission not granted</h3>
    <p>We cannot prescribe if SCR access is declined where a record exists. Invite them to grant PTV in the reply; otherwise reject and refund. Sign off as EveryDayMeds Clinical Team.</p>
  </div>
</section>

<section>
  <h2>Appendix C — What the patient is told</h2>
  <p>PTV is opt-out on the consultation. Unticked = no Spine access and, where an SCR exists, no supply. Published policies state that EveryDayMeds (OVIO Ltd, GPhC 9012878) may access the SCR with consent for safe supply; that incomplete records may require two-way communication; that relevant information may be shared with the GP; and that health data is not used for marketing. See <a href="https://everydaymeds.co.uk/pages/prescribing-and-dispensing-policy">Prescribing and Dispensing Policy</a> and <a href="https://everydaymeds.co.uk/pages/privacy-policy">Privacy Policy</a>.</p>
</section>

<section>
  <h2>Appendix D — Version history</h2>
  ${table(
    ["Version", "Date", "Summary"],
    [
      ["1.0", TODAY, "First EveryDayMeds-wide SCR SOP."],
      [
        "1.1",
        TODAY,
        "Customised IG/GDPR and NHS PTV/legitimate-relationship wording. Extension described as read-only, local, session-only assistive software (no SCR export). Period Delay and Migraine moved into the main clinic sections. Removed duplicated keyword dictionaries that inflated the file; live rules remain indexed from rules.json.",
      ],
    ],
  )}
  <p class="footer-note">OVIO LTD t/a EveryDayMeds · EDM-SCR-01 v${VERSION} · Confidential · ${TODAY}</p>
</section>

</div>
</body>
</html>`;

const outHtml = path.join(OUT_DIR, "EverydayMeds-SCR-SOP.html");
fs.writeFileSync(outHtml, html, "utf8");
console.log("Wrote", outHtml, "bytes", fs.statSync(outHtml).size);
