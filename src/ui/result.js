/**
 * Results page — reads scanResult from session storage and renders ReferenceFolder-style summary.
 */

import { buildScanResultFromScrHtml } from '../background/buildScanResult.js';
import { loadConditionFiles, loadActiveCondition } from '../conditions/loadActiveCondition.js';

/** @type {object|null} */
let scanData = null;
/** @type {object[]} */
let conditionRules = [];

document.addEventListener('DOMContentLoaded', init);

async function init() {
  const data = await chrome.storage.session.get(['scanResult', 'pendingScrScan']);
  scanData = data.scanResult;

  if (!scanData && data.pendingScrScan?.html) {
    scanData = await buildScanResultFromScrHtml(
      data.pendingScrScan.html,
      data.pendingScrScan.userData || {}
    );
    await chrome.storage.session.set({ scanResult: scanData });
    await chrome.storage.session.remove('pendingScrScan');
  }

  if (!scanData) {
    showError('No scan results found. Run an SCR scan from an order page first.');
    return;
  }

  try {
    const loaded = scanData.conditionId
      ? await loadConditionFiles(scanData.conditionId)
      : await loadActiveCondition();
    conditionRules = loaded.rules;
  } catch (err) {
    console.error('[edm-scr] Failed to load condition rules:', err);
    showError('Could not load this condition\'s rules.json. Check src/conditions/registry.json.');
    return;
  }

  renderOverallResult(scanData);
  renderPatientHeader(scanData);
  renderReferenceFolderRules(scanData.scan);
  renderKeyData(scanData.scan);
  renderSupplementary(scanData.scan);
  bindToolbar();

  window.addEventListener('beforeunload', () => {
    chrome.storage.session.remove('scanResult');
  });
}

/** @param {string} msg */
function showError(msg) {
  document.getElementById('patient-header').innerHTML =
    `<p class="error-state">${escapeHtml(msg)}</p>`;
  document.getElementById('main-content').style.display = 'none';
  document.getElementById('overall-result')?.setAttribute('hidden', '');
}

/** @param {object} data */
function renderOverallResult(data) {
  const referenceFolder = data.scan?.referenceFolder;
  const section = document.getElementById('overall-result');
  const inner = document.getElementById('overall-result-inner');
  if (!section || !inner || !referenceFolder) return;

  section.removeAttribute('hidden');
  const verdicts = PRODUCT_VERDICT_LABELS[data.conditionId] ? referenceFolder.productVerdicts : null;
  const findingCount = referenceFolder.findings?.length || 0;
  const hitLine = `${findingCount} match${findingCount === 1 ? '' : 'es'} found — review rules below.`;

  if (verdicts) {
    const values = Object.values(verdicts);
    const allReject = values.length > 0 && values.every((verdict) => verdict === 'reject');
    const allClear = values.every((verdict) => verdict === 'pass') && findingCount === 0;
    const mode = allReject ? 'fail' : allClear ? 'pass' : 'review';
    const title = allReject
      ? (data.conditionId === 'hair-loss' ? 'All hair-loss products declined — refer to GP' : 'All four weight-loss products rejected')
      : allClear
        ? 'No keywords detected'
        : 'Product-specific result';
    const detail = allClear
      ? `No reject keywords matched the Summary Care Record (${conditionRules.length} rules).`
      : hitLine;
    inner.className = `overall-result__inner overall-result__inner--${mode}`;
    inner.innerHTML = `
      <div class="overall-result__status">
        <span class="overall-result__badge">${mode === 'pass' ? 'PASS' : mode === 'fail' ? 'FAIL' : 'CHECK'}</span>
        <div>
          <strong>${title}</strong>
          <p>${detail}</p>
        </div>
      </div>
    `;
    return;
  }

  const pass = referenceFolder.overallPass;
  inner.className = `overall-result__inner overall-result__inner--${pass ? 'pass' : 'fail'}`;
  inner.innerHTML = `
    <div class="overall-result__status">
      <span class="overall-result__badge">${pass ? 'PASS' : 'FAIL'}</span>
      <div>
        <strong>${pass ? 'No keywords detected' : 'Keywords detected in SCR'}</strong>
        <p>${pass
    ? `No reject keywords matched the Summary Care Record (${conditionRules.length} rules).`
    : hitLine}</p>
      </div>
    </div>
  `;
}

