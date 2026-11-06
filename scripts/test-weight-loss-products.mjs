/**
 * Weight-loss (EDM-WL-01 v2.3) rule checks against the real engine.
 * Usage: node scripts/test-weight-loss-products.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

if (typeof globalThis.DOMParser === 'undefined') {
  globalThis.DOMParser = class {
    parseFromString(html) {
      const text = String(html).replace(/<[^>]+>/g, ' ');
      return { body: { textContent: text, querySelectorAll: () => [] } };
    }
  };
}

const { scanReferenceFolderKeywords } = await import(
  pathToFileURL(path.join(root, 'src/engine/referenceFolderKeywordEngine.js')).href
);
const rules = JSON.parse(fs.readFileSync(path.join(root, 'src/conditions/weight-loss/rules.json'), 'utf8'));
const NOW = '2026-10-27';

const P = (m, wi, wt, f) => ({ mounjaro: m, wegovy_inj: wi, wegovy_tab: wt, foundayo: f });
const PASS = P('pass', 'pass', 'pass', 'pass');
const REJECT = P('reject', 'reject', 'reject', 'reject');
const REVIEW = P('review', 'review', 'review', 'review');

/** [label, text, expected verdicts (partial ok), rule ids that must hit, rule ids that must not hit] */
const CASES = [
  // Category A
  ['clean record', '12-Feb-2025 Asthma. Repeat: Salbutamol inhaler.', PASS, [], []],
  ['pancreatitis', '2015 Acute pancreatitis', REJECT, ['WL-PANCREATITIS'], []],
  ['anorexia nervosa', '2012 Anorexia nervosa', REJECT, ['WL-EATING-DISORDER'], []],
  ['anorexia = loss of appetite is review', '03-Mar-2026 Anorexia secondary to viral illness', REVIEW, ['WL-EATING-POSSIBLE'], ['WL-EATING-DISORDER']],
  ['binge drinking is not an eating disorder', 'Occasional binge drinking', PASS, [], ['WL-EATING-DISORDER', 'WL-EATING-POSSIBLE']],
  ['T1DM and LADA', 'LADA diagnosed 2019', REJECT, ['WL-T1DM'], []],
  ['cirrhosis', '2020 Liver cirrhosis', REJECT, ['WL-LIVER-SEVERE'], []],
  ['Cushing', "2018 Cushing's syndrome", REJECT, ['WL-ENDO-SECONDARY'], []],
  ['Crohn', "Crohn's disease", REJECT, ['WL-GI-ABSOLUTE'], []],
  ['stomach is not stoma', 'Stomach ache 2024', PASS, [], ['WL-GI-ABSOLUTE']],
  ['MTC family history still rejects', 'Family history of medullary thyroid cancer - father', REJECT, ['WL-MTC-MEN2'], []],
  ['long QT', 'Long QT syndrome', REJECT, ['WL-LONG-QT'], []],
  ['NYHA IV', 'Heart failure NYHA class IV', REJECT, ['WL-HF-SEVERE'], []],
  ['eGFR 22 rejects', '12-Jan-2026 eGFR 22 ml/min', REJECT, ['WL-OBS-EGFR'], []],
  ['eGFR 92 passes', '12-Jan-2024 eGFR 92 ml/min', PASS, [], ['WL-OBS-EGFR']],
  ['NAION', '2025 Non-arteritic anterior ischaemic optic neuropathy', REJECT, ['WL-NAION'], []],
  ['negated NAION dropped', 'No history of NAION', PASS, [], ['WL-NAION']],
  ['maculopathy', '2023 Diabetic maculopathy', REJECT, ['WL-RETINOPATHY-ACTIVE'], []],
  ['sickle cell trait is fine', 'Sickle cell trait', PASS, [], ['WL-SICKLE-CELL']],

  // Category B — medicines
  ['warfarin on repeat rejects', 'Repeat medication: Warfarin 3mg tablets', REJECT, ['WL-MED-NTI'], []],
  ['warfarin acute 1 month ago rejects', 'Acute medication: 20-Sep-2026 Warfarin 3mg tablets', REJECT, ['WL-MED-NTI'], []],
  ['warfarin acute 2 years ago is counsel', 'Acute medication: 20-Sep-2024 Warfarin 3mg tablets', PASS, ['WL-MED-NTI'], []],
  ['warfarin undated is hold', 'Warfarin 3mg tablets', REVIEW, ['WL-MED-NTI'], []],
  ['topical tacrolimus is not NTI', 'Repeat: Tacrolimus ointment 0.1%', PASS, [], ['WL-MED-NTI']],
  ['gliclazide repeat', 'Repeat: Gliclazide 80mg', REJECT, ['WL-MED-DIABETES-ORAL'], []],
  ['flecainide no longer rejects', 'Repeat: Flecainide 100mg', REVIEW, ['WL-OTHER-UNLISTED'], ['WL-MED-NTI']],
  ['orlistat within 3 months', '15-Sep-2026 Acute: Orlistat 120mg capsules', REJECT, ['WL-MED-ORLISTAT'], []],
  ['metformin only is fine', 'Repeat: Metformin 500mg tablets', PASS, [], []],

  // Category B — surgery
  ['cholecystectomy 2015 may prescribe', '14-Mar-2015 Laparoscopic cholecystectomy', PASS, ['WL-CHOLECYSTECTOMY'], []],
  ['cholecystectomy 4 months ago rejects', '20-Jun-2026 Laparoscopic cholecystectomy', REJECT, ['WL-CHOLECYSTECTOMY'], []],
  ['bariatric 2018 may prescribe', '10-Jan-2018 Sleeve gastrectomy', PASS, ['WL-BARIATRIC'], []],
  ['bariatric undated is hold', 'Gastric bypass', REVIEW, ['WL-BARIATRIC'], []],

  // Category C / D — holds
  ['gallstones hold', '2022 Gallstones', REVIEW, ['WL-GALLSTONES'], []],
  ['heart failure hold', '2021 Heart failure', REVIEW, ['WL-HF'], ['WL-HF-SEVERE']],
  ['CKD hold', '2020 Chronic kidney disease', REVIEW, ['WL-CKD'], []],
  ['diabetic retinopathy hold', '2022 Background diabetic retinopathy', REVIEW, ['WL-RETINOPATHY'], ['WL-RETINOPATHY-ACTIVE']],
  ['hypertensive retinopathy fine', 'Hypertensive retinopathy', PASS, [], ['WL-RETINOPATHY']],
  ['maculopapular rash fine', 'Maculopapular rash 2022', PASS, [], []],
  ['tretinoin fine', 'Tretinoin cream for acne', PASS, [], []],
  ['BCC fine', '2020 Basal cell carcinoma - excised', PASS, [], ['WL-CANCER']],
  ['breast cancer hold', '2015 Breast cancer - Tamoxifen 20mg', REVIEW, ['WL-CANCER'], []],
  ['bowel screening fine', 'Bowel cancer screening programme - normal', PASS, [], ['WL-CANCER']],
  ['breastfeeding hold', '01-Sep-2026 Breastfeeding', REVIEW, ['WL-BREASTFEEDING'], []],
  ['trying to conceive hold', 'Trying to conceive', REVIEW, ['WL-CONCEPTION'], []],
  ['old pregnancy is counsel', '2016 Pregnancy - normal delivery', PASS, ['WL-PREGNANCY'], []],
  ['expecting results fine', 'Expecting results of blood test', PASS, [], ['WL-PREGNANCY']],
  ['dementia hold', 'Dementia - Alzheimer type', REVIEW, ['WL-DEMENTIA'], []],
  ['self-harm 3 months ago rejects', '01-Jul-2026 Self-harm', REJECT, ['WL-SUICIDE-SELFHARM'], []],
  ['self-harm 2015 is hold', '01-Jul-2015 Self-harm', REVIEW, ['WL-SUICIDE-SELFHARM'], []],
  ['depression resolved is hold not reject', '2016 Depression - resolved', REVIEW, ['WL-MENTAL-HEALTH'], []],
  ['alcohol misuse 2026 rejects', '02-Feb-2026 Alcohol misuse', REJECT, ['WL-ALCOHOL'], []],
  ['non-alcoholic fatty liver not alcohol', 'Non-alcoholic fatty liver disease', PASS, [], ['WL-ALCOHOL']],

  // Category E — escalate / prescribe
  ['stable angina escalate', '2014 Stable angina', REVIEW, ['WL-CARDIAC'], []],
  ['ischaemic stroke prescribe', '2019 Ischaemic stroke', PASS, [], ['WL-STROKE']],
  ['stroke type unknown escalate', '2019 Stroke', REVIEW, ['WL-STROKE'], []],
  ['kidney stones prescribe', '2017 Kidney stones', PASS, [], []],
  ['hepatitis B vaccination fine', '2020 Hepatitis B vaccination', PASS, [], ['WL-HEPATIC-ESCALATE']],
  ['liver function normal fine', 'Liver function tests normal', PASS, [], []],
  ['dyslipidaemia fine', '2021 Dyslipidaemia - atorvastatin', PASS, [], []],
  ['hearing aids fine', '2019 Hearing aids fitted', PASS, [], ['WL-HIV']],
  ['HIV escalate', 'HIV - stable on Biktarvy', REVIEW, ['WL-HIV'], []],
  ['thyroid function normal fine', '2018 Thyroid function test normal', PASS, [], []],
  ['TG 6.2 escalate', '01-Oct-2026 Triglycerides 6.2 mmol/L', REVIEW, ['WL-OBS-TG'], []],
  ['TG 1.8 fine', '01-Oct-2026 Triglycerides 1.8 mmol/L', PASS, [], ['WL-OBS-TG']],
  ['apixaban review only', 'Repeat: Apixaban 5mg', REVIEW, ['WL-VTE-ANTICOAG'], []],

  // Product-specific
  ['hypothyroidism: Wegovy tablets only', '2010 Hypothyroidism - levothyroxine 100mcg', P('pass', 'pass', 'reject', 'pass'), ['WL-WEGTAB-THYROID'], []],
  ['semaglutide allergy', 'Allergy: semaglutide - urticaria', P(undefined, 'reject', 'reject', undefined), ['WL-ALLERGY-SEMAGLUTIDE'], ['WL-ALLERGY-TIRZEPATIDE']],
  ['tirzepatide allergy', 'Allergy: tirzepatide - anaphylaxis', P('reject', undefined, undefined, undefined), ['WL-ALLERGY-TIRZEPATIDE'], []],
  ['simvastatin holds Foundayo', 'Repeat: Simvastatin 40mg tablets', P('pass', 'pass', 'pass', 'review'), ['WL-FDY-SIMVASTATIN'], []],
  ['ritonavir rejects Foundayo', 'Repeat: Kaletra tablets', P('pass', 'pass', 'pass', 'reject'), ['WL-FDY-AVOID-INHIB'], []],
  ['Paxlovid last week rejects Foundayo', '20-Oct-2026 Paxlovid 150mg/100mg tablets', P('pass', 'pass', 'pass', 'reject'), ['WL-FDY-PAXLOVID'], []],
  ['Paxlovid 2023 is fine', '20-Oct-2023 Paxlovid 150mg/100mg tablets', P('pass', 'pass', 'pass', 'pass'), ['WL-FDY-PAXLOVID'], []],
  ['clarithromycin caps Foundayo', '20-Oct-2026 Clarithromycin 500mg tablets', P('pass', 'pass', 'pass', 'cap_9mg'), ['WL-FDY-CAP9'], []],
  ['ketoconazole shampoo ignored', 'Ketoconazole 2% shampoo', PASS, [], ['WL-FDY-CAP9']],
  ['rosuvastatin 40 counsel only', 'Rosuvastatin 40mg tablets', PASS, ['WL-FDY-ROSUVA-40'], []],
  ["St John's wort rejects Foundayo", "St John's wort tablets", P('pass', 'pass', 'pass', 'reject'), ['WL-FDY-AVOID-INDUCER'], []],
  ['bosentan escalates Foundayo', 'Repeat: Bosentan 62.5mg', P('pass', 'pass', 'pass', 'review'), ['WL-FDY-MOD-INDUCER'], []],
  ['OCP counsel', 'Microgynon 30 tablets', PASS, ['WL-OCP-COUNSEL'], []],
  ['planned surgery counsel', 'Awaiting surgery - general anaesthetic planned', PASS, ['WL-ASPIRATION'], []],
  ['existing GLP-1 on repeat is check', '01-Oct-2026 Repeat: Mounjaro 5mg/0.5ml', REVIEW, ['WL-GLP1-EXISTING'], []],
];

