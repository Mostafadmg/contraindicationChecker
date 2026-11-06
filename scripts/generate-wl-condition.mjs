/**
 * Writes weight-loss rules, keyword groups, meta, protocol advice and markdown from
 * EDM-WL-01 v2.3 (DRAFT, Foundayo) §7.10, §7.11, §9.8 and §12.
 * Single source of truth: edit RULES below, then run: node scripts/generate-wl-condition.mjs
 *
 * §9.8 five-category framework drives every action:
 *   A Absolute → REJECT_SERVICE           B Time-sensitive → reject inside window
 *   C Clinical details → HOLD (flag)      D Patient assessment → HOLD (flag)
 *   E Knowledge base → reject / escalate (flag) / prescribe (no rule)
 * Items not found in EDM-WL-01 are FLAG_PRESCRIBER and say so — confirm against EDM-WM-CI-01.
 *
 * Product keys: mounjaro | wegovy_inj | wegovy_tab | foundayo
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'src/conditions/weight-loss');

const ALL = ['mounjaro', 'wegovy_inj', 'wegovy_tab', 'foundayo'];
const FDY = ['foundayo'];
const SEMA = ['wegovy_inj', 'wegovy_tab'];
const NOT_IN_PROTOCOL = 'Not listed in EDM-WL-01 v2.3 — previously a reject-all keyword. Confirm against EDM-WM-CI-01; change to reject there if CI-01 lists it.';

const DEFAULT_LABELS = {
  REJECT_SERVICE: 'REJECT — all GLP-1 products (SCR: Macro 12 repeat / 13 new)',
  REJECT_WEGOVY_TABLETS: 'REJECT WEGOVY TABLETS — injections / Foundayo may be offered',
  REJECT_FOUNDAYO: 'REJECT FOUNDAYO — offer an injection where suitable',
  REJECT_PRODUCTS: 'REJECT the named product(s) only',
  CAP_FOUNDAYO_9MG: 'FOUNDAYO MAX 9 MG while co-prescribed — hold and contact (Macro 46) if above 9 mg',
  FLAG_PRESCRIBER: 'PRESCRIBER REVIEW — record decision',
  COUNSEL: 'COUNSEL — supply may proceed',
};

/** Category B templates. */
const SURGERY_12 = {
  date_sensitive: true,
  lookback_months: 12,
  action: 'REJECT_SERVICE',
  action_if_outside_window: 'COUNSEL',
  action_if_undated: 'FLAG_PRESCRIBER',
  labels: {
    REJECT_SERVICE: 'REJECT — within 12 months of surgery (§9.8 Cat B)',
    COUNSEL: '12 MONTHS OR MORE — may prescribe; record the date',
    FLAG_PRESCRIBER: 'HOLD — date unknown: email patient (Macro 1)',
  },
};
const MED_3 = {
  date_sensitive: true,
  lookback_months: 3,
  reject_if_repeat: true,
  action: 'REJECT_SERVICE',
  action_if_outside_window: 'COUNSEL',
  action_if_undated: 'FLAG_PRESCRIBER',
  labels: {
    REJECT_SERVICE: 'REJECT — on repeat, or acute issue within 3 months (§9.8 Cat B)',
    COUNSEL: 'OLDER THAN 3 MONTHS — confirm stopped and not on repeat, then may prescribe',
    FLAG_PRESCRIBER: 'HOLD — cannot tell if current: confirm repeat status / last issue (Macro 1)',
  },
};

