// Vindt code die achter een //-commentaar op dezelfde regel staat (en dus stilletjes niet uitgevoerd wordt).
// Zo verdween deze week twee keer code (o.a. de verzendknop). Meldt alleen verdachte regels.
const fs = require('fs');
const html = fs.readFileSync(process.argv[2] || 'index.html', 'utf8');
const blokken = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
let fout = 0, regelBasis = 0;
// begin van het commentaar zoeken buiten strings/regex/template (eenvoudige scanner)
function commentaarStart(l){ let q = null; for(let i = 0; i < l.length; i++){ const c = l[i];
  if(q){ if(c === '\\'){ i++; continue; } if(c === q) q = null; continue; }
  if(c === '"' || c === "'" || c === '`'){ q = c; continue; }
  if(c === '/' && l[i + 1] === '/' && (i === 0 || /[\s;{}(),]/.test(l[i - 1]))) return i;
  if(c === '/' && l[i + 1] !== '/' && l[i + 1] !== '*' && /[=(,:!&|?{};]\s*$/.test(l.slice(0, i))){ // regex-literal overslaan
    let j = i + 1, kl = false; for(; j < l.length; j++){ if(l[j] === '\\'){ j++; continue; } if(l[j] === '[') kl = true; else if(l[j] === ']') kl = false; else if(l[j] === '/' && !kl) break; } i = j; } }
  return -1; }
const CODE = /(^|[;}]\s*)(const|let|var|if|for|return|await)\b[\s(]|\b(const|let|var)\s+[\w$]+\s*=|\bif\s*\([^)]*\)\s*[\w$]+\s*[.(=]|\)\s*;\s*\w+\s*[.(=]|\}\);?\s*$|^\s*\}\s*(else|catch)\b/;
for(const m of blokken){ const regels = m[1].split('\n'); const start = html.slice(0, m.index).split('\n').length;
  regels.forEach((l, k) => { const s = commentaarStart(l); if(s < 0) return; const rest = l.slice(s + 2);
    if(/https?:/.test(rest.slice(0, 8))) return;
    if(CODE.test(rest) && /[;{})]\s*$/.test(rest.trim()) && !/`/.test(rest)) { fout++; console.log(`regel ${start + k}: code na //-commentaar: ${rest.trim().slice(0, 120)}`); } }); }
if(fout){ console.log(`${fout} verdachte regel(s)`); process.exit(1); } else console.log('commentaarcheck: ok');
