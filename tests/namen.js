// Zoekt namen in de code die nergens bestaan (bijvoorbeeld een lijst die is weggehaald terwijl iets er nog naar verwijst).
// Zulke fouten zie je pas als iemand precies die knop gebruikt. Gebruik: node tests/namen.js   (heeft eslint nodig)
const fs = require('fs'), path = require('path'); const { ESLint } = require('eslint');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
// regelnummers gelijk houden aan index.html: alles buiten de scripts wordt een lege regel
let code = '', op = 0; for(const m of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)){ const s = m.index + m[0].indexOf('>') + 1; code += html.slice(op, s).replace(/[^\n]/g, '') + m[1] + ';'; op = s + m[1].length; }
const globals = {XLSX: 'readonly', html2canvas: 'readonly', PD_TEST: 'readonly', pmPopVers: 'writable', kolPasNu: 'writable'};   // worden later geladen of op window gezet
(async () => { const e = new ESLint({useEslintrc: false, overrideConfig: {env: {browser: true, es2022: true}, parserOptions: {ecmaVersion: 2022}, globals, rules: {'no-undef': 2}}});
  const l = (await e.lintText(code))[0].messages; l.forEach(m => console.log(`✗ regel ${m.line}: ${m.message}`)); if(l.length) process.exit(1); console.log('namencheck: ok'); })().catch(e => { console.error(e); process.exit(1); });
