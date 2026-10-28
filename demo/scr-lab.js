/**
 * Prescriber SCR lab rendered with the live PharmaCare SCR markup.
 * Before = NHS Summary Care Record. After = PharmaHelper checker.
 */
import { ruleOutcome, scanReferenceFolderKeywords } from '/src/engine/referenceFolderKeywordEngine.js';

const PATIENTS = {
  'weight-loss': { name: 'EveryDayMeds Test Patient', first: 'EVERYDAYMEDS', last: 'PATIENT', gender: 'Female', dob: '15-Jan-1990', nhs: '241 428 5893', kg: 130, cm: 200 },
  'period-delay': { name: 'Hannah Cole', first: 'HANNAH', last: 'COLE', gender: 'Female', dob: '02-Apr-1998', nhs: '610 284 3371', kg: 64, cm: 168 },
  'erectile-dysfunction': { name: 'James Okonkwo', first: 'JAMES', last: 'OKONKWO', gender: 'Male', dob: '19-Nov-1979', nhs: '485 119 2206', kg: 86, cm: 180 },
  migraine: { name: 'Priya Nair', first: 'PRIYA', last: 'NAIR', gender: 'Female', dob: '08-Jul-1988', nhs: '332 907 4418', kg: 70, cm: 165 },
  'premature-ejaculation': { name: 'Daniel Hughes', first: 'DANIEL', last: 'HUGHES', gender: 'Male', dob: '21-May-1992', nhs: '558 640 1194', kg: 82, cm: 178 },
  'hair-loss': { name: 'Owen Clarke', first: 'OWEN', last: 'CLARKE', gender: 'Male', dob: '30-Sep-1985', nhs: '774 215 8830', kg: 79, cm: 176 },
};

const BEFORE_NAV = [
  ['scr-search', 'Search this Summary Care Record'],
  ['AllergiesandAdverseReactions', 'Allergies and Adverse Reactions'],
  ['AcuteMedications', 'Acute Medications'],
  ['CurrentRepeatMedications', 'Current Repeat Medications'],
  ['DiscontinuedRepeatMedications', 'Discontinued Repeat Medications'],
  ['Diagnoses', 'Diagnoses'],
  ['ProblemsandIssues', 'Problems and Issues'],
  ['ClinicalObservationsandFindings', 'Clinical Observations and Findings'],
  ['Treatments', 'Treatments'],
  ['PersonalPreferences', 'Personal Preferences'],
  ['ServicesCareProfessionalsandCarers', 'Services, Care Professionals and Carers'],
  ['CareProfessionalDocumentation', 'Care Professional Documentation'],
];

const AFTER_NAV = [
  ['scr-search', 'Search record', 'Search this Summary Care Record'],
  ['AllergiesandAdverseReactions', 'Allergies', 'Allergies and Adverse Reactions'],
  ['AcuteMedications', 'Acute medications', 'Acute Medications'],
  ['CurrentRepeatMedications', 'Repeat medications', 'Current Repeat Medications'],
  ['DiscontinuedRepeatMedications', 'Discontinued meds', 'Discontinued Repeat Medications'],
  ['Diagnoses', 'Diagnoses', 'Diagnoses'],
  ['ProblemsandIssues', 'Problems & issues', 'Problems and Issues'],
  ['ClinicalObservationsandFindings', 'Observations', 'Clinical Observations and Findings'],
  ['Treatments', 'Treatments', 'Treatments'],
  ['PersonalPreferences', 'Personal Preferences', 'Personal Preferences'],
  ['ServicesCareProfessionalsandCarers', 'Services & professionals', 'Services, Care Professionals and Carers'],
  ['CareProfessionalDocumentation', 'Care documentation', 'Care Professional Documentation'],
];

const SECTION_ID = {
  allergies: 'AllergiesandAdverseReactions',
  acute: 'AcuteMedications',
  repeat: 'CurrentRepeatMedications',
  stopped: 'DiscontinuedRepeatMedications',
  diagnoses: 'Diagnoses',
  problems: 'ProblemsandIssues',
  observations: 'ClinicalObservationsandFindings',
  treatments: 'Treatments',
};

const FORCED_PHRASE = {
  'PE-BP-NUMERIC': 'Blood pressure 88/54 mmHg',
  'PE-RENAL-NUMERIC': 'eGFR 42',
  'HL-OBS-BP': 'BP 158/96 mmHg',
  'HL-OBS-LABS': 'PSA 1.4',
  'WL-FDY-ROSUVA-40': 'Rosuvastatin 40 mg tablets',
  'WL-OBS-EGFR': 'eGFR 24 ml/min',
  'WL-OBS-TG': 'Triglycerides 6.2 mmol/L',
};

const prepared = new Map();
const state = {
  registry: [],
  condition: null,
  rules: [],
  rows: [],
  findings: [],
  isolated: new Map(),
  mode: 'before',
  selectedId: null,
  search: '',
  tryText: '',
  keywordQuery: '',
  menuFor: '',
  adviceId: null,
  adviceKeyword: '',
  adviceById: {},
  whyById: {},
  disclaimer: false,
};

const els = {
  modeLabel: document.getElementById('mode-label'),
  before: document.getElementById('mode-before'),
  after: document.getElementById('mode-after'),
  banner: document.getElementById('banner'),
  stage: document.getElementById('stage'),
};

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeReg(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function patientFor(condition) {
  return PATIENTS[condition.id] || PATIENTS['weight-loss'];
}

function bmiOf(patient) {
  const metres = patient.cm / 100;
  return Math.round((patient.kg / (metres * metres)) * 10) / 10;
}

function sectionFor(rule) {
  const cat = String(rule.category || '').toLowerCase();
  const id = String(rule.id || '');
  if (id.includes('ALLERGY') || cat.includes('allerg')) return 'allergies';
  if (cat.includes('measure') || cat.includes('obs') || /BP|RENAL-NUMERIC|OBS/.test(id)) return 'observations';
  if (cat.includes('med') || id.includes('-MED-') || id.includes('FINASTERIDE')) return 'repeat';
  return 'diagnoses';
}

function longest(list) {
  return [...list].sort((a, b) => b.length - a.length)[0] || '';
}

function plantedPhrase(rule) {
  if (FORCED_PHRASE[rule.id]) return FORCED_PHRASE[rule.id];
  const keywords = (rule.keywords || []).filter((keyword) => keyword && !String(keyword).includes('*'));
  const nearTerms = (rule.require_nearby?.terms || []).map((term) => String(term).toLowerCase());
  const coversNear = (keyword) => nearTerms.some((term) => keyword.toLowerCase().includes(term));
  const pool = nearTerms.length && keywords.some(coversNear) ? keywords.filter(coversNear) : keywords;
  const phrases = pool.filter((keyword) => /\s/.test(keyword) && keyword.length >= 6);
  let text = longest(phrases) || longest(pool.filter((keyword) => keyword.length >= 6)) || pool[0] || '';
  if (!text) {
    const lab = rule.lab_patterns?.[0];
    text = lab?.test ? `${lab.test} 80` : (rule.name || rule.id);
  }
  if (nearTerms.length && !coversNear(text)) text = `${text} allergy`;
  return text;
}

function rowDate(index) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep'];
  const day = String((index % 27) + 1).padStart(2, '0');
  return `${day} ${months[index % 9]} 2026`;
}