const RULES = [
  // ── Category A — absolute (§9.8) ──────────────────────────────────────────
  {
    id: 'WL-PANCREATITIS', name: 'Pancreatitis or pancreatic insufficiency', category: 'condition', group: 'absolute',
    protocol_ref: '§9.8 Cat A — Pancreatitis', action: 'REJECT_SERVICE',
    keywords: ['pancreatitis', 'acute pancreatitis', 'chronic pancreatitis', 'pancreatic insufficiency', 'exocrine pancreatic insufficiency', 'Creon', 'pancreatin', 'Pancrex', 'Nutrizym'],
    stem_keywords: ['pancreatit'],
    advice: {
      summary: 'Reject all products. Any diagnosis at any time is an exclusion.',
      rationale: 'GLP-1s carry a warning for increased risk of pancreatitis. Pancreatic enzyme replacement (Creon) implies pancreatic insufficiency.',
      rejectIf: ['Any pancreatitis, acute or chronic, at any time', 'Pancreatic insufficiency or enzyme replacement'],
      askPatient: ['Request the hospital discharge letter if pancreatitis is suspected but unclear'],
    },
  },
  {
    id: 'WL-EATING-DISORDER', name: 'Eating disorder (diagnosed)', category: 'condition', group: 'absolute',
    protocol_ref: '§9.8 Cat A / §12.1 — Eating disorders', action: 'REJECT_SERVICE',
    keywords: ['anorexia nervosa', 'atypical anorexia', 'bulimia', 'bulimia nervosa', 'binge eating disorder', 'ARFID', 'avoidant restrictive food intake disorder', 'avoidant/restrictive food intake disorder', 'eating disorder', 'EDNOS', 'OSFED'],
    advice: {
      summary: 'Reject all products, add a critical note and signpost (GP, local eating-disorder service, Beat).',
      rationale: 'GLP-1s suppress appetite and can worsen eating-disorder pathology (§12.1). A historical eating disorder is held and escalated to the Clinical Lead before any supply.',
      rejectIf: ['Anorexia nervosa, bulimia nervosa, ARFID, or a formal binge eating disorder diagnosis'],
      acceptIf: ['Historical diagnosis only — escalate to the Clinical Lead first (§12.1)'],
    },
  },
  {
    id: 'WL-EATING-POSSIBLE', name: 'Possible disordered eating (not a diagnosis)', category: 'condition', group: 'assessment',
    protocol_ref: '§12.1 / §12.5 — Disordered eating; knowledge base: binge eating without diagnosis', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['anorexia', 'binge eating', 'disordered eating', 'purging', 'laxative misuse', 'laxative abuse', 'food restriction'],
    exclude_phrases: ['anorexia nervosa', 'atypical anorexia', 'binge eating disorder'],
    labels: { FLAG_PRESCRIBER: 'HOLD — check: “anorexia” may mean loss of appetite (§12.1)' },
    advice: {
      summary: 'Review. Free-text “anorexia” meaning loss of appetite is not an eating disorder. Reported binge eating without a formal diagnosis may be prescribed.',
      rationale: 'About 70% of people with obesity report binge eating but most do not have the disorder (§9.8 knowledge base). Purging or laxative misuse are safeguarding indicators (§12.5).',
      rejectIf: ['Coded anorexia nervosa / formal eating disorder', 'Purging, laxative misuse or excessive weight loss (§12.5) — usually reject'],
      acceptIf: ['Loss of appetite during an illness', 'Self-reported binge eating with no formal diagnosis'],
    },
  },
  {
    id: 'WL-T1DM', name: 'Type 1 diabetes / LADA', category: 'condition', group: 'absolute',
    protocol_ref: '§9.8 Cat A — Type 1 diabetes', action: 'REJECT_SERVICE',
    keywords: ['type 1 diabetes', 'type 1 diabetes mellitus', 'type I diabetes', 'T1DM', 'IDDM', 'insulin dependent diabetes', 'insulin-dependent diabetes', 'LADA', 'latent autoimmune diabetes'],
    advice: {
      summary: 'Reject all products. GLP-1s are not licensed for T1DM; risk of diabetic ketoacidosis.',
      rationale: 'LADA is essentially a type 1 phenotype and is excluded the same way.',
      rejectIf: ['T1DM, IDDM or LADA coded at any time'],
    },
  },
  {
    id: 'WL-DKA', name: 'Diabetic ketoacidosis history', category: 'condition', group: 'escalate',
    protocol_ref: '§9.8 Cat A rationale (T1DM) — review', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['diabetic ketoacidosis', 'DKA', 'ketoacidosis', 'euglycaemic ketoacidosis'],
    advice: {
      summary: 'Review. DKA usually means type 1 diabetes (→ reject). In type 2 diabetes it is often SGLT2-related — and SGLT2 inhibitors are themselves excluded.',
      rejectIf: ['Underlying T1DM/LADA', 'Current SGLT2 inhibitor'],
      acceptIf: ['Isolated, explained episode in a patient not on excluded diabetes medicines (escalate)'],
    },
  },
  {
    id: 'WL-HYPOGLYCAEMIA', name: 'Hypoglycaemia', category: 'condition', group: 'absolute',
    protocol_ref: '§9.8 knowledge base — Hypoglycaemia (REJECT)', action: 'REJECT_SERVICE',
    keywords: ['hypoglycaemia', 'hypoglycemia', 'hypoglycaemic episode', 'hypoglycaemic episodes', 'recurrent hypoglycaemia', 'hypoglycaemic attack'],
    exclude_phrases: ['oral hypoglycaemic', 'hypoglycaemic agent', 'hypoglycaemic agents', 'hypoglycaemic drug', 'hypoglycaemic medication'],
    advice: {
      summary: 'Reject all products. The service cannot monitor these patients.',
      rejectIf: ['Coded hypoglycaemia or hypoglycaemic episodes'],
    },
  },
  {
    id: 'WL-LIVER-SEVERE', name: 'Severe liver disease', category: 'condition', group: 'absolute',
    protocol_ref: '§9.8 Cat A — Severe liver conditions', action: 'REJECT_SERVICE',
    keywords: ['cirrhosis', 'liver cirrhosis', 'liver transplant', 'severe hepatic impairment', 'end stage liver disease', 'end-stage liver disease', 'end stage liver failure', 'liver failure', 'hepatic failure', 'decompensated liver', 'hepatic encephalopathy', 'oesophageal varices', 'primary biliary cholangitis', 'primary biliary cirrhosis', 'PBC'],
    advice: {
      summary: 'Reject all products. Any diagnosis at any time is an exclusion.',
      rationale: 'Severe liver impairment affects drug metabolism, safety and clearance. (Foundayo SmPC also: not recommended in severe hepatic impairment.)',
      rejectIf: ['Cirrhosis, liver transplant, severe hepatic impairment, end-stage liver failure, primary biliary cholangitis'],
    },
  },
  {
    id: 'WL-ENDO-SECONDARY', name: 'Endocrine cause of obesity', category: 'condition', group: 'absolute',
    protocol_ref: '§9.8 Cat A — Endocrine disorders', action: 'REJECT_SERVICE',
    keywords: ['acromegaly', 'growth hormone disorder', 'Cushing', 'Cushings', 'Cushing syndrome', 'Addison', 'Addisons', 'adrenal insufficiency', 'congenital adrenal hyperplasia', 'CAH'],
    advice: {
      summary: 'Reject all products. Secondary obesity caused by endocrine disease needs specialist correction.',
      rejectIf: ['Acromegaly, Cushing’s, Addison’s / adrenal insufficiency, congenital adrenal hyperplasia'],
      acceptIf: ['Overactive thyroid not awaiting radioiodine or surgery — see WL-ENDO-ESCALATE'],
    },
  },
  {
    id: 'WL-GI-ABSOLUTE', name: 'IBD, gastroparesis or stoma', category: 'condition', group: 'absolute',
    protocol_ref: '§9.8 Cat A — GI conditions', action: 'REJECT_SERVICE',
    keywords: ['ulcerative colitis', 'Crohn', 'Crohns', 'Crohn disease', 'inflammatory bowel disease', 'IBD', 'gastroparesis', 'delayed gastric emptying', 'ileostomy', 'colostomy', 'stoma'],
    advice: {
      summary: 'Reject all products. Any diagnosis at any time is an exclusion.',
      rationale: 'GLP-1s delay gastric emptying, which can worsen these conditions significantly.',
      rejectIf: ['Ulcerative colitis, Crohn’s, gastroparesis, ileostomy or colostomy'],
    },
  },
  {
    id: 'WL-MED-IBD', name: 'IBD medicine (mesalazine etc.)', category: 'medication', group: 'escalate',
    protocol_ref: '§9.8 Cat A — GI conditions (medicine as signal)', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['mesalazine', 'Asacol', 'Octasa', 'Pentasa', 'Salofalk', 'Mezavant', 'balsalazide', 'olsalazine'],
    advice: {
      summary: 'Review. Aminosalicylates are almost always prescribed for ulcerative colitis or Crohn’s — if so, reject.',
      rejectIf: ['Prescribed for IBD'],
      acceptIf: ['Other confirmed indication (rare)'],
    },
  },
  {
    id: 'WL-MALABSORPTION', name: 'Chronic malabsorption', category: 'condition', group: 'assessment',
    protocol_ref: '§9.8 Cat D — Chronic malabsorption (also listed under Cat A GI conditions)', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['chronic malabsorption', 'malabsorption syndrome', 'short bowel syndrome', 'intestinal failure'],
    labels: { FLAG_PRESCRIBER: 'HOLD — email patient (Macro 8)' },
    advice: {
      summary: 'Hold and email (Macro 8). Reject if a formal chronic malabsorption syndrome is confirmed.',
      rationale: 'The protocol lists chronic malabsorption under both Cat A and Cat D; this rule follows the Cat D hold-and-confirm route. Ask the Clinical Lead to resolve the protocol wording.',
      rejectIf: ['Formal chronic malabsorption syndrome diagnosis'],
      acceptIf: ['No formal diagnosis — historical or resolved'],
    },
  },
  {
    id: 'WL-MTC-MEN2', name: 'Medullary thyroid cancer or MEN2 (personal or family)', category: 'condition', group: 'absolute',
    protocol_ref: '§9.8 Cat A — Thyroid disorders & cancer', action: 'REJECT_SERVICE', family_history_counts: true,
    keywords: ['medullary thyroid cancer', 'medullary thyroid carcinoma', 'medullary carcinoma of thyroid', 'MTC', 'MEN2', 'MEN 2', 'MEN2A', 'MEN2B', 'MEN 2A', 'MEN 2B', 'multiple endocrine neoplasia type 2', 'C-cell hyperplasia', 'raised calcitonin', 'elevated calcitonin'],
    advice: {
      summary: 'Reject all products immediately — including family history.',
      rationale: 'Warning against use with MTC or MEN2: GLP-1 receptor agonists stimulate C-cell proliferation in rodents. Papillary/follicular thyroid cancer in remission is not an absolute contraindication (see WL-CANCER).',
      rejectIf: ['Personal or family history of MTC', 'MEN2'],
    },
  },
  {
    id: 'WL-LONG-QT', name: 'Long QT syndrome', category: 'condition', group: 'absolute',
    protocol_ref: '§9.8 knowledge base — Long QT (REJECT)', action: 'REJECT_SERVICE',
    keywords: ['long QT', 'long QT syndrome', 'LQTS', 'prolonged QT', 'QT prolongation', 'QTc prolongation'],
    advice: {
      summary: 'Reject all products. Effects of GLP-1 on this condition are not known and cannot be monitored.',
      rejectIf: ['Long QT syndrome or documented QT prolongation'],
    },
  },
  {
    id: 'WL-PKD', name: 'Polycystic kidney disease', category: 'condition', group: 'absolute',
    protocol_ref: 'EDM SCR SOP §11.1 Cat A; §9.8 knowledge base (kidney cysts “if not PKD”)', action: 'REJECT_SERVICE',
    keywords: ['polycystic kidney disease', 'polycystic kidneys', 'ADPKD', 'PKD'],
    advice: {
      summary: 'Reject all products.',
      rationale: 'The knowledge base allows kidney cysts only “if not due to polycystic kidney disease”; the SCR SOP lists PKD in Cat A.',
      rejectIf: ['PKD / ADPKD'],
    },
  },
  {
    id: 'WL-SICKLE-CELL', name: 'Sickle cell disease', category: 'condition', group: 'absolute',
    protocol_ref: 'EDM SCR SOP §11.1 Cat A (EDM-WM-CI-01)', action: 'REJECT_SERVICE',
    keywords: ['sickle cell disease', 'sickle cell anaemia', 'sickle cell anemia', 'sickle cell'],
    exclude_phrases: ['sickle cell trait', 'sickle trait'],
    advice: {
      summary: 'Reject all products (SCR SOP Cat A). Sickle cell trait is not sickle cell disease.',
      rationale: 'Not named in EDM-WL-01 §9.8 itself; carried from the SCR SOP Cat A list (EDM-WM-CI-01).',
      rejectIf: ['Sickle cell disease'],
      acceptIf: ['Sickle cell trait only'],
    },
  },
  {
    id: 'WL-NAION', name: 'NAION (ischaemic optic neuropathy)', category: 'condition', group: 'absolute',
    protocol_ref: '§9.8 Cat A — NAION; §7.10', action: 'REJECT_SERVICE',
    keywords: ['NAION', 'non-arteritic anterior ischaemic optic neuropathy', 'non arteritic anterior ischaemic optic neuropathy', 'non arteritic ischaemic optic neuropathy', 'non-arteritic ischaemic optic neuropathy', 'anterior ischaemic optic neuropathy', 'ischaemic optic neuropathy', 'ischemic optic neuropathy'],
    advice: {
      summary: 'Reject all products. Any diagnosis at any time is an exclusion.',
      rationale: 'Semaglutide is associated with a very rare risk of NAION and potentially permanent vision loss; reported post-marketing as a GLP-1 class effect.',
      rejectIf: ['NAION at any time'],
      counselText: 'Counsel every patient: report any sudden change in vision (Macro 44 / 45).',
    },
  },
  {
    id: 'WL-HF-SEVERE', name: 'Heart failure NYHA IV', category: 'condition', group: 'absolute',
    protocol_ref: '§9.8 Cat A — Stage 4 heart failure', action: 'REJECT_SERVICE',
    keywords: ['NYHA IV', 'NYHA class IV', 'NYHA 4', 'NYHA class 4', 'NYHA stage 4', 'stage 4 heart failure', 'heart failure stage 4', 'end-stage heart failure', 'end stage heart failure', 'advanced heart failure'],
    advice: {
      summary: 'Reject all products. Heart failure symptomatic at rest.',
      rationale: 'Increased risk of adverse cardiovascular events. NYHA I–III is not a contraindication.',
      rejectIf: ['NYHA IV — symptomatic at rest, including in bed'],
    },
  },
  {
    id: 'WL-CKD-SEVERE', name: 'Severe CKD (stage 4–5, dialysis)', category: 'condition', group: 'absolute',
    protocol_ref: '§9.8 Cat A — Severe kidney disease (eGFR <30)', action: 'REJECT_SERVICE',
    keywords: ['CKD stage 4', 'CKD stage 5', 'CKD 4', 'CKD 5', 'CKD G4', 'CKD G5', 'stage 4 CKD', 'stage 5 CKD', 'chronic kidney disease stage 4', 'chronic kidney disease stage 5', 'chronic kidney disease, stage 4', 'chronic kidney disease, stage 5', 'end stage renal disease', 'end-stage renal disease', 'ESRD', 'end stage kidney disease', 'established renal failure', 'dialysis', 'haemodialysis', 'peritoneal dialysis'],
    advice: {
      summary: 'Reject all products. eGFR below 30 ml/min.',
      rationale: 'Severe renal impairment affects drug clearance and increases the risk of adverse effects. eGFR ≥30 (stage 1–3) is safe to prescribe.',
      rejectIf: ['CKD stage 4–5, ESRD or dialysis', 'eGFR <30'],
    },
  },
  {
    id: 'WL-OBS-EGFR', name: 'eGFR result', category: 'observation', group: 'absolute',
    protocol_ref: '§9.8 Cat A — eGFR <30', action: 'REJECT_SERVICE', match_type: 'regex',
    patterns: ['\\beGFR\\b\\s*(?:result|level|value)?\\s*(?:is|was|of)?\\s*[:=]?\\s*[<>]?\\s*(\\d{1,3})'],
    keywords: [],
    advice: {
      summary: 'eGFR below 30 rejects all products. 30 or above is not flagged.',
      rejectIf: ['eGFR <30 ml/min'],
      acceptIf: ['eGFR ≥30 ml/min'],
    },
  },

  // ── Medicines (Cat A list + Cat B 3-month window) ──────────────────────────
  {
    id: 'WL-MED-INSULIN', name: 'Insulin', category: 'medication', group: 'time',
    protocol_ref: '§9.8 Cat A/B — Insulin (§7.11: outside this service)', ...MED_3,
    keywords: ['insulin', 'NovoRapid', 'Humalog', 'Actrapid', 'Humulin', 'Insulatard', 'Lantus', 'Abasaglar', 'Semglee', 'Levemir', 'Tresiba', 'NovoMix', 'insulin aspart', 'insulin lispro', 'isophane', 'insulin glargine', 'insulin detemir', 'insulin degludec', 'Toujeo', 'Fiasp', 'Lyumjev', 'Apidra', 'Admelog'],
    exclude_phrases: ['insulin resistance', 'insulin resistant', 'insulin sensitivity', 'insulin-like growth factor', 'insulin like growth factor', 'insulinoma'],
    advice: {
      summary: 'Reject if on repeat or issued in the last 3 months. Insulin-treated patients are outside this service (hypoglycaemia risk).',
      rejectIf: ['Insulin on the repeat list', 'Acute insulin within 3 months'],
      acceptIf: ['Historical short course (e.g. gestational diabetes) stopped over 3 months ago — confirm and record'],
    },
  },
  {
    id: 'WL-MED-DIABETES-ORAL', name: 'Oral diabetes medicine (excluding metformin)', category: 'medication', group: 'time',
    protocol_ref: '§9.8 Cat A/B — Oral diabetic medications', ...MED_3,
    keywords: [
      'gliclazide', 'Diamicron', 'glibenclamide', 'Daonil', 'glimepiride', 'Amaryl', 'glipizide', 'Minodiab', 'tolbutamide', 'Rastin',
      'sitagliptin', 'Januvia', 'vildagliptin', 'Galvus', 'linagliptin', 'Trajenta', 'saxagliptin', 'Onglyza', 'alogliptin', 'Vipidia',
      'Janumet', 'Eucreas', 'Jentadueto', 'Komboglyze', 'Vipdomet', 'Incresync',
      'pioglitazone', 'Actos', 'Competact',
      'empagliflozin', 'Jardiance', 'dapagliflozin', 'Forxiga', 'canagliflozin', 'Invokana', 'ertugliflozin', 'Steglatro',
      'Synjardy', 'Xigduo', 'Vokanamet', 'Glyxambi', 'Qtern', 'Steglujan', 'Segluromet', 'sotagliflozin',
      'repaglinide', 'Prandin', 'nateglinide', 'Starlix', 'acarbose', 'Glucobay',
    ],
    advice: {
      summary: 'Reject if on repeat or issued in the last 3 months. Metformin alone is not excluded.',
      rationale: 'Oral diabetic medications indicate T2DM managed at NHS level; sulfonylureas and meglitinides add hypoglycaemia risk. Meglitinides and acarbose are not named in §9.8 but are oral diabetic medicines — included here. The protocol makes no exception for SGLT2 inhibitors prescribed only for heart failure or CKD; raise those with the Clinical Lead.',
      rejectIf: ['On the repeat list', 'Acute issue within 3 months'],
      acceptIf: ['Confirmed stopped more than 3 months ago and not on repeat'],
    },
  },
  {
    id: 'WL-MED-NTI', name: 'Narrow-therapeutic-index medicine', category: 'medication', group: 'time',
    protocol_ref: '§9.8 Cat A/B — Excluded NTI medications', ...MED_3,
    keywords: [
      'amiodarone', 'carbamazepine', 'Tegretol', 'Carbagen', 'Curatil', 'ciclosporin', 'cyclosporine', 'Neoral', 'Capimune', 'Capsorin', 'Deximune', 'Vanquoral',
      'clozapine', 'Clozaril', 'Denzapine', 'Zaponex', 'digoxin', 'fenfluramine', 'Fintepla',
      'lithium', 'Priadel', 'Camcolit', 'Liskonum', 'Li-Liquid', 'mycophenolate', 'mycophenolate mofetil', 'CellCept', 'Myfenax', 'Myfortic',
      'methotrexate', 'phenobarbital', 'phenobarbitone', 'phenytoin', 'Epanutin', 'Dilantin', 'somatrogon', 'Ngenla',
      'tacrolimus', 'Prograf', 'Advagraf', 'Envarsus', 'Adoport', 'Dailiport', 'Modigraf',
      'theophylline', 'Uniphyllin', 'Slo-Phyllin', 'Nuelin', 'aminophylline', 'Phyllocontin',
      'warfarin', 'acenocoumarol', 'Sinthrome', 'phenindione',
    ],
    exclude_phrases: ['tacrolimus ointment', 'methotrexate injection', 'methotrexate pre-filled', 'methotrexate prefilled', 'lithium carbonate level normal'],
    advice: {
      summary: 'Reject if on repeat or issued in the last 3 months.',
      rationale: 'GLP-1s delay gastric emptying, altering absorption and levels of NTI medicines (toxicity or loss of effect). The protocol lists oral methotrexate only — injectable methotrexate and topical tacrolimus are excluded from this rule. Aminophylline (converted to theophylline) and the other coumarins (acenocoumarol, phenindione) are added by analogy.',
      rejectIf: ['On the repeat list', 'Acute issue within 3 months'],
      acceptIf: ['Confirmed stopped more than 3 months ago and not on repeat'],
    },
  },
  {
    id: 'WL-MED-ORLISTAT', name: 'Orlistat', category: 'medication', group: 'time',
    protocol_ref: '§9.8 Cat B — Orlistat', ...MED_3,
    keywords: ['orlistat', 'Xenical', 'Alli', 'Orlos'],
    advice: {
      summary: 'Reject if on repeat or issued in the last 3 months. Orlistat must be stopped before starting a GLP-1.',
      rejectIf: ['On repeat', 'Issued within 3 months'],
      acceptIf: ['Confirmed stopped more than 3 months ago'],
    },
  },
  {
    id: 'WL-MED-MYSIMBA', name: 'Mysimba (naltrexone/bupropion)', category: 'medication', group: 'time',
    protocol_ref: 'Service extension — not named in EDM-WL-01 (mirrors the orlistat rule)', ...MED_3,
    keywords: ['Mysimba', 'naltrexone/bupropion', 'naltrexone with bupropion', 'bupropion/naltrexone'],
    advice: {
      summary: 'Treated like orlistat: reject if current or issued in the last 3 months (no concurrent weight-management medicines, NICE).',
      rationale: 'Not named in EDM-WL-01; kept as a reject by analogy with orlistat. Confirm with the Clinical Lead.',
      rejectIf: ['Current or within 3 months'],
    },
  },
  {
    id: 'WL-GLP1-EXISTING', name: 'GLP-1 already on record', category: 'medication', group: 'escalate',
    protocol_ref: '§6.5 / §9.8 — Active NHS GLP-1 before transfer or step-up', action: 'FLAG_PRESCRIBER', products: ALL,
    date_sensitive: true, lookback_months: 3, action_if_outside_window: 'COUNSEL', action_if_undated: 'FLAG_PRESCRIBER',
    keywords: ['Mounjaro', 'tirzepatide', 'Wegovy', 'semaglutide', 'Ozempic', 'Rybelsus', 'Saxenda', 'Victoza', 'liraglutide', 'Nevolat', 'Trulicity', 'dulaglutide', 'Byetta', 'Bydureon', 'exenatide', 'Lyxumia', 'lixisenatide', 'Xultophy', 'Suliqua', 'Foundayo', 'orforglipron', 'GLP-1', 'GLP1'],
    labels: {
      FLAG_PRESCRIBER: 'CHECK — possible active NHS GLP-1: do not supply concurrently (§6.5)',
      COUNSEL: 'OLDER THAN 3 MONTHS — previous use; apply PUE / restart rules (§6.5, §9.7)',
    },
    advice: {
      summary: 'Not an automatic reject. Check for active NHS GLP-1 prescribing before approving a transfer or step-up; never supply two GLP-1s at once.',
      rationale: 'An existing GLP-1 on a transfer is usually a previous-use-evidence and dose question (§6.5.1, §9.7). Ozempic, Rybelsus, Trulicity or Victoza on repeat also suggests NHS-managed T2DM — check for excluded diabetes medicines.',
      rejectIf: ['Active NHS GLP-1 supply that will continue alongside ours', 'Two different GLP-1s at once'],
      acceptIf: ['NHS supply confirmed stopped; PUE and dosing per §6.5 / §9.7'],
    },
  },

  // ── Category B — surgery windows ───────────────────────────────────────────
  {
    id: 'WL-BARIATRIC', name: 'Bariatric surgery', category: 'condition', group: 'time',
    protocol_ref: '§9.8 Cat B — Bariatric surgery (<12 months)', ...SURGERY_12,
    keywords: ['bariatric', 'bariatric surgery', 'gastric bypass', 'Roux-en-Y', 'RYGB', 'sleeve gastrectomy', 'gastric sleeve', 'gastric band', 'gastric banding', 'Lap-Band', 'mini gastric bypass', 'one anastomosis gastric bypass', 'OAGB', 'biliopancreatic diversion', 'duodenal switch', 'gastric balloon', 'intragastric balloon', 'endoscopic sleeve gastroplasty'],
    advice: {
      summary: 'Reject if surgery was less than 12 months ago; prescribe if 12 months or more. Date unknown: hold and email (Macro 1).',
      rejectIf: ['Surgery or procedure within 12 months'],
      acceptIf: ['12 months or more since surgery (record date)'],
    },
  },
  {
    id: 'WL-CHOLECYSTECTOMY', name: 'Cholecystectomy', category: 'condition', group: 'time',
    protocol_ref: '§9.8 Cat B — Gallbladder removal (<12 months)', ...SURGERY_12,
    keywords: ['cholecystectomy', 'laparoscopic cholecystectomy', 'lap chole', 'gallbladder removal', 'gallbladder removed', 'gall bladder removed', 'post-cholecystectomy', 'post cholecystectomy'],
    advice: {
      summary: 'Reject if less than 12 months ago; prescribe if 12 months or more.',
      rationale: 'GLP-1s increase the risk of gallstone formation; a 12-month recovery period is required.',
      rejectIf: ['Cholecystectomy within 12 months'],
      acceptIf: ['Cholecystectomy 12 months or more ago'],
    },
  },

  // ── Category C — clinical details required (hold) ──────────────────────────
  {
    id: 'WL-GALLSTONES', name: 'Gallstones / cholecystitis', category: 'condition', group: 'hold',
    protocol_ref: '§9.8 Cat C — Gallstones / cholecystitis', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['gallstone', 'gallstones', 'gall stones', 'cholelithiasis', 'cholecystitis', 'biliary colic', 'choledocholithiasis', 'gallbladder sludge', 'biliary sludge', 'ursodeoxycholic acid', 'Destolit', 'Ursofalk'],
    labels: { FLAG_PRESCRIBER: 'HOLD — has the gallbladder been removed? (Macro 2)' },
    advice: {
      summary: 'Hold and email (Macro 2). Gallbladder still in situ → reject. Removed → apply the cholecystectomy 12-month rule.',
      rejectIf: ['Gallbladder still in situ, regardless of symptoms'],
      acceptIf: ['Cholecystectomy confirmed (even if not on SCR) and 12 months or more ago'],
    },
  },
  {
    id: 'WL-HF', name: 'Heart failure (stage not stated)', category: 'condition', group: 'hold',
    protocol_ref: '§9.8 Cat C — Heart failure, stage unknown', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['heart failure', 'cardiac failure', 'congestive cardiac failure', 'congestive heart failure', 'CCF', 'LVSD', 'left ventricular systolic dysfunction', 'HFrEF', 'HFpEF', 'reduced ejection fraction', 'NYHA'],
    exclude_phrases: ['NYHA IV', 'NYHA class IV', 'NYHA 4', 'NYHA class 4', 'NYHA stage 4'],
    labels: { FLAG_PRESCRIBER: 'HOLD — confirm NYHA stage (Macro 4)' },
    advice: {
      summary: 'Hold and email (Macro 4): request the latest cardiology letter. Stage IV → reject; stage I–III → prescribe.',
      rejectIf: ['NYHA IV confirmed (symptomatic at rest)'],
      acceptIf: ['NYHA I, II or III confirmed'],
    },
  },
  {
    id: 'WL-CKD', name: 'Chronic kidney disease (eGFR not stated)', category: 'condition', group: 'hold',
    protocol_ref: '§9.8 Cat C — CKD, eGFR unknown', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['chronic kidney disease', 'CKD', 'renal impairment', 'chronic renal failure', 'kidney disease', 'CKD stage 3', 'CKD 3a', 'CKD 3b'],
    labels: { FLAG_PRESCRIBER: 'HOLD — request latest eGFR (Macro 5)' },
    advice: {
      summary: 'Hold and email (Macro 5) unless an eGFR is on the SCR. eGFR <30 → reject; ≥30 (stage 1–3) → prescribe.',
      rejectIf: ['eGFR <30'],
      acceptIf: ['eGFR ≥30 within the last 6 months'],
    },
  },
  {
    id: 'WL-RETINOPATHY-ACTIVE', name: 'Maculopathy / active diabetic eye disease', category: 'condition', group: 'absolute',
    protocol_ref: '§9.8 Cat A / knowledge base — Maculopathy; active diabetic retinopathy', action: 'REJECT_SERVICE',
    keywords: ['maculopathy', 'diabetic maculopathy', 'diabetic macular oedema', 'diabetic macular edema', 'proliferative diabetic retinopathy', 'proliferative retinopathy', 'active diabetic retinopathy'],
    exclude_phrases: ['non-proliferative diabetic retinopathy', 'non proliferative diabetic retinopathy', 'pre-proliferative diabetic retinopathy', 'non-proliferative retinopathy'],
    advice: {
      summary: 'Reject all products.',
      rationale: 'Early worsening of pre-existing diabetic eye disease with rapid HbA1c reduction (SUSTAIN-6). Maculopathy is listed as reject immediately.',
      rejectIf: ['Maculopathy', 'Active diabetic retinopathy under regular eye-clinic care'],
    },
  },
  {
    id: 'WL-RETINOPATHY', name: 'Retinopathy or macular condition (type to confirm)', category: 'condition', group: 'hold',
    protocol_ref: '§9.8 Cat C — Retinopathy: type matters', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['diabetic retinopathy', 'background retinopathy', 'background diabetic retinopathy', 'non-proliferative diabetic retinopathy', 'pre-proliferative diabetic retinopathy', 'retinopathy', 'macular degeneration', 'age-related macular degeneration', 'AMD', 'macular oedema', 'aflibercept', 'Eylea', 'ranibizumab', 'Lucentis', 'faricimab', 'Vabysmo', 'retinal laser'],
    exclude_phrases: ['hypertensive retinopathy', 'retinopathy of prematurity', 'toxoplasma chorioretinitis', 'maculopathy', 'diabetic maculopathy', 'proliferative diabetic retinopathy', 'active diabetic retinopathy', 'diabetic macular oedema'],
    labels: { FLAG_PRESCRIBER: 'HOLD — confirm type and eye-clinic status (Macro 19)' },
    advice: {
      summary: 'Hold (Macro 19). Active diabetic retinopathy under eye clinic → reject. Background/stable diabetic retinopathy → escalate with the last screening result. Non-diabetic retinopathy → prescribe.',
      rationale: 'The early-worsening effect is driven by rapid HbA1c reduction in pre-existing diabetic eye disease, not by direct toxicity. Anti-VEGF injections (Eylea, Lucentis, Vabysmo) suggest active eye-clinic care. Age-related macular degeneration: confirm whether the clinic describes it as maculopathy.',
      rejectIf: ['Active diabetic retinopathy under regular eye-clinic care', 'Maculopathy'],
      acceptIf: ['Hypertensive retinopathy, retinal vein occlusion, toxoplasma chorioretinitis', 'Stable background diabetic retinopathy with a recent screening result (escalate)'],
    },
  },

  // ── Category D — patient assessment (hold) ─────────────────────────────────
  {
    id: 'WL-CANCER', name: 'Cancer diagnosis or treatment', category: 'condition', group: 'assessment',
    protocol_ref: '§9.8 Cat D — Cancer (active treatment: Cat A)', action: 'FLAG_PRESCRIBER', products: ALL,
    date_sensitive: true, lookback_months: 12, action_if_outside_window: 'FLAG_PRESCRIBER', action_if_undated: 'FLAG_PRESCRIBER',
    keywords: ['cancer', 'carcinoma', 'malignant', 'malignancy', 'lymphoma', 'leukaemia', 'leukemia', 'myeloma', 'sarcoma', 'melanoma', 'metastatic', 'metastases', 'neoplasm', 'tumour', 'tumor', 'oncology', 'chemotherapy', 'radiotherapy', 'immunotherapy', 'tamoxifen', 'anastrozole', 'letrozole', 'exemestane', 'Zoladex', 'goserelin'],
    stem_keywords: ['carcinom', 'malignan', 'metastat'],
    exclude_phrases: ['basal cell carcinoma', 'BCC', 'cancer screening', 'bowel cancer screening', 'breast screening', 'cervical screening', 'screening for cancer', 'intraepithelial neoplasia', 'benign neoplasm', 'benign tumour', 'medullary thyroid cancer', 'medullary thyroid carcinoma'],
    labels: { FLAG_PRESCRIBER: 'HOLD — confirm cancer status (Macro 3; breast cancer Macro 16)' },
    advice: {
      summary: 'Hold and email (Macro 3). Reject if under active oncology treatment. Remission and discharged → may prescribe.',
      rationale: 'Basal cell carcinoma is acceptable and excluded from this rule. Breast cancer on long-term hormone therapy only (tamoxifen / Zoladex), discharged from oncology, can be prescribed — clarify with Macro 16. MTC/MEN2 are handled by their own absolute rule.',
      rejectIf: ['Currently under active oncology care or receiving chemotherapy, radiotherapy or targeted therapy', 'Recent recurrence or spread'],
      acceptIf: ['In remission and discharged from oncology', 'Long-term hormone therapy only, no active treatment', 'Papillary/follicular thyroid cancer in remission (MTC excluded)'],
    },
  },
  {
    id: 'WL-PREGNANCY', name: 'Pregnancy', category: 'condition', group: 'assessment',
    protocol_ref: '§9.8 Cat D — Pregnancy, breastfeeding & conception', action: 'FLAG_PRESCRIBER', products: ALL,
    date_sensitive: true, lookback_months: 12, action_if_outside_window: 'COUNSEL', action_if_undated: 'FLAG_PRESCRIBER',
    keywords: ['pregnant', 'pregnancy', 'antenatal', 'gestation', 'trimester', 'expecting a baby', 'EDD'],
    stem_keywords: ['pregnan'],
    exclude_phrases: ['pregnancy test negative', 'negative pregnancy test', 'not pregnant'],
    labels: {
      FLAG_PRESCRIBER: 'HOLD — confirm not pregnant (Macro 6)',
      COUNSEL: 'PAST PREGNANCY — confirm not breastfeeding; advise contraception',
    },
    advice: {
      summary: 'Recorded in the last 12 months or undated: hold and email (Macro 6). Currently pregnant → reject.',
      rationale: 'GLP-1s must not be used in pregnancy. New mothers who are not breastfeeding may be prescribed (knowledge base).',
      rejectIf: ['Currently pregnant'],
      acceptIf: ['Patient confirms not pregnant, not breastfeeding and not planning pregnancy within 3 months'],
    },
  },
  {
    id: 'WL-BREASTFEEDING', name: 'Breastfeeding', category: 'condition', group: 'assessment',
    protocol_ref: '§9.8 Cat D — Pregnancy, breastfeeding & conception', action: 'FLAG_PRESCRIBER', products: ALL,
    date_sensitive: true, lookback_months: 12, action_if_outside_window: 'COUNSEL', action_if_undated: 'FLAG_PRESCRIBER',
    keywords: ['breastfeeding', 'breast feeding', 'breast-feeding', 'breastfed', 'lactating', 'lactation', 'expressing breast milk'],
    labels: { FLAG_PRESCRIBER: 'HOLD — confirm not breastfeeding (Macro 6)', COUNSEL: 'OLDER ENTRY — confirm no longer breastfeeding' },
    advice: {
      summary: 'Hold and email (Macro 6). Currently breastfeeding → reject.',
      rationale: 'Wegovy, Mounjaro and Foundayo SmPCs: not to be used during breastfeeding.',
      rejectIf: ['Currently breastfeeding'],
      acceptIf: ['Patient confirms breastfeeding has stopped'],
    },
  },
  {
    id: 'WL-CONCEPTION', name: 'Planning pregnancy / fertility treatment', category: 'condition', group: 'assessment',
    protocol_ref: '§9.8 Cat D — Conception (planning within 3 months)', action: 'FLAG_PRESCRIBER', products: ALL,
    date_sensitive: true, lookback_months: 12, action_if_outside_window: 'COUNSEL', action_if_undated: 'FLAG_PRESCRIBER',
    keywords: ['trying to conceive', 'TTC', 'planning pregnancy', 'planning a pregnancy', 'preconception', 'fertility treatment', 'fertility clinic', 'fertility referral', 'IVF', 'ICSI', 'IUI', 'clomifene', 'clomiphene'],
    labels: { FLAG_PRESCRIBER: 'HOLD — planning pregnancy within 3 months? (Macro 6)', COUNSEL: 'OLDER ENTRY — confirm current plans; advise contraception' },
    advice: {
      summary: 'Hold and email (Macro 6). Planning pregnancy within 3 months → reject.',
      rationale: 'Wash-out before a planned pregnancy: semaglutide about 2 months, tirzepatide about 1 month, Foundayo at least 3 weeks (§7.11). The 3-month service rule covers all three.',
      rejectIf: ['Planning pregnancy within 3 months, or in active fertility treatment'],
      acceptIf: ['Not planning pregnancy within 3 months; effective contraception in place'],
    },
  },
  {
    id: 'WL-DEMENTIA', name: 'Dementia / cognitive impairment', category: 'condition', group: 'assessment',
    protocol_ref: '§9.8 Cat D — Dementia / cognitive impairment', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['dementia', 'Alzheimer', 'Alzheimers', 'cognitive impairment', 'mild cognitive impairment', 'memory clinic', 'donepezil', 'memantine', 'rivastigmine', 'galantamine'],
    labels: { FLAG_PRESCRIBER: 'HOLD — assess support and self-administration (Macro 7)' },
    advice: {
      summary: 'Hold and assess (Macro 7). Reject if unable to self-administer safely or lacking support.',
      rejectIf: ['Unable to safely self-administer or lacks adequate support'],
      acceptIf: ['Adequate support and can safely manage the medicine'],
    },
  },
  {
    id: 'WL-SUICIDE-SELFHARM', name: 'Suicidal thoughts, self-harm or overdose', category: 'condition', group: 'time',
    protocol_ref: '§9.8 Cat D — Suicidal ideation (reject within 12 months); §12.2', action: 'REJECT_SERVICE',
    date_sensitive: true, lookback_months: 12, action_if_outside_window: 'FLAG_PRESCRIBER', action_if_undated: 'FLAG_PRESCRIBER',
    keywords: ['suicidal ideation', 'suicidal thoughts', 'suicide attempt', 'attempted suicide', 'suicide risk', 'self-harm', 'self harm', 'deliberate self harm', 'DSH', 'overdose', 'intentional overdose', 'self-poisoning', 'self poisoning'],
    stem_keywords: ['suicid'],
    labels: {
      REJECT_SERVICE: 'REJECT — within 12 months; crisis signposting (Macro 9, §12.2)',
      FLAG_PRESCRIBER: 'HOLD — check current mental state (Macro 9); escalate',
    },
    advice: {
      summary: 'Within 12 months: reject, contact the patient and signpost (GP, crisis services, Samaritans 116 123). Older or undated: hold, Macro 9, escalate to the Clinical Lead.',
      rationale: 'A recent episode on the SCR overrides a reassuring questionnaire. Safeguarding pathway §12.2 applies; document in the safeguarding log.',
      rejectIf: ['Active or recent suicidal thoughts, self-harm or overdose within 12 months'],
      acceptIf: ['Historical (>12 months) with no current concerns after Macro 9 review'],
    },
  },
  {
    id: 'WL-MENTAL-HEALTH', name: 'Depression, anxiety or other mental illness', category: 'condition', group: 'assessment',
    protocol_ref: '§9.8 Cat D — Depression, anxiety & mental health; §12.3', action: 'FLAG_PRESCRIBER', products: ALL,
    date_sensitive: true, lookback_months: 3, action_if_outside_window: 'FLAG_PRESCRIBER', action_if_undated: 'FLAG_PRESCRIBER',
    keywords: ['depression', 'depressive episode', 'depressive disorder', 'low mood', 'anxiety', 'generalised anxiety disorder', 'mixed anxiety and depression', 'panic disorder', 'bipolar', 'bipolar disorder', 'mania', 'psychosis', 'psychotic episode', 'schizophrenia', 'schizoaffective', 'PTSD', 'post-traumatic stress', 'mental health crisis', 'crisis team', 'psychiatric admission', 'CMHT'],
    stem_keywords: ['depress'],
    exclude_phrases: ['respiratory depression'],
    labels: { FLAG_PRESCRIBER: 'HOLD — assess stability and recent changes (Macro 9)' },
    advice: {
      summary: 'Hold and assess (Macro 9). Reject if acutely unwell within the last 3 months or a new antidepressant was started recently. Stable, treated depression or anxiety → prescribe.',
      rationale: 'The card shows whether the nearest date is inside the 3-month window. Bipolar disorder: escalate (knowledge base).',
      rejectIf: ['Acutely unwell within 3 months', 'New antidepressant started recently', 'Active self-harm or suicidal thoughts'],
      acceptIf: ['Stable, treated, no changes or acute concerns in 3 months'],
    },
  },
  {
    id: 'WL-MED-ANTIDEPRESSANT', name: 'Antidepressant / antipsychotic', category: 'medication', group: 'assessment',
    protocol_ref: '§9.8 Cat D — “Started a new antidepressant recently”', action: 'FLAG_PRESCRIBER', products: ALL,
    date_sensitive: true, lookback_months: 3, action_if_outside_window: 'COUNSEL', action_if_undated: 'FLAG_PRESCRIBER',
    keywords: ['sertraline', 'fluoxetine', 'citalopram', 'escitalopram', 'paroxetine', 'fluvoxamine', 'venlafaxine', 'duloxetine', 'mirtazapine', 'vortioxetine', 'trazodone', 'agomelatine', 'bupropion', 'amitriptyline', 'nortriptyline', 'clomipramine', 'imipramine', 'phenelzine', 'moclobemide', 'quetiapine', 'olanzapine', 'risperidone', 'aripiprazole', 'lurasidone', 'haloperidol', 'lamotrigine', 'antidepressant'],
    labels: { FLAG_PRESCRIBER: 'CHECK — started or changed in the last 3 months? (Macro 9)', COUNSEL: 'STABLE MORE THAN 3 MONTHS — not an exclusion' },
    advice: {
      summary: 'Issued in the last 3 months or undated: check whether it is new or a dose change. A recent new antidepressant → reject. Stable for more than 3 months → not an exclusion.',
      rationale: 'Many of these have non-psychiatric uses (amitriptyline for pain, lamotrigine for epilepsy) — establish the indication.',
      rejectIf: ['New antidepressant started within 3 months for a mental-health indication'],
      acceptIf: ['Stable dose for more than 3 months', 'Non-psychiatric indication'],
    },
  },
  {
    id: 'WL-ALCOHOL', name: 'Alcohol misuse or dependence', category: 'condition', group: 'time',
    protocol_ref: '§9.8 Cat D — Alcohol abuse or dependence; §12.6', action: 'REJECT_SERVICE',
    date_sensitive: true, lookback_months: 12, action_if_outside_window: 'FLAG_PRESCRIBER', action_if_undated: 'FLAG_PRESCRIBER',
    keywords: ['alcohol dependence', 'alcohol dependency', 'alcohol abuse', 'alcohol misuse', 'alcoholism', 'alcoholic', 'alcohol use disorder', 'harmful drinking', 'dependent drinking', 'alcohol detox', 'alcohol detoxification', 'alcohol withdrawal', 'disulfiram', 'Antabuse', 'acamprosate', 'Campral', 'nalmefene', 'Selincro'],
    exclude_phrases: ['non-alcoholic', 'non alcoholic', 'alcoholic liver disease'],
    labels: {
      REJECT_SERVICE: 'REJECT — alcohol misuse within 12 months (§12.6)',
      FLAG_PRESCRIBER: 'HOLD — assess current drinking (Macro 10, CAGE)',
    },
    advice: {
      summary: 'Within 12 months, current, or in treatment: reject. Older or undated: hold and assess (Macro 10, CAGE questions).',
      rejectIf: ['Current alcohol abuse or dependence', 'Mentioned within 12 months', 'In treatment or rehabilitation (disulfiram, acamprosate, nalmefene)'],
      acceptIf: ['Historical (>12 months) and currently stable'],
      askPatient: ['CAGE: Cut down? Annoyed? Guilty? Eye-opener?'],
    },
  },

  // ── Wegovy tablets only (§7.10) ────────────────────────────────────────────
  {
    id: 'WL-WEGTAB-THYROID', name: 'Hypothyroidism / thyroid hormone (Wegovy tablets only)', category: 'medication', group: 'product',
    protocol_ref: '§9.8 Cat A (Wegovy pill only) / §7.10', action: 'REJECT_WEGOVY_TABLETS', products: ['wegovy_tab'],
    keywords: ['levothyroxine', 'liothyronine', 'Eltroxin', 'Evotrox', 'Cytomel', 'thyroxine', 'hypothyroidism', 'hypothyroid', 'underactive thyroid', 'Hashimoto', 'Hashimotos', 'myxoedema', 'thyroidectomy'],
    advice: {
      summary: 'Reject Wegovy tablets only. Offer Wegovy or Mounjaro injection, or Foundayo (no levothyroxine interaction requiring action).',
      rationale: 'Oral semaglutide increased total thyroxine exposure by about 33%; the service cannot arrange thyroid monitoring. Not an SmPC contraindication. For the injections, treated hypothyroidism and thyroidectomy are not contraindications (unless the thyroidectomy was for MTC).',
      rejectIf: ['Treated hypothyroidism or any thyroid-hormone replacement — Wegovy tablets'],
      acceptIf: ['Injections and Foundayo remain available'],
    },
  },
  {
    id: 'WL-ALLERGY-SEMAGLUTIDE', name: 'Semaglutide hypersensitivity', category: 'allergy', group: 'product',
    protocol_ref: 'SmPC 4.3 — hypersensitivity (Wegovy injection and tablets)', action: 'REJECT_PRODUCTS', products: SEMA,
    keywords: ['semaglutide', 'Wegovy', 'Ozempic', 'Rybelsus'],
    require_nearby: { window: 50, terms: ['allerg', 'hypersensitiv', 'anaphyla', 'angioedema', 'adverse reaction', 'reaction to'] },
    advice: {
      summary: 'Reject Wegovy injection and tablets. Mounjaro or Foundayo may be considered.',
      rationale: 'Hypersensitivity to the active substance is the only SmPC 4.3 contraindication.',
      rejectIf: ['Documented hypersensitivity to semaglutide'],
    },
  },
  {
    id: 'WL-ALLERGY-TIRZEPATIDE', name: 'Tirzepatide hypersensitivity', category: 'allergy', group: 'product',
    protocol_ref: 'SmPC 4.3 — hypersensitivity (Mounjaro)', action: 'REJECT_PRODUCTS', products: ['mounjaro'],
    keywords: ['tirzepatide', 'Mounjaro'],
    require_nearby: { window: 50, terms: ['allerg', 'hypersensitiv', 'anaphyla', 'angioedema', 'adverse reaction', 'reaction to'] },
    advice: {
      summary: 'Reject Mounjaro. Wegovy or Foundayo may be considered.',
      rejectIf: ['Documented hypersensitivity to tirzepatide'],
    },
  },
  {
    id: 'WL-ALLERGY-ORFORGLIPRON', name: 'Orforglipron hypersensitivity', category: 'allergy', group: 'product',
    protocol_ref: 'SmPC 4.3 — hypersensitivity (Foundayo)', action: 'REJECT_PRODUCTS', products: FDY,
    keywords: ['orforglipron', 'Foundayo'],
    require_nearby: { window: 50, terms: ['allerg', 'hypersensitiv', 'anaphyla', 'angioedema', 'adverse reaction', 'reaction to'] },
    advice: {
      summary: 'Reject Foundayo. An injection may be considered.',
      rejectIf: ['Documented hypersensitivity to orforglipron'],
    },
  },

  // ── Foundayo only (§7.11) ──────────────────────────────────────────────────
  {
    id: 'WL-FDY-AVOID-INHIB', name: 'Ritonavir / cobicistat regimen (Foundayo: avoid)', category: 'medication', group: 'product',
    protocol_ref: '§7.11 — Strong CYP3A4 + OATP1B inhibitors (avoid)', action: 'REJECT_FOUNDAYO', products: FDY,
    keywords: ['ritonavir', 'Norvir', 'Kaletra', 'lopinavir', 'cobicistat', 'Tybost', 'Genvoya', 'Stribild', 'Symtuza', 'Rezolsta', 'Evotaz', 'telaprevir'],
    advice: {
      summary: 'Reject Foundayo while co-prescribed. Offer Wegovy or Mounjaro injection where otherwise suitable.',
      rationale: 'Ritonavir-type inhibitors raise orforglipron exposure (SmPC 4.5). Injections and Wegovy tablets are not affected.',
      rejectIf: ['Current ritonavir- or cobicistat-boosted regimen'],
    },
  },
  {
    id: 'WL-FDY-PAXLOVID', name: 'Paxlovid course (Foundayo: avoid during course)', category: 'medication', group: 'product',
    protocol_ref: '§7.11 — Nirmatrelvir/ritonavir during the course', action: 'REJECT_FOUNDAYO', products: FDY,
    date_sensitive: true, lookback_months: 1, action_if_outside_window: 'COUNSEL', action_if_undated: 'REJECT_FOUNDAYO',
    keywords: ['Paxlovid', 'nirmatrelvir'],
    labels: { REJECT_FOUNDAYO: 'REJECT FOUNDAYO — during the Paxlovid course', COUNSEL: 'COURSE FINISHED — Foundayo may proceed' },
    advice: {
      summary: 'Reject Foundayo during the 5-day course; may proceed once it has finished.',
      rejectIf: ['Course current or dates unclear'],
      acceptIf: ['Course clearly finished'],
    },
  },
  {
    id: 'WL-FDY-AVOID-INDUCER', name: 'Strong CYP3A4 inducer (Foundayo: avoid)', category: 'medication', group: 'product',
    protocol_ref: '§7.11 — Strong CYP3A4 inducers (avoid)', action: 'REJECT_FOUNDAYO', products: FDY,
    keywords: ['rifampicin', 'rifampin', 'Rifadin', 'Rimactane', 'Rifinah', 'Rifater', 'Voractiv', "St John's wort", 'St Johns wort', 'St John’s wort', "St. John's wort", 'Hypericum', 'primidone', 'Mysoline'],
    advice: {
      summary: 'Reject Foundayo while co-prescribed. St John’s wort: the patient must stop it before Foundayo is started — confirm and document.',
      rationale: 'Carbamazepine reduced orforglipron exposure by 82% (carbamazepine and phenytoin are already NTI exclusions). Primidone is not named in §7.11 but is a strong inducer (metabolised to phenobarbital) — included by analogy.',
      rejectIf: ['Current strong inducer'],
      acceptIf: ['St John’s wort confirmed stopped'],
    },
  },
  {
    id: 'WL-FDY-CAP9', name: 'Strong CYP3A4 inhibitor (Foundayo max 9 mg)', category: 'medication', group: 'product',
    protocol_ref: '§7.11 — Strong CYP3A4 inhibitors (max 9 mg)', action: 'CAP_FOUNDAYO_9MG', products: FDY,
    date_sensitive: true, lookback_months: 1, action_if_outside_window: 'COUNSEL', action_if_undated: 'CAP_FOUNDAYO_9MG',
    keywords: ['clarithromycin', 'Klaricid', 'itraconazole', 'Sporanox', 'posaconazole', 'Noxafil', 'voriconazole', 'Vfend', 'ketoconazole'],
    exclude_phrases: ['ketoconazole shampoo', 'ketoconazole cream', 'ketoconazole 2%', 'ketoconazole 2 %'],
    labels: { COUNSEL: 'COURSE LIKELY FINISHED — confirm, then no cap' },
    advice: {
      summary: 'Do not prescribe Foundayo above 9 mg while co-prescribed. If a course starts while above 9 mg, hold the next order and contact (Macro 46).',
      rationale: 'Clarithromycin increased orforglipron AUC 3.5-fold (SmPC 4.5). Topical ketoconazole (shampoo, cream) has no interaction and is excluded.',
      rejectIf: [],
      acceptIf: ['Foundayo ≤9 mg during the course; record the dose decision in a critical note'],
    },
  },
  {
    id: 'WL-FDY-SIMVASTATIN', name: 'Simvastatin (Foundayo: hold, halve dose)', category: 'medication', group: 'product',
    protocol_ref: '§7.11 — Simvastatin (hold, Macro 46)', action: 'FLAG_PRESCRIBER', products: FDY,
    keywords: ['simvastatin', 'Zocor', 'Inegy'],
    labels: { FLAG_PRESCRIBER: 'HOLD FOUNDAYO — Macro 46; GP to halve simvastatin dose' },
    advice: {
      summary: 'Hold, contact the patient (Macro 46) and notify the GP via Docman that the SmPC advises halving the simvastatin dose. Proceed once confirmed, or offer an injection.',
      rationale: 'Simvastatin acid exposure up to 2.5-fold with orforglipron.',
      acceptIf: ['Simvastatin dose change confirmed', 'Injection offered instead'],
    },
  },
  {
    id: 'WL-FDY-MOD-INDUCER', name: 'Moderate CYP3A4 inducer (Foundayo: escalate)', category: 'medication', group: 'product',
    protocol_ref: '§7.11 — Moderate CYP3A4 inducers (escalate §8.2)', action: 'FLAG_PRESCRIBER', products: FDY,
    keywords: ['bosentan', 'Tracleer', 'Stayveer', 'efavirenz', 'Sustiva', 'Atripla'],
    labels: { FLAG_PRESCRIBER: 'ESCALATE FOUNDAYO — Clinical Lead before supply (§8.2)' },
    advice: {
      summary: 'Escalate to the Clinical Lead before supplying Foundayo. Injections unaffected.',
      rationale: 'May reduce Foundayo effectiveness; SmPC: monitor and adjust dose.',
    },
  },
  {
    id: 'WL-FDY-TOPOTECAN', name: 'Oral topotecan (Foundayo)', category: 'medication', group: 'product',
    protocol_ref: 'Service extension — not in §7.11', action: 'FLAG_PRESCRIBER', products: FDY,
    keywords: ['topotecan', 'Hycamtin'],
    advice: {
      summary: 'Review before Foundayo. Oral topotecan is a P-gp substrate where toxicity monitoring may be needed; the patient is likely under active oncology care (→ reject all under WL-CANCER).',
      rationale: NOT_IN_PROTOCOL,
    },
  },
  {
    id: 'WL-FDY-ROSUVA-40', name: 'Rosuvastatin 40 mg (Foundayo: counsel)', category: 'medication', group: 'product',
    protocol_ref: '§7.11 — Rosuvastatin above 20 mg (may proceed, counsel)', action: 'COUNSEL', products: FDY, match_type: 'regex',
    patterns: ['(rosuvastatin|crestor)[^0-9]{0,25}(?:30|40)\\s*mg'],
    labels: { COUNSEL: 'COUNSEL FOUNDAYO — muscle pain/weakness; include in GP notification' },
    advice: {
      summary: 'May proceed: counsel on muscle pain or weakness, include it in the GP notification and document.',
      rationale: 'Rosuvastatin AUC 1.7-fold with orforglipron; SmPC: caution above 20 mg.',
    },
  },
  {
    id: 'WL-FDY-ANTIHYPERTENSIVE', name: 'Antihypertensive (Foundayo: counsel)', category: 'medication', group: 'product',
    protocol_ref: '§7.11 — Antihypertensives (may proceed, counsel)', action: 'COUNSEL', products: FDY,
    keywords: ['amlodipine', 'felodipine', 'nifedipine', 'lercanidipine', 'ramipril', 'lisinopril', 'perindopril', 'enalapril', 'losartan', 'candesartan', 'valsartan', 'irbesartan', 'olmesartan', 'bisoprolol', 'atenolol', 'doxazosin', 'indapamide', 'bendroflumethiazide', 'antihypertensive'],
    labels: { COUNSEL: 'COUNSEL FOUNDAYO — dizziness / light-headedness (Macro 45)' },
    advice: {
      summary: 'May proceed: counsel on dizziness and light-headedness and safety-net (Macro 45).',
      rationale: 'Hypotension occurred more often with concomitant antihypertensives (Foundayo SmPC 4.4).',
    },
  },
  {
    id: 'WL-FDY-HYPOTENSION', name: 'Hypotension or syncope (Foundayo: escalate)', category: 'condition', group: 'product',
    protocol_ref: '§9.8 Foundayo-specific cautions — escalate §8.2', action: 'FLAG_PRESCRIBER', products: FDY,
    keywords: ['hypotension', 'postural hypotension', 'orthostatic hypotension', 'syncope', 'vasovagal', 'recurrent dizziness'],
    labels: { FLAG_PRESCRIBER: 'ESCALATE FOUNDAYO — symptomatic hypotension / syncope' },
    advice: {
      summary: 'Escalate before supplying Foundayo. Not relevant to the injections.',
    },
  },
  {
    id: 'WL-FDY-CONDUCTION', name: 'Arrhythmia or conduction disorder (Foundayo: escalate)', category: 'condition', group: 'product',
    protocol_ref: '§9.8 Foundayo-specific cautions / §7.11 — heart rate and conduction', action: 'FLAG_PRESCRIBER', products: FDY,
    keywords: ['arrhythmia', 'heart block', 'atrioventricular block', 'AV block', 'bundle branch block', 'LBBB', 'RBBB', 'prolonged PR', 'Wolff-Parkinson-White', 'WPW', 'tachycardia', 'palpitations', 'atrial fibrillation', 'atrial flutter', 'SVT', 'pacemaker'],
    labels: { FLAG_PRESCRIBER: 'ESCALATE FOUNDAYO — arrhythmia / conduction (§8.2)' },
    advice: {
      summary: 'Escalate before supplying Foundayo.',
      rationale: 'Orforglipron raised mean pulse by up to 8.6 bpm and the PR interval; arrhythmia/conduction events were more frequent at higher doses.',
    },
  },

  // ── Counselling across products ────────────────────────────────────────────
  {
    id: 'WL-OCP-COUNSEL', name: 'Oral contraceptive (Mounjaro / Foundayo counselling)', category: 'medication', group: 'counsel',
    protocol_ref: '§7.11 / Mounjaro SmPC 4.5 — oral contraceptive efficacy', action: 'COUNSEL', products: ['mounjaro', 'foundayo'],
    keywords: ['combined oral contraceptive', 'progestogen-only pill', 'progestogen only pill', 'ethinylestradiol', 'desogestrel', 'drospirenone', 'Microgynon', 'Rigevidon', 'Levest', 'Ovranette', 'Cilest', 'Cilique', 'Lizinna', 'Marvelon', 'Gedarel', 'Femodette', 'Millinette', 'Logynon', 'TriRegol', 'Zoely', 'Qlaira', 'Yasmin', 'Eloine', 'Yacella', 'Dretine', 'Lucette', 'Katya', 'Sunya', 'Cerazette', 'Cerelle', 'Feanolla', 'Zelleta', 'Desomono', 'Hana', 'Lovima', 'Aizea', 'Noriday', 'Norgeston', 'Slynd'],
    advice: {
      summary: 'Counsel: switch to a non-oral method, or add a barrier method, for 4 weeks (Mounjaro) / 30 days (Foundayo) after starting and after each dose increase.',
      rationale: 'Delayed gastric emptying can reduce oral contraceptive absorption. Not a rejection; Wegovy is not affected in the same way.',
    },
  },
  {
    id: 'WL-ASPIRATION', name: 'Planned anaesthesia, sedation or endoscopy', category: 'condition', group: 'counsel',
    protocol_ref: 'SmPC 4.4 (all GLP-1s) — pulmonary aspiration; §7.11 class warnings', action: 'COUNSEL', products: ALL,
    keywords: ['general anaesthetic', 'general anaesthesia', 'general anesthesia', 'deep sedation', 'planned surgery', 'awaiting surgery', 'surgical waiting list', 'pre-operative assessment', 'pre-op assessment', 'preoperative assessment', 'endoscopy', 'gastroscopy', 'OGD', 'colonoscopy'],
    advice: {
      summary: 'Counsel: tell the surgical or endoscopy team about the GLP-1 before any anaesthetic or sedation.',
      rationale: 'Pulmonary aspiration has been reported in patients on GLP-1s under general anaesthesia or deep sedation because of retained gastric contents (SmPC 4.4). This SmPC warning is not in EDM-WL-01 §9.8 — added as counselling only.',
    },
  },
  {
    id: 'WL-AKI', name: 'Acute kidney injury / dehydration', category: 'condition', group: 'escalate',
    protocol_ref: 'SmPC 4.4 — dehydration and renal impairment; §7.11 class warnings', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['acute kidney injury', 'AKI', 'acute renal failure', 'severe dehydration'],
    advice: {
      summary: 'Review. Check the current eGFR and hydration; counsel on fluid intake if GI side effects occur.',
      rationale: 'GI losses can cause dehydration and deterioration of renal function (SmPC 4.4). Not in EDM-WL-01 §9.8 as its own entry.',
      rejectIf: ['Current eGFR <30'],
    },
  },
  {
    id: 'WL-ANTIEMETIC', name: 'Antiemetic', category: 'medication', group: 'escalate',
    protocol_ref: '§9.8 knowledge base — Antiemetics (escalate)', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['ondansetron', 'metoclopramide', 'domperidone', 'prochlorperazine', 'Buccastem', 'cyclizine'],
    advice: {
      summary: 'More information needed. If taken for GLP-1 side effects, check whether the dose needs adjusting or the medicine changing.',
    },
  },

  // ── Category E — knowledge base: escalate ──────────────────────────────────
  {
    id: 'WL-CARDIAC', name: 'Cardiac condition (escalate)', category: 'condition', group: 'escalate',
    protocol_ref: '§9.8 knowledge base — Cardiology (escalate)', action: 'FLAG_PRESCRIBER', products: ALL,
    date_sensitive: true, lookback_months: 2, action_if_outside_window: 'FLAG_PRESCRIBER', action_if_undated: 'FLAG_PRESCRIBER',
    keywords: ['ischaemic heart disease', 'IHD', 'coronary artery disease', 'coronary heart disease', 'angina', 'myocardial infarction', 'heart attack', 'STEMI', 'NSTEMI', 'acute coronary syndrome', 'ACS', 'coronary stent', 'PCI', 'CABG', 'coronary artery bypass', 'atrial fibrillation', 'AF', 'AFib', 'atrial flutter', 'supraventricular tachycardia', 'SVT', 'heart block', 'atrioventricular block', 'pacemaker', 'implantable cardioverter defibrillator', 'defibrillator', 'cardiomyopathy', 'congenital heart disease', 'septal defect', 'patent ductus arteriosus', 'tetralogy of Fallot', 'transposition of the great arteries', 'hypoplastic left heart', 'POTS', 'postural orthostatic tachycardia syndrome'],
    stem_keywords: ['myocard', 'cardiomyopath'],
    labels: { FLAG_PRESCRIBER: 'ESCALATE — stable, asymptomatic, no event in 8 weeks?' },
    advice: {
      summary: 'Escalate. IHD: OK if stable, asymptomatic and no cardiac event in the last 8 weeks. AF: OK if controlled on non-NTI medicines with no stage 4 HF or cardiomyopathy. SVT / heart block / pacemaker: OK if controlled and asymptomatic. POTS: reject if symptomatic.',
      rationale: 'The card shows the nearest date — an event inside the 2-month window is a recent cardiac event. A specialist letter is beneficial. For Foundayo, arrhythmia or conduction disease also needs escalation (WL-FDY-CONDUCTION).',
      rejectIf: ['Cardiac event within 8 weeks', 'Symptomatic POTS', 'AF on digoxin or amiodarone (NTI exclusion)'],
      acceptIf: ['Stable, asymptomatic, controlled, not under active specialist change'],
    },
  },
  {
    id: 'WL-STROKE', name: 'Stroke or TIA (type to confirm)', category: 'condition', group: 'escalate',
    protocol_ref: '§9.8 knowledge base — Neurology (ischaemic stroke prescribe; haemorrhagic escalate)', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['stroke', 'CVA', 'cerebrovascular accident', 'TIA', 'transient ischaemic attack', 'haemorrhagic stroke', 'intracerebral haemorrhage', 'subarachnoid haemorrhage'],
    exclude_phrases: ['ischaemic stroke', 'heat stroke', 'heatstroke', 'sun stroke'],
    labels: { FLAG_PRESCRIBER: 'ESCALATE — confirm ischaemic vs haemorrhagic' },
    advice: {
      summary: 'Confirm the type. Ischaemic stroke/TIA → may prescribe. Haemorrhagic → escalate (when, how treated, current condition).',
      rationale: '“Ischaemic stroke” on its own is excluded from this rule because the knowledge base says prescribe.',
    },
  },
  {
    id: 'WL-EPILEPSY', name: 'Epilepsy or seizures', category: 'condition', group: 'escalate',
    protocol_ref: '§9.8 knowledge base — Epilepsy (escalate)', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['epilepsy', 'epileptic', 'seizure', 'seizures', 'convulsion', 'convulsions', 'levetiracetam', 'Keppra', 'sodium valproate', 'Epilim', 'topiramate', 'zonisamide', 'lacosamide', 'brivaracetam'],
    advice: {
      summary: 'Escalate. If under a neurologist, they need to be aware. Carbamazepine, phenytoin and phenobarbital are NTI exclusions (separate rule).',
      rationale: 'Delayed gastric emptying may alter anti-epileptic absorption.',
    },
  },
  {
    id: 'WL-HEPATIC-ESCALATE', name: 'Hepatitis or deranged LFTs', category: 'condition', group: 'escalate',
    protocol_ref: '§9.8 knowledge base — Viral / autoimmune hepatitis, deranged LFTs (escalate)', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['hepatitis', 'hepatitis B', 'hepatitis C', 'viral hepatitis', 'autoimmune hepatitis', 'deranged LFTs', 'deranged LFT', 'abnormal LFTs', 'abnormal liver function', 'raised ALT', 'transaminitis', 'liver fibrosis', 'hepatic fibrosis'],
    stem_keywords: ['hepatit'],
    exclude_phrases: ['hepatitis a vaccination', 'hepatitis b vaccination', 'hepatitis a vaccine', 'hepatitis b vaccine', 'hepatitis b immunisation', 'hepatitis a immunisation', 'hepatitis b booster', 'hepatitis b screening', 'hepatitis c screening', 'hepatitis b antibody', 'hepatitis b surface antibody'],
    advice: {
      summary: 'Escalate. Acute or active hepatitis → reject. Chronic/carrier status may be acceptable without cirrhosis (specialist letter). Deranged LFTs: confirm no viral hepatitis; otherwise usually safe.',
      rejectIf: ['Acute or active viral hepatitis', 'Any cirrhosis (absolute rule)'],
      acceptIf: ['Carrier/chronic without cirrhosis, specialist aware', 'Gilbert’s syndrome'],
    },
  },
  {
    id: 'WL-GI-ESCALATE', name: 'Other GI / biliary (escalate)', category: 'condition', group: 'escalate',
    protocol_ref: '§9.8 knowledge base — GI (escalate)', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['bile acid malabsorption', 'infective colitis', 'ischaemic colitis', 'microscopic colitis', 'gallbladder polyp', 'gall bladder polyp', 'splenectomy', 'colectomy', 'bowel resection', 'cholangitis'],
    exclude_phrases: ['primary biliary cholangitis'],
    advice: {
      summary: 'Escalate. Bile acid malabsorption: reject if symptomatic and under a consultant. Colitis: may be safe if resolved. Gallbladder polyp: OK if benign with no gallstones. Splenectomy: check reason (post-trauma usually OK). Bowel removed: confirm no stoma.',
    },
  },
  {
    id: 'WL-ENDO-ESCALATE', name: 'Thyroid / pituitary (escalate)', category: 'condition', group: 'escalate',
    protocol_ref: '§9.8 Cat A (overactive thyroid awaiting RAI/surgery) / knowledge base', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['hyperthyroidism', 'overactive thyroid', 'thyrotoxicosis', 'Graves', 'Graves disease', 'radioactive iodine', 'radioiodine', 'carbimazole', 'propylthiouracil', 'thyroid nodule', 'thyroid nodules', 'hypopituitarism', 'pituitary adenoma', 'pituitary tumour', 'prolactinoma', 'hyperprolactinaemia', 'cabergoline', 'bromocriptine'],
    labels: { FLAG_PRESCRIBER: 'CHECK — awaiting radioiodine or thyroid surgery → reject' },
    advice: {
      summary: 'Overactive thyroid awaiting radioiodine or surgery → reject. Otherwise Graves’/hyperthyroidism is usually safe if well and no treatment change in 6 months. Thyroid nodules U3+ and pituitary disease → escalate (endocrinologist).',
      rejectIf: ['Awaiting radioactive iodine or thyroid surgery', 'Thyroid nodule U3+ under investigation'],
      acceptIf: ['Stable treated hyperthyroidism, no change in 6 months', 'Benign U2 nodules'],
    },
  },
  {
    id: 'WL-TRIGLYCERIDES', name: 'Raised triglycerides', category: 'condition', group: 'escalate',
    protocol_ref: '§9.8 knowledge base — Raised triglycerides (fasting >4.5 reject)', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['hypertriglyceridaemia', 'hypertriglyceridemia', 'raised triglycerides', 'high triglycerides', 'elevated triglycerides'],
    advice: {
      summary: 'Escalate. Fasting triglycerides above 4.5 mmol/L → do not prescribe (pancreatitis risk). Confirm the test was fasted; if not, ask for a fasted repeat.',
      rejectIf: ['Fasting TG >4.5 mmol/L'],
    },
  },
  {
    id: 'WL-OBS-TG', name: 'Triglyceride result', category: 'observation', group: 'escalate',
    protocol_ref: '§9.8 knowledge base — Raised triglycerides', action: 'FLAG_PRESCRIBER', products: ALL, match_type: 'regex',
    patterns: ['\\b(?:serum\\s+)?(?:fasting\\s+)?(?:triglycerides?|TG)\\b\\s*(?:level)?\\s*[:=]?\\s*(\\d{1,2}(?:\\.\\d+)?)'],
    keywords: [],
    advice: { summary: 'Triglycerides above 4.5 mmol/L are flagged for a fasted check.' },
  },
  {
    id: 'WL-RENAL-OTHER', name: 'Solitary kidney / transplant / cysts', category: 'condition', group: 'escalate',
    protocol_ref: '§9.8 knowledge base — Renal (escalate)', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['solitary kidney', 'single functioning kidney', 'single kidney', 'unilateral kidney', 'nephrectomy', 'kidney transplant', 'renal transplant', 'kidney cyst', 'kidney cysts', 'renal cyst', 'renal cysts'],
    advice: {
      summary: 'Escalate: OK if eGFR >30 in the last 6 months. Kidney cysts: OK if not PKD and eGFR >30.',
    },
  },
  {
    id: 'WL-AUTOIMMUNE', name: 'Autoimmune disease or DMARD', category: 'condition', group: 'escalate',
    protocol_ref: '§9.8 knowledge base — Autoimmune disorder; DMARDs (escalate)', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['lupus', 'SLE', 'systemic lupus erythematosus', 'rheumatoid arthritis', 'psoriatic arthritis', 'ankylosing spondylitis', 'autoimmune', 'vasculitis', 'DMARD', 'hydroxychloroquine', 'sulfasalazine', 'azathioprine', 'leflunomide', 'Metoject', 'methotrexate injection', 'adalimumab', 'etanercept', 'infliximab', 'tocilizumab', 'baricitinib', 'tofacitinib'],
    exclude_phrases: ['autoimmune hepatitis'],
    advice: {
      summary: 'Escalate. Likely safe if stable for 6 months, not on steroids or NTI medicines, and the rheumatology team is aware (recent clinic letter recommended). Oral methotrexate is an NTI exclusion.',
      rationale: 'Azathioprine was previously a reject-all keyword; the knowledge base treats DMARDs as escalate.',
    },
  },
  {
    id: 'WL-HIV', name: 'HIV', category: 'condition', group: 'escalate',
    protocol_ref: '§9.8 knowledge base — HIV (escalate)', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['HIV', 'human immunodeficiency virus', 'AIDS', 'acquired immunodeficiency syndrome', 'Biktarvy', 'Triumeq', 'Dovato', 'Descovy', 'Truvada', 'dolutegravir', 'bictegravir', 'tenofovir', 'emtricitabine'],
    exclude_phrases: ['hearing aids', 'hearing aid', 'walking aids', 'mobility aids', 'visual aids', 'aids to daily living', 'HIV test negative', 'HIV negative', 'HIV PrEP'],
    advice: {
      summary: 'Escalate. OK if stable with no acute complications or advanced disease; the patient should inform their specialist. Ritonavir/cobicistat-boosted regimens reject Foundayo (separate rule).',
    },
  },
  {
    id: 'WL-ANAEMIA', name: 'Anaemia', category: 'condition', group: 'escalate',
    protocol_ref: '§9.8 knowledge base — Anaemia (escalate)', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['anaemia', 'anemia', 'iron deficiency anaemia', 'pernicious anaemia', 'B12 deficiency anaemia'],
    stem_keywords: ['anaemi'],
    exclude_phrases: ['sickle cell anaemia'],
    advice: { summary: 'Escalate. Safe if not malignant, being treated and not symptomatic.' },
  },

  // ── Not in EDM-WL-01 — previously reject-all, now review ───────────────────
  {
    id: 'WL-VTE-ANTICOAG', name: 'VTE / anticoagulant (not in protocol)', category: 'condition', group: 'unlisted',
    protocol_ref: 'Not in EDM-WL-01 v2.3 — confirm against EDM-WM-CI-01', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['venous thromboembolism', 'VTE', 'deep vein thrombosis', 'DVT', 'pulmonary embolism', 'blood clot', 'apixaban', 'Eliquis', 'rivaroxaban', 'Xarelto', 'dabigatran', 'Pradaxa', 'edoxaban', 'Lixiana', 'anticoagulant', 'anticoagulation'],
    advice: {
      summary: 'Review. VTE and DOACs are not named in EDM-WL-01; DOACs are not NTI medicines. Warfarin and other coumarins remain NTI exclusions (WL-MED-NTI).',
      rationale: NOT_IN_PROTOCOL,
    },
  },
  {
    id: 'WL-HAEM-OTHER', name: 'Other haematology (not in protocol)', category: 'condition', group: 'unlisted',
    protocol_ref: 'Not in EDM-WL-01 v2.3 — confirm against EDM-WM-CI-01', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['idiopathic thrombocytopenic purpura', 'ITP', 'immune thrombocytopenia', 'hereditary spherocytosis', 'autoimmune haemolytic anaemia', 'myelofibrosis', 'polycythaemia', 'polycythemia', 'essential thrombocythaemia'],
    advice: { summary: 'Review.', rationale: NOT_IN_PROTOCOL },
  },
  {
    id: 'WL-OTHER-UNLISTED', name: 'Other previous reject keywords (not in protocol)', category: 'condition', group: 'unlisted',
    protocol_ref: 'Not in EDM-WL-01 v2.3 — confirm against EDM-WM-CI-01', action: 'FLAG_PRESCRIBER', products: ALL,
    keywords: ['multiple sclerosis', 'hypercalcaemia', 'hypercalcemia', 'myopathy', 'flecainide', 'Tambocor', 'pramlintide'],
    exclude_phrases: ['cardiomyopathy'],
    advice: { summary: 'Review. Flecainide is not on the protocol NTI list.', rationale: NOT_IN_PROTOCOL },
  },
];

