/**
 * Early `.scr-cta` click guard — open NHS tab immediately without rewriting
 * Rx's baked-in auth URL (rewriting caused blank CIS2 login pages).
 */
(function () {
  const LEGACY_PORTAL_URL =
    'https://portal.spineservices.nhs.uk/nationalcarerecordsservice/app/find_patient';
  const TRIGGER = '.scr-cta';
  const HANDLER_POLL_MS = 25;
  const HANDLER_POLL_MAX = 80;

  function resolveOpenUrl(link) {
    const href =
      link instanceof HTMLAnchorElement
        ? (link.getAttribute('href') || '').trim()
        : '';
    if (
      href
      && href !== '#'
      && !href.startsWith('javascript:')
      && (
        href.includes('spineservices.nhs.uk')
        || href.includes('national-care-records-service.nhs.uk')
        || href.includes('nhsidentity.spineservices.nhs.uk')
      )
    ) {
      // Prefer legacy host for the initial open so CIS2 shows authenticator choices.
      try {
        const u = new URL(href);
        if (u.hostname === 'national-care-records-service.nhs.uk') {
          u.hostname = 'portal.spineservices.nhs.uk';
          return u.toString();
        }
      } catch {
        /* fall through */
      }
      return href;
    }
    return LEGACY_PORTAL_URL;
  }

  function openPortalNow(url) {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      chrome.runtime.sendMessage({ type: 'OPEN_PORTAL_TAB', url }, () => {
        if (chrome.runtime.lastError) {
          window.open(url, '_blank', 'noopener,noreferrer');
        }
      });
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function savePatientWhenReady() {
    if (typeof window.__edmScrSavePatientOnly === 'function') {
      window.__edmScrSavePatientOnly();
      return true;
    }
    return false;
  }

  function pollForPatientSave(attempt = 0) {
    if (savePatientWhenReady()) return;
    if (attempt >= HANDLER_POLL_MAX) {
      console.warn('[edm-scr] Patient auto-fill unavailable — enter details manually on NHS tab');
      return;
    }
    setTimeout(() => pollForPatientSave(attempt + 1), HANDLER_POLL_MS);
  }

  function handleScrClick(link) {
    openPortalNow(resolveOpenUrl(link));
    if (!savePatientWhenReady()) {
      pollForPatientSave(0);
    }
  }

  /** Only ensure new-tab attributes — do not replace the NHS auth href. */
  function touchScrLinks() {
    document.querySelectorAll(TRIGGER).forEach((el) => {
      if (!(el instanceof HTMLAnchorElement)) return;
      if (!el.target) el.target = '_blank';
      if (!el.rel) el.rel = 'noopener noreferrer';
    });
  }

  document.addEventListener(
    'click',
    (e) => {
      const link = e.target.closest(TRIGGER);
      if (!link) return;
      if (e.button !== 0) return;

      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      handleScrClick(link);
    },
    true
  );

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', touchScrLinks, { once: true });
  } else {
    touchScrLinks();
  }

  let rewriteAttempts = 0;
  const rewritePoller = setInterval(() => {
    touchScrLinks();
    if (++rewriteAttempts >= 20) clearInterval(rewritePoller);
  }, 250);

  console.info('[edm-scr] Order click guard active (preserves NHS auth URL for CIS2)');
})();
