// Rooktest SubmIT-demo: laadt de app, opent de belangrijkste schermen en een melding, en doet een AI-voorstel met een nep-AI.
// Faalt bij scriptfouten of als een kernonderdeel ontbreekt. Draait in ~1 minuut. Gebruik: node tests/smoke.js
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  if(!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()){ r.writeHead(404); return r.end(); }
  r.writeHead(200, {'Content-Type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.png') ? 'image/png' : 'application/octet-stream'}); fs.createReadStream(f).pipe(r); });
const fouten = [], stap = (n, ok, extra = '') => { console.log((ok ? '✓ ' : '✗ ') + n + (extra ? ' — ' + extra : '')); if(!ok) fouten.push(n); };
(async () => {
  await new Promise(r => srv.listen(8799, r));
  const b = await chromium.launch();
  for(const vp of [{width: 1600, height: 900}, {width: 1366, height: 768}]){
    const p = await (await b.newContext({viewport: vp})).newPage(); const err = []; p.on('pageerror', e => err.push(e.message));
    await p.addInitScript(() => { localStorage.setItem('mict-tour-gezien', 'true'); localStorage.setItem('mict-intro-v940', 'true'); localStorage.setItem('mict-awai-tip-weg', 'true'); });
    await p.goto('http://localhost:8799/index.html?demo'); await p.waitForTimeout(4000);
    const tag = `[${vp.width}×${vp.height}] `;
    stap(tag + 'app laadt (meldingen zichtbaar)', await p.evaluate(() => typeof items !== 'undefined' && items.length > 5));
    await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    // hoofdschermen
    const schermen = await p.evaluate(() => [...new Set([...document.querySelectorAll('[data-weergave]')].map(e => e.dataset.weergave))]);
    for(const s of schermen){ await p.evaluate(s => { const e = [...document.querySelectorAll('[data-weergave]')].find(e => e.dataset.weergave === s && e.getBoundingClientRect().width); e && e.dispatchEvent(new MouseEvent('click', {bubbles: true})); }, s); await p.waitForTimeout(350); }
    stap(tag + `alle ${schermen.length} schermen openen zonder scriptfout`, !err.length, err.slice(0, 3).join(' | '));
    // overzicht past op één scherm
    await p.evaluate(() => { const e = [...document.querySelectorAll('[data-weergave]')].find(e => /Overzicht/.test(e.textContent)); e && e.dispatchEvent(new MouseEvent('click', {bubbles: true})); }); await p.waitForTimeout(800);
    const hoog = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    stap(tag + 'Overzicht past op één scherm', hoog <= 2, hoog > 2 ? hoog + 'px te hoog' : '');
    // melding openen + AI-voorstel (nep-AI)
    await p.evaluate(() => { AI_DEMO.bijwerken = () => ({zin: 'ok', situatie: 'reactie', acties: [{soort: 'reactie', tekst: 'Kun je testen of het werkt?', waarom: 'test'}, {soort: 'status', waarde: 'In afwachting melder', waarom: 'test', zekerheid: 'middel'}]}); openDetail('12602'); });
    await p.waitForTimeout(2000);
    stap(tag + 'melding opent met AI-balk', await p.evaluate(() => !!document.querySelector('#detail[open]') && !!document.querySelector('#bv-in')));
    if(await p.$('#bv-in')){ await p.fill('#bv-in', 'driver erop, melder moet testen'); await p.keyboard.press('Enter'); await p.waitForTimeout(3500);
      const r = await p.evaluate(() => ({tekst: (document.querySelector('#tekst') || {}).value || '', sug: !!document.querySelector('[data-aisug]'), verzend: !![...document.querySelectorAll('#detail button')].find(b => /Opslaan/.test(b.textContent) && !b.disabled)}));
      stap(tag + 'AI-voorstel vult de reactie', /testen/.test(r.tekst)); stap(tag + 'twijfel verschijnt als "Misschien"', r.sug); stap(tag + 'Opslaan-knop bruikbaar', r.verzend); }
    // nieuwe melding
    await p.evaluate(() => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); const e = [...document.querySelectorAll('nav button, aside button, .rail button')].find(b => /Nieuwe melding/.test(b.title || b.getAttribute('aria-label') || b.textContent)); e && e.click(); });
    await p.waitForTimeout(1200);
    stap(tag + 'Nieuwe melding opent', await p.evaluate(() => !!document.querySelector('#nieuw[open]')));
    stap(tag + 'geen scriptfouten in de hele ronde', !err.length, err.slice(0, 3).join(' | '));
    stap(tag + 'pagina nergens breder dan scherm', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2));
    await p.context().close();
  }
  await b.close(); srv.close();
  if(fouten.length){ console.log(`\n${fouten.length} controle(s) mislukt`); process.exit(1); } console.log('\nrooktest: alles ok');
})().catch(e => { console.error(e); process.exit(1); });