// ── Build ────────────────────────────────────────────────────────────────────
const ids = new Set();
for (const r of RULES) {
  if (ids.has(r.id)) throw new Error(`Duplicate rule id ${r.id}`);
  ids.add(r.id);
}

function outcomeOf(action) {
  if (String(action).startsWith('REJECT')) return 'reject';
  if (action === 'COUNSEL') return 'counsel';
  return 'flag';
}

function scanRule(r) {
  const { advice, labels, group, ...scan } = r;
  const outcome = outcomeOf(r.action);
  const actions = [r.action, r.action_if_outside_window, r.action_if_undated, r.action_if_within_window].filter(Boolean);
  const action_labels = Object.fromEntries(actions.map((a) => [a, labels?.[a] || DEFAULT_LABELS[a] || a]));
  return {
    ...scan,
    structured: true,
    match: r.match_type === 'regex' ? undefined : (r.match || 'whole_word'),
    action_label: action_labels[r.action],
    action_labels,
    rationale: advice.summary,
    fail_if_found: outcome === 'reject',
    outcome,
    weight: 1,
  };
}

const rules = RULES.map(scanRule);

function windowLine(r, al) {
  if (!r.date_sensitive) return [];
  const within = al[r.action_if_within_window || r.action];
  return [`Date-sensitive (${r.lookback_months} months${r.reject_if_repeat ? '; repeat list counts as current' : ''}): within → ${within}; older → ${al[r.action_if_outside_window]}; undated → ${al[r.action_if_undated]}.`];
}