/** @param {object} data */
function renderPatientHeader(data) {
  const p = data.patient || data.scan?.banner || {};
  const generated = data.generatedAt
    ? new Date(data.generatedAt).toLocaleString('en-GB')
    : 'Unknown';

  const nhs = p.nhsNumber || '';
  const el = document.getElementById('patient-header');
  el.innerHTML = `
    <div class="patient-band__grid">
      <div class="patient-band__item"><label>Name</label><div>${escapeHtml(p.name || [p.firstName, p.lastName].filter(Boolean).join(' ') || '—')}</div></div>
      <div class="patient-band__item"><label>DOB</label><div>${escapeHtml(p.dob || '—')}</div></div>
      <div class="patient-band__item"><label>Age</label><div>${escapeHtml(p.age || '—')}</div></div>
      <div class="patient-band__item"><label>Gender</label><div>${escapeHtml(p.gender || '—')}</div></div>
      <div class="patient-band__item">
        <label>NHS Number</label>
        <div>${escapeHtml(nhs || '—')}${nhs ? `<button type="button" class="btn-copy no-print" id="btn-copy-nhs">Copy</button>` : ''}</div>
      </div>
      <div class="patient-band__item"><label>Address</label><div>${escapeHtml(p.address || '—')}</div></div>
    </div>
    <p class="patient-band__meta">Scan generated at ${escapeHtml(generated)}</p>
  `;

  document.getElementById('btn-copy-nhs')?.addEventListener('click', () => {
    navigator.clipboard.writeText(nhs.replace(/\s/g, ' '));
  });
}

/** @param {object} scan */
function renderReferenceFolderRules(scan) {
  const container = document.getElementById('rules-findings');
  const referenceFolder = scan?.referenceFolder;
  if (!container || !referenceFolder) {
    if (container) container.innerHTML = '<p class="empty-state">No rule scan data available.</p>';
    return;
  }

  const findingsByRule = groupFindingsByRule(referenceFolder.findings);
  const chips = PRODUCT_VERDICT_LABELS[scanData?.conditionId] && referenceFolder.productVerdicts
    ? renderProductVerdicts(referenceFolder.productVerdicts, scanData.conditionId)
    : '';
  container.innerHTML = chips + conditionRules
    .filter((rule) => rule.outcome !== 'none' && rule.match_type !== 'computed')
    .map((rule) => renderRuleCard(rule, findingsByRule[rule.id] || []))
    .join('');

  container.querySelectorAll('.finding-card__header').forEach((header) => {
    header.addEventListener('click', () => toggleCard(header.closest('.finding-card')));
    header.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggleCard(header.closest('.finding-card'));
      }
    });
  });
}

/** @param {object[]} findings */
function groupFindingsByRule(findings) {
  return findings.reduce((acc, f) => {
    const id = f.ruleId || 'unknown';
    if (!acc[id]) acc[id] = [];
    acc[id].push(f);
    return acc;
  }, {});
}

