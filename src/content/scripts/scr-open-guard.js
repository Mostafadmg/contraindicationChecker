/**
 * Runs before the order page. Go to SCR's href is the bare CIS2 tree, which
 * hides the authenticator. Block that navigation and open the NHS England
 * staff page, then click "Access the National Care Records Service".
 */
(function () {
  const PORTAL = 'https://portal.spineservices.nhs.uk/nationalcarerecordsservice/app/find_patient';
  const SELECTOR = '#scr2Open, a.scr2-btn';

  function scrLink(node) {
    if (!node || typeof node.closest !== 'function') return null;
    return node.closest(SELECTOR);
  }

  function isBareTree(href) {
    return href.includes('AAL2AuthDecisionTree') && !href.includes('goto=');
  }

  function fixHref(el) {
    const href = el.getAttribute('href') || '';
    if (isBareTree(href) || href !== PORTAL) el.setAttribute('href', PORTAL);
  }

  function onScrActivate(event) {
    const link = scrLink(event.target);
    if (!link || event.button !== 0) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    fixHref(link);

    if (event.type !== 'click') return;
    if (window.__edmScrOpening) return;
    window.__edmScrOpening = true;
    setTimeout(() => { window.__edmScrOpening = false; }, 2000);

    chrome.runtime.sendMessage(
      { action: 'openNHSPage', url: PORTAL, userData: scrapePatient() },
      () => { void chrome.runtime.lastError; }
    );
  }
  function watch() {
    const root = document.documentElement;
    if (!root) return;
    root.querySelectorAll(SELECTOR).forEach(fixHref);
    new MutationObserver(() => {
      root.querySelectorAll(SELECTOR).forEach(fixHref);
    }).observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['href'],
    });
  }

  document.addEventListener('pointerdown', onScrActivate, true);
  document.addEventListener('mousedown', onScrActivate, true);
  document.addEventListener('click', onScrActivate, true);

  if (document.documentElement) watch();
  else document.addEventListener('DOMContentLoaded', watch, { once: true });

  function text(el) {
    return (el?.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function empty(value) {
    const t = String(value || '').trim();
    return !t || t === '—' || t === '-' || t === '–';
  }

  function scrapePatient() {
    const fullName = text(document.querySelector('.patient-name-text'));
    const parts = fullName.split(' ').filter(Boolean);
    const firstName = parts[0] || '';
    const lastName = parts.length > 1 ? parts.slice(1).join(' ') : '';

    let dob = text(document.querySelector('.meta-val-text[data-meta="dob"]'));
    if (!dob) {
      dob = document.querySelector('button[data-edit-field="dob"]')?.getAttribute('data-edit-current') || '';
    }
    for (const row of document.querySelectorAll('.od2-meta-row')) {
      if (text(row.querySelector('.lbl')).toLowerCase() !== 'dob' && text(row.querySelector('.lbl')).toLowerCase() !== 'date of birth') continue;
      if (!dob) dob = text(row.querySelector('.val'));
    }
    dob = formatDob(dob.trim());

    let address = '';
    let gender = 'unknown';
    for (const row of document.querySelectorAll('.od2-meta-row')) {
      const label = text(row.querySelector('.lbl')).toLowerCase();
      if (label === 'address') address = text(row.querySelector('.val'));
    }
    for (const vital of document.querySelectorAll('.od2-vital')) {
      const label = text(vital.querySelector('.v-lbl')).toLowerCase();
      const value = text(vital.querySelector('.v-text')).toLowerCase();
      if (label !== 'sex') continue;
      if (value.includes('female') || value === 'f') gender = 'female';
      else if (value.includes('male') || value === 'm') gender = 'male';
    }

    const vitals = { height: '', weight: '', bmi: '', heightWeightDate: '' };
    const row = document.querySelector('table.od2-bmi-table tbody tr');
    const cells = row ? row.querySelectorAll('td') : [];
    if (cells.length >= 4) {
      vitals.heightWeightDate = text(cells[0]).replace(/\b(Current|Start)\b/gi, '').trim();
      if (!empty(text(cells[1]))) vitals.bmi = text(cells[1]);
      if (!empty(text(cells[2]))) vitals.height = text(cells[2]);
      if (!empty(text(cells[3]))) vitals.weight = text(cells[3]);
    }

    if (!firstName || !lastName || !dob) return null;
    return {
      firstName,
      lastName,
      dateOfBirth: dob,
      gender,
      address,
      height: vitals.height || null,
      weight: vitals.weight || null,
      bmi: vitals.bmi || null,
      heightWeightDate: vitals.heightWeightDate || null,
    };
  }

  function formatDob(raw) {
    if (!raw) return '';
    const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) return `${iso[3]}/${iso[2]}/${iso[1]}`;
    const dmy = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (dmy) return `${dmy[1].padStart(2, '0')}/${dmy[2].padStart(2, '0')}/${dmy[3]}`;
    return raw;
  }
})();