const advice = RULES.map((r) => {
  const scan = rules.find((x) => x.id === r.id);
  const a = r.advice;
  const tab = scan.outcome === 'reject' ? 'absolute' : scan.outcome === 'counsel' ? 'counsel' : 'prescriber-review';
  return {
    id: r.id,
    title: r.name,
    matchRuleNames: [r.name],
    conditionScope: 'weight-loss',
    protocolRef: r.protocol_ref,
    protocolSection: r.protocol_ref.split(' ')[0],
    protocolCondition: a.condition || r.name,
    actionLabel: scan.action_label,
    tab,
    tabLabel: tab === 'absolute' ? 'Absolute / time-limited reject' : tab === 'counsel' ? 'Counsel' : 'Prescriber review',
    action: scan.outcome === 'reject' ? 'REJECT' : scan.outcome === 'counsel' ? 'COUNSEL' : 'REVIEW',
    outcome: scan.outcome,
    products: r.products || null,
    summary: a.summary,
    source: `EDM-WL-01 v2.3 ${r.protocol_ref}`,
    rationale: a.rationale || null,
    rejectIf: [...windowLine(r, scan.action_labels), ...(a.rejectIf || [])],
    acceptIf: a.acceptIf || [],
    askPatient: a.askPatient || [],
    counselText: a.counselText || null,
    searchTags: [...(r.keywords || []), ...(r.stem_keywords || [])].slice(0, 60),
  };
});

