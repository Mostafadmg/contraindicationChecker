/**
 * Quick verification: flexible stems catch SCR alternate wording.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Minimal DOMParser stub for node
if (typeof globalThis.DOMParser === 'undefined') {
  globalThis.DOMParser = class {
    parseFromString(html) {
      const text = String(html).replace(/<[^>]+>/g, ' ');
      return { body: { textContent: text, querySelectorAll: () => [] } };
    }
  };
}

const engineUrl = pathToFileURL(
  path.join(root, 'src/engine/referenceFolderKeywordEngine.js'),
).href;
const { scanReferenceFolderKeywords } = await import(engineUrl);

const ed = JSON.parse(
  fs.readFileSync(path.join(root, 'src/conditions/erectile-dysfunction/rules.json'), 'utf8'),
);

const cases = [
  { text: 'History of heart disease', expectRule: 'ED-CV-ISCHAEMIC' },
  { text: 'Patient has heart problems', expectRule: 'ED-CV-ISCHAEMIC' },
  { text: 'Known cardiomyopathy', expectRule: 'ED-CV-FAILURE-STRUCTURAL' },
  { text: 'Liver problems noted', expectRule: 'ED-LIVER' },
  { text: 'Chronic kidney disease stage 3', expectRule: 'ED-RENAL' },
  { text: 'Takes GTN spray', expectRule: 'ED-MED-NITRATE' },
  { text: 'Complains of heartburn only', expectRule: null }, // should NOT hit cardiac via heart*
];

let failed = 0;
for (const c of cases) {
  const { findings } = scanReferenceFolderKeywords(c.text, ed);
  const hit = findings.find((f) => f.ruleId === c.expectRule);
  const anyCardiac = findings.filter((f) => String(f.ruleId).startsWith('ED-CV'));
  if (c.expectRule == null) {
    if (anyCardiac.length) {
      console.log('FAIL (false positive)', c.text, anyCardiac.map((f) => `${f.ruleId}:${f.keyword}`));
      failed += 1;
    } else {
      console.log('OK  (no cardiac)', c.text);
    }
    continue;
  }
  if (!hit) {
    console.log('FAIL', c.text, '→ expected', c.expectRule, 'got', findings.map((f) => f.ruleId));
    failed += 1;
  } else {
    console.log('OK ', c.text, '→', hit.ruleId, `(${hit.keyword})`);
  }
}

process.exit(failed ? 1 : 0);
