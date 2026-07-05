/**
 * Patches compiled/keywords-tool.js so keyword rules can be swapped per condition.
 * Run: node scripts/patch-keywords-tool.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const bundlePath = path.join(__dirname, '..', 'compiled', 'keywords-tool.js');

let src = fs.readFileSync(bundlePath, 'utf8');

if (src.includes('function edmGetRules()')) {
  if (src.includes('const EDM_DEFAULT_RULES=n=[')) {
    src = src.replace('const EDM_DEFAULT_RULES=n=[', 'const EDM_DEFAULT_RULES=[');
    fs.writeFileSync(bundlePath, src, 'utf8');
    console.log('Fixed malformed EDM_DEFAULT_RULES declaration');
  } else {
    console.log('keywords-tool.js already patched — skipping');
  }
  process.exit(0);
}

const markers = ['const sn=n=[', 'const sn=['];
let start = -1;
let arrayStart = -1;
for (const marker of markers) {
  start = src.indexOf(marker);
  if (start >= 0) {
    arrayStart = start + marker.lastIndexOf('[');
    break;
  }
}
if (start < 0) {
  throw new Error('Could not find embedded rules array (const sn=[ or const sn=n=[)');
}

let depth = 0;
let end = -1;
for (let i = arrayStart; i < src.length; i += 1) {
  if (src[i] === '[') depth += 1;
  if (src[i] === ']') {
    depth -= 1;
    if (depth === 0) {
      end = i;
      break;
    }
  }
}
if (end < 0) throw new Error('Could not find end of rules array');

const rulesArray = src.slice(arrayStart, end + 1);
const prefix = src.slice(0, start);
const suffix = src.slice(end + 1);

let patched = `${prefix}const EDM_DEFAULT_RULES=${rulesArray};function edmGetRules(){return window.EDM_KEYWORD_RULES||EDM_DEFAULT_RULES;}${suffix}`;

patched = patched.replace(/\bsn\./g, 'edmGetRules().');

const renderHandler =
  'J==="renderSCRContent"&&(console.log("Got message in react ecosystem"),h(Se),c(ve),_e({success:!0}))';
const renderReplacement =
  'J==="renderSCRContent"&&(window.__EDM_SCR_CONTENT__=Se,window.__EDM_USER_DATA__=ve,h(Se),c(ve),_e({success:!0})),J==="rescanSCR"&&window.__EDM_SCR_CONTENT__&&(h(window.__EDM_SCR_CONTENT__),c(window.__EDM_USER_DATA__),_e({success:!0}))';

if (!patched.includes(renderHandler)) {
  throw new Error('Could not find renderSCRContent handler to patch');
}
patched = patched.replace(renderHandler, renderReplacement);

fs.writeFileSync(bundlePath, patched, 'utf8');
console.log('Patched', bundlePath);