function buildRows(rules) {
  return rules.map((rule, index) => {
    const phrase = plantedPhrase(rule);
    const section = sectionFor(rule);
    const date = rowDate(index);
    const line = `${date} ${phrase}`;
    return {
      rule,
      phrase,
      section,
      sectionId: SECTION_ID[section],
      date,
      line,
      start: 0,
      end: 0,
    };
  });
}

function scanTextFromRows(rows) {
  let cursor = 0;
  const lines = rows.map((row) => {
    row.start = cursor;
    cursor += row.line.length + 1;
    row.end = cursor;
    return row.line;
  });
  return lines.join('\n');
}

function highlightHtml(text, terms, markClass) {
  const unique = [...new Set((terms || []).filter(Boolean))];
  if (!unique.length) return escapeHtml(text);
  const sorted = unique.sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(${sorted.map(escapeReg).join('|')})`, 'gi');
  return String(text).split(pattern).map((part) => {
    const hit = sorted.some((term) => term.toLowerCase() === part.toLowerCase());
    return hit ? `<mark class="${markClass}">${escapeHtml(part)}</mark>` : escapeHtml(part);
  }).join('');
}

function termsForRow(row) {
  const terms = [];
  for (const finding of state.findings) {
    if (finding.matchIndex < row.start || finding.matchIndex >= row.end) continue;
    if (finding.keyword) terms.push(finding.keyword);
    if (finding.actualMatch) terms.push(finding.actualMatch);
  }
  if (state.search.trim().length >= 2) terms.push(state.search.trim());
  return terms;
}

function searchHit(parts) {
  const query = state.search.trim().toLowerCase();
  if (query.length < 2) return false;
  return parts.some((part) => String(part || '').toLowerCase().includes(query));
}

function cardMod(outcome) {
  if (outcome === 'flag') return { card: 'review', btn: ' edm-advice-btn--caution' };
  if (outcome === 'counsel') return { card: 'clinical', btn: ' edm-advice-btn--clinical' };
  if (outcome === 'none') return { card: 'patient', btn: ' edm-advice-btn--patient' };
  return { card: 'absolute', btn: '' };
}

function findingTitle(ruleName, keyword) {
  const term = String(keyword || '');
  const short = term.length > 42 ? `${term.slice(0, 40)}…` : term;
  return short ? `${ruleName} — ${short}` : ruleName;
}

function groupedFindings() {
  const groups = new Map();
  for (const finding of state.findings) {
    if (!groups.has(finding.ruleId)) groups.set(finding.ruleId, []);
    groups.get(finding.ruleId).push(finding);
  }
  return [...groups.entries()];
}

function rowByRule(ruleId) {
  return state.rows.find((row) => row.rule.id === ruleId);
}

function parseHash() {
  const raw = location.hash.replace(/^#/, '');
  const [conditionId, mode, ruleId] = raw.split('/');
  return { conditionId, mode, ruleId: ruleId ? decodeURIComponent(ruleId) : '' };
}

function writeHash() {
  const rule = state.selectedId ? `/${encodeURIComponent(state.selectedId)}` : '';
  const next = `#${state.condition.id}/${state.mode}${rule}`;
  if (location.hash !== next) history.replaceState(null, '', next);
}

function renderChrome() {
  const patient = patientFor(state.condition);
  const isBefore = state.mode === 'before';
  els.stage.className = `scr-page ${isBefore ? 'is-before' : 'is-after'}`;
  els.modeLabel.textContent = isBefore
    ? 'BEFORE — NHS portal-style Summary Care Record'
    : `AFTER — keyword rules for ${state.condition.label}`;
  els.before.classList.toggle('active', isBefore);
  els.after.classList.toggle('active', !isBefore);
  els.before.setAttribute('aria-pressed', String(isBefore));
  els.after.setAttribute('aria-pressed', String(!isBefore));
  els.banner.innerHTML = `
    <span>Demo SCR for <strong>${escapeHtml(patient.name)}</strong> · ${escapeHtml(state.condition.label)} · Toggle Before/After to compare NHS portal vs rule-checked SCR</span>
    <div class="lab-conditions" role="tablist">
      ${state.registry.map((condition) => `
        <button type="button" data-condition="${escapeHtml(condition.id)}" class="${condition.id === state.condition.id ? 'is-active' : ''}">${escapeHtml(condition.label)}</button>
      `).join('')}
    </div>
    <a href="/demo/rules.html">Close SCR</a>
  `;
  paintTryDock();
}

function medRow(row, index) {
  const selected = row.rule.id === state.selectedId ? 'is-selected' : '';
  const hit = searchHit([row.phrase, row.date]) ? 'is-hit' : (index % 2 ? 'alt' : '');
  const item = state.mode === 'after'
    ? highlightHtml(row.phrase, termsForRow(row), 'ph-scr-mark')
    : escapeHtml(row.phrase);
  const type = row.section === 'acute' ? 'Acute Medication' : row.section === 'stopped' ? 'Discontinued Repeat' : 'Repeat Medication';
  return `
    <tr id="row-${escapeHtml(row.rule.id)}" class="${hit} ${selected}" data-rule="${escapeHtml(row.rule.id)}">
      <td>${type}</td>
      <td>Last Issued: ${escapeHtml(row.date)}</td>
      <td>${item}</td>
      <td>As recorded on the synthetic extract</td>
      <td>—</td>
    </tr>
  `;
}

function allergyRow(row, index) {
  const selected = row.rule.id === state.selectedId ? 'is-selected' : '';
  const hit = searchHit([row.phrase]) ? 'is-hit' : (index % 2 ? 'alt' : '');
  const item = state.mode === 'after'
    ? highlightHtml(row.phrase, termsForRow(row), 'ph-scr-mark')
    : escapeHtml(row.phrase);
  return `
    <tr id="row-${escapeHtml(row.rule.id)}" class="${hit} ${selected}" data-rule="${escapeHtml(row.rule.id)}">
      <td>${escapeHtml(row.date)}</td>
      <td>${item}</td>
      <td>Certain</td>
      <td>Moderate</td>
    </tr>
  `;
}

function textRow(row, index) {
  const selected = row.rule.id === state.selectedId ? 'is-selected' : '';
  const hit = searchHit([row.phrase]) ? 'is-hit' : (index % 2 ? 'alt' : '');
  const item = state.mode === 'after'
    ? highlightHtml(row.phrase, termsForRow(row), 'ph-scr-mark')
    : escapeHtml(row.phrase);
  return `
    <tr id="row-${escapeHtml(row.rule.id)}" class="${hit} ${selected}" data-rule="${escapeHtml(row.rule.id)}">
      <td>${escapeHtml(row.date)}</td>
      <td>${item}</td>
    </tr>
  `;
}