/** @param {object} rule @param {object[]} hits */
function renderRuleCard(rule, hits) {
  const worst = worstOutcome(hits);
  const pass = hits.length === 0;
  const severity = pass ? 'pass' : outcomeSeverity(worst);
  const label = pass ? 'PASS' : String(worst || 'FAIL').toUpperCase();
  const keywords = hits.map((h) => h.keyword).filter(Boolean);
  const uniqueKeywords = [...new Set(keywords)];

  const hitsHtml = hits.length
    ? hits
      .map(
        (h) => `
        <div class="rule-hit" data-search="${escapeHtml(normaliseReferenceFolderSearch(h))}">
          <p><strong>Keyword:</strong> ${escapeHtml(h.keyword)}${h.actualMatch && h.actualMatch !== h.keyword ? ` → matched "${escapeHtml(h.actualMatch)}"` : ''}${h.actionLabel ? ` · <em>${escapeHtml(h.actionLabel)}</em>` : h.action ? ` · <em>${escapeHtml(h.action)}</em>` : (h.outcome ? ` · <em>${escapeHtml(h.outcome)}</em>` : '')}${!h.actionLabel && h.pathwayEffect && h.pathwayEffect !== 'none' ? ` · pathway: ${escapeHtml(h.pathwayEffect)}` : ''}</p>
          ${h.actionLabel && h.rationale ? `<p class="finding-card__guidance">${escapeHtml(h.rationale)}</p>` : ''}
          ${h.overridePermitted && h.overrideRequires ? `<p class="finding-card__guidance"><strong>Override permitted:</strong> ${escapeHtml(h.overrideRequires)}</p>` : ''}
          ${h.counselText ? `<p>${escapeHtml(h.counselText)}</p>` : ''}
          ${h.snippet ? `<div class="finding-card__excerpt">${escapeHtml(h.snippet)}</div>` : ''}
        </div>`
      )
      .join('')
    : '<p class="empty-state">No keywords matched for this rule.</p>';

  return `
    <article class="finding-card finding-card--${severity} rule-card ${pass ? 'is-expanded' : ''}" data-search="${escapeHtml([rule.id, rule.name, ...uniqueKeywords].join(' ').toLowerCase())}">
      <div class="finding-card__header" role="button" tabindex="0" aria-expanded="${pass ? 'true' : 'false'}">
        <span class="severity-pill severity-pill--${severity}">${label}</span>
        <strong>${escapeHtml(rule.id)} — ${escapeHtml(rule.name)}</strong>
        <span class="category-tag">${escapeHtml(rule.category || '')}</span>
        ${hits.length ? `<span class="hit-count">${hits.length} hit${hits.length === 1 ? '' : 's'}</span>` : ''}
      </div>
      <div class="finding-card__body">
        ${rule.rationale && !rule.action_label ? `<p class="finding-card__guidance">${escapeHtml(rule.rationale)}</p>` : ''}
        ${rule.action_label ? `<p class="finding-card__guidance"><strong>${escapeHtml(rule.action_label)}</strong> · ${escapeHtml(rule.protocol_ref || '')}${rule.smpc_ref ? ` · ${escapeHtml(rule.smpc_ref)}` : ''}</p>` : ''}
        ${hitsHtml}
      </div>
    </article>
  `;
}

const PRODUCT_VERDICT_LABELS = {
  'weight-loss': [
    ['mounjaro', 'Mounjaro'],
    ['wegovy_inj', 'Wegovy injection'],
    ['wegovy_tab', 'Wegovy tablets'],
    ['foundayo', 'Foundayo'],
  ],
  'hair-loss': [
    ['finasteride', 'Finasteride 1 mg'],
    ['minoxidil_solution', 'Regaine Solution'],
    ['minoxidil_foam', 'Regaine Foam (18–49)'],
  ],
};

/** @param {Record<string, string>} verdicts @param {string} conditionId */
function renderProductVerdicts(verdicts, conditionId) {
  const chips = PRODUCT_VERDICT_LABELS[conditionId].map(([key, label]) => {
    const verdict = verdicts[key] || 'pass';
    const tone = verdict === 'reject' ? 'reject' : verdict === 'pass' ? 'pass' : 'review';
    const text = verdict === 'reject'
      ? `${label} ❌ REJECT`
      : verdict === 'cap_9mg'
        ? `${label} ⚠ MAX 9 MG`
        : verdict === 'review'
          ? `${label} ⚠ REVIEW`
          : `${label} ✅ PASS`;
    return `<span class="product-chip product-chip--${tone}">${escapeHtml(text)}</span>`;
  }).join('');
  return `<div class="product-verdicts" aria-label="Product verdicts">${chips}</div>`;
}

function worstOutcome(hits) {
  const order = { reject: 3, flag: 2, counsel: 1 };
  let worst = 'flag';
  for (const h of hits) {
    const o = h.outcome || 'reject';
    if ((order[o] || 0) > (order[worst] || 0)) worst = o;
  }
  return worst;
}

function outcomeSeverity(outcome) {
  if (outcome === 'reject') return 'fail';
  if (outcome === 'counsel') return 'info';
  return 'info';
}

/** @param {object} f */
function normaliseReferenceFolderSearch(f) {
  return [f.ruleId, f.ruleName, f.keyword, f.snippet, f.actualMatch].filter(Boolean).join(' ').toLowerCase();
}

