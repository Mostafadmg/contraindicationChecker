/**
 * NHS portal hosts and entry URLs.
 * NHS moved from portal.spineservices.nhs.uk to national-care-records-service.nhs.uk (2025+).
 */

export const NHS_PORTAL_ORIGINS = [
  'https://portal.spineservices.nhs.uk',
  'https://national-care-records-service.nhs.uk',
];

export const NHS_PORTAL_BASE =
  'https://national-care-records-service.nhs.uk/nationalcarerecordsservice';

export const NHS_FIND_PATIENT_URL = `${NHS_PORTAL_BASE}/app/find_patient`;
export const NHS_LANDING_URL = `${NHS_PORTAL_BASE}/app/landing`;

/** @param {string} [url] */
export function isNhsPortalUrl(url) {
  if (!url) return false;
  return NHS_PORTAL_ORIGINS.some((origin) =>
    url.startsWith(`${origin}/nationalcarerecordsservice`)
  );
}
