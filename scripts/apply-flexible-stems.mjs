/**
 * Apply weight-loss-style flexible stems + alternate SCR phrasings.
 * Selective: only stems that catch clinical variants — not blanket substring on everything.
 *
 * Short acronyms (AF, TIA, ACS, ≤4 chars) stay whole-word via the engine.
 * Known false positives (e.g. heartburn for heart*) are filtered in the engine.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Clinical stem packs — applied by rule-id prefix / exact id / keyword theme. */
const PACKS = {
  cardiac: {
    stems: ['heart', 'cardiac', 'coronary', 'myocard', 'cardiomyopath', 'ischaem', 'ischem'],
    keywords: [
      'heart disease',
      'heart condition',
      'heart problem',
      'heart disorder',
      'heart surgery',
      'enlarged heart',
      'weak heart',
      'heart patient',
      'cardiovascular disease',
      'CVD',
    ],
  },
  cerebro: {
    stems: ['cerebrovasc', 'cerebr', 'stroke'],
    keywords: ['mini stroke', 'brain attack', 'cerebral event'],
  },
  arrhythmia: {
    stems: ['arrhythmi', 'fibrillat', 'tachycard', 'bradycard'],
    keywords: ['irregular pulse', 'irregular heart', 'palpitation'],
  },
  bp: {
    stems: ['hypertens', 'hypotens', 'orthostatic'],
    keywords: ['raised BP', 'high BP', 'low BP', 'blood pressure problem'],
  },
  liver: {
    stems: ['liver', 'hepatic', 'cirrhos', 'hepatit', 'jaundic'],
    keywords: ['liver problem', 'liver disease', 'liver condition', 'abnormal LFT', 'deranged LFT'],
  },
  renal: {
    stems: ['kidney', 'renal', 'nephropath', 'dialysis'],
    keywords: ['kidney problem', 'kidney disease', 'kidney condition', 'renal problem'],
  },
  thrombo: {
    stems: ['thrombos', 'embolis', 'thrombophil'],
    keywords: ['blood clot', 'clot on lung', 'deep vein', 'DVT', 'pulmonary embolism'],
  },
  epilepsy: {
    stems: ['epilep', 'seizure', 'convuls'],
    keywords: ['grand mal', 'petit mal', 'tonic clonic'],
  },
  psych: {
    stems: ['depress', 'suicid', 'psychos', 'schizophren', 'bipolar', 'manic', 'mania'],
    keywords: ['low mood', 'mental health', 'psychiatric'],
  },
  glaucoma: {
    stems: ['glaucoma', 'intraocular'],
    keywords: ['raised eye pressure', 'raised IOP', 'eye pressure'],
  },
  prostate: {
    stems: ['prostat', 'BPH'],
    keywords: ['enlarged prostate', 'prostate problem'],
  },
  bleeding: {
    stems: ['haemophil', 'hemophil', 'coagulopath', 'thrombocytopen'],
    keywords: ['bleeding problem', 'clotting problem', 'bleeding disorder'],
  },
  ulcer: {
    stems: ['ulcer', 'haematemes', 'hematemes', 'melaena', 'melena'],
    keywords: ['stomach ulcer', 'gastric problem'],
  },
  diabetes: {
    stems: ['diabet', 'hyperglycaem', 'hyperglycem', 'HbA1c'],
    keywords: ['sugar diabetes', 'high sugar'],
  },
  alcohol: {
    stems: ['alcohol'],
    keywords: ['heavy drinker', 'alcohol problem', 'drinks heavily'],
  },
  nitrate: {
    stems: ['nitrate', 'nitroglycer', 'glyceryl trinitrate'],
    keywords: ['GTN', 'angina spray'],
  },
  ed_med: {
    stems: ['sildenafil', 'tadalafil', 'vardenafil', 'avanafil', 'alprostadil'],
    keywords: ['Viagra', 'Cialis', 'Levitra', 'Spedra'],
  },
  dapoxetine: {
    stems: ['dapoxetin'],
    keywords: ['Priligy'],
  },
  migraine_triptan: {
    stems: ['triptan', 'sumatriptan', 'rizatriptan', 'zolmitriptan'],
    keywords: ['migraine injection', 'migraine tablet'],
  },
  cancer: {
    stems: ['carcinom', 'malignan', 'metastat', 'neoplasm'],
    keywords: ['cancer', 'tumour', 'tumor'],
  },
  gallbladder: {
    stems: ['cholecyst', 'gallbladder', 'gallstone', 'biliar'],
    keywords: ['gall bladder', 'bile duct'],
  },
  eating: {
    stems: ['anorexi', 'bulimi'],
    keywords: ['eating disorder', 'binge eating'],
  },
  pregnancy: {
    stems: ['pregnan', 'gestation', 'trimester'],
    keywords: ['expecting', 'antenatal'],
  },
};

