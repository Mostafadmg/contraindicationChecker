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
    'hair-loss': null,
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

  /** Hair loss scenarios (EDM-HL-01) — scanned with the real extension engine. */
  const HL_SCENARIOS = [
    {
      label: 'Both pathways affected',
      text: [
        '14-Jan-2019  Essential hypertension - well controlled',
        '14-Jan-2019  Repeat: Amlodipine 5mg tablets',
        '03-Jun-2026  Low mood - started Sertraline 50mg tablets',
        '22-Aug-2026  BP 146/92 mmHg',
        '10-Feb-2024  Eczema (hands)',
      ].join('\n'),
    },
    {
      label: 'Finasteride declined · minoxidil open',
      text: [
        '05-May-2023  Benign prostatic hyperplasia',
        '05-May-2023  Repeat: Tamsulosin 400mcg MR capsules',
        '18-Sep-2026  Acute: Sildenafil 50mg tablets',
        '2015  Asthma',
      ].join('\n'),
    },
    {
      label: 'Minoxidil declined · finasteride open',
      text: [
        '09-Sep-2026  Scalp psoriasis',
        '01-Oct-2026  Acute: Betnovate scalp application',
        '2012  Atrial fibrillation',
        'Allergies: Propylene glycol - allergy (rash)',
      ].join('\n'),
    },
    {
      label: 'Continuing patient · review only',
      text: [
        '02-Sep-2026  Repeat: Finasteride 1mg tablets x 28',
        '12-Jan-2017  Depressive episode - resolved',
        '14-Mar-2025  PSA level 0.9 - normal',
        '20-Oct-2026  Acute: Clarithromycin 500mg tablets',
      ].join('\n'),
    },
    {
      label: 'Decline both · alternative diagnosis',
      text: [
        '20-Jul-2026  Alopecia areata - dermatology referral',
        '20-Jul-2026  No history of hypertension',
      ].join('\n'),
    },
  ];

  const HL_PRODUCTS = [
    ['finasteride', 'Finasteride 1 mg', 'Licensed 18–65'],
    ['minoxidil_solution', 'Regaine Solution 5%', 'Licensed 18–65'],
    ['minoxidil_foam', 'Regaine Foam 5%', 'Licensed 18–49'],
  ];

  /** Weight loss scenarios (EDM-WL-01 v2.3 §9.8) — scanned with the real extension engine. */
  const WL_SCENARIOS = [
    {
      label: 'Old surgery · may prescribe',
      text: [
        '14-Mar-2015  Laparoscopic cholecystectomy',
        '10-Jan-2018  Sleeve gastrectomy',
        '2019  Hearing aids fitted',
        '12-Jan-2026  eGFR 88 ml/min',
        'Repeat: Metformin 500mg tablets',
      ].join('\n'),
    },
    {
      label: 'Cat A · reject all',
      text: [
        '2015  Acute pancreatitis',
        'Repeat medication: Warfarin 3mg tablets',
        '12-Jan-2026  eGFR 24 ml/min',
      ].join('\n'),
    },
    {
      label: 'Holds (Cat C / D)',
      text: [
        '2022  Gallstones',
        '2021  Heart failure',
        '2020  Breast cancer - Tamoxifen 20mg',
        '01-Sep-2026  Breastfeeding',
      ].join('\n'),
    },
    {
      label: 'Product-specific',
      text: [
        '2010  Hypothyroidism - Levothyroxine 100mcg',
        'Repeat: Simvastatin 40mg tablets',
        '20-Oct-2026  Acute: Clarithromycin 500mg tablets',
        'Microgynon 30 tablets',
      ].join('\n'),
    },
    {
      label: 'Escalate (knowledge base)',
      text: [
        '2014  Stable angina',
        '2019  Stroke',
        'HIV - stable on Biktarvy',
        'Repeat: Apixaban 5mg tablets',
      ].join('\n'),
    },
  ];

  const WL_PRODUCTS = [
    ['mounjaro', 'Mounjaro', 'Tirzepatide · weekly injection'],
    ['wegovy_inj', 'Wegovy injection', 'Semaglutide · weekly'],
    ['wegovy_tab', 'Wegovy tablets', 'Oral semaglutide · daily'],
    ['foundayo', 'Foundayo', 'Orforglipron · daily tablet'],
  ];

  /** Conditions whose demo scan uses the real engine with per-product verdicts. */
  const ENGINE_PACKS = {
    'hair-loss': {
      products: HL_PRODUCTS,
      scenarios: HL_SCENARIOS,
      decides: 'EDM-HL-01 S3',
      allReject: 'Every product is declined on SCR evidence — decline the order and signpost to the GP.',
    },
    'weight-loss': {
      products: WL_PRODUCTS,
      scenarios: WL_SCENARIOS,
      decides: 'EDM-WL-01 §9.8',
      allReject: 'Every GLP-1 product is rejected on SCR evidence — reject with Macro 12/13 and add a critical note.',
    },
  };

  let enginePromise = null;
  function loadEngine() {
    enginePromise = enginePromise || import('/src/engine/referenceFolderKeywordEngine.js');
    return enginePromise;
  }

  const ADVICE_BUCKET = {
    'premature-ejaculation': 'prematureEjaculation',
    'erectile-dysfunction': 'erectileDysfunction',
    'hair-loss': 'hairLoss',
    'weight-loss': 'weightLoss',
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
    const lowerKeyword = String(keyword || '').toLowerCase();
    if (!lowerKeyword) return false;

    if (lowerKeyword.includes('*')) {
      const stem = lowerKeyword.replace(/\*/g, '');
      if (stem.length < 3) return false;
      const escaped = stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:^|[^a-z0-9])${escaped}[a-z0-9]*`, 'i').test(text);
    }

    if (isShortAbbreviation(keyword)) {
      const escaped = lowerKeyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(`(?:^|[^a-z0-9])${escaped}(?=[^a-z0-9]|$)`, 'i').test(text);
    }
    return lowerText.includes(lowerKeyword);
  }

  function textIncludesStem(text, stem) {
    const lowerStem = String(stem || '').toLowerCase();
    if (!lowerStem || lowerStem.length < 3) return false;
    const falsePositives = {
      heart: ['heartburn', 'heartache', 'hearth', 'heartily', 'heartfelt', 'heartland'],
      stroke: ['keystroke', 'brushstroke'],
      ulcer: ['ulcerative'],
    };
    const fps = falsePositives[lowerStem] || [];
    const escaped = lowerStem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[^a-z0-9])(${escaped}[a-z0-9]*)`, 'gi');
    let match;
    while ((match = re.exec(text)) !== null) {
      const token = match[1].toLowerCase();
      if (fps.some((fp) => token === fp || token.startsWith(fp))) continue;
      return true;
    }
    return false;
  }

  function ruleMatchesText(rule, text) {
    for (const keyword of rule.keywords || []) {
      if (textIncludesKeyword(text, keyword)) return keyword;
    }
    for (const stem of rule.stem_keywords || []) {
      if (textIncludesStem(text, stem)) return stem;
    }
    return null;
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
        const type = ['erectile-dysfunction', 'premature-ejaculation', 'hair-loss'].includes(activeConditionId)
          ? activeConditionId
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
        // Rule names can contain hyphens (e.g. "Scalp-formulation"), so split on the last " - ".
        const sep = title.lastIndexOf(' - ');
        const ruleName = sep >= 0 ? title.slice(0, sep).trim() : title;
        const keyword = sep >= 0 ? title.slice(sep + 3).trim() : '';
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
    const stems = rule.stem_keywords || [];
    const protocolRef = rule.protocol_ref || rule.protocol_section || advice?.protocolRef || '';
    const summary = advice?.summary || rule.prescriber_note || '';
    const rationale = advice?.rationale || rule.prescriber_note || '';
    const source = advice?.source || (protocolRef ? `${activeConditionMeta?.label || ''} — ${protocolRef}` : '—');
    const patient = advice?.patientMessage || advice?.counselText || rule.patient_message || '';
    const list = (label, items, tone) => (items?.length
      ? `<div class="hl-guide hl-guide--${tone}"><h4>${escapeHtml(label)}</h4><ul>${items.map((i) => `<li>${escapeHtml(i)}</li>`).join('')}</ul></div>`
      : '');
    const hlGuidance = ENGINE_PACKS[activeConditionId] && advice ? `
      <div class="hl-rule-action hl-rule-action--${escapeHtml(outcome)}">${escapeHtml(advice.actionLabel || '')}</div>
      <p class="demo-lede"><strong>Protocol wording:</strong> ${escapeHtml(advice.protocolCondition || '')}</p>
      <div class="hl-guide-grid">
        ${list('Decline if', advice.rejectIf, 'reject')}
        ${list('May proceed if', advice.acceptIf, 'accept')}
        ${list('Ask / confirm', advice.askPatient, 'ask')}
        ${advice.overridePermitted ? list('Prescriber override permitted', [advice.overrideRequires], 'ask') : ''}
      </div>
      ${advice.counselText ? `<p class="hl-counsel">${escapeHtml(advice.counselText)}</p>` : ''}` : '';

    els.detail.innerHTML = `
      <p class="demo-kicker">${escapeHtml(rule.id)}</p>
      <h2>${escapeHtml(rule.name)}</h2>
      <div class="demo-meta">
        <span class="demo-badge demo-badge--${escapeHtml(outcome)}">${escapeHtml(outcome)}</span>
        <span>${escapeHtml(protocolRef)}</span>
        <span>${escapeHtml(rule.category || '')}</span>
        ${rule.smpc_ref ? `<span>${escapeHtml(rule.smpc_ref)}</span>` : ''}
        ${rule.date_sensitive ? `<span>⏱ dated ≤${escapeHtml(rule.lookback_months)} months</span>` : ''}
      </div>
      ${hlGuidance}
      <p>Click a keyword to build a finding card, then press <strong>Advice</strong>.</p>
      ${stems.length ? `<p class="demo-lede"><strong>Flexible stems:</strong> ${stems.map((s) => `<code>${escapeHtml(s)}*</code>`).join(' ')} — catch alternate SCR wording (e.g. heart → heart disease).</p>` : ''}
      <div class="demo-keywords" id="kw-list">
        ${[...stems.map((s) => `${s}*`), ...keywords].length
    ? [...stems.map((s) => `${s}*`), ...keywords].map((kw) => `
              <button type="button" data-kw="${escapeHtml(kw.replace(/\*$/, ''))}" class="${kw.replace(/\*$/, '') === selectedKeyword || kw === selectedKeyword ? 'is-active' : ''}">${escapeHtml(kw)}</button>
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
    if (keywords.length || stems.length || selectedKeyword) {
      const snippet = `SCR note mentioning ${selectedKeyword}.`;
      findingHost.innerHTML = buildFindingCardHtml(rule, selectedKeyword, snippet);
      enhanceFindings(findingHost);
    }
  }

  function hlVerdictText(verdict) {
    if (verdict === 'reject') return 'DECLINE';
    if (verdict === 'review') return 'REVIEW';
    if (verdict === 'cap_9mg') return 'MAX 9 MG';
    return 'NO SCR BARRIER';
  }

  async function scanWithEngine() {
    const pack = ENGINE_PACKS[activeConditionId];
    const text = els.scr.value || '';
    els.scanResults.hidden = false;
    els.scanResults.innerHTML = '<p class="demo-empty">Scanning with the extension engine…</p>';
    let result;
    try {
      const engine = await loadEngine();
      result = engine.scanReferenceFolderKeywords(text, rules, { conditionId: activeConditionId });
    } catch (err) {
      console.error(err);
      els.scanResults.innerHTML = `<p class="demo-empty">Engine failed to load: ${escapeHtml(err.message || err)}</p>`;
      return;
    }
    const v = result.productVerdicts || {};
    const allReject = pack.products.every(([k]) => v[k] === 'reject');
    const verdictHtml = `
      <div class="hl-verdicts">
        ${pack.products.map(([k, label, sub]) => `
          <div class="hl-verdict hl-verdict--${escapeHtml(v[k] === 'cap_9mg' ? 'review' : (v[k] || 'pass'))}">
            <span class="hl-verdict__product">${escapeHtml(label)}</span>
            <span class="hl-verdict__ages">${escapeHtml(sub)}</span>
            <strong>${hlVerdictText(v[k])}</strong>
          </div>`).join('')}
      </div>
      <p class="demo-lede">${allReject
    ? pack.allReject
    : `Verdicts are SCR evidence only. The prescriber decides every order (${pack.decides}) and records the reasoning.`}</p>`;

    const order = { reject: 0, flag: 1, counsel: 2 };
    const findings = [...result.findings].sort((a, b) => (order[a.outcome] ?? 3) - (order[b.outcome] ?? 3));
    // One card per rule per SCR entry: "hypertension" inside "essential hypertension" is the same hit.
    const kept = [];
    for (const f of findings) {
      const end = f.matchIndex + String(f.actualMatch || '').length;
      const dup = kept.find((k) => k.ruleId === f.ruleId
        && f.matchIndex < k.matchIndex + String(k.actualMatch || '').length && k.matchIndex < end);
      if (!dup) kept.push(f);
      else if (end - f.matchIndex > String(dup.actualMatch || '').length) kept[kept.indexOf(dup)] = f;
    }
    const cards = kept.map((f) => `
      <div class="sticky top-4">
        <div class="bg-red-50 cursor-pointer demo-finding-shell edm-finding-card hl-finding hl-finding--${escapeHtml(f.outcome)}">
          <h4>${escapeHtml(f.ruleName)} - ${escapeHtml(f.keyword)}</h4>
          <div class="flex gap-2 items-center">
            <span>Present</span>
            <span class="demo-badge demo-badge--${escapeHtml(f.outcome)}">${escapeHtml(f.outcome)}</span>
            <span class="hl-finding__action">${escapeHtml(f.actionLabel || f.action || '')}</span>
          </div>
          <div class="bg-white border">
            <p class="italic text-slate-800">"${escapeHtml(f.snippet)}"</p>
          </div>
          <p class="hl-finding__why">${escapeHtml(f.rationale || '')}</p>
          ${f.overridePermitted && f.overrideRequires ? `<p class="hl-finding__why"><strong>Override permitted:</strong> ${escapeHtml(f.overrideRequires)}</p>` : ''}
          <p class="hl-finding__ref">${escapeHtml(f.protocolRef || '')}</p>
        </div>
      </div>`).join('');

    els.scanResults.innerHTML = verdictHtml + (cards || '<p class="demo-empty">No rules matched.</p>');
    enhanceFindings(els.scanResults);
  }

  function renderScenarioButtons() {
    let host = document.getElementById('hl-scenarios');
    const pack = ENGINE_PACKS[activeConditionId];
    if (!pack) {
      host?.remove();
      return;
    }
    if (!host) {
      host = document.createElement('div');
      host.id = 'hl-scenarios';
      host.className = 'hl-scenarios';
      els.scr.insertAdjacentElement('beforebegin', host);
    }
    host.innerHTML = `<span>Test scenarios:</span>${pack.scenarios.map((s, i) => `<button type="button" class="demo-secondary" data-scenario="${i}">${escapeHtml(s.label)}</button>`).join('')}`;
    host.querySelectorAll('button').forEach((btn) => btn.addEventListener('click', () => {
      els.scr.value = pack.scenarios[Number(btn.dataset.scenario)].text;
      scanWithEngine();
    }));
  }

  function scanText() {
    if (ENGINE_PACKS[activeConditionId]) {
      scanWithEngine();
      return;
    }
    const text = els.scr.value || '';
    const hits = [];
    for (const rule of rules) {
      const matched = ruleMatchesText(rule, text);
      if (!matched) continue;
      hits.push({ rule, keyword: matched, snippet: snippetAround(text, matched) });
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
      } else {
        setStatus(`${rules.length} rules · protocol-advice not imported yet (keywords + rule notes still work)`, 'warn');
      }

      renderNav();
      renderScenarioButtons();
      if (rules[0]) selectRule(rules[0].id);
      else els.detail.innerHTML = '<p class="demo-empty">No rules in this condition.</p>';
      if (ENGINE_PACKS[entry.id]) {
        els.scr.value = ENGINE_PACKS[entry.id].scenarios[0].text;
        scanWithEngine();
      }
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
      els.scr.value = ENGINE_PACKS[activeConditionId]
        ? ENGINE_PACKS[activeConditionId].scenarios[0].text
        : SAMPLES[activeConditionId] || 'History of angina. On sertraline. Blood pressure 150/95.';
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
