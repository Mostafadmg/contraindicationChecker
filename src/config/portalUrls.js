/**
 * NHS portal hosts and entry URLs.
 *
 * Post-login UI lives on national-care-records-service.nhs.uk, but the
 * unauthenticated CIS2/OIDC handshake still starts reliably from the legacy
 * portal.spineservices.nhs.uk host. Opening the new host deep-link while
 * logged out can land on a blank CIS2 XUI page with no authenticator choices.
 */

export const NHS_PORTAL_ORIGINS = [
  'https://portal.spineservices.nhs.uk',
  'https://national-care-records-service.nhs.uk',
];

export const NHS_CIS2_ORIGINS = [
  'https://am.nhsidentity.spineservices.nhs.uk',
  'https://login.nhsidentity.spineservices.nhs.uk',
];

/** Legacy host — preferred for *opening* SCR so CIS2 login options appear. */
export const NHS_LEGACY_PORTAL_BASE =
  'https://portal.spineservices.nhs.uk/nationalcarerecordsservice';

/** Current UI host after login / redirect. */
export const NHS_PORTAL_BASE =
  'https://national-care-records-service.nhs.uk/nationalcarerecordsservice';

export const NHS_FIND_PATIENT_URL = `${NHS_PORTAL_BASE}/app/find_patient`;
export const NHS_LANDING_URL = `${NHS_PORTAL_BASE}/app/landing`;

/**
 * URL used when the extension opens a new NHS tab from Rx.
 * Use legacy find_patient so unauthenticated users get a full CIS2 chooser.
 */
export const NHS_OPEN_URL = `${NHS_LEGACY_PORTAL_BASE}/app/find_patient`;

/** @param {string} [url] */
export function isNhsPortalUrl(url) {
  if (!url) return false;
  return NHS_PORTAL_ORIGINS.some((origin) =>
    url.startsWith(`${origin}/nationalcarerecordsservice`)
  );
}

/** @param {string} [url] */
export function isCis2AuthUrl(url) {
  if (!url) return false;
  return NHS_CIS2_ORIGINS.some((origin) => url.startsWith(origin));
}

/** SCR workflow tab (portal, CIS2 login, or keyword tool). */
export function isScrWorkflowUrl(url) {
  if (!url) return false;
  return isNhsPortalUrl(url) || isCis2AuthUrl(url) || /keywords-tool\.html/i.test(url);
}

/**
 * Map old/new portal hosts onto each other while keeping path + query.
 * @param {string} url
 * @param {'legacy'|'current'} [target='current']
 */
export function remapNhsPortalHost(url, target = 'current') {
  try {
    const parsed = new URL(url);
    const isPortalHost = NHS_PORTAL_ORIGINS.some((o) => parsed.origin === o);
    if (!isPortalHost) return url;
    if (!parsed.pathname.includes('/nationalcarerecordsservice')) return url;
    parsed.host =
      target === 'legacy'
        ? 'portal.spineservices.nhs.uk'
        : 'national-care-records-service.nhs.uk';
    return parsed.toString();
  } catch {
    return url;
  }
}

/**
 * Pick the best URL to open from an Rx `.scr-cta` href.
 * Prefer the page's own NHS link (remapped to legacy host for CIS2), else NHS_OPEN_URL.
 * @param {string} [href]
 */
export function resolveNhsOpenUrl(href) {
  const raw = String(href || '').trim();
  if (!raw || raw === '#' || raw.startsWith('javascript:')) {
    return NHS_OPEN_URL;
  }
  if (isCis2AuthUrl(raw) || isNhsPortalUrl(raw)) {
    return remapNhsPortalHost(raw, 'legacy');
  }
  return NHS_OPEN_URL;
}