/** Rule-id → packs to merge */
const RULE_PACKS = {
  // Erectile dysfunction
  'ED-CV-ISCHAEMIC': ['cardiac'],
  'ED-CV-FAILURE-STRUCTURAL': ['cardiac'],
  'ED-CV-CEREBRO': ['cerebro'],
  'ED-CV-ARRHYTHMIA-QT': ['arrhythmia', 'cardiac'],
  'ED-CV-BP': ['bp'],
  'ED-CV-PAH': ['cardiac'],
  'ED-LIVER': ['liver'],
  'ED-RENAL': ['renal'],
  'ED-EYE-GLAUCOMA': ['glaucoma'],
  'ED-EYE-NAION': ['glaucoma'],
  'ED-BLEEDING': ['bleeding'],
  'ED-ULCER': ['ulcer'],
  'ED-DIABETES': ['diabetes'],
  'ED-MH-UNSTABLE': ['psych'],
  'ED-ALCOHOL': ['alcohol'],
  'ED-MED-NITRATE': ['nitrate'],
  'ED-MED-PDE5-OTHER': ['ed_med'],
  'ED-MED-DAPOXETINE': ['dapoxetine'],
  'ED-CONTEXT-UROLOGY': ['prostate'],

  // Premature ejaculation
  'PE-CV-CARDIAC': ['cardiac'],
  'PE-CV-HYPOTENSION': ['bp'],
  'PE-CV-HYPERTENSION-TREATED': ['bp'],
  'PE-PSY-CONDITION': ['psych'],
  'PE-PSY-SELFHARM': ['psych'],
  'PE-PSY-HISTORICAL': ['psych'],
  'PE-NEURO-EPILEPSY': ['epilepsy'],
  'PE-LIVER': ['liver'],
  'PE-RENAL': ['renal'],
  'PE-EYE-GLAUCOMA': ['glaucoma'],
  'PE-HAEM-BLEEDING': ['bleeding'],
  'PE-URO-PROSTATE': ['prostate'],
  'PE-URO-ED': ['ed_med'],
  'PE-MED-PDE5': ['ed_med'],
  'PE-MED-NITRATE': ['nitrate'],
  'PE-COUNSEL-ALCOHOL': ['alcohol'],
  'PE-MED-ANTIDEPRESSANT': ['psych'],

  // Hair loss
  'HL-CV': ['cardiac'],
  'HL-HTN': ['bp'],
  'HL-HYPOTENSION': ['bp'],
  'HL-LIVER': ['liver'],
  'HL-MH': ['psych'],
  'HL-PROSTATE': ['prostate'],
  'HL-BREAST-CA': ['cancer'],

  // Migraine
  'MIG-CV': ['cardiac'],
  'MIG-STROKE': ['cerebro'],
  'MIG-HTN': ['bp'],
  'MIG-CARDIAC': ['cardiac', 'arrhythmia'],
  'MIG-CV-PROC': ['cardiac'],
  'MIG-LIVER': ['liver'],
  'MIG-RENAL': ['renal'],
  'MIG-EPILEPSY': ['epilepsy'],
  'MIG-MED-TRIPTAN-ALT': ['migraine_triptan'],
  'MIG-CONTEXT-TRIPTAN': ['migraine_triptan'],
  'MIG-MED-SEROTONERGIC': ['psych'],

  // Period delay
  'PD-VTE': ['thrombo'],
  'PD-CV': ['cardiac', 'cerebro'],
  'PD-CANCER': ['cancer'],
  'PD-LIVER': ['liver'],
  'PD-MIGRAINE': ['migraine_triptan'],
  'PD-MED-EPILEPSY': ['epilepsy'],
  'PD-PREG': ['pregnancy'],

  // Weight loss
  'R001': ['gallbladder', 'liver'],
  'R002': ['eating'],
  'R005': ['psych', 'cardiac', 'thrombo', 'cancer', 'renal', 'pregnancy'],
};