function rowsIn(section) {
  return state.rows.filter((row) => row.section === section);
}

function renderBefore(patient) {
  const allergies = rowsIn('allergies');
  const repeats = rowsIn('repeat');
  const diagnoses = rowsIn('diagnoses');
  const observations = rowsIn('observations');
  const treatments = rowsIn('treatments');
  const problems = rowsIn('problems');
  const stopped = rowsIn('stopped');
  const acute = rowsIn('acute');
  return `
    <div class="nhs-scr">
      <header class="nhs-scr-topbar">
        <div class="nhs-scr-brand">
          <span class="nhs-scr-logo" aria-hidden="true">NHS</span>
          <div>
            <p class="nhs-scr-crumb">Home › Patient Record › Summary Care Record</p>
            <h1>Summary Care Record</h1>
          </div>
        </div>
        <div class="nhs-scr-top-actions">
          <span class="nhs-scr-demo-pill">Demo · synthetic data only</span>
          <a class="nhs-scr-back" href="/demo/rules.html">← Back to order</a>
        </div>
      </header>
      <div class="nhs-scr-layout">
        <aside class="nhs-scr-nav" aria-label="Patient and Record Details">
          <h2>Patient and Record Details</h2>
          <ul>
            ${BEFORE_NAV.map(([id, label]) => `<li><button type="button" data-jump="${id}">${escapeHtml(label)}</button></li>`).join('')}
          </ul>
        </aside>
        <div class="nhs-scr-main">
          <section class="nhs-scr-card" id="scr-header">
            <h2 class="nhs-scr-section-title">General Practice Summary</h2>
            <ul class="nhs-scr-meta">
              <li>Sourced from the patient's General Practice record. This summary may not include all the information pertinent to this patient.</li>
              <li>Created By: Demo Clinician A</li>
              <li>Demo Medical Centre, 12 Demo Street, London, SW1A 1AA</li>
              <li>Summary Created: 07 Aug 2026 09:12</li>
            </ul>
            <div class="nhs-scr-patient-strip">
              <div>
                <strong>${escapeHtml(patient.first)} ${escapeHtml(patient.last)}</strong>
                <span>NHS number: ${escapeHtml(patient.nhs)}</span>
              </div>
              <div>
                <span>Gender: ${escapeHtml(patient.gender)}</span>
                <span>DoB: ${escapeHtml(patient.dob)}</span>
                <span>Address: 12 Demo Street, LONDON, SW1A 1AA</span>
              </div>
            </div>
          </section>
          <section class="nhs-scr-card" id="scr-search">
            <h2 class="nhs-scr-section-title">Search this Summary Care Record</h2>
            <p>This <span class="nhs-scr-highlight-demo">highlights</span> any rows in this record that match any of the entered search terms, ignoring punctuation.</p>
            <p class="nhs-scr-search-result">${state.search.trim().length < 2 ? 'Please enter at least 2 characters to search.' : `Showing matches for “${escapeHtml(state.search.trim())}”.`}</p>
            <div class="nhs-scr-search-row">
              <input id="scr-search" type="search" value="${escapeHtml(state.search)}" placeholder="Type to search in this Summary Care Record" autocomplete="off" />
              <button type="button" id="scr-clear">Clear Search</button>
            </div>
          </section>
          <section class="nhs-scr-card" id="AllergiesandAdverseReactions">
            <h2 class="nhs-scr-section-title">Allergies and Adverse Reactions</h2>
            <table class="nhs-scr-table"><thead><tr><th>Date</th><th>Description</th><th>Certainty</th><th>Severity</th></tr></thead>
            <tbody>${allergies.length ? allergies.map(allergyRow).join('') : '<tr><td colspan="4">No relevant information available for this category</td></tr>'}</tbody></table>
          </section>
          <section class="nhs-scr-card" id="AcuteMedications">
            <h2 class="nhs-scr-section-title">Acute Medications (For the 12 month period 07 Aug 2025 to 07 Aug 2026)</h2>
            <table class="nhs-scr-table"><thead><tr><th>Type</th><th>Date</th><th>Medication Item</th><th>Dosage Instructions</th><th>Quantity</th></tr></thead>
            <tbody>${acute.length ? acute.map(medRow).join('') : '<tr><td colspan="5">No relevant information available for this category</td></tr>'}</tbody></table>
          </section>
          <section class="nhs-scr-card" id="CurrentRepeatMedications">
            <h2 class="nhs-scr-section-title">Current Repeat Medications</h2>
            <table class="nhs-scr-table"><thead><tr><th>Type</th><th>Date</th><th>Medication Item</th><th>Dosage Instructions</th><th>Quantity</th></tr></thead>
            <tbody>${repeats.length ? repeats.map(medRow).join('') : '<tr><td colspan="5">No relevant information available for this category</td></tr>'}</tbody></table>
          </section>
          <section class="nhs-scr-card" id="DiscontinuedRepeatMedications">
            <h2 class="nhs-scr-section-title">Discontinued Repeat Medications (For the 6 month period 07 Feb 2026 to 07 Aug 2026)</h2>
            <table class="nhs-scr-table"><thead><tr><th>Message</th></tr></thead>
            <tbody>${stopped.length ? stopped.map((row) => `<tr id="row-${escapeHtml(row.rule.id)}" data-rule="${escapeHtml(row.rule.id)}"><td>${escapeHtml(row.phrase)}</td></tr>`).join('') : '<tr><td>No relevant information available for this category</td></tr>'}</tbody></table>
          </section>
          ${textSection('Diagnoses', 'Diagnoses', diagnoses)}
          ${textSection('ProblemsandIssues', 'Problems and Issues', problems)}
          ${textSection('ClinicalObservationsandFindings', 'Clinical Observations and Findings', observations)}
          ${textSection('Treatments', 'Treatments', treatments)}
          ${textSection('PersonalPreferences', 'Personal Preferences', [])}
          ${textSection('ServicesCareProfessionalsandCarers', 'Services, Care Professionals and Carers', [])}
          ${textSection('CareProfessionalDocumentation', 'Care Professional Documentation', [])}
          <section class="nhs-scr-card" id="scr-footer">
            <ul class="nhs-scr-meta">
              <li>Summary Sent: 07 Aug 2026 09:12</li>
              <li>User: DEMO CLINICIAN A - Health Professional Access Role, PHARMAHELPER DEMO</li>
              <li>NHS CONFIDENTIAL: Personal data about a patient (synthetic demo)</li>
              <li>Information printed is 'uncontrolled' and only accurate at time of view.</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  `;
}

