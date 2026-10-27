/**
 * Build EDM results payload from SCR HTML (after ReferenceFolder-style retrieval).
 */

import { scanReferenceFolderHtml } from '../engine/referenceFolderKeywordEngine.js';
import { extractBmiFromScrHtml } from '../engine/bmiExtractor.js';
import { loadActiveCondition } from '../conditions/loadActiveCondition.js';

/**
 * @param {string} scrInnerHtml — .scr-print-wrapper innerHTML
 * @param {object} userData — { firstName, lastName, dateOfBirth, gender }
 */
export async function buildScanResultFromScrHtml(scrInnerHtml, userData = {}) {
  const { entry, rules } = await loadActiveCondition();
  const wrappedHtml = `<!DOCTYPE html><html><body><div class="scr-print-wrapper">${scrInnerHtml}</div></body></html>`;
  const referenceFolder = scanReferenceFolderHtml(wrappedHtml, rules, { conditionId: entry.id });
  const bmi = extractBmiFromScrHtml(wrappedHtml);

  return {
    patient: {
      firstName: userData.firstName || '',
      lastName: userData.lastName || '',
      name: [userData.firstName, userData.lastName].filter(Boolean).join(' '),
      dob: userData.dateOfBirth || '',
      gender: userData.gender || '',
    },
    conditionId: entry.id,
    conditionLabel: entry.label,
    scan: {
      banner: {},
      medications: [],
        referenceFolder: {
          overallPass: referenceFolder.overallPass,
          findings: referenceFolder.findings,
          ...(referenceFolder.productVerdicts
            ? { productVerdicts: referenceFolder.productVerdicts }
            : {}),
        },
      bmi,
    },
    generatedAt: new Date().toISOString(),
  };
}
