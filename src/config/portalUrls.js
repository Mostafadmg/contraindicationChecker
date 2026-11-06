/**
 * NHS portal hosts and entry URLs.
 *
 * The stable staff entry is the card on
 * https://digital.nhs.uk/services/national-care-records-service
 * labelled "For health and care staff". That address is
 * https://national-care-records-service.nhs.uk
 * NHS then redirects to a fresh CIS2 authorize URL (new state, nonce, acr_sig)
 * and shows the authenticator. The bare AAL2 tree has no relying party, so it
 * skips that screen.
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
 * Staff access card on the NHS England NCRS page.
 * Do not open this directly. Open NHS_GUIDE_URL and click the card.
 */
export const NHS_STAFF_ACCESS_URL = 'https://national-care-records-service.nhs.uk';

/**
 * Published page. The "For health and care staff" card on this page is the
 * only entry that starts CIS2 with the authenticator choices.
 */
export const NHS_GUIDE_URL = 'https://digital.nhs.uk/services/national-care-records-service';

/**
 * Same address as the working "Go to NHS SCR" button on the order page.
 * The legacy find-patient URL is what starts CIS2 with the authenticator.
 * The bare AAL2 tree on #scr2Open does not.
 */
export const NHS_OPEN_URL =
  'https://portal.spineservices.nhs.uk/nationalcarerecordsservice/app/find_patient';

/** @param {string} [url] */
export function isNhsPortalUrl(url) {
  if (!url) return false;
  try {
    if (new URL(url).origin === NHS_STAFF_ACCESS_URL) return true;
  } catch {
    /* not a URL */
  }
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
  if (url.startsWith(NHS_GUIDE_URL)) return true;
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
 * Always open the published staff link. The order-page href is ignored:
 * a bare AAL2 tree skips the authenticator, and a copied authorize URL
 * dies when state, nonce or acr_sig expire.
 * @param {string} [_href]
 */
export function resolveNhsOpenUrl(_href) {
  return NHS_OPEN_URL;
}
