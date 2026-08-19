/**
 * Shared extractors (BMI/height/weight) — not condition-specific.
 * Keyword rules live in src/conditions/<id>/rules.json and are loaded via loadActiveCondition().
 */

export const FLAG_RULES = [];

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