function textSection(id, title, rows) {
  const body = rows.length
    ? rows.map(textRow).join('')
    : '<tr><td colspan="2">No relevant information available for this category</td></tr>';
  return `
    <section class="nhs-scr-card" id="${id}">
      <h2 class="nhs-scr-section-title">${escapeHtml(title)}</h2>
      <table class="nhs-scr-table"><thead><tr><th>Date</th><th>Description</th></tr></thead><tbody>${body}</tbody></table>
    </section>
  `;
}

function renderAfter(patient) {
  const bmi = bmiOf(patient);
  const groups = groupedFindings();
  const address = '12 Demo Street, LONDON, SW1A 1AA';
  return `
    <div class="ph-scr">
      <div class="ph-scr-shell">
        <header class="ph-scr-header">
          <div class="ph-scr-brand">
            <div class="ph-scr-icon" aria-hidden="true">
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/></svg>
            </div>
            <div>
              <h1>PharmaHelper SCR checker</h1>
              <p>PharmaHelper clinical pre-screen · NHS Summary Care Records</p>
              <span class="ph-scr-condition">${escapeHtml(state.condition.label)}</span>
            </div>
          </div>
          <div class="ph-scr-header-actions">
            <button type="button" class="ph-scr-ghost-btn" id="clinical-note" aria-expanded="${state.disclaimer}">Clinical note</button>
            <a class="ph-scr-ghost-btn" href="/demo/rules.html">← Back to order</a>
            ${state.disclaimer ? `<div class="ph-scr-disclaimer"><p><strong>Important:</strong> Clinical decision-making must not be based on tool output alone. This tool is an administrative aid only. Prescribers are required to independently search for and review the full Summary Care Record before prescribing.</p></div>` : ''}
          </div>
        </header>
        <div class="ph-scr-grid">
          <div class="ph-scr-left">
            <div class="ph-scr-card">
              <div class="ph-scr-patient-compare">
                <div class="ph-scr-compare-col match">
                  <span class="label">SCR</span>
                  <span class="name is-match">${escapeHtml(patient.first)} ${escapeHtml(patient.last)}</span>
                  <span class="dob is-match">DOB: ${escapeHtml(patient.dob.replace(/-/g, ' '))}</span>
                  <span class="addr is-match">${escapeHtml(address)}</span>
                </div>
                <div class="ph-scr-vs" aria-hidden="true">vs</div>
                <div class="ph-scr-compare-col match">
                  <span class="label">Rx portal</span>
                  <span class="name is-match">${escapeHtml(patient.name)}</span>
                  <span class="dob is-match">DOB: ${escapeHtml(patient.dob.replace(/-/g, ' '))}</span>
                  <span class="addr is-match">${escapeHtml(address)}, United Kingdom</span>
                </div>
                <div class="ph-scr-status-wrap"><div class="ph-scr-status match">Name and DOB match</div></div>
              </div>
              <div class="ph-scr-body">
                <nav class="ph-scr-nav" aria-label="Section navigation">
                  <h3>Sections</h3>
                  <ul>
                    ${AFTER_NAV.map(([id, label]) => `<li><button type="button" data-jump="ph-${id}">${escapeHtml(label)}</button></li>`).join('')}
                  </ul>
                </nav>
                <div class="ph-scr-content">
                  <div class="ph-scr-nhs-block" id="ph-scr-header">
                    <h2>General Practice Summary</h2>
                    <ul>
                      <li>Sourced from the patient's General Practice record. This summary may not include all the information pertinent to this patient.</li>
                      <li>Created By: Demo Clinician A</li>
                      <li>Demo Medical Centre, 12 Demo Street, London, SW1A 1AA</li>
                      <li>Summary Created: 07 Aug 2026 09:12</li>
                      <li>${escapeHtml(patient.first)} ${escapeHtml(patient.last)} · NHS number: ${escapeHtml(patient.nhs)} · ${escapeHtml(patient.gender)}</li>
                    </ul>
                  </div>
                  <div class="ph-scr-nhs-block" id="ph-scr-search">
                    <h3>Search this Summary Care Record</h3>
                    <p>This <span class="ph-scr-hl-demo">highlights</span> any rows that match search terms. Keyword findings are also listed in the right-hand panel.</p>
                    <input id="scr-search" type="search" value="${escapeHtml(state.search)}" placeholder="Type to search in this Summary Care Record" />
                    <button type="button" id="scr-clear">Clear Search</button>
                  </div>
                  ${afterBlock('AllergiesandAdverseReactions', 'Allergies and Adverse Reactions', allergyTable(rowsIn('allergies')))}
                  ${afterBlock('AcuteMedications', 'Acute Medications (For the 12 month period 07 Aug 2025 to 07 Aug 2026)', medTable(rowsIn('acute')))}
                  ${afterBlock('CurrentRepeatMedications', 'Current Repeat Medications', medTable(rowsIn('repeat')))}
                  ${afterBlock('DiscontinuedRepeatMedications', 'Discontinued Repeat Medications', `<table><tbody>${rowsIn('stopped').length ? rowsIn('stopped').map((row) => `<tr id="row-${escapeHtml(row.rule.id)}" data-rule="${escapeHtml(row.rule.id)}"><td>${highlightHtml(row.phrase, termsForRow(row), 'ph-scr-mark')}</td></tr>`).join('') : '<tr><td>No relevant information available for this category</td></tr>'}</tbody></table>`)}
                  ${afterBlock('Diagnoses', 'Diagnoses', textTable(rowsIn('diagnoses')))}
                  ${afterBlock('ProblemsandIssues', 'Problems and Issues', textTable(rowsIn('problems')))}
                  ${afterBlock('ClinicalObservationsandFindings', 'Clinical Observations and Findings', textTable(rowsIn('observations')))}
                  ${afterBlock('Treatments', 'Treatments', textTable(rowsIn('treatments')))}
                  ${afterBlock('PersonalPreferences', 'Personal Preferences', emptyTable())}
                  ${afterBlock('ServicesCareProfessionalsandCarers', 'Services, Care Professionals and Carers', emptyTable())}
                  ${afterBlock('CareProfessionalDocumentation', 'Care Professional Documentation', emptyTable())}
                  <div class="ph-scr-nhs-block" id="ph-scr-footer">
                    <ul>
                      <li>Summary Sent: 07 Aug 2026 09:12</li>
                      <li>Demo user · PharmaHelper · synthetic SCR for ${escapeHtml(patient.name)}</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <aside class="ph-scr-right">
            <div class="ph-scr-findings-card">
              <div class="ph-scr-findings-head">
                <h2>Keywords Detected</h2>
                <p>${groups.length} keyword match${groups.length === 1 ? '' : 'es'} for ${escapeHtml(state.condition.label)}</p>
              </div>
              <div class="ph-scr-vitals">
                <h3>Height &amp; weight comparison</h3>
                <p>Latest SCR observations vs Rx portal order vitals</p>
                ${vital('Weight', `${patient.kg} kg`, 'From SCR observation 28 Jul 2026', 'Order vitals', 'Weight present in SCR')}
                ${vital('Height', `${patient.cm} cm`, '', '', 'Height present in SCR')}
                ${vital('BMI', String(bmi), '', '', 'BMI aligned')}
              </div>
              <div class="ph-scr-findings-list">
                <h3>Clinical Findings:</h3>
                <p class="hint">Click on any finding to navigate to its location in the record</p>
                ${groups.length ? groups.map(([ruleId, hits]) => findingCard(ruleId, hits)).join('') : `<p class="hint">No keyword matches for ${escapeHtml(state.condition.label)} on this demo SCR.</p>`}
              </div>
              <div class="ph-scr-findings-foot">
                <p><strong>Last updated:</strong> ${escapeHtml(new Date().toLocaleString('en-GB'))}</p>
                <p><strong>Condition:</strong> ${escapeHtml(state.condition.label)} · <strong>Rules applied:</strong> ${state.rules.length} keyword criteria</p>
                <p><strong>Note:</strong> Clinical decision-making must not be based on tool output alone. Prescribers must independently review the full SCR.</p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  `;
}