/** Keep strict whole_word only where short-acronym collision risk is high in free text. */
const KEEP_WHOLE_WORD = new Set([
  'ED-CV-CEREBRO', // TIA
  'ED-CV-ARRHYTHMIA-QT', // AF
  'ED-MED-PDE5-OTHER', // MUSE
  'ED-CV-ISCHAEMIC', // ACS / IHD / CAD — still allow stems via stem_keywords
  'PE-CV-CARDIAC',
]);

function uniq(arr) {
  const seen = new Set();
  const out = [];
  for (const item of arr || []) {
    const key = String(item).toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function applyToRule(rule) {
  const packs = RULE_PACKS[rule.id];
  if (!packs?.length) {
    // Still relax blanket whole_word so long clinical phrases can substring-match variants
    if (rule.match === 'whole_word' && !KEEP_WHOLE_WORD.has(rule.id)) {
      delete rule.match;
    }
    return { changed: Boolean(packs), rule };
  }

  const stems = [];
  const keywords = [...(rule.keywords || [])];
  for (const packId of packs) {
    const pack = PACKS[packId];
    if (!pack) continue;
    stems.push(...(pack.stems || []));
    keywords.push(...(pack.keywords || []));
  }

  rule.keywords = uniq(keywords);
  rule.stem_keywords = uniq([...(rule.stem_keywords || []), ...stems]);

  if (KEEP_WHOLE_WORD.has(rule.id)) {
    rule.match = rule.stem_keywords?.length
      ? 'whole_word_except_stems'
      : 'whole_word';
  } else if (rule.match === 'whole_word') {
    // Prefer default: short acronyms whole-word, longer terms substring (weight-loss style)
    delete rule.match;
  }

  return { changed: true, rule };
}

function processFile(relPath) {
  const full = path.join(root, relPath);
  if (!fs.existsSync(full)) {
    console.warn('skip missing', relPath);
    return;
  }
  const rules = JSON.parse(fs.readFileSync(full, 'utf8'));
  if (!Array.isArray(rules)) {
    console.warn('skip non-array', relPath);
    return;
  }

  let changed = 0;
  for (const rule of rules) {
    const before = JSON.stringify(rule);
    applyToRule(rule);
    if (JSON.stringify(rule) !== before) changed += 1;
  }

  fs.writeFileSync(full, `${JSON.stringify(rules, null, 2)}\n`);
  console.log(`${relPath}: updated ${changed}/${rules.length} rules`);
}

// Hair loss and weight loss are generated (scripts/generate-hl-condition.mjs,
// scripts/generate-wl-condition.mjs) with protocol-checked stems — do not add stems here.
const FILES = [
  'src/conditions/erectile-dysfunction/rules.json',
  'src/conditions/premature-ejaculation/rules.json',
  'src/conditions/migraine/rules.json',
  'src/conditions/period-delay/rules.json',
];

for (const f of FILES) processFile(f);

// Refresh demo rule bundles
function writeDemo(relRules, outName, globalName) {
  const rules = JSON.parse(fs.readFileSync(path.join(root, relRules), 'utf8'));
  const out = path.join(root, 'demo/data', outName);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, `window.${globalName} = ${JSON.stringify(rules, null, 2)};\n`);
  console.log('wrote', out);
}

writeDemo('src/conditions/erectile-dysfunction/rules.json', 'ed-rules.data.js', 'EDM_ED_RULES');
writeDemo('src/conditions/premature-ejaculation/rules.json', 'pe-rules.data.js', 'EDM_PE_RULES');

console.log('done');
