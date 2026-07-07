/**
 * Clinical rules — ReferenceFolder keyword rules (R001–R006) for SCR pre-screen.
 */

import weightLossRules from '../conditions/weight-loss/rules.json' with { type: 'json' };

/** @deprecated Use REFERENCE_FOLDER_RULES — kept for backward compatibility with rulesEngine. */
export const FLAG_RULES = [];

export const REFERENCE_FOLDER_RULES = weightLossRules;

export const EXTRACTORS = [
  {
    id: 'latestWeight',
    label: 'Most recent weight',
    section: 'ClinicalObservationsandFindings',
    rowMatch: /body weight/i,
    valuePattern: /([\d.]+)\s*kg/i,
    unit: 'kg',
    pickLatest: true,
  },
  {
    id: 'latestHeight',
    label: 'Height',
    section: 'ClinicalObservationsandFindings',
    rowMatch: /(standing )?height/i,
    valuePattern: /([\d.]+)\s*cm/i,
    unit: 'cm',
    pickLatest: true,
  },
];

export const COMPUTED = [];
