/**
 * Writes src/conditions/md-rules/*.md indexes from each condition's meta.json.
 * PE protocol markdown is authored separately.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'src/conditions/md-rules');
fs.mkdirSync(dir, { recursive: true });

const registry = JSON.parse(fs.readFileSync(path.join(root, 'src/conditions/registry.json'), 'utf8'));

for (const c of registry) {
  if (c.id === 'premature-ejaculation' || c.id === 'hair-loss') continue;
  const meta = JSON.parse(fs.readFileSync(path.join(root, c.metaFile), 'utf8'));
  const rows = (meta.ruleGuide || []).map((r) => {
    const summary = String(r.summary || '').replace(/\|/g, '/');
    return `| ${r.id} | ${r.name} | ${r.category || ''} | ${summary} |`;
  });
  const notes = (meta.notes || []).map((n) => `- ${n}`).join('\n');
  const md = `# ${meta.protocol || meta.label || c.label}

**Condition:** ${c.label}  
**JSON rules:** \`${c.rulesFile}\`  
**Keyword groups:** \`${c.keywordGroupsFile || ''}\`

${meta.products ? `**Products:** ${meta.products.join(', ')}` : ''}

${notes}

## Rules

| ID | Name | Category | Summary |
|---|---|---|---|
${rows.join('\n')}

Edit keywords in the JSON files above. This markdown is the human-readable protocol index.
`;
  const out = path.join(dir, `${c.id}.md`);
  fs.writeFileSync(out, md);
  console.log('wrote', path.relative(root, out));
}