function vital(metric, value, scrNote, rxNote, status) {
  return `
    <div class="ph-scr-vital-row">
      <div class="metric">${metric}</div>
      <div class="cells">
        <div><span class="src">SCR</span><strong>${escapeHtml(value)}</strong>${scrNote ? `<em>${escapeHtml(scrNote)}</em>` : ''}</div>
        <div><span class="src">Rx portal</span><strong>${escapeHtml(value)}</strong>${rxNote ? `<em>${escapeHtml(rxNote)}</em>` : ''}</div>
      </div>
      <div class="vital-status ok">${escapeHtml(status)}</div>
    </div>
  `;
}

function findingCard(ruleId, hits) {
  const first = hits[0];
  const row = rowByRule(ruleId);
  const mod = cardMod(first.outcome);
  const active = state.selectedId === ruleId ? ' active' : '';
  const date = row ? row.date : '';
  return `
    <div role="button" tabindex="0" class="ph-scr-finding edm-finding-card--${mod.card}${active}" data-rule="${escapeHtml(ruleId)}">
      <div class="ph-scr-finding-top">
        <h4>${escapeHtml(first.ruleName || ruleId)}<span class="date edm-finding-date">Matched “${escapeHtml(first.keyword)}” · ${escapeHtml(date)}</span></h4>
        <div class="ph-scr-finding-actions">
          <span class="badge">#${hits.length}</span>
          <button type="button" class="edm-advice-btn${mod.btn}" data-advice="${escapeHtml(ruleId)}" data-keyword="${escapeHtml(first.keyword || '')}">Advice</button>
        </div>
      </div>
      <p>Click to view in record</p>
      ${keywordStrip(row?.rule)}
    </div>
  `;
}

function keywordStrip(rule) {
  const keywords = rule?.keywords || [];
  if (!keywords.length && !(rule?.stem_keywords || []).length) {
    return '<p class="finding-kws__empty">No word list — this rule matches a number or a pattern.</p>';
  }
  const chips = keywords.slice(0, 14).map((keyword) => `<span>${escapeHtml(keyword)}</span>`).join('');
  const more = keywords.length > 14 ? `<span class="more">+${keywords.length - 14}</span>` : '';
  return `<div class="finding-kws">${chips}${more}</div>`;
}

function paintTryDock() {
  const title = document.getElementById('try-title');
  const sub = document.getElementById('try-sub');
  if (!title || !state.condition) return;
  title.textContent = `Test a phrase · ${state.condition.label}`;
  sub.textContent = `Uses only the ${state.condition.label} rules. Switching condition checks this same text again.`;
  paintTryResult();
  paintKeywordMenu();
}

function paintTryResult() {
  const el = document.getElementById('try-result');
  if (!el || !state.condition) return;
  const text = state.tryText.trim();
  if (!text) {
    el.innerHTML = '<p class="try-empty">Nothing typed yet.</p>';
    return;
  }
  const scanned = scanReferenceFolderKeywords(text, state.rules, { conditionId: state.condition.id });
  const findings = scanned.findings || [];
  if (!findings.length) {
    const words = text.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 3);
    const hinted = state.rules.filter((rule) => {
      const blob = `${rule.name} ${(rule.patterns || []).join(' ')}`.toLowerCase();
      return words.some((word) => blob.includes(word));
    });
    const hint = hinted.length
      ? `<p class="try-none">No exact match in <strong>${escapeHtml(state.condition.label)}</strong>. The wording has to include the dose, for example <strong>40 mg</strong>. ${hinted.map((rule) => `<button type="button" class="try-hint" data-open-rule="${escapeHtml(rule.id)}" data-open-keyword="${escapeHtml(patternWords(rule)[0] || rule.name || rule.id)}">${escapeHtml(rule.name || rule.id)}</button>`).join(' ')}</p>`
      : `<p class="try-none">No match in <strong>${escapeHtml(state.condition.label)}</strong>.</p>`;
    el.innerHTML = hint;
    return;
  }
  const groups = new Map();
  for (const finding of findings) {
    if (!groups.has(finding.ruleId)) groups.set(finding.ruleId, finding);
  }
  el.innerHTML = `
    <p class="try-yes">${groups.size} match${groups.size === 1 ? '' : 'es'} in <strong>${escapeHtml(state.condition.label)}</strong></p>
    <ul class="try-hits">
      ${[...groups.values()].map((finding) => `
        <li class="try-hit try-hit--${escapeHtml(finding.outcome)}" data-rule="${escapeHtml(finding.ruleId)}">
          <strong>${escapeHtml(finding.outcome)}</strong>
          <span>${escapeHtml(finding.ruleName || finding.ruleId)}</span>
          <em>matched “${escapeHtml(finding.keyword)}”</em>
        </li>
      `).join('')}
    </ul>
  `;
}

