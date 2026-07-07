/**
 * Build EDM results payload from SCR HTML (after ReferenceFolder-style retrieval).
 */

import { scanReferenceFolderHtml } from '../engine/referenceFolderKeywordEngine.js';
import { extractBmiFromScrHtml } from '../engine/bmiExtractor.js';

/**
 * @param {string} scrInnerHtml — .scr-print-wrapper innerHTML
 * @param {object} userData — { firstName, lastName, dateOfBirth, gender }
 */
export function buildScanResultFromScrHtml(scrInnerHtml, userData = {}) {
  const wrappedHtml = `<!DOCTYPE html><html><body><div class="scr-print-wrapper">${scrInnerHtml}</div></body></html>`;
  const referenceFolder = scanReferenceFolderHtml(wrappedHtml);
  const bmi = extractBmiFromScrHtml(wrappedHtml);

  return {
    patient: {
      firstName: userData.firstName || '',
      lastName: userData.lastName || '',
      name: [userData.firstName, userData.lastName].filter(Boolean).join(' '),
      dob: userData.dateOfBirth || '',
      gender: userData.gender || '',
    },
    scan: {
      banner: {},
      medications: [],
      referenceFolder: {
        overallPass: referenceFolder.overallPass,
        findings: referenceFolder.findings,
      },
      bmi,
    },
    generatedAt: new Date().toISOString(),
  };
}
