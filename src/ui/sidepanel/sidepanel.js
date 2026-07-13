/**
 * Side panel — condition picker.
 */
(function () {
  const STORAGE_KEY = 'edmSelectedCondition';
  const DEFAULT_CONDITION = 'weight-loss';

  const listEl = document.getElementById('edm-sp-list');
  const activeEl = document.getElementById('edm-sp-active');

  function assetUrl(path) {
    return chrome.runtime.getURL(path);
  }

  async function loadConditions() {
    const res = await fetch(assetUrl('src/conditions/registry.json'));
    return res.json();
  }

  async function getStoredCondition() {
    const data = await chrome.storage.local.get(STORAGE_KEY);
    return data[STORAGE_KEY] || DEFAULT_CONDITION;
  }

  function render(conditions, activeId) {
    listEl.innerHTML = '';
    conditions.forEach((condition) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'edm-sp-card' + (condition.id === activeId ? ' is-active' : '');
      btn.innerHTML = `
        <span class="edm-sp-card__icon" aria-hidden="true">${condition.icon || '📋'}</span>
        <span class="edm-sp-card__body">
          <div class="edm-sp-card__title">${condition.label}</div>
          <div class="edm-sp-card__desc">${condition.description || ''}</div>
          ${condition.id === activeId ? '<span class="edm-sp-card__badge">Active</span>' : ''}
        </span>
      `;
      btn.addEventListener('click', async () => {
        await chrome.storage.local.set({ [STORAGE_KEY]: condition.id });
        render(conditions, condition.id);
        activeEl.textContent = `Screening for: ${condition.label}`;
        chrome.runtime.sendMessage({ action: 'rescanSCR' }, () => void chrome.runtime.lastError);
      });
      listEl.appendChild(btn);
    });

    const active = conditions.find((c) => c.id === activeId);
    activeEl.textContent = active
      ? `Screening for: ${active.label}`
      : 'Select a condition above';
  }

  async function init() {
    const [conditions, activeId] = await Promise.all([
      loadConditions(),
      getStoredCondition(),
    ]);
    render(conditions, activeId);
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !changes[STORAGE_KEY]) return;
    loadConditions().then((conditions) => {
      render(conditions, changes[STORAGE_KEY].newValue || DEFAULT_CONDITION);
    });
  });

  init();
})();
