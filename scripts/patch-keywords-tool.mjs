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
  }
  applyWordBoundaryPatch(bundlePath);
  process.exit(0);
}

function applyWordBoundaryPatch(filePath) {
  let code = fs.readFileSync(filePath, 'utf8');
  const marker = 'const useBd=L.length<=4&&!/\\s/.test(L)';
  if (code.includes(marker)) {
    console.log('Word-boundary patch already applied — skipping');
    return;
  }
  const oldLoop =
    '}else{let re=0;for(;re<he.length;){const W=he.indexOf(B,re);if(W===-1)break;V++;const Ye=Math.max(0,W-50),se=Math.min(Se.length,W+L.length+50);let Ze=Se.substring(Ye,se).trim();Ye>0&&(Ze="..."+Ze),se<Se.length&&(Ze=Ze+"...");const jt=Se.substring(W,W+L.length);ve.push({item:A.name,present:!0,rationale:`Found "${L}" in clinical record (occurrence ${V})`,snippet:Ze,matchIndex:W,actualMatch:jt}),re=W+1}}}';
  const newLoop =
    '}else{const useBd=L.length<=4&&!/\\s/.test(L);if(useBd){const esc=B.replace(/[.*+?^${}()|[\\]\\\\]/g,"\\\\$&"),bd=new RegExp("(?:^|[^a-z0-9])("+esc+")(?=[^a-z0-9]|$)","gi");let bdM;for(;(bdM=bd.exec(he))!==null;){V++;const W=he.indexOf(bdM[1],bdM.index);const Ye=Math.max(0,W-50),se=Math.min(Se.length,W+L.length+50);let Ze=Se.substring(Ye,se).trim();Ye>0&&(Ze="..."+Ze),se<Se.length&&(Ze=Ze+"...");const jt=Se.substring(W,W+L.length);ve.push({item:A.name,present:!0,rationale:`Found "${L}" in clinical record (occurrence ${V})`,snippet:Ze,matchIndex:W,actualMatch:jt})}}else{let re=0;for(;re<he.length;){const W=he.indexOf(B,re);if(W===-1)break;V++;const Ye=Math.max(0,W-50),se=Math.min(Se.length,W+L.length+50);let Ze=Se.substring(Ye,se).trim();Ye>0&&(Ze="..."+Ze),se<Se.length&&(Ze=Ze+"...");const jt=Se.substring(W,W+L.length);ve.push({item:A.name,present:!0,rationale:`Found "${L}" in clinical record (occurrence ${V})`,snippet:Ze,matchIndex:W,actualMatch:jt}),re=W+1}}}}';
  if (!code.includes(oldLoop)) {
    console.log('Word-boundary patch: scan loop not found (may already be patched)');
    return;
  }
  code = code.replace(oldLoop, newLoop);
  fs.writeFileSync(filePath, code, 'utf8');
  console.log('Applied word-boundary patch for short abbreviations (PE, VTE, TIA, etc.)');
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
applyWordBoundaryPatch(bundlePath);