function patternWords(rule) {
  const words = [];
  for (const pattern of rule.patterns || []) {
    const groups = String(pattern).match(/\(([^)]+)\)/g) || [];
    for (const group of groups) {
      for (const part of group.slice(1, -1).split('|')) {
        const word = part.replace(/\\[a-z]/gi, '').replace(/[\\^$+*?]/g, '').trim();
        if (/^[a-z][a-z0-9 .'+-]{2,}$/i.test(word)) words.push(word);
      }
    }
  }
  return [...new Set(words)];
}

function keywordEntries() {
  const entries = [];
  const seen = new Set();
  function add(keyword, rule, outcome, note) {
    const key = `${rule.id}|${keyword.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    entries.push({ keyword, rule, outcome, note: note || '' });
  }
  for (const rule of state.rules) {
    const outcome = ruleOutcome(rule);
    for (const keyword of rule.keywords || []) add(keyword, rule, outcome);
    for (const stem of rule.stem_keywords || []) add(`${stem}*`, rule, outcome, 'stem');
    for (const word of patternWords(rule)) add(word, rule, outcome, 'dose pattern');
    if (!(rule.keywords || []).length && !(rule.stem_keywords || []).length && !patternWords(rule).length) {
      add(rule.name || rule.id, rule, outcome, 'pattern');
    }
  }
  return entries;
}

function paintKeywordMenu() {
  const list = document.getElementById('kw-menu-list');
  const title = document.getElementById('kw-menu-title');
  const search = document.getElementById('kw-menu-search');
  if (!list || !state.condition) return;
  if (title) title.textContent = `${state.condition.label} keywords`;
  if (search && search.value !== state.keywordQuery) search.value = state.keywordQuery;
  if (state.menuFor !== state.condition.id) {
    state.menuFor = state.condition.id;
    const entries = keywordEntries();
    list.innerHTML = entries.map((entry) => `
      <button type="button" class="kw-menu__item" role="option" data-open-rule="${escapeHtml(entry.rule.id)}" data-open-keyword="${escapeHtml(entry.keyword)}" data-search="${escapeHtml(`${entry.keyword} ${entry.rule.name || ''} ${entry.rule.id}`.toLowerCase())}">
        <span class="kw-menu__word">${escapeHtml(entry.keyword)}</span>
        <span class="kw-menu__rule">${escapeHtml(entry.rule.name || entry.rule.id)}${entry.note ? ` · ${escapeHtml(entry.note)}` : ''}</span>
        <span class="lib-outcome lib-outcome--${escapeHtml(entry.outcome)}">${escapeHtml(entry.outcome)}</span>
      </button>
    `).join('');
  }
  applyKeywordFilter();
}

function applyKeywordFilter() {
  const query = state.keywordQuery.trim().toLowerCase();
  let shown = 0;
  document.querySelectorAll('#kw-menu-list .kw-menu__item').forEach((item) => {
    const visible = !query || item.dataset.search.includes(query);
    item.hidden = !visible;
    if (visible) shown += 1;
  });
  const count = document.getElementById('kw-menu-count');
  const total = document.querySelectorAll('#kw-menu-list .kw-menu__item').length;
  if (count) count.textContent = query ? `${shown} of ${total}` : `${total} keywords`;
}

function openGuidance(ruleId, keyword) {
  if (!state.rules.some((rule) => rule.id === ruleId)) return;
  state.adviceId = ruleId;
  state.adviceKeyword = keyword || '';
  mountAdvice();
}

function afterBlock(id, title, inner) {
  const tag = id === 'scr-header' ? 'h2' : 'h3';
  return `<div class="ph-scr-nhs-block" id="ph-${id}"><${tag}>${escapeHtml(title)}</${tag}>${inner}</div>`;
}

function medTable(rows) {
  if (!rows.length) return '<table><tbody><tr><td>No relevant information available for this category</td></tr></tbody></table>';
  return `<table><thead><tr><th>Type</th><th>Date</th><th>Medication Item</th><th>Dosage Instructions</th><th>Quantity</th></tr></thead><tbody>${rows.map(medRow).join('')}</tbody></table>`;
}

function allergyTable(rows) {
  if (!rows.length) return '<table><tbody><tr><td>No relevant information available for this category</td></tr></tbody></table>';
  return `<table><thead><tr><th>Date</th><th>Description</th><th>Certainty</th><th>Severity</th></tr></thead><tbody>${rows.map(allergyRow).join('')}</tbody></table>`;
}

function textTable(rows) {
  if (!rows.length) return emptyTable();
  return `<table><thead><tr><th>Date</th><th>Description</th></tr></thead><tbody>${rows.map(textRow).join('')}</tbody></table>`;
}

function emptyTable() {
  return '<table><thead><tr><th>Date</th><th>Description</th></tr></thead><tbody><tr><td colspan="2">No relevant information available for this category</td></tr></tbody></table>';
}

const WHY = {
  'WL-FDY-ROSUVA-40': 'Foundayo (orforglipron) raises rosuvastatin exposure about 1.7-fold (SmPC 4.5). Higher statin levels increase the chance of muscle pain and myopathy, which is why the SmPC says use caution above 20 mg. EDM-WL-01 §7.11: rosuvastatin up to 20 mg needs no extra action. At 30 mg or 40 mg, do not rely on this service to monitor that risk or to change a GP statin — §7.11 and §9.8 list Foundayo as not offered at those doses. Counsel on muscle pain or weakness, record it, and include it in the GP notification if supply is still considered. Mounjaro and Wegovy are peptides, are not cleared by this pathway, and are not affected.',
  'WL-FDY-SIMVASTATIN': 'Orforglipron increases simvastatin acid exposure by up to 2.5-fold (Foundayo SmPC). The SmPC says to halve the simvastatin dose. This service cannot change a statin the GP prescribed, so §7.11 says do not offer Foundayo on any simvastatin dose: hold, contact the patient (Macro 46), and ask the GP to halve the dose, or offer an injection. Injections are not affected.',
  'WL-FDY-AVOID-INHIB': 'Orforglipron is broken down by CYP3A4 and carried into the liver by OATP1B. Ritonavir and cobicistat block both, so Foundayo levels rise sharply. The SmPC says avoid these combinations (ritonavir and telaprevir are named; cobicistat has the same mechanism). §7.11: do not supply Foundayo while they are co-prescribed. Offer Wegovy or Mounjaro injection if the patient is otherwise suitable.',
  'WL-FDY-PAXLOVID': 'Paxlovid is nirmatrelvir plus ritonavir. Ritonavir is a strong CYP3A4 and OATP1B inhibitor, so it raises Foundayo levels for the few days it is taken. §7.11: do not supply Foundayo during that course. Once the course has finished, Foundayo can proceed. The injections are not affected.',
  'WL-FDY-AVOID-INDUCER': 'Strong CYP3A4 inducers speed up the breakdown of orforglipron. Carbamazepine cut Foundayo exposure by 82% (SmPC), so the dose would not work. §7.11: do not offer Foundayo while the patient is taking rifampicin, St John’s wort or primidone, or if they stopped less than 2 weeks ago. St John’s wort must be stopped before Foundayo is started. Injections are not metabolised this way.',
  'WL-FDY-CAP9': 'Clarithromycin increased orforglipron exposure 3.5-fold (SmPC). The same cap applies to other strong CYP3A4 inhibitors such as itraconazole and ketoconazole. §7.11: do not prescribe Foundayo above 9 mg while they are co-prescribed. If a short course starts while the patient is already above 9 mg, hold the next order and contact them (Macro 46). This is a dose cap, not a reason to stop the injections.',
  'WL-FDY-MOD-INDUCER': 'Bosentan and efavirenz are moderate CYP3A4 inducers. They can make Foundayo less effective, and the SmPC says to monitor and adjust the Foundayo dose. These are specialist medicines this service cannot co-manage, so §7.11 says do not offer Foundayo and escalate before any supply. Injections are unaffected.',
  'WL-FDY-TOPOTECAN': 'Oral topotecan is carried by P-gp, which also handles orforglipron. The SmPC says to watch carefully for topotecan side effects. That monitoring belongs with the oncology team, so §7.11 says do not offer Foundayo. A patient on topotecan is also likely to fall under the cancer exclusion.',
  'WL-FDY-ANTIHYPERTENSIVE': 'In the Foundayo trials, low blood pressure was more common when orforglipron was taken with blood-pressure medicines (SmPC). §7.11: you may still prescribe. Counsel on dizziness and light-headedness, and give the safety-net advice (Macro 45). This does not apply to the injections in the same way.',
  'WL-FDY-HYPOTENSION': 'Foundayo can lower blood pressure, and this is more of a problem if the patient already faints or has symptomatic hypotension (SmPC). §7.11: escalate before supplying Foundayo. It is not a reason by itself to refuse the injections.',
  'WL-FDY-CONDUCTION': 'During Foundayo titration the average pulse rose by up to 8.6 beats per minute. Tachycardia was 2.7% versus 0.8% on placebo, and rhythm or conduction problems were more common at higher doses (SmPC). §7.11: a known arrhythmia or conduction disorder is escalated before Foundayo is supplied. New palpitations are already a red flag. Injections do not use this Foundayo-specific rule.',
  'WL-OCP-COUNSEL': 'Orforglipron and tirzepatide can reduce how well an oral contraceptive is absorbed, especially while the dose is being built up (SmPCs). §7.11: counsel the patient to switch to a non-oral method, or add a barrier method, for 30 days after starting Foundayo or Mounjaro and for 30 days after each dose increase (Macro 45).'
};

function whyText(rule, guide, summary) {
  if (state.whyById && state.whyById[rule.id]) return state.whyById[rule.id];
  if (WHY[rule.id]) return WHY[rule.id];
  if (guide?.rationale) return guide.rationale;
  if (rule.rationale) return rule.rationale;
  return '';
}

function actionPhrase(rule, outcome) {
  if (outcome === 'counsel') return 'Counsel and proceed';
  if (outcome === 'reject') return 'Reject';
  if (String(rule.action || '').includes('CAP')) return 'Cap the dose';
  return 'Prescriber review';
}

function guidanceFor(rule) {
  return state.adviceById[rule.id] || null;
}

function renderAdvice() {
  if (!state.adviceId) return '';
  const rule = state.rules.find((item) => item.id === state.adviceId);
  if (!rule) return '';
  const guide = guidanceFor(rule);
  const outcome = (guide?.outcome || ruleOutcome(rule) || '').toLowerCase();
  const mod = cardMod(outcome === 'reject' || outcome === 'flag' || outcome === 'counsel' || outcome === 'none' ? outcome : ruleOutcome(rule)).card;
  const isReject = (guide?.protocolOutcome || guide?.action || outcome).toString().toLowerCase().includes('reject');
  const summary = guide?.summary || rule.rationale || rule.note || 'No written guidance is stored for this rule yet.';
  const source = guide?.source || rule.protocol_ref || '';
  const conditionLine = guide?.protocolCondition || '';
  const rejectIf = guide?.rejectIf || [];
  const counsel = guide?.counselText || rule.counsel_text || '';
  const keyword = state.adviceKeyword;
  const why = whyText(rule, guide, summary);
  const phrase = actionPhrase(rule, outcome);
  const detail = rule.action_label && rule.action_label !== phrase ? rule.action_label : '';
  const pill = outcome === 'reject' ? 'reject' : outcome === 'counsel' ? 'counsel' : 'review';
  return `
    <div class="sam-overlay" id="advice-overlay" role="presentation">
      <div class="sam-modal sam-modal--${mod} lab-advice" role="dialog" aria-modal="true" aria-labelledby="sam-advice-title">
        <header class="sam-header sam-header--${mod}">
          <div class="sam-header__text">
            <p class="sam-kicker">Guidance for this keyword</p>
            <h2 id="sam-advice-title">${escapeHtml(keyword || rule.name || rule.id)}</h2>
            <span class="sam-badge sam-badge--${mod}">${escapeHtml(guide?.protocolOutcome || outcome)}</span>
          </div>
          <button type="button" class="sam-close" id="advice-close" aria-label="Close advice">×</button>
        </header>
        <div class="sam-body">
          <div class="sam-action">
            <span class="sam-action__label">Action</span>
            <span class="sam-action__pill sam-action__pill--${pill}"><span class="sam-action__dot" aria-hidden></span>${escapeHtml(phrase)}</span>
          </div>
          ${detail ? `<p class="lab-source">${escapeHtml(detail)}</p>` : ''}
          <p class="lab-ref">${escapeHtml(rule.name || rule.id)}</p>
          ${source ? `<p class="lab-source">${escapeHtml(source)}</p>` : ''}
          ${conditionLine ? `<p class="lab-guide">${escapeHtml(conditionLine)}</p>` : ''}
          ${summary && summary !== why ? `<p class="lab-guide">${escapeHtml(summary)}</p>` : ''}
          ${why ? `<section class="lab-why"><h3>Why</h3><p>${escapeHtml(why)}</p></section>` : ''}
          ${rejectIf.length ? `<section class="lab-points"><h3>Reject if</h3><ul>${rejectIf.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul></section>` : ''}
          ${counsel ? `<p class="lab-patient">${escapeHtml(counsel)}</p>` : ''}
        </div>
        <footer class="sam-footer">Administrative pre-screen aid only — review the full SCR before prescribing.</footer>
      </div>
    </div>
  `;
}

function mountAdvice() {
  const root = document.getElementById('modal-root');
  if (root) root.innerHTML = renderAdvice();
}

function renderStage() {
  const patient = patientFor(state.condition);
  renderChrome();
  els.stage.innerHTML = state.mode === 'before' ? renderBefore(patient) : renderAfter(patient);
  mountAdvice();
}

function selectRule(ruleId, scroll = true) {
  if (!state.rules.some((rule) => rule.id === ruleId)) return;
  state.selectedId = ruleId;
  writeHash();
  document.querySelectorAll('[data-rule]').forEach((node) => {
    const on = node.dataset.rule === ruleId;
    node.classList.toggle('is-selected', on && node.tagName === 'TR');
    node.classList.toggle('active', on && node.classList.contains('ph-scr-finding'));
  });
  if (!scroll) return;
  const row = document.getElementById(`row-${ruleId}`);
  row?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function step(direction) {
  const ids = groupedFindings().map(([ruleId]) => ruleId);
  if (!ids.length) return;
  const index = Math.max(0, ids.indexOf(state.selectedId));
  selectRule(ids[(index + direction + ids.length) % ids.length]);
}

async function loadCondition(conditionId, ruleId) {
  const condition = state.registry.find((item) => item.id === conditionId) || state.registry[0];
  state.condition = condition;
  els.stage.innerHTML = '<p style="padding:24px">Loading SCR…</p>';
  let pack = prepared.get(condition.id);
  if (!pack) {
    const response = await fetch(`/${condition.rulesFile}`);
    if (!response.ok) throw new Error(`Could not load ${condition.rulesFile}`);
    const rules = (await response.json()).map((rule) => ({ ...rule, outcome: ruleOutcome(rule) }));
    const rows = buildRows(rules);
    const scanned = scanReferenceFolderKeywords(scanTextFromRows(rows), rules, { conditionId: condition.id });
    const isolated = new Map();
    for (const row of rows) {
      const one = scanReferenceFolderKeywords(row.line, rules, { conditionId: condition.id });
      isolated.set(row.rule.id, one.findings || []);
    }
    const adviceRes = await fetch(`/src/conditions/${condition.id}/protocol-advice.json`);
    const adviceList = adviceRes.ok ? await adviceRes.json() : [];
    const adviceById = Object.fromEntries((Array.isArray(adviceList) ? adviceList : []).map((item) => [item.id, item]));
    const whyRes = await fetch(`/demo/why/${condition.id}.json`);
    const whyById = whyRes.ok ? await whyRes.json() : {};
    pack = { rules, rows, findings: scanned.findings || [], isolated, adviceById, whyById };
    prepared.set(condition.id, pack);
  }
  state.rules = pack.rules;
  state.rows = pack.rows;
  state.findings = pack.findings;
  state.isolated = pack.isolated;
  state.adviceById = pack.adviceById || {};
  state.whyById = pack.whyById || {};
  state.menuFor = state.menuFor === condition.id ? state.menuFor : '';
  state.keywordQuery = state.menuFor ? state.keywordQuery : '';
  state.selectedId = state.rules.some((rule) => rule.id === ruleId) ? ruleId : null;
  state.adviceId = null;
  renderStage();
  writeHash();
}

function showError(error) {
  els.stage.innerHTML = `<p style="padding:24px">${escapeHtml(error.message || error)}. Serve the extension folder rather than opening this file directly.</p>`;
}

els.before.addEventListener('click', () => {
  state.mode = 'before';
  state.adviceId = null;
  renderStage();
  writeHash();
});
els.after.addEventListener('click', () => {
  state.mode = 'after';
  renderStage();
  writeHash();
});
els.banner.addEventListener('click', (event) => {
  const button = event.target.closest('[data-condition]');
  if (!button) return;
  state.search = '';
  state.adviceId = null;
  loadCondition(button.dataset.condition, '').catch(showError);
});
els.stage.addEventListener('click', (event) => {
  if (event.target.id === 'clinical-note') {
    state.disclaimer = !state.disclaimer;
    renderStage();
    return;
  }
  if (event.target.id === 'scr-clear') {
    state.search = '';
    renderStage();
    return;
  }
  if (event.target.id === 'advice-close' || event.target.id === 'advice-overlay') {
    state.adviceId = null;
    renderStage();
    return;
  }
  const advice = event.target.closest('[data-advice]');
  if (advice) {
    event.stopPropagation();
    openGuidance(advice.dataset.advice, advice.dataset.keyword || '');
    return;
  }
  const jump = event.target.closest('[data-jump]');
  if (jump) {
    document.getElementById(jump.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  const ruleNode = event.target.closest('[data-rule]');
  if (ruleNode?.dataset.rule) selectRule(ruleNode.dataset.rule);
});
els.stage.addEventListener('input', (event) => {
  if (event.target.id === 'kw-filter') {
    const query = event.target.value.trim().toLowerCase();
    let shown = 0;
    document.querySelectorAll('#kw-cloud .kw-chip').forEach((chip) => {
      const visible = !query || chip.dataset.kw.includes(query);
      chip.hidden = !visible;
      if (visible) shown += 1;
    });
    const count = document.getElementById('kw-count');
    if (count) count.textContent = query ? `${shown} of ${document.querySelectorAll('#kw-cloud .kw-chip').length} keywords` : '';
    return;
  }
  if (event.target.id !== 'scr-search') return;
  state.search = event.target.value;
  const caret = event.target.selectionStart;
  renderStage();
  const input = document.getElementById('scr-search');
  if (input) {
    input.focus();
    input.setSelectionRange(caret, caret);
  }
});
document.getElementById('kw-menu')?.addEventListener('input', (event) => {
  if (event.target.id !== 'kw-menu-search') return;
  state.keywordQuery = event.target.value;
  applyKeywordFilter();
});
document.getElementById('kw-menu')?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-open-rule]');
  if (!button) return;
  openGuidance(button.dataset.openRule, button.dataset.openKeyword || '');
});
document.getElementById('modal-root')?.addEventListener('click', (event) => {
  if (event.target.id === 'advice-close' || event.target.id === 'advice-overlay') {
    state.adviceId = null;
    state.adviceKeyword = '';
    mountAdvice();
  }
});
document.getElementById('try-text')?.addEventListener('input', (event) => {
  state.tryText = event.target.value;
  paintTryResult();
});
document.getElementById('try-result')?.addEventListener('click', (event) => {
  const opened = event.target.closest('[data-open-rule]');
  if (opened) {
    openGuidance(opened.dataset.openRule, opened.dataset.openKeyword || '');
    return;
  }
  const hit = event.target.closest('[data-rule]');
  if (!hit) return;
  if (state.mode !== 'after') {
    state.mode = 'after';
    renderStage();
  }
  selectRule(hit.dataset.rule);
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && state.adviceId) {
    state.adviceId = null;
    renderStage();
    return;
  }
  if (event.target.matches('input, textarea')) return;
  if (state.mode !== 'after') return;
  if (event.key === 'ArrowDown') step(1);
  if (event.key === 'ArrowUp') step(-1);
});
window.addEventListener('hashchange', () => {
  const hash = parseHash();
  const mode = hash.mode === 'after' ? 'after' : 'before';
  if (hash.conditionId && hash.conditionId !== state.condition?.id) {
    state.mode = mode;
    loadCondition(hash.conditionId, hash.ruleId).catch(showError);
    return;
  }
  if (mode !== state.mode) {
    state.mode = mode;
    renderStage();
  }
  if (hash.ruleId && hash.ruleId !== state.selectedId) selectRule(hash.ruleId, false);
});

async function boot() {
  const hash = parseHash();
  if (hash.mode === 'before' || hash.mode === 'after') state.mode = hash.mode;
  const response = await fetch('/src/conditions/registry.json');
  if (!response.ok) throw new Error('Could not load the condition registry.');
  state.registry = await response.json();
  await loadCondition(hash.conditionId, hash.ruleId);
}

boot().catch(showError);
