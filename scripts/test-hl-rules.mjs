/**
 * Hair loss (EDM-HL-01) rule checks against the real engine.
 * Run: node scripts/test-hl-rules.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { scanReferenceFolderKeywords } = await import(
  pathToFileURL(path.join(root, 'src/engine/referenceFolderKeywordEngine.js')).href
);
const rules = JSON.parse(fs.readFileSync(path.join(root, 'src/conditions/hair-loss/rules.json'), 'utf8'));
const NOW = '2026-10-27';

function scan(text) {
  return scanReferenceFolderKeywords(text, rules, { conditionId: 'hair-loss', now: NOW });
}

const CASES = [
  // [label, text, expected verdicts {finasteride, minoxidil_solution, minoxidil_foam}, expected rule ids present, rule ids absent]
  ['clean record', '12-Feb-2025 Asthma. Repeat: Salbutamol inhaler.', { finasteride: 'pass', minoxidil_solution: 'pass', minoxidil_foam: 'pass' }, [], []],
  ['controlled hypertension closes minoxidil only', '03-Jan-2019 Essential hypertension - well controlled. Repeat: Amlodipine 5mg tablets.', { finasteride: 'pass', minoxidil_solution: 'reject', minoxidil_foam: 'reject' }, ['HL-HTN', 'HL-MED-ANTIHYPERTENSIVE'], []],
  ['ocular hypertension is not hypertension', '05-May-2023 Ocular hypertension. Latanoprost eye drops.', { finasteride: 'pass', minoxidil_solution: 'pass', minoxidil_foam: 'pass' }, [], ['HL-HTN']],
  ['BPH closes finasteride only', '10-Jun-2024 Benign prostatic hyperplasia. Repeat: Tamsulosin 400mcg.', { finasteride: 'reject', minoxidil_solution: 'pass', minoxidil_foam: 'pass' }, ['HL-PROSTATE', 'HL-MED-ALPHA-UROSELECTIVE'], []],
  ['recent depression rejects finasteride', '01-Jun-2026 Depression. Sertraline 50mg started.', { finasteride: 'reject' }, ['HL-MH-DEPRESSION', 'HL-MED-PSYCH'], []],
  ['old depression is review only', '01-Jun-2018 Depressive episode - resolved.', { finasteride: 'review' }, ['HL-MH-DEPRESSION'], []],
  ['negated depression dropped', '01-Jun-2026 No history of depression.', { finasteride: 'pass' }, [], ['HL-MH-DEPRESSION']],
  ['query depression reviewed', '01-Jun-2026 ?depression - awaiting review.', { finasteride: 'review' }, ['HL-MH-DEPRESSION'], []],
  ['recent sildenafil rejects finasteride', '15-Aug-2026 Acute: Sildenafil 50mg tablets.', { finasteride: 'reject' }, ['HL-MED-SEXUAL'], []],
  ['bowel cancer screening no longer hits breast cancer', '20-Mar-2025 Bowel cancer screening programme - normal.', { finasteride: 'pass' }, [], ['HL-BREAST-CA']],
  ['male breast cancer', '20-Mar-2015 Breast cancer - left mastectomy.', { finasteride: 'reject', minoxidil_solution: 'pass' }, ['HL-BREAST-CA'], []],
  ['hepatitis B vaccination ignored', '11-Nov-2020 Hepatitis B vaccination course 1.', { finasteride: 'pass' }, [], ['HL-LIVER']],
  ['fatty liver closes finasteride', '11-Nov-2020 Non-alcoholic fatty liver disease.', { finasteride: 'reject', minoxidil_foam: 'pass' }, ['HL-LIVER'], []],
  ['low BP flags but does not reject minoxidil', '02-Jan-2025 Postural hypotension. BP 88/56 mmHg.', { minoxidil_solution: 'review', finasteride: 'pass' }, ['HL-HYPOTENSION', 'HL-OBS-BP'], ['HL-HTN']],
  ['severe BP reading rejects minoxidil only', '02-Oct-2026 BP 184/112 mmHg.', { minoxidil_solution: 'reject', finasteride: 'pass' }, ['HL-OBS-BP'], []],
  ['body eczema is review, scalp psoriasis rejects', '02-Oct-2026 Eczema hands. 03-Oct-2026 Scalp psoriasis.', { minoxidil_solution: 'reject', finasteride: 'pass' }, ['HL-SCALP', 'HL-SKIN-GENERAL'], []],
  ['propylene glycol allergy closes solution only', 'Allergies: Propylene glycol - allergy (rash).', { minoxidil_solution: 'reject', minoxidil_foam: 'pass', finasteride: 'pass' }, ['HL-ALLERGY-PG'], []],
  ['finasteride allergy closes finasteride only', 'Allergies: Finasteride - hypersensitivity reaction (rash).', { finasteride: 'reject', minoxidil_solution: 'pass' }, ['HL-ALLERGY-FIN'], []],
  ['finasteride 1mg alone is continuing, not an allergy', 'Repeat: Finasteride 1mg tablets.', { finasteride: 'review' }, ['HL-MED-CONTINUING'], ['HL-ALLERGY-FIN', 'HL-MED-5ARI-OTHER']],
  ['alopecia areata rejects both', '15-Mar-2024 Alopecia areata - dermatology.', { finasteride: 'reject', minoxidil_solution: 'reject', minoxidil_foam: 'reject' }, ['HL-ALT-DIAGNOSIS'], []],
  ['levothyroxine no longer escalates to whole-service reject', 'Repeat: Levothyroxine 50mcg. 2010 Hypothyroidism. Finasteride 1mg.', { finasteride: 'review', minoxidil_solution: 'review' }, ['HL-SECONDARY-CAUSE'], []],
  ['lactose intolerance is review', 'Lactose intolerance.', { finasteride: 'review' }, ['HL-LACTOSE-INTOLERANCE'], ['HL-EXCIPIENT-LACTOSE']],
  ['heartburn does not hit heart disease', '12-Jan-2025 Heartburn. Omeprazole 20mg.', { minoxidil_solution: 'pass' }, [], ['HL-CV']],
  ['PSA test alone is review', '12-Jan-2025 PSA level 0.8 - normal.', { finasteride: 'review' }, ['HL-OBS-LABS'], ['HL-PROSTATE']],
  ['last 60 days is not AST', 'Symptoms for the last 60 days.', { finasteride: 'pass' }, [], ['HL-OBS-LABS']],
  ['CYP3A4 counsel only', 'Acute: Clarithromycin 500mg.', { finasteride: 'pass' }, ['HL-MED-CYP3A4'], []],
  ['family history of breast cancer is review', 'Family history of breast cancer - mother.', { finasteride: 'review' }, ['HL-BREAST-CA'], []],
  ['propranolol for migraine: reject with override', '2021 Migraine. Repeat: Propranolol 40mg.', { minoxidil_solution: 'reject', finasteride: 'pass' }, ['HL-MED-ANTIHYPERTENSIVE'], []],
  ['row-separated negation does not leak', '01-Jan-2020 No history of asthma 05-Mar-2022 Hypertension', { minoxidil_solution: 'reject' }, ['HL-HTN'], []],
  ['old scalp psoriasis is review', '01-Jan-2015 Scalp psoriasis.', { minoxidil_solution: 'review' }, ['HL-SCALP'], []],
  ['recent scalp shampoo rejects minoxidil', '10-Sep-2026 Acute: Ketoconazole 2% shampoo.', { minoxidil_solution: 'reject', finasteride: 'pass' }, ['HL-MED-TOPICAL-SCALP'], []],
  ['Christina is not Istin', 'Next of kin: Christina Jones.', { minoxidil_solution: 'pass' }, [], ['HL-MED-ANTIHYPERTENSIVE']],
];

let failures = 0;
for (const [label, text, expect, present, absent] of CASES) {
  const res = scan(text);
  const ids = new Set(res.findings.map((f) => f.ruleId));
  const problems = [];
  for (const [p, v] of Object.entries(expect)) {
    if (res.productVerdicts[p] !== v) problems.push(`${p}=${res.productVerdicts[p]} (want ${v})`);
  }
  for (const id of present) if (!ids.has(id)) problems.push(`missing ${id}`);
  for (const id of absent) if (ids.has(id)) problems.push(`unexpected ${id}`);
  if (problems.length) {
    failures += 1;
    console.log(`FAIL  ${label}: ${problems.join('; ')}`);
    console.log(`      hits: ${res.findings.map((f) => `${f.ruleId}[${f.keyword}→${f.action}]`).join(', ')}`);
  } else {
    console.log(`ok    ${label}`);
  }
}
console.log(`\n${CASES.length - failures}/${CASES.length} passed`);
process.exit(failures ? 1 : 0);
