/**
 * ED protocol click demo — walk each rule/keyword and open Advice modal.
 */
(function () {
  const rules = window.EDM_ED_RULES || [];
  const adviceRules = window.EDM_ADVICE_RULES?.erectileDysfunction || [];
  const adviceById = Object.fromEntries(adviceRules.map((r) => [r.id, r]));

  const nav = document.getElementById('rule-nav');
  const detail = document.getElementById('rule-detail');
  const filterInput = document.getElementById('rule-filter');
  const outcomeFilters = document.getElementById('outcome-filters');
  const scrText = document.getElementById('scr-text');
  const scanBtn = document.getElementById('scan-btn');
  const sampleBtn = document.getElementById('sample-btn');
  const scanResults = document.getElementById('scan-results');

  let activeOutcome = 'all';
  let selectedRuleId = null;
  let selectedKeyword = null;

  document.documentElement.dataset.edmCondition = 'erectile-dysfunction';
  window.edmGetActiveCondition = () => 'erectile-dysfunction';

  const SAMPLE = [
    '15-Mar-2024  History of angina and previous MI.',
    '02-Jan-2025  Transient ischaemic attack (TIA) 2022.',
    'Repeat medication: Glyceryl trinitrate 400 micrograms spray.',
    'Acute medication: Sildenafil 50mg tablets.',
    'Problems: Type 2 diabetes mellitus. Depression — sertraline.',
    'Social: drinks alcohol most weekends; uses recreational drugs occasionally.',
  ].join('\n');

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isShortAbbreviation(keyword) {
    return keyword.length <= 4 && !/\s/.test(keyword);
  }

  function textIncludesKeyword(text, keyword) {
    const lowerText = text.toLowerCase();
    const lowerKeyword = keyword.toLowerCase();
    if (isShortAbbreviation(keyword)) {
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

  function buildFindingCardHtml(rule, keyword, snippet) {
    return `
      <div class="sticky top-4">
        <div class="bg-red-50 cursor-pointer demo-finding-shell edm-finding-card">
          <h4>${escapeHtml(rule.name)} - ${escapeHtml(keyword)}</h4>
          <div class="flex gap-2 items-center">
            <span>Present</span>
            <span class="demo-badge demo-badge--${escapeHtml(rule.outcome)}">${escapeHtml(rule.outcome)}</span>
          </div>
          <div class="bg-white border">
            <p class="italic text-slate-800">"${escapeHtml(snippet)}"</p>
          </div>
        </div>
      </div>`;
  }

  function openAdviceForRule(rule, keyword, snippet) {
    const advice = adviceById[rule.id];
    if (!advice || !window.EDM_ADVICE) {
      alert('Advice engine not loaded for this rule.');
      return;
    }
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
    const result = window.EDM_ADVICE.matchAdvice(ctx)
      || { type: 'erectile-dysfunction', rule: advice };
    window.EDM_ADVICE.openAdviceModal(result, ctx);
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

  function renderNav() {
    const q = (filterInput.value || '').trim().toLowerCase();
    nav.innerHTML = '';
    rules.forEach((rule) => {
      if (activeOutcome !== 'all' && rule.outcome !== activeOutcome) return;
      const hay = `${rule.id} ${rule.name} ${(rule.keywords || []).join(' ')}`.toLowerCase();
      if (q && !hay.includes(q)) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.ruleId = rule.id;
      if (rule.id === selectedRuleId) btn.classList.add('is-active');
      btn.innerHTML = `
        <span class="id">${escapeHtml(rule.id)}</span>
        <span class="name">${escapeHtml(rule.name)}</span>
        <span class="demo-badge demo-badge--${escapeHtml(rule.outcome)}">${escapeHtml(rule.outcome)}</span>`;
      btn.addEventListener('click', () => selectRule(rule.id));
      nav.appendChild(btn);
    });
  }

  function selectRule(ruleId, keyword) {
    selectedRuleId = ruleId;
    const rule = rules.find((r) => r.id === ruleId);
    if (!rule) return;
    selectedKeyword = keyword || rule.keywords?.[0] || rule.name;
    renderNav();
    renderDetail(rule);
  }

  function renderDetail(rule) {
    const advice = adviceById[rule.id];
    const keywords = rule.keywords || [];
    detail.innerHTML = `
      <p class="demo-kicker">${escapeHtml(rule.id)}</p>
      <h2>${escapeHtml(rule.name)}</h2>
      <div class="demo-meta">
        <span class="demo-badge demo-badge--${escapeHtml(rule.outcome)}">${escapeHtml(rule.outcome)}</span>
        <span>${escapeHtml(rule.protocol_ref || '')}</span>
        <span>${escapeHtml(rule.category || '')}</span>
      </div>
      <p>Click a keyword to build a finding card, then press <strong>Advice</strong> to see the protocol excerpt.</p>
      <div class="demo-keywords" id="kw-list">
        ${keywords.map((kw) => `
          <button type="button" data-kw="${escapeHtml(kw)}" class="${kw === selectedKeyword ? 'is-active' : ''}">${escapeHtml(kw)}</button>
        `).join('')}
      </div>
      <div id="single-finding" class="demo-findings"></div>
      <div class="demo-protocol-preview">
        <h3>Attached protocol (EDM-ED-01)</h3>
        <p><strong>Summary:</strong> ${escapeHtml(advice?.summary || '—')}</p>
        <p><strong>Rationale:</strong> ${escapeHtml(advice?.rationale || '—')}</p>
        <p><strong>Patient message:</strong> ${escapeHtml(advice?.patientMessage || advice?.counselText || '—')}</p>
        <p><strong>Source:</strong> ${escapeHtml(advice?.source || '—')}</p>
      </div>
    `;

    detail.querySelectorAll('#kw-list button').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedKeyword = btn.dataset.kw;
        renderDetail(rule);
      });
    });

    const findingHost = detail.querySelector('#single-finding');
    const snippet = `SCR note mentioning ${selectedKeyword}.`;
    findingHost.innerHTML = buildFindingCardHtml(rule, selectedKeyword, snippet);
    enhanceFindings(findingHost);
  }

  function scanText() {
    const text = scrText.value || '';
    const hits = [];
    for (const rule of rules) {
      for (const keyword of rule.keywords || []) {
        if (!textIncludesKeyword(text, keyword)) continue;
        hits.push({
          rule,
          keyword,
          snippet: snippetAround(text, keyword),
        });
        break;
      }
    }
    scanResults.hidden = false;
    if (!hits.length) {
      scanResults.innerHTML = '<p class="demo-empty">No ED keywords matched.</p>';
      return;
    }
    scanResults.innerHTML = hits
      .map((hit) => buildFindingCardHtml(hit.rule, hit.keyword, hit.snippet))
      .join('');
    enhanceFindings(scanResults);
  }

  filterInput.addEventListener('input', renderNav);
  outcomeFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-outcome]');
    if (!btn) return;
    activeOutcome = btn.dataset.outcome;
    outcomeFilters.querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', b === btn));
    renderNav();
  });
  scanBtn.addEventListener('click', scanText);
  sampleBtn.addEventListener('click', () => {
    scrText.value = SAMPLE;
    scanText();
  });

  renderNav();
  if (rules[0]) selectRule(rules[0].id);
})();
