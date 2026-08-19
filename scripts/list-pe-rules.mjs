import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rules = JSON.parse(
  fs.readFileSync(path.join(root, 'src/conditions/premature-ejaculation/rules.json'), 'utf8'),
);

for (const r of rules) {
  console.log([r.id, r.outcome, r.protocol_ref, r.name].join('\t'));
}