/** @param {object} scan */
function renderKeyData(scan) {
  const grid = document.getElementById('key-data-grid');
  const bmi = scan?.bmi || {};
  const items = [];

  if (bmi.weight != null) {
    items.push({
      label: 'Weight',
      value: String(bmi.weight),
      unit: 'kg',
      date: bmi.weightDate,
    });
  }
  if (bmi.height != null) {
    items.push({
      label: 'Height',
      value: String(bmi.height),
      unit: 'cm',
      date: bmi.heightDate,
    });
  }
  if (bmi.bmi != null) {
    items.push({
      label: 'BMI',
      value: String(bmi.bmi),
      unit: 'kg/m²',
      date: bmi.bmiDate,
    });
  }

  const extractors = scan?.extractors || [];
  for (const item of extractors) {
    items.push(item);
  }

  if (!items.length) {
    grid.innerHTML = '<p class="empty-state">No BMI or vitals extracted from Clinical Observations.</p>';
  } else {
    grid.innerHTML = items
      .map(
        (item) => `
      <div class="key-data-item">
        <label>${escapeHtml(item.label)}</label>
        <div class="value">${escapeHtml(item.value)}${item.unit ? ` ${escapeHtml(item.unit)}` : ''}</div>
        ${item.date ? `<div class="date">${escapeHtml(item.date)}</div>` : ''}
      </div>
    `
      )
      .join('');
  }

  const medsEl = document.getElementById('medications-list');
  const meds = scan?.medications || [];
  if (!meds.length) {
    medsEl.innerHTML = '<h3>Current / recent medications</h3><p class="empty-state">None extracted.</p>';
  } else {
    medsEl.innerHTML = `
      <h3>Current / recent medications</h3>
      <ul>
        ${meds.map((m) => `<li>${escapeHtml(m.name)}${m.date ? ` <span class="med-date">(${escapeHtml(m.date)})</span>` : ''}</li>`).join('')}
      </ul>
    `;
  }
}

/** @param {object} scan */
function renderSupplementary(scan) {
  const flags = scan?.flags || [];
  const section = document.getElementById('supplementary-section');
  const container = document.getElementById('supplementary-findings');
  if (!flags.length || !section || !container) return;

  section.removeAttribute('hidden');
  container.innerHTML = flags
    .map(
      (f) => `
    <article class="finding-card finding-card--${escapeHtml(f.severity || 'info')}">
      <div class="finding-card__header">
        <span class="severity-pill severity-pill--${escapeHtml(f.severity || 'info')}">${escapeHtml(f.severity || 'info')}</span>
        <strong>${escapeHtml(f.label || '')}</strong>
      </div>
      <div class="finding-card__body">
        ${f.matchedExcerpt ? `<div class="finding-card__excerpt">${escapeHtml(f.matchedExcerpt)}</div>` : ''}
      </div>
    </article>`
    )
    .join('');
}

function bindToolbar() {
  document.getElementById('btn-print')?.addEventListener('click', () => window.print());
  document.getElementById('btn-expand-all')?.addEventListener('click', () => setAllExpanded(true));
  document.getElementById('btn-collapse-all')?.addEventListener('click', () => setAllExpanded(false));

  document.getElementById('filter-input')?.addEventListener('input', (e) => {
    const q = e.target.value.trim().toLowerCase();
    document.querySelectorAll('.finding-card, .rule-hit').forEach((el) => {
      const text = el.getAttribute('data-search') || '';
      el.classList.toggle('is-filtered-out', q && !text.includes(q));
    });
  });
}

/** @param {Element|null} card */
function toggleCard(card) {
  if (!card) return;
  card.classList.toggle('is-expanded');
  const header = card.querySelector('.finding-card__header');
  header?.setAttribute('aria-expanded', card.classList.contains('is-expanded'));
}

/** @param {boolean} expanded */
function setAllExpanded(expanded) {
  document.querySelectorAll('.finding-card').forEach((card) => {
    card.classList.toggle('is-expanded', expanded);
    card.querySelector('.finding-card__header')?.setAttribute('aria-expanded', String(expanded));
  });
}

/** @param {string} str */
function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
