import fs from 'fs';

const root = 'C:/Users/Owner/OneDrive/Desktop/SCR extension/edm-scr-prescreen';
const rules = JSON.parse(fs.readFileSync(`${root}/src/conditions/erectile-dysfunction/rules.json`, 'utf8'));
const advice = JSON.parse(fs.readFileSync(`${root}/src/conditions/erectile-dysfunction/protocol-advice.json`, 'utf8'));
const rs = JSON.parse(fs.readFileSync(`${root}/src/conditions/erectile-dysfunction/ruleset.json`, 'utf8'));
const engine = fs.readFileSync(`${root}/src/engine/referenceFolderKeywordEngine.js`, 'utf8');
const counts = rules.reduce((a, r) => {
  a[r.outcome] = (a[r.outcome] || 0) + 1;
  return a;
}, {});

console.log('ruleset', rs.rules.length);
console.log('rules', rules.length, counts);
console.log('advice', advice.length);
console.log('ids match', rules.every((r) => advice.some((a) => a.id === r.id)));
console.log('ED-DIABETES', {
  action: rules.find((r) => r.id === 'ED-DIABETES')?.action,
  outcome: rules.find((r) => r.id === 'ED-DIABETES')?.outcome,
  fail: rules.find((r) => r.id === 'ED-DIABETES')?.fail_if_found,
});
console.log('ED-MED-DAPOXETINE', rules.find((r) => r.id === 'ED-MED-DAPOXETINE')?.action);
console.log('ED-ULCER', rules.find((r) => r.id === 'ED-ULCER')?.action);
console.log('demo', fs.existsSync(`${root}/demo/erectile-dysfunction.html`));
console.log('actionToOutcome has counsel', /counsel/.test(engine.match(/function actionToOutcome[\s\S]*?^}/m)?.[0] || ''));
console.log(engine.match(/function actionToOutcome[\s\S]*?\n\}/)?.[0]);