let failures = 0;
for (const [label, text, expect, present, absent] of CASES) {
  const res = scanReferenceFolderKeywords(text, rules, { conditionId: 'weight-loss', now: NOW });
  const ids = new Set(res.findings.map((f) => f.ruleId));
  const problems = [];
  for (const [p, v] of Object.entries(expect)) {
    if (v !== undefined && res.productVerdicts[p] !== v) problems.push(`${p}=${res.productVerdicts[p]} (want ${v})`);
  }
  for (const id of present) if (!ids.has(id)) problems.push(`missing ${id}`);
  for (const id of absent) if (ids.has(id)) problems.push(`unexpected ${id}`);
  const allReject = Object.values(res.productVerdicts).every((v) => v === 'reject');
  if (allReject === res.overallPass) problems.push(`overallPass=${res.overallPass} with allReject=${allReject}`);
  if (problems.length) {
    failures += 1;
    console.log(`FAIL  ${label}: ${problems.join('; ')}`);
    console.log(`      hits: ${res.findings.map((f) => `${f.ruleId}[${f.keyword}→${f.action}/${f.outcome}]`).join(', ') || '—'}`);
  } else {
    console.log(`ok    ${label}`);
  }
}

const otherDirs = ['hair-loss', 'premature-ejaculation', 'erectile-dysfunction', 'migraine', 'period-delay'];
for (const id of otherDirs) {
  const otherRules = JSON.parse(fs.readFileSync(path.join(root, 'src/conditions', id, 'rules.json'), 'utf8'));
  const other = scanReferenceFolderKeywords('alopecia areata glaucoma stroke norethisterone', otherRules);
  if (other.productVerdicts) {
    failures += 1;
    console.log(`FAIL  ${id}: productVerdicts leaked without conditionId`);
  } else {
    console.log(`ok    ${id} unchanged scan shape (${other.findings.length} hits)`);
  }
}

console.log(`\n${CASES.length - failures}/${CASES.length} weight-loss cases passed`);
process.exit(failures ? 1 : 0);
