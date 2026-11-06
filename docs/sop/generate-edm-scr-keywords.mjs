/**
 * EveryDayMeds SCR Keyword Library (EDM-SCR-01-KW)
 * Companion to the access/GDPR SOP — full live keyword lists for every clinic pack.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const OUT_DIR = __dirname;
const TODAY = "28 August 2026";
const VERSION = "1.1";

const CLINIC_ORDER = [
  "weight-loss",
  "erectile-dysfunction",
  "premature-ejaculation",
  "hair-loss",
  "period-delay",
  "migraine",
];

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
    let groups = [];
    try {
      groups = c.keywordGroupsFile ? loadJson(c.keywordGroupsFile) : [];
    } catch {
      groups = [];
    }
    return [c.id, { ...c, rules, meta, groups }];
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

function chips(list) {
  if (!list?.length) return "";
  return `<div class="chips">${list.map((k) => `<span class="chip">${esc(k)}</span>`).join("")}</div>`;
}

function ruleCard(r, summary) {
  const o = outcomeOf(r);
  const kws = r.keywords || [];
  const stems = r.stem_keywords || [];
  return `<article class="rule">
    <div class="rule-head">
      <code>${esc(r.id)}</code>
      <h4>${esc(r.name)}</h4>
      <span class="badge ${outcomeBadge(o)}">${esc(o)}</span>
      <span class="count">${kws.length} keyword${kws.length === 1 ? "" : "s"}${stems.length ? ` · ${stems.length} stem${stems.length === 1 ? "" : "s"}` : ""}</span>
    </div>
    ${summary ? `<p class="rule-sum">${esc(summary)}</p>` : ""}
    ${kws.length ? `<p class="label">Keywords scanned</p>${chips(kws)}` : `<p class="muted">No text keywords — numeric or observation rule (the scanner reads values, not these phrases).</p>`}
    ${stems.length ? `<p class="label">Stem matches (broader catch)</p>${chips(stems)}` : ""}
  </article>`;
}

function clinicSection(id) {
  const pack = packs[id];
  const guide = Object.fromEntries((pack.meta.ruleGuide || []).map((g) => [g.id, g.summary]));
  const products = (pack.meta.products || []).map(esc).join("; ");
  const protocol = pack.meta.protocol ? esc(pack.meta.protocol) : "See clinic prescribing protocol";
  const nKw = pack.rules.reduce((n, r) => n + (r.keywords || []).length, 0);
  const nStem = pack.rules.reduce((n, r) => n + (r.stem_keywords || []).length, 0);
  const cards = pack.rules.map((r) => ruleCard(r, guide[r.id])).join("");
  return `<section class="clinic" id="${esc(id)}">
    <h2>${esc(pack.label)}</h2>
    <p><strong>Tool pack:</strong> <code>${esc(id)}</code> · <strong>Protocol:</strong> ${protocol}</p>
    <p><strong>Products:</strong> ${products || "—"}</p>
    <p class="muted">${pack.rules.length} rules · ${nKw} keywords · ${nStem} stems · file <code>${esc(pack.rulesFile)}</code></p>
    ${cards}
  </section>`;
}

const overviewRows = CLINIC_ORDER.map((id) => {
  const p = packs[id];
  const nKw = p.rules.reduce((n, r) => n + (r.keywords || []).length, 0);
  return [
    esc(p.label),
    `<code>${esc(id)}</code>`,
    String(p.rules.length),
    String(nKw),
    esc((p.meta.products || []).slice(0, 4).join(", ")) + ((p.meta.products || []).length > 4 ? "…" : ""),
  ];
});

const css = `
:root { --forest:#0B4131; --forest-mid:#0f5240; --lime:#BFDF72; --ink:#1a2e23; --muted:#4b5c54; --line:#c8d4cc; --mist:#eef4ef; --reject:#8f2034; --reject-bg:#fff4f4; --flag:#8a5a12; --flag-bg:#fff7e8; --counsel:#0f5240; --counsel-bg:#eef6e8; }
* { box-sizing: border-box; }
html { font-size: 10.5pt; }
body { margin:0; color:var(--ink); font-family:Calibri,"Segoe UI",Arial,Helvetica,sans-serif; line-height:1.42; background:#fff; }
.page-wrap { max-width:210mm; margin:0 auto; padding:10mm 12mm 14mm; }
h1,h2,h3,h4 { color:var(--forest); }
h1 { font-size:22pt; line-height:1.2; margin:0 0 4mm; }
h2 { font-size:14pt; margin:8mm 0 3mm; padding-bottom:1.5mm; border-bottom:2.5pt solid var(--forest); break-after:avoid; }
h4 { font-size:11pt; margin:0; }
p { margin:0 0 2.2mm; }
.muted { color:var(--muted); }
code { font-family:Consolas,"Courier New",monospace; font-size:8.5pt; color:var(--forest); }
.cover { padding:2mm 0 6mm; }
.topline { display:flex; justify-content:space-between; border-bottom:1.25pt solid var(--forest); padding-bottom:3mm; margin-bottom:8mm; font-size:8pt; font-weight:700; color:var(--forest-mid); letter-spacing:.04em; text-transform:uppercase; }
.brand img { width:78mm; height:auto; display:block; }
.org { margin:3mm 0 0; font-weight:700; color:var(--forest); }
.kicker { font-size:9pt; font-weight:700; letter-spacing:.22em; text-transform:uppercase; color:var(--forest-mid); margin:8mm 0 2mm; }
.code { font-size:13pt; font-weight:700; color:var(--forest); margin:2mm 0 6mm; }
.lime-bar { height:4mm; background:linear-gradient(90deg,var(--forest) 0 62%,var(--lime) 62% 100%); margin:8mm 0; border-radius:2px; }
table { width:100%; border-collapse:collapse; margin:0 0 5mm; font-size:9pt; }
caption { caption-side:top; text-align:left; font-weight:700; color:var(--forest); margin:0 0 1.5mm; }
th,td { border:0.5pt solid #b0bdb6; padding:1.8mm 2.2mm; vertical-align:top; text-align:left; }
th { background:var(--forest); color:#fff; }
tr:nth-child(even) td { background:#f7faf8; }
.callout { border-left:4pt solid var(--lime); background:var(--mist); padding:3mm 4mm; margin:0 0 5mm; }
.callout h3 { margin:0 0 1.5mm; font-size:11pt; border:0; }
.badge { display:inline-block; padding:.3mm 2mm; border-radius:8px; font-size:8pt; font-weight:700; letter-spacing:.04em; text-transform:uppercase; }
.badge.reject { background:var(--reject-bg); color:var(--reject); }
.badge.flag { background:var(--flag-bg); color:var(--flag); }
.badge.counsel { background:var(--counsel-bg); color:var(--counsel); }
.clinic { break-before:page; }
.clinic:first-of-type { break-before:auto; }
.rule { border:0.6pt solid var(--line); border-radius:6px; padding:3mm 3.5mm 3.5mm; margin:0 0 3.5mm; background:#fbfcfb; break-inside:avoid; }
.rule-head { display:flex; flex-wrap:wrap; align-items:baseline; gap:2mm 3mm; margin-bottom:1.5mm; padding-bottom:1.5mm; border-bottom:1pt solid var(--lime); }
.rule-head code { background:var(--forest); color:#fff; padding:0.6mm 1.8mm; border-radius:3px; font-size:8pt; }
.count { font-size:8pt; color:var(--muted); margin-left:auto; }
.rule-sum { font-size:9.2pt; color:var(--forest-mid); margin:0 0 2mm; }
.label { font-size:7.5pt; font-weight:700; letter-spacing:.1em; text-transform:uppercase; color:var(--forest); margin:2mm 0 1.2mm; }
.chips { display:flex; flex-wrap:wrap; gap:1.2mm; }
.chip { display:inline-block; background:#fff; border:0.5pt solid #c5d4cb; border-radius:3px; padding:0.6mm 1.6mm; font-size:8pt; color:var(--ink); }
.toc a { color:var(--forest); text-decoration:none; font-weight:700; }
.footer-note { margin-top:8mm; padding-top:3mm; border-top:0.5pt solid var(--line); font-size:8pt; color:var(--muted); text-align:center; letter-spacing:.08em; text-transform:uppercase; }
@page { size:A4; margin:12mm 11mm 14mm; }
@media print {
  body { print-color-adjust:exact; -webkit-print-color-adjust:exact; }
  .clinic { break-before:page; }
  .clinic:first-of-type { break-before:auto; }
}
`;

const html = `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8"/>
<title>EDM-SCR-01-KW — SCR Keyword Library</title>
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
  <p class="kicker">Companion to EDM-SCR-01</p>
  <h1>SCR Pre-Screen Keyword Library</h1>
  <p class="code">EDM-SCR-01-KW · Version ${VERSION}</p>
  <p>This document lists <strong>every live clinic pack</strong> in the EveryDayMeds SCR Pre-Screen tool and <strong>every keyword and stem</strong> the scanner currently looks for. It is generated from the authorised <code>rules.json</code> files. Use it next to the access / GDPR SOP (EDM-SCR-01) — that SOP explains when you may open an SCR; this file shows what the tool highlights once the record is open.</p>
  ${table(
    ["Field", "Detail"],
    [
      ["Document", "EDM-SCR-01-KW — Keyword Library"],
      ["Parent SOP", "EDM-SCR-01 Summary Care Record Access, Screening and Keyword Management"],
      ["Clinics", "Weight Management; Erectile Dysfunction; Premature Ejaculation; Hair Loss; Period Delay; Migraine"],
      ["Source of truth", "src/conditions/&lt;clinic&gt;/rules.json — if this PDF and the file disagree, the file (after Clinical Lead approval) wins"],
      ["Clinical owner", "Mostafa Damghani (Clinical Lead, GPhC 2231704)"],
      ["Approved by", "Mahommed Zunaid Ayub Patel (Superintendent Pharmacist, GPhC 2217101)"],
      ["Effective", TODAY],
      ["Status", `Version ${VERSION}`],
    ],
    "Document control",
  )}
  <div class="callout">
    <h3>How to read a chip</h3>
    <p>Each grey chip is an exact search term (case-insensitive). <strong>Stems</strong> match the start of a longer word (for example <code>pregn</code> matches pregnancy). A hit is a prompt for the prescriber — not an automatic reject. Actions: <span class="badge reject">reject</span> hard stop or product-specific stop · <span class="badge flag">flag</span> review · <span class="badge counsel">counsel</span> counselling / not a barrier.</p>
  </div>
  ${table(["Clinic", "Pack", "Rules", "Keywords", "Products (sample)"], overviewRows, "Live packs at a glance")}
  <p><strong>Contents</strong></p>
  <ol class="toc">
    ${CLINIC_ORDER.map((id, i) => `<li><a href="#${esc(id)}">${i + 1}. ${esc(packs[id].label)}</a></li>`).join("")}
  </ol>
</section>

${CLINIC_ORDER.map(clinicSection).join("\n")}

<p class="footer-note">OVIO LTD t/a EveryDayMeds · EDM-SCR-01-KW v${VERSION} · Generated from live rules ${TODAY} · Confidential</p>
</div>
</body>
</html>`;

const outHtml = path.join(OUT_DIR, "EverydayMeds-SCR-Keyword-Library.html");
fs.writeFileSync(outHtml, html, "utf8");
console.log("Wrote", outHtml, "bytes", fs.statSync(outHtml).size);
console.log(
  "Totals",
  CLINIC_ORDER.map((id) => {
    const p = packs[id];
    return `${id}:${p.rules.length}r/${p.rules.reduce((n, r) => n + (r.keywords || []).length, 0)}kw`;
  }).join(" "),
);
