/**
 * Acceptance tests for weight-loss product verdicts (EDM-WM-01 v2.3).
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

const rules = JSON.parse(
  fs.readFileSync(path.join(root, 'src/conditions/weight-loss/rules.json'), 'utf8'),
);

const curly = 'St John\u2019s wort';

/** @type {{ name: string, text: string, expect: object, counsel?: boolean, naionFlag?: boolean, noRule?: string }[]} */
const cases = [
  {
    name: '1 simvastatin',
    text: 'Simvastatin 40mg tablets — one at night',
    expect: { mounjaro: 'pass', wegovy_inj: 'pass', wegovy_tab: 'pass', foundayo: 'reject' },
  },
  {
    name: '2 paxlovid',
    text: 'Paxlovid 150mg/100mg tablets',
    expect: { mounjaro: 'pass', wegovy_inj: 'pass', wegovy_tab: 'pass', foundayo: 'reject' },
  },
  {
    name: '3 levothyroxine',
    text: 'Levothyroxine 100micrograms tablets',
    expect: { mounjaro: 'pass', wegovy_inj: 'pass', wegovy_tab: 'reject', foundayo: 'pass' },
  },
  {
    name: '4 clarithromycin',
    text: 'Clarithromycin 500mg tablets twice daily 7 days',
    expect: { mounjaro: 'pass', wegovy_inj: 'pass', wegovy_tab: 'pass', foundayo: 'cap_9mg' },
  },
  {
    name: '5 rosuvastatin 40',
    text: 'Rosuvastatin 40mg tablets',
    expect: { mounjaro: 'pass', wegovy_inj: 'pass', wegovy_tab: 'pass', foundayo: 'reject' },
  },
  {
    name: '6 rosuvastatin 10',
    text: 'Rosuvastatin 10mg tablets',
    expect: { mounjaro: 'pass', wegovy_inj: 'pass', wegovy_tab: 'pass', foundayo: 'review' },
  },
  {
    name: '7 ketoconazole shampoo',
    text: 'Ketoconazole 2% shampoo',
    expect: { mounjaro: 'pass', wegovy_inj: 'pass', wegovy_tab: 'pass', foundayo: 'review' },
  },
  {
    name: '8 microgynon',
    text: 'Microgynon 30 tablets',
    expect: { mounjaro: 'pass', wegovy_inj: 'pass', wegovy_tab: 'pass', foundayo: 'pass' },
    counsel: true,
  },
  {
    name: '9 warfarin',
    text: 'Warfarin 3mg tablets',
    expect: { mounjaro: 'reject', wegovy_inj: 'reject', wegovy_tab: 'reject', foundayo: 'reject' },
  },
  {
    name: '10 st johns wort',
    text: `St John's wort and ${curly}`,
    expect: { mounjaro: 'pass', wegovy_inj: 'pass', wegovy_tab: 'pass', foundayo: 'reject' },
  },
  {
    name: '11 negated NAION',
    text: 'No history of NAION',
    expect: { mounjaro: 'review', wegovy_inj: 'review', wegovy_tab: 'review', foundayo: 'review' },
    naionFlag: true,
  },
  {
    name: '12 women screening',
    text: 'Women 25-40 screening',
    noRule: 'WL-MEN2-EXTRA',
  },
  {
    name: '13 clean record',
    text: 'Clean record with no matches',
    expect: { mounjaro: 'pass', wegovy_inj: 'pass', wegovy_tab: 'pass', foundayo: 'pass' },
  },
];

let failed = 0;

function fail(name, message) {
  console.log('FAIL', name, message);
  failed += 1;
}

for (const testCase of cases) {
  const result = scanReferenceFolderKeywords(testCase.text, rules, { conditionId: 'weight-loss' });
  const verdicts = result.productVerdicts;

  if (testCase.noRule) {
    const hit = result.findings.some((finding) => finding.ruleId === testCase.noRule);
    if (hit) fail(testCase.name, `${testCase.noRule} fired`);
    else console.log('OK ', testCase.name);
    continue;
  }

  const mismatch = Object.entries(testCase.expect).filter(([key, value]) => verdicts?.[key] !== value);
  if (mismatch.length) {
    fail(testCase.name, `verdicts ${JSON.stringify(verdicts)} expected ${JSON.stringify(testCase.expect)} hits ${result.findings.map((f) => `${f.ruleId}:${f.outcome}:${f.keyword}`).join(', ')}`);
    continue;
  }

  if (testCase.counsel) {
    const counsel = result.findings.find((finding) => finding.ruleId === 'WL-OCP-COUNSEL');
    if (!counsel || counsel.outcome !== 'counsel') {
      fail(testCase.name, 'expected WL-OCP-COUNSEL counsel finding');
      continue;
    }
  }

  if (testCase.naionFlag) {
    const naion = result.findings.filter((finding) => finding.ruleId === 'WL-NAION-EXTRA');
    if (!naion.length || naion.some((finding) => finding.outcome === 'reject')) {
      fail(testCase.name, `NAION not downgraded: ${JSON.stringify(naion.map((f) => f.outcome))}`);
      continue;
    }
    if (Object.values(verdicts).some((verdict) => verdict === 'reject')) {
      fail(testCase.name, 'negated NAION still rejected a product');
      continue;
    }
  }

  if (testCase.name.startsWith('5 ')) {
    const dose = result.findings.find((finding) => finding.ruleId === 'WL-FDY-ROSUVA-40' && finding.outcome === 'reject');
    if (!dose) {
      fail(testCase.name, 'expected WL-FDY-ROSUVA-40 reject');
      continue;
    }
  }

  if (testCase.name.startsWith('6 ')) {
    if (result.findings.some((finding) => finding.ruleId === 'WL-FDY-ROSUVA-40')) {
      fail(testCase.name, '40 mg regex fired on 10 mg');
      continue;
    }
  }

  const anyReject = Object.values(verdicts).some((verdict) => verdict === 'reject');
  const allReject = Object.values(verdicts).every((verdict) => verdict === 'reject');
  if (allReject && result.overallPass) {
    fail(testCase.name, 'overallPass should be false when every product rejects');
    continue;
  }
  if (!allReject && anyReject && !result.overallPass) {
    fail(testCase.name, 'overallPass should stay true when another product still passes');
    continue;
  }
  if (!anyReject && !result.overallPass) {
    fail(testCase.name, 'overallPass should be true when nothing rejects');
    continue;
  }

  console.log('OK ', testCase.name, JSON.stringify(verdicts));
}

const legacyIds = new Set(['R001', 'R002', 'R003', 'R004', 'R005', 'R006']);
const legacy = rules.filter((rule) => legacyIds.has(rule.id));
if (legacy.some((rule) => rule.action)) {
  fail('legacy', 'R001–R006 must not gain an action field');
}

const otherDirs = ['hair-loss', 'premature-ejaculation', 'erectile-dysfunction', 'migraine', 'period-delay'];
for (const id of otherDirs) {
  const otherRules = JSON.parse(
    fs.readFileSync(path.join(root, 'src/conditions', id, 'rules.json'), 'utf8'),
  );
  const other = scanReferenceFolderKeywords('alopecia areata glaucoma stroke norethisterone', otherRules);
  if (other.productVerdicts) fail(id, 'productVerdicts leaked onto another condition');
  else console.log('OK ', id, 'unchanged scan shape', other.findings.length, 'hits');
}

process.exit(failed ? 1 : 0);