const GROUPS = [
  ['absolute', 'Cat A — absolute (reject)'],
  ['time', 'Cat B — time-sensitive'],
  ['hold', 'Cat C — clinical details (hold)'],
  ['assessment', 'Cat D — patient assessment (hold)'],
  ['escalate', 'Cat E — knowledge base (escalate)'],
  ['product', 'Product-specific (Wegovy tablets / Foundayo / allergy)'],
  ['counsel', 'Counselling'],
  ['unlisted', 'Not in EDM-WL-01 — review'],
];
const keywordGroups = GROUPS.map(([id, label]) => ({
  id,
  label,
  keywords: [...new Set(RULES.filter((r) => r.group === id).flatMap((r) => r.keywords || []))],
}));
const ungrouped = RULES.filter((r) => !GROUPS.some(([g]) => g === r.group));
if (ungrouped.length) throw new Error(`Ungrouped rules: ${ungrouped.map((r) => r.id).join(', ')}`);

const meta = {
  conditionId: 'weight-loss',
  label: 'Weight Loss',
  protocol: 'EDM-WL-01 v2.3 DRAFT (Foundayo) — §7.10, §7.11, §9.8, §12',
  products: ['Mounjaro', 'Wegovy injection', 'Wegovy tablets', 'Foundayo'],
  productKeys: ALL,
  notes: [
    'Every rule follows the §9.8 A–E category: A rejects; B rejects inside its window; C/D hold; E escalates; knowledge-base “prescribe” items have no rule.',
    'Medicines (insulin, oral diabetic, NTI, orlistat): repeat list or issued within 3 months → reject; older → confirm stopped; undated → hold.',
    'Surgery (bariatric, cholecystectomy): within 12 months → reject; older → may prescribe; undated → hold (Macro 1).',
    'Items not in EDM-WL-01 (VTE/DOACs, haematology, MS, hypercalcaemia, flecainide) are review flags — confirm against EDM-WM-CI-01.',
    'Strong negation drops a hit; uncertain wording keeps it as review. MTC/MEN2 family history still rejects.',
  ],
  ruleGuide: rules.map((r) => ({ id: r.id, name: r.name, category: r.category, summary: r.protocol_ref, action: r.action, outcome: r.outcome })),
  editing: {
    generator: 'scripts/generate-wl-condition.mjs',
    rules: 'src/conditions/weight-loss/rules.json',
    keywordGroups: 'src/conditions/weight-loss/keyword-groups.json',
    advice: 'compiled/advice/rules/weight-loss.data.js',
    markdown: 'src/conditions/md-rules/weight-loss.md',
    source: 'EDM-WL-01_v2.3_DRAFT_Foundayo.docx',
  },
};

