/**
 * Unified SCR keyword + protocol demo with condition switcher.
 */
(function () {
  const REGISTRY_URL = '/src/conditions/registry.json';

  const SAMPLES = {
    'erectile-dysfunction': [
      '15-Mar-2024  History of angina and NSTEMI 2019.',
      'Repeat: GTN spray prn; Amlodipine 5mg; Sertraline 50mg.',
      'Type 2 diabetes mellitus. HbA1c 58.',
      'Past: peptic ulcer treated 2004.',
      'Social: drinks alcohol most weekends.',
    ].join('\n'),
    'premature-ejaculation': [
      '15-Mar-2024  History of angina and atrial fibrillation.',
      '02-Jan-2025  Blood pressure 88/54 mmHg.',
      'Repeat medication: Sertraline 50mg capsules.',
      'Acute medication: Sildenafil 50mg tablets.',
      'Past history: epilepsy — last seizure 2019.',
      'Social: drinks alcohol most weekends.',
    ].join('\n'),
    'weight-loss': [
      'Repeat: Insulin Lantus; Metformin 500mg.',
      'History of pancreatitis 2022. Gallstones.',
      'BMI 34. Type 2 diabetes.',
      'Previous bariatric surgery — gastric bypass.',
    ].join('\n'),
    'hair-loss': [
      'Repeat: Finasteride 1mg. PSA raised.',
      'History of prostate cancer. Depression.',
      'Blood pressure 148/92.',
    ].join('\n'),
    migraine: [
      'History of ischaemic heart disease. Stroke 2018.',
      'Repeat: Sumatriptan 50mg; Propranolol 40mg.',
      'Uncontrolled hypertension.',
    ].join('\n'),
    'period-delay': [
      'History of VTE / DVT 2020. Migraine with aura.',
      'Current smoker. BMI 36.',
      'Breast cancer history.',
    ].join('\n'),
  };

  const ADVICE_BUCKET = {
    'premature-ejaculation': 'prematureEjaculation',
    'erectile-dysfunction': 'erectileDysfunction',
  };

  const els = {
    tabs: document.getElementById('condition-tabs'),
    title: document.getElementById('demo-title'),
    subtitle: document.getElementById('demo-subtitle'),
    nav: document.getElementById('rule-nav'),
    detail: document.getElementById('rule-detail'),
    filter: document.getElementById('rule-filter'),
    outcomes: document.getElementById('outcome-filters'),
    count: document.getElementById('rule-count'),
    status: document.getElementById('status-banner'),
    scr: document.getElementById('scr-text'),
    scanBtn: document.getElementById('scan-btn'),
    sampleBtn: document.getElementById('sample-btn'),
    scanResults: document.getElementById('scan-results'),
    scanHelp: document.getElementById('scan-help'),
  };

  let conditions = [];
  let activeConditionId = null;
  let rules = [];
  let adviceById = {};
  let activeOutcome = 'all';
  let selectedRuleId = null;
  let selectedKeyword = null;
  let activeConditionMeta = null;

  window.edmGetActiveCondition = () => activeConditionId || '';

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function ruleOutcome(rule) {
    if (rule.outcome) return rule.outcome;
    if (rule.action === 'reject') return 'reject';
    if (rule.action === 'counsel') return 'counsel';
    if (rule.action === 'review') return 'flag';
    if (rule.fail_if_found) return 'reject';
    return 'flag';
  }

  function normalizeRules(list) {
    return (list || []).map((r) => ({ ...r, outcome: ruleOutcome(r) }));
  }

  function isShortAbbreviation(keyword) {
    return keyword.length <= 4 && !/\s/.test(keyword);
  }

  function textIncludesKeyword(text, keyword) {
    const lowerText = text.toLowerCase();
    const lowerKeyword = keyword.toLowerCase();
    if (isShortAbbreviation(keyword) || keyword.length <= 4) {
      const escaped = lowerKeyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:^|[^a-z0-9])${escaped}(?=[^a-z0-9]|$)`, 'i').test(text);
    }
    return lowerText.includes(lowerKeyword);
  }

  function snippetAround(text, keyword) {
    const idx = text.toLowerCase().indexOf(keyword.toLowerCase());
    if (idx < 0) return text.slice(0, 160);
    const start = Math.max(0, idx - 40);
    const end = Math.min(text.length, idx + keyword.length + 60);
    return `${start > 0 ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
  }

  function setStatus(message, tone = 'info') {
    if (!message) {
      els.status.hidden = true;
      els.status.textContent = '';
      return;
    }
    els.status.hidden = false;
    els.status.dataset.tone = tone;
    els.status.textContent = message;
  }

  function adviceListForCondition(conditionId) {
    const key = ADVICE_BUCKET[conditionId];
    if (key) return window.EDM_ADVICE_RULES?.[key] || [];
    if (conditionId === 'weight-loss') {
      return [
        ...(window.EDM_ADVICE_RULES?.conditions || []),
        ...(window.EDM_ADVICE_RULES?.clinicalDetails || []),
        ...(window.EDM_ADVICE_RULES?.patientAssessment || []),
      ];
    }
    return [];
  }

  function buildFindingCardHtml(rule, keyword, snippet) {
    const outcome = ruleOutcome(rule);
    return `
      <div class="sticky top-4">
        <div class="bg-red-50 cursor-pointer demo-finding-shell edm-finding-card">
          <h4>${escapeHtml(rule.name)} - ${escapeHtml(keyword)}</h4>
          <div class="flex gap-2 items-center">
            <span>Present</span>
            <span class="demo-badge demo-badge--${escapeHtml(outcome)}">${escapeHtml(outcome)}</span>
          </div>
          <div class="bg-white border">
            <p class="italic text-slate-800">"${escapeHtml(snippet)}"</p>
          </div>
        </div>
      </div>`;
  }

  function openAdviceForRule(rule, keyword, snippet) {
    const advice = adviceById[rule.id];
    const ctx = {
      title: `${rule.name} - ${keyword}`,
      ruleName: rule.name,
      keyword,
      snippet: snippet || keyword,
      combined: `${rule.name} ${keyword} ${snippet || ''}`.toLowerCase(),
      findingIndex: null,
      scrSection: '',
      isRepeatMedication: false,
      isAcuteMedication: false,
      displayDate: '',
    };

    if (window.EDM_ADVICE?.matchAdvice) {
      let result = window.EDM_ADVICE.matchAdvice(ctx);
      if (!result && advice) {
        const type = activeConditionId === 'erectile-dysfunction'
          ? 'erectile-dysfunction'
          : activeConditionId === 'premature-ejaculation'
            ? 'premature-ejaculation'
            : 'conditions';
        result = { type, rule: advice };
      }
      if (result) {
        window.EDM_ADVICE.openAdviceModal(result, ctx);
        return;
      }
      if (window.EDM_ADVICE.showFallbackModal) {
        window.EDM_ADVICE.showFallbackModal(ctx);
        return;
      }
    }

    // Local fallback when no advice engine match (conditions without protocol-advice yet)
    const overlay = document.createElement('div');
    overlay.className = 'edm-advice-overlay';
    overlay.innerHTML = `
      <div class="edm-advice-modal edm-advice-modal--compact" role="dialog" aria-modal="true">
        <button type="button" class="edm-advice-modal__close" aria-label="Close">&times;</button>
        <div class="edm-advice-rule-card edm-advice-rule-card--review">
          <div class="edm-advice-rule-card__head edm-advice-rule-card__head--review">
            <div class="edm-advice-rule-card__titles">
              <h2 class="edm-advice-rule-card__title" id="edm-advice-title">${escapeHtml(rule.name)}</h2>
              <span class="edm-advice-rule-tab">${escapeHtml(ruleOutcome(rule))}</span>
            </div>
          </div>
          <div class="edm-advice-rule-card__body">
            <p class="edm-advice-rule-note"><strong>Protocol:</strong> ${escapeHtml(rule.protocol_ref || rule.protocol_section || '—')}</p>
            <p class="edm-advice-rule-note">${escapeHtml(rule.prescriber_note || rule.summary || 'No protocol-advice file for this condition yet — keywords still scan.')}</p>
            ${rule.patient_message ? `<p class="edm-advice-rule-note"><strong>Patient:</strong> ${escapeHtml(rule.patient_message)}</p>` : ''}
          </div>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
    overlay.querySelector('.edm-advice-modal__close')?.addEventListener('click', close);
  }

  function enhanceFindings(container) {
    container.querySelectorAll('.bg-red-50.cursor-pointer').forEach((card) => {
      const badgeArea = card.querySelector('.flex.gap-2');
      if (!badgeArea || badgeArea.querySelector('.edm-advice-btn')) return;
      const present = Array.from(badgeArea.children).find((el) => el.textContent?.trim() === 'Present');
      if (!present) return;
      const excerptEl = card.querySelector('.bg-white.border p');
      if (excerptEl?.textContent) {
        card.dataset.edmSnippet = excerptEl.textContent.replace(/^[\s"]+|[\s"]+$/g, '').trim();
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'edm-advice-btn';
      btn.textContent = 'Advice';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        const titleEl = card.querySelector('h4');
        const title = titleEl?.textContent?.trim() || '';
        const keywordMatch = title.match(/-\s*(.+)$/);
        const ruleName = keywordMatch ? title.replace(/\s*-\s*.+$/, '').trim() : title;
        const keyword = keywordMatch ? keywordMatch[1].trim() : '';
        const rule = rules.find((r) => r.name === ruleName);
        if (!rule) return;
        openAdviceForRule(rule, keyword, card.dataset.edmSnippet || keyword);
      });
      present.replaceWith(btn);
    });
  }

  function renderTabs() {
    els.tabs.innerHTML = '';
    conditions.forEach((c) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.className = 'demo-condition-tab';
      btn.dataset.conditionId = c.id;
      if (c.id === activeConditionId) {
        btn.classList.add('is-active');
        btn.setAttribute('aria-selected', 'true');
      } else {
        btn.setAttribute('aria-selected', 'false');
      }
      const ready = Boolean(ADVICE_BUCKET[c.id] || c.id === 'weight-loss');
      btn.innerHTML = `
        <span class="demo-condition-tab__icon">${escapeHtml(c.icon || '•')}</span>
        <span class="demo-condition-tab__label">${escapeHtml(c.label)}</span>
        ${ready ? '' : '<span class="demo-condition-tab__tag">rules only</span>'}`;
      btn.addEventListener('click', () => selectCondition(c.id));
      els.tabs.appendChild(btn);
    });
  }

  function renderNav() {
    const q = (els.filter.value || '').trim().toLowerCase();
    els.nav.innerHTML = '';
    let shown = 0;
    rules.forEach((rule) => {
      const outcome = ruleOutcome(rule);
      if (activeOutcome !== 'all' && outcome !== activeOutcome) return;
      const hay = `${rule.id} ${rule.name} ${(rule.keywords || []).join(' ')}`.toLowerCase();
      if (q && !hay.includes(q)) return;
      shown += 1;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.ruleId = rule.id;
      if (rule.id === selectedRuleId) btn.classList.add('is-active');
      btn.innerHTML = `
        <span class="id">${escapeHtml(rule.id)}</span>
        <span class="name">${escapeHtml(rule.name)}</span>
        <span class="demo-badge demo-badge--${escapeHtml(outcome)}">${escapeHtml(outcome)}</span>`;
      btn.addEventListener('click', () => selectRule(rule.id));
      els.nav.appendChild(btn);
    });
    els.count.textContent = `${shown} of ${rules.length} rules`;
  }

  function selectRule(ruleId, keyword) {
    selectedRuleId = ruleId;
    const rule = rules.find((r) => r.id === ruleId);
    if (!rule) return;
    const kws = rule.keywords || [];
    selectedKeyword = keyword || kws[0] || rule.name;
    renderNav();
    renderDetail(rule);
  }

  function renderDetail(rule) {
    const advice = adviceById[rule.id];
    const outcome = ruleOutcome(rule);
    const keywords = rule.keywords || [];
    const protocolRef = rule.protocol_ref || rule.protocol_section || advice?.protocolRef || '';
    const summary = advice?.summary || rule.prescriber_note || '';
    const rationale = advice?.rationale || rule.prescriber_note || '';
    const source = advice?.source || (protocolRef ? `${activeConditionMeta?.label || ''} — ${protocolRef}` : '—');
    const patient = advice?.patientMessage || advice?.counselText || rule.patient_message || '';

    els.detail.innerHTML = `
      <p class="demo-kicker">${escapeHtml(rule.id)}</p>
      <h2>${escapeHtml(rule.name)}</h2>
      <div class="demo-meta">
        <span class="demo-badge demo-badge--${escapeHtml(outcome)}">${escapeHtml(outcome)}</span>
        <span>${escapeHtml(protocolRef)}</span>
        <span>${escapeHtml(rule.category || '')}</span>
      </div>
      <p>Click a keyword to build a finding card, then press <strong>Advice</strong>.</p>
      <div class="demo-keywords" id="kw-list">
        ${keywords.length
    ? keywords.map((kw) => `
              <button type="button" data-kw="${escapeHtml(kw)}" class="${kw === selectedKeyword ? 'is-active' : ''}">${escapeHtml(kw)}</button>
            `).join('')
    : '<p class="demo-empty">No plain keywords (numeric / regex rule).</p>'}
      </div>
      <div id="single-finding" class="demo-findings"></div>
      <div class="demo-protocol-preview">
        <h3>Attached protocol</h3>
        <p><strong>Summary:</strong> ${escapeHtml(summary || '—')}</p>
        <p><strong>Rationale:</strong> ${escapeHtml(rationale || '—')}</p>
        ${patient ? `<p><strong>Patient message:</strong> ${escapeHtml(patient)}</p>` : ''}
        <p><strong>Source:</strong> ${escapeHtml(source)}</p>
      </div>
    `;

    els.detail.querySelectorAll('#kw-list button').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedKeyword = btn.dataset.kw;
        renderDetail(rule);
      });
    });

    const findingHost = els.detail.querySelector('#single-finding');
    if (keywords.length || selectedKeyword) {
      const snippet = `SCR note mentioning ${selectedKeyword}.`;
      findingHost.innerHTML = buildFindingCardHtml(rule, selectedKeyword, snippet);
      enhanceFindings(findingHost);
    }
  }

  function scanText() {
    const text = els.scr.value || '';
    const hits = [];
    for (const rule of rules) {
      for (const keyword of rule.keywords || []) {
        if (!textIncludesKeyword(text, keyword)) continue;
        hits.push({ rule, keyword, snippet: snippetAround(text, keyword) });
        break;
      }
    }
    els.scanResults.hidden = false;
    if (!hits.length) {
      els.scanResults.innerHTML = '<p class="demo-empty">No keywords matched for this condition.</p>';
      return;
    }
    els.scanResults.innerHTML = hits
      .map((hit) => buildFindingCardHtml(hit.rule, hit.keyword, hit.snippet))
      .join('');
    enhanceFindings(els.scanResults);
  }

  async function loadRulesFor(entry) {
    const url = `/${entry.rulesFile}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Failed to load ${url}`);
    return normalizeRules(await res.json());
  }

  async function selectCondition(conditionId) {
    const entry = conditions.find((c) => c.id === conditionId);
    if (!entry) return;

    activeConditionId = entry.id;
    activeConditionMeta = entry;
    document.documentElement.dataset.edmCondition = entry.id;
    selectedRuleId = null;
    selectedKeyword = null;
    activeOutcome = 'all';
    els.outcomes.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.outcome === 'all');
    });
    els.scanResults.hidden = true;
    els.scanResults.innerHTML = '';
    els.scr.value = '';
    els.scr.placeholder = `Paste SCR text for ${entry.label}…`;
    els.scanHelp.textContent = `Paste sample SCR text to hit ${entry.label} keywords.`;

    const params = new URLSearchParams(location.search);
    params.set('condition', entry.id);
    history.replaceState(null, '', `${location.pathname}?${params.toString()}`);

    renderTabs();
    els.title.textContent = entry.label;
    els.subtitle.textContent = entry.description || 'Keyword & protocol preview';
    els.detail.innerHTML = '<p class="demo-empty">Loading rules…</p>';

    try {
      rules = await loadRulesFor(entry);
      const adviceList = adviceListForCondition(entry.id);
      adviceById = Object.fromEntries(adviceList.map((r) => [r.id, r]));

      const hasDedicatedAdvice = Boolean(ADVICE_BUCKET[entry.id]);
      if (hasDedicatedAdvice) {
        setStatus(`${rules.length} rules · clickable protocol advice ready`, 'ok');
      } else if (entry.id === 'weight-loss') {
        setStatus(`${rules.length} rules · weight-loss Advice uses ORL advice pack`, 'ok');
      } else {
        setStatus(`${rules.length} rules · protocol-advice not imported yet (keywords + rule notes still work)`, 'warn');
      }

      renderNav();
      if (rules[0]) selectRule(rules[0].id);
      else els.detail.innerHTML = '<p class="demo-empty">No rules in this condition.</p>';
    } catch (err) {
      console.error(err);
      setStatus(String(err.message || err), 'error');
      els.detail.innerHTML = `<p class="demo-empty">${escapeHtml(err.message || 'Load failed')}</p>`;
    }
  }

  async function init() {
    const res = await fetch(REGISTRY_URL);
    if (!res.ok) throw new Error('Could not load condition registry');
    conditions = await res.json();

    const params = new URLSearchParams(location.search);
    const fromQuery = params.get('condition');
    const start = conditions.find((c) => c.id === fromQuery)
      || conditions.find((c) => c.id === 'erectile-dysfunction')
      || conditions.find((c) => c.default)
      || conditions[0];

    els.filter.addEventListener('input', renderNav);
    els.outcomes.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-outcome]');
      if (!btn) return;
      activeOutcome = btn.dataset.outcome;
      els.outcomes.querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', b === btn));
      renderNav();
    });
    els.scanBtn.addEventListener('click', scanText);
    els.sampleBtn.addEventListener('click', () => {
      els.scr.value = SAMPLES[activeConditionId]
        || 'History of angina. On sertraline. Blood pressure 150/95.';
      scanText();
    });

    await selectCondition(start.id);
  }

  function boot() {
    init().catch((err) => {
      window.__demoErr = String(err && err.stack || err);
      setStatus(String(err.message || err), 'error');
      els.detail.innerHTML = `<p class="demo-empty">${escapeHtml(err.message || 'Init failed')}</p>`;
    });
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