const PRODUCT_COLS = ['mounjaro', 'wegovy_inj', 'wegovy_tab', 'foundayo'];
function cell(r, p) {
  const o = outcomeOf(r.action);
  const applies = !r.products || r.products.includes(p) || r.action === 'REJECT_SERVICE';
  if (!applies && r.action !== 'REJECT_SERVICE') return '—';
  if (r.action === 'REJECT_SERVICE' || (o === 'reject' && applies)) return r.date_sensitive ? `❌ ≤${r.lookback_months}m` : '❌';
  if (r.action === 'CAP_FOUNDAYO_9MG') return '⚠ 9 mg';
  if (o === 'counsel') return 'ℹ';
  return '⚠';
}
const md = [
  '# Weight Loss — SCR screening rules (EDM-WL-01 v2.3)',
  '',
  '**Generated by** `scripts/generate-wl-condition.mjs` — edit there, not in the JSON.',
  '',
  '❌ reject · ⚠ review / hold · ℹ counsel · — not applicable. `≤Nm` = only inside the time window.',
  '',
  '| Rule | Mounjaro | Wegovy inj | Wegovy tab | Foundayo | Protocol |',
  '|---|---|---|---|---|---|',
  ...RULES.map((r) => `| \`${r.id}\` ${r.name} | ${PRODUCT_COLS.map((p) => cell(r, p)).join(' | ')} | ${r.protocol_ref} |`),
  '',
  '## Notes',
  '',
  ...meta.notes.map((n) => `- ${n}`),
  '',
].join('\n');

fs.writeFileSync(path.join(dir, 'rules.json'), `${JSON.stringify(rules, null, 2)}\n`);
fs.writeFileSync(path.join(dir, 'keyword-groups.json'), `${JSON.stringify(keywordGroups, null, 2)}\n`);
fs.writeFileSync(path.join(dir, 'meta.json'), `${JSON.stringify(meta, null, 2)}\n`);
fs.writeFileSync(path.join(root, 'src/conditions/md-rules/weight-loss.md'), md);
fs.writeFileSync(
  path.join(root, 'compiled/advice/rules/weight-loss.data.js'),
  `/**
 * Weight loss (EDM-WL-01 v2.3) advice — clickable protocol text for SCR findings.
 * Generated by scripts/generate-wl-condition.mjs — do not edit by hand.
 *
 * @module advice/rules/weight-loss
 */
window.EDM_ADVICE_RULES = window.EDM_ADVICE_RULES || {};

window.EDM_ADVICE_RULES.weightLoss = ${JSON.stringify(advice, null, 2)};
`,
);
console.log(`Wrote ${rules.length} weight-loss rules + ${advice.length} advice cards`);
