// Gedragstests SubmIT-demo: wat gaat er ECHT naar AFAS? Bewaakt de belangrijkste afspraken:
// een interne notitie blijft altijd intern, tekst gaat niet dubbel of verloren, en niets gaat ongelezen naar de melder.
// Gebruik: node tests/gedrag.js   (alles lokaal in de demostand; verzoeken naar buiten worden geblokkeerd)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const root = path.join(__dirname, '..'), POORT = 8798;
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html'));
  if(!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()){ r.writeHead(404); return r.end(); }
  r.writeHead(200, {'Content-Type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.png') ? 'image/png' : 'application/octet-stream'}); fs.createReadStream(f).pipe(r); });
const fouten = []; const ok = (n, goed, extra) => { console.log((goed ? '✓ ' : '✗ ') + n + (goed || extra === undefined ? '' : ' — ' + JSON.stringify(extra))); if(!goed) fouten.push(n); };
(async () => {
  await new Promise(r => srv.listen(POORT, r)); const b = await chromium.launch();
  const ctx = await b.newContext({viewport: {width: 1600, height: 900}});
  await ctx.route('**/*', r => { const u = r.request().url(); return u.startsWith('http://localhost:' + POORT) || /^(blob|data):/.test(u) ? r.continue() : r.abort(); });
  await ctx.addInitScript(() => { localStorage.setItem('mict-tour-gezien', 'true'); localStorage.setItem('mict-intro-v940', 'true'); localStorage.setItem('mict-awai-tip-weg', 'true'); });
  let p, err = [], dialogen = [];
  const vers = async () => { if(p) await p.close({runBeforeUnload: false}); p = await ctx.newPage(); err = []; dialogen = []; p.on('pageerror', e => { err.push(e.message); alleFouten.push(e.message); }); p.on('dialog', d => { dialogen.push(d.type()); d.accept().catch(() => {}); });
    await p.goto(`http://localhost:${POORT}/index.html?demo`); await p.waitForTimeout(3500); await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); };
  const alleFouten = [], w = ms => p.waitForTimeout(ms);
  const open = async nr => { await p.evaluate(nr => openDetail(nr), nr); await w(2500); };
  const typ = async t => { await p.click('#detail .linkveld[data-voor="tekst"]'); await p.keyboard.type(t); };
  const posts = () => p.evaluate(() => (window._wfPosts || []).map(b => JSON.parse(b).KnWorkflow.Element.Fields).map(f => ({ac: f.AcNm || '', tx: f.Tx || '', zicht: f.ViRe || ''})));
  const stand = () => p.evaluate(() => ({nr: huidig && huidig.x.nr, tekst: (document.querySelector('#tekst') || {}).value, notitie: (document.querySelector('#notitie') || {}).checked, open: document.querySelector('#detail').open, fout: (document.querySelector('#d-fout') || {}).textContent, vraag: (document.querySelector('#vraag[open]') || {}).innerText || ''}));
  const kies = (sel, re) => p.evaluate(([sel, re]) => { const q = document.querySelector(sel), o = [...q.options].find(o => new RegExp(re, 'i').test(o.textContent) && o.value && o.value !== q.value); q.value = o.value; q.dispatchEvent(new Event('change', {bubbles: true})); document.querySelector('#detail').dataset.gewijzigd = '1'; }, [sel, re]);
  const ai = acties => p.evaluate(a => { AI_DEMO.bijwerken = () => ({zin: 'ok', situatie: 'x', acties: a}); }, acties);
  const vraagAI = async t => { await p.fill('#bv-in', t); await p.keyboard.press('Enter'); await w(3500); };
  const lek = (l, tekst) => l.filter(f => f.tx.includes(tekst) && f.zicht !== 'I');
  const stuk = (test, soort) => p.evaluate(([test, soort]) => { const o = demoAfas, re = new RegExp(test); let n = 0; window._herstel = () => { demoAfas = o; };
    demoAfas = function(pad, opt){ const raak = opt && opt.method && re.test(opt.method + ' ' + pad + ' ' + (opt.body || ''));
      if(raak && soort === '500') return new Promise((r, j) => setTimeout(() => j(new Error('AFAS gaf HTTP 500: gesimuleerd')), 2500));
      if(raak && soort === 'timeout' && n++ === 0) return Promise.resolve(o(pad, opt)).then(() => { throw new Error('AFAS: time-out (geen antwoord binnen 60 seconden)'); });
      return o(pad, opt); }; }, [test, soort]);

  // 1. notitie + AI-voorstel zonder tekst
  await vers(); await ai([{soort: 'gepland', datum: '2027-01-15', waarom: 'test'}]); await open('12602'); await p.click('#detail label.notitie'); await typ('INTERN een'); await vraagAI('inplannen op 15 januari');
  ok('AI-voorstel zonder tekst laat het vinkje Interne notitie staan', (await stand()).notitie === true, await stand());
  await p.click('#k-opslaan'); await w(3500); { const l = await posts(); ok('… en de notitie gaat intern naar AFAS', l.some(f => f.tx === 'INTERN een') && !lek(l, 'INTERN').length, l); }
  // 1b. AI schrijft een reactie over de notitie heen; tekst terugdraaien met het kruisje = weer een notitie
  await vers(); await ai([{soort: 'reactie', tekst: 'Ik kom vrijdag langs.', waarom: 'test'}]); await open('12602'); await p.click('#detail label.notitie'); await typ('INTERN twee'); await vraagAI('ik kom vrijdag langs');
  { const s = await stand(); ok('AI-reactie: vinkje uit en tekst vervangen', !s.notitie && /vrijdag/.test(s.tekst) && !/INTERN/.test(s.tekst), s); }
  await p.evaluate(() => document.querySelector('#detail .tekstvak > .aiterug').click()); await w(500);
  { const s = await stand(); ok('tekst terugdraaien zet ook het vinkje terug', s.notitie && s.tekst === 'INTERN twee', s); }
  // 1c. extra slot: vinkje door code uit, tekst nog dezelfde notitie
  await vers(); await open('12602'); await p.click('#detail label.notitie'); await typ('INTERN drie'); await w(300); await p.evaluate(() => { document.querySelector('#notitie').checked = false; }); await p.click('#k-opslaan'); await w(1200);
  ok('notitietekst zonder vinkje: eerst een vraag, nog niets verstuurd', /interne notitie/i.test((await stand()).vraag) && !(await posts()).length, [await stand(), await posts()]);
  // 2. notitie + status / afhandelen: nooit in de stap die de melder mailt
  await vers(); await open('12605'); await p.click('#detail label.notitie'); await typ('INTERN vier'); await kies('#d-status', 'leverancier'); await w(500); await p.click('#k-opslaan'); await w(3500);
  { const l = await posts(); ok('notitie + status: notitie los en intern, stap zonder de tekst', l.some(f => f.tx === 'INTERN vier' && !f.ac && f.zicht === 'I') && !l.some(f => f.ac && f.tx.includes('INTERN')) && l.some(f => f.ac), l); }
  await vers(); await open('12601'); await p.click('#detail label.notitie'); await typ('INTERN vijf'); await p.click('#k-afhandel'); await w(900); await p.click('#vraag [data-v=zonder]'); await w(3500);
  { const l = await posts(); ok('notitie + afhandelen zonder reactie: notitie intern, stap zonder de tekst', l.some(f => f.tx === 'INTERN vijf' && f.zicht === 'I') && !l.some(f => f.ac && f.tx.includes('INTERN')) && l.some(f => f.ac), l); }
  await vers(); await open('12601'); await p.click('#detail label.notitie'); await typ('INTERN zes'); await p.click('#k-afhandel'); await w(900); await p.evaluate(() => { const t = document.querySelector('#afh-tekst'); t.value = 'Het werkt weer'; t.dispatchEvent(new Event('input', {bubbles: true})); }); await p.click('#vraag [data-v=ja]'); await w(3500);
  { const l = await posts(); ok('notitie + afhandelen met reactie: beide geplaatst, elk één keer', l.filter(f => f.tx === 'INTERN zes' && f.zicht === 'I').length === 1 && l.filter(f => /Het werkt weer/.test(f.tx) && f.zicht !== 'I').length === 1 && !lek(l, 'INTERN').length, l); }
  // 3. fout halverwege en opnieuw proberen
  await vers(); await open('12602'); await typ('Reactie met overdracht'); await kies('#d-verantw', '^(?!.*Robert)[A-Z]'); await stuk('^PUT .*UVer', '500'); await p.click('#k-opslaan'); await w(5000);
  { const s = await stand(); ok('fout na de reactie: tekst is weg uit het veld, met uitleg', s.open && !s.tekst && /staat al in AFAS/.test(s.fout), s); }
  await p.evaluate(() => _herstel()); await p.click('#k-opslaan'); await w(3500); ok('… opnieuw opslaan: de reactie gaat maar één keer weg', (await posts()).filter(f => f.tx.includes('Reactie met overdracht')).length === 1, await posts());
  // 4. time-out: niet blind herhalen, tekst blijft staan
  await vers(); await open('12605'); await typ('Reactie met time-out'); await kies('#d-status', 'melder'); await stuk('^POST .*WorkflowReaction', 'timeout'); await p.click('#k-opslaan'); await w(5000);
  { const l = await posts(), s = await stand(); ok('time-out: één keer verstuurd, met waarschuwing', l.filter(f => f.tx.includes('time-out')).length === 1 && /geen antwoord/.test(s.fout) && s.tekst === 'Reactie met time-out', [l, s]); }
  // 5. afhandelen mislukt terwijl een andere melding openstaat (breed en smal scherm)
  for(const vp of [{width: 1600, height: 900}, {width: 1100, height: 760}]){ await vers(); await p.setViewportSize(vp); await open('12601'); await typ('Alleen voor 12601'); await stuk('^POST .*WorkflowReaction', '500'); await p.click('#k-afhandel'); await w(700);
    await p.evaluate(() => openDetail('12603')); await w(1500); await typ('Eigen tekst 12603'); await w(8000);
    { const s = await stand(); ok(`[${vp.width}] mislukt afhandelen laat de andere melding met rust`, String(s.nr) === '12603' && s.tekst === 'Eigen tekst 12603', s); }
    { const k = await p.evaluate(() => { const b = document.querySelector('#misluktbox'); if(!b) return null; const r = b.getBoundingClientRect(), a = document.querySelector('#k-opslaan').getBoundingClientRect(), m = document.elementFromPoint(r.left + r.width / 2, r.top + 20); return {tekst: b.innerText, klikbaar: b.contains(m), overKnop: !(r.right < a.left || r.left > a.right || r.bottom < a.top || r.top > a.bottom)}; }); ok(`[${vp.width}] kaart 'niet gelukt' staat in beeld, klikbaar en niet over Opslaan`, k && /12601/.test(k.tekst) && k.klikbaar && !k.overKnop, k); if(process.env.FOTO) await p.screenshot({path: process.env.FOTO + vp.width + '.png'}); }
    await p.evaluate(() => _herstel()); await p.click('#misluktbox [data-misopen].vol'); await w(900); ok(`[${vp.width}] openen vraagt eerst om het werk in de andere melding`, /niet opgeslagen/i.test((await stand()).vraag), await stand()); await p.click('#vraag [data-v=ja]'); await w(2500); ok(`[${vp.width}] kaart is weg na openen`, !(await p.$('#misluktbox')));
    { const s = await stand(); ok(`[${vp.width}] … en de tekst staat klaar bij de juiste melding, met de reden`, s.tekst === 'Alleen voor 12601' && /niet gelukt/.test(s.fout), s); } }
  // 6. Annuleren en Bijsturen bij een AI-voorstel
  await vers(); await ai([{soort: 'reactie', tekst: 'Tekst van de AI.', waarom: 'test'}]); await open('12602'); await typ('Mijn eigen tekst'); await p.click('#d-extern'); await p.keyboard.type('T-99'); await p.evaluate(() => { huidig.klaar.ticket.push(new File(['x'], 'bijlage.txt')); }); await vraagAI('update');
  ok('AI-voorstel ingevuld', /Tekst van de AI/.test((await stand()).tekst)); await p.click('[data-bv="annuleer"]'); await w(1500);
  { const s = await stand(), e = await p.evaluate(() => [document.querySelector('#d-extern').value, huidig.klaar.ticket.length, document.querySelectorAll('#detail .aivst').length]); ok('Annuleren: eigen tekst, veld en bijlage blijven', s.tekst === 'Mijn eigen tekst' && e[0] === 'T-99' && e[1] === 1 && e[2] === 0, [s, e]); }
  await vraagAI('update'); await vraagAI('korter graag');
  { const e = await p.evaluate(() => [document.querySelector('#d-extern').value, huidig.klaar.ticket.length]); ok('Bijsturen: eigen veld en bijlage blijven', e[0] === 'T-99' && e[1] === 1, e); }
  // 7. herladen
  await vers(); await open('12602'); await p.click('#detail label.notitie'); await typ('INTERN zeven'); await w(700); await p.reload(); await w(3500); ok('herladen met tekst: de browser waarschuwt', dialogen.includes('beforeunload'), dialogen);
  await p.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close())); await open('12602'); { const s = await stand(); ok('… en tekst én vinkje komen samen terug', s.tekst === 'INTERN zeven' && s.notitie, s); }
  // 8. alleen cyberincident wijzigen
  await vers(); await open('12602'); { const v = await p.$('.cybervink'); if(v && await v.isVisible()){ await v.click(); await w(900); ok('alleen Cyberincident wijzigen kan worden opgeslagen', await p.evaluate(() => !document.querySelector('#k-opslaan').disabled && onopgeslagenWat(document.querySelector('#detail')).some(t => /Cyber/.test(t)))); } else ok('vinkje Cyberincident zichtbaar', false); }
  // 9. P&B met AI: reactie niet ongelezen plaatsen
  await vers(); await p.evaluate(() => { AI_DEMO.bijwerken = () => ({zin: 'Dit voer ik uit:', acties: [{soort: 'reactie', tekst: 'NIET GELEZEN'}], klaar: true}); tab = 'rapport'; teken(); return pbBwOpen(); }); await w(3000);
  await p.evaluate(() => { document.querySelector('#bw-in').value = 'zet in de reactie dat het geregeld is'; bwStuur(); }); await w(6000);
  ok('P&B met AI: reactie wacht op akkoord', !(await posts()).length && await p.evaluate(() => /NIET GELEZEN/.test(document.querySelector('#bw').innerText)), await posts());
  await p.evaluate(() => { document.querySelector('#bw-in').value = 'akkoord'; bwStuur(); }); await w(7000); ok('… en gaat na akkoord één keer weg', (await posts()).filter(f => /NIET GELEZEN/.test(f.tx)).length === 1, await posts());
  // 10. valse pdf
  await vers(); await p.evaluate(() => { localStorage.setItem('proef', 'x'); const o = demoAfas; demoAfas = function(pad, opt){ if(pad.includes(INST.connBijlagen)) return {rows: [{attachment_id: 1, subject_id: 1, file_id: 'EVIL', file_name: 'factuur.pdf', file_size: 900}]};
    if(pad.startsWith('/SubjectConnector/') && pad.endsWith('EVIL')) return {filename: 'factuur.pdf', mimetype: 'text/html', filedata: btoa('<script>parent.__gelezen = localStorage.getItem("proef")</' + 'script>')}; return o(pad, opt); }; }); await open('12602'); await w(2000);
  ok('bijlage die zich voordoet als pdf voert niets uit', await p.evaluate(() => window.__gelezen === undefined));
  // 10b. collega wijzigde de melding intussen
  const collega = (wie, st) => p.evaluate(([wie, st]) => { const r = window._demo.sla.find(r => String(r.Nummer) === '12602'); window._demoOud = r.Status; r.Status = st; r.Gebruiker_laatste_wijziging = wie; }, [wie, st]);
  await vers(); await open('12602'); await typ('Mijn reactie'); await collega('Sanne Bakker', 'In afwachting leverancier'); await p.click('#k-opslaan'); await w(1500);
  { const s = await stand(); ok('collega wijzigde de status: eerst een vraag, nog niets verstuurd', /Sanne heeft deze melding net gewijzigd/.test(s.vraag) && /leverancier/i.test(s.vraag) && !(await posts()).length, [s, await posts()]); if(process.env.FOTO) await p.screenshot({path: process.env.FOTO + 'collega.png'}); }
  await p.click('#vraag [data-v=nee]'); await w(600); ok('… Terug laat je tekst staan', (await stand()).tekst === 'Mijn reactie' && !(await posts()).length);
  await p.click('#k-opslaan'); await w(1500); await p.click('#vraag [data-v=ja]'); await w(3500); ok('… Toch opslaan verstuurt één keer', (await posts()).filter(f => f.tx.includes('Mijn reactie')).length === 1, await posts());
  await vers(); await open('12602'); await typ('Eigen wijziging'); await collega('Robert van der Veen', 'In afwachting leverancier'); await p.click('#k-opslaan'); await w(3500); ok('eigen wijziging uit een ander tabblad: geen vraag', !(await stand()).vraag && (await posts()).length === 1, [await stand(), await posts()]);
  await typ('Tweede reactie'); await w(500); await p.click('#k-opslaan'); await w(3500); ok('twee keer achter elkaar opslaan: geen vraag over jezelf', !(await stand()).vraag && (await posts()).length === 2, [await stand(), await posts()]);
  // 11. toetsenbord: Tab maakt regels bereikbaar, Enter opent
  await vers(); await p.keyboard.press('Tab'); const nr = await p.evaluate(() => { const r = document.querySelector('tr[data-nr]'); r.focus(); return document.activeElement === r ? r.dataset.nr : ''; }); await p.keyboard.press('Enter'); await w(1500);
  ok('melding openen met Tab en Enter', nr && String((await stand()).nr) === nr && (await stand()).open, [nr, await stand()]);
  ok('elk veld in de melding heeft een naam voor schermlezers', await p.evaluate(() => { const l = [...document.querySelectorAll('#detail .kaart2 input:not([type=checkbox]):not([type=file]), #detail .kaart2 select')].filter(f => f.offsetParent && !f.getAttribute('aria-label') && !f.closest('label')); return l.length === 0; }));
  // 12. interne notities: geen leesbare tekst in de browser
  await p.evaluate(() => { opslag.set('mict-interne-notities', ['1|oude leesbare notitie']); notities(); }); ok('interne notities staan niet leesbaar in de browser', !/leesbare/.test(await p.evaluate(() => localStorage.getItem('mict-interne-notities'))));
  // 13. to-do verplaatsen (nep-Microsoft): stappen en bijlagen mee; mislukt het kopiëren, dan blijft de oude staan
  for(const kapot of [false, true]){ const r = await p.evaluate(async kapot => { const log = [], echt = graph; graph = async (pad, o = {}) => { log.push((o.method || 'GET') + ' ' + pad.split('?')[0] + ' ' + (o.body || ''));
        if(kapot && o.method === 'POST' && /checklistItems/.test(pad)) throw new Error('kapot'); if(/attachments\/b1/.test(pad)) return {id: 'b1', name: 'a.txt', contentType: 'text/plain', contentBytes: 'eA==', size: 1}; if(/attachments$/.test(pad) && !o.method) return {value: [{id: 'b1'}]};
        if(o.method === 'POST' && /tasks$/.test(pad)) return {id: 'nieuw'}; if(!o.method) return {id: 'oud', hasAttachments: true, checklistItems: [{displayName: 'stap 1', isChecked: true}], linkedResources: [], recurrence: {x: 1}, categories: []}; return {}; };
      const l = [{id: 'A', naam: 'A'}, {id: 'B', naam: 'B'}]; tdSnap = {lijsten: kloon(l), taken: [{id: 'oud', titel: 't', lijst: 'A'}]}; TD.data = {versie: 2, lijsten: kloon(l), taken: [{id: 'oud', titel: 't', lijst: 'B'}]}; let fout = ''; try{ await tdSync(); }catch(e){ fout = e.message; } graph = echt; return {log, fout}; }, kapot);
    const wegOud = r.log.some(x => /^DELETE .*A\/tasks\/oud/.test(x));
    ok(kapot ? 'to-do verplaatsen mislukt: oude taak blijft staan' : 'to-do verplaatsen neemt stappen, bijlagen en herhaling mee', kapot ? !wegOud && /niet verplaatst/.test(r.fout) : wegOud && r.log.some(x => /checklistItems .*stap 1/.test(x)) && r.log.some(x => /POST .*attachments .*a\.txt/.test(x)) && r.log.some(x => /recurrence/.test(x)), r); }
  // 14. opstarten bij een AFAS-storing: aangemeld blijven; afgewezen sleutel: opnieuw inloggen
  for(const [naam, antw, blijft] of [['storing (HTTP 503)', {status: 503, body: '{}'}, true], ['geen verbinding', null, true], ['sleutel afgewezen', {status: 400, body: '{"error":"invalid_grant"}'}, false]]){
    const c2 = await b.newContext(), q = await c2.newPage(); await c2.route('**/*', r => { const u = r.request().url(); return u.startsWith('http://localhost:' + POORT) ? r.continue() : /afas-token/.test(u) && antw ? r.fulfill({...antw, contentType: 'application/json', headers: {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*'}}) : r.abort(); });
    await c2.addInitScript(() => { if(!sessionStorage.getItem('gezet')){ localStorage.setItem('mict-rt', '"proef"'); sessionStorage.setItem('gezet', '1'); } }); await q.goto(`http://localhost:${POORT}/index.html`); await q.waitForTimeout(3500);
    const st = await q.evaluate(() => ({rt: localStorage.getItem('mict-rt'), knop: (document.querySelector('#k-in') || {}).textContent, tekst: (document.querySelector('#s-start .fout') || {}).textContent})); ok(`opstarten bij ${naam}: ${blijft ? 'aangemeld blijven' : 'opnieuw inloggen'}`, blijft ? !!st.rt && /Opnieuw/.test(st.knop) : !st.rt && /Inloggen/.test(st.knop), st); await c2.close(); }
  // 15. één vorm voor knoppen: overal 8 px ronding, geen schaduw, gekozen = hetzelfde blauwe vlak
  { await vers(); const af = new Set(), kleur = new Set(); for(const t of ['toegewezen', 'projecten', 'todo', 'rapport', 'werkverdeling', 'beheer']){ await p.evaluate(t => { tab = t; teken(); }, t); await w(700);
      const r = await p.evaluate(() => { const uit = [], k = []; document.querySelectorAll('.knop,.wkeuze button,.rap-seg button,.chipknop2,.kolknop,.rail .r,#nav .it,.tdlijst').forEach(e => { if(!e.checkVisibility()) return; const c = getComputedStyle(e); if(c.borderTopLeftRadius !== '8px' || c.boxShadow !== 'none') uit.push(e.className + ' ' + c.borderTopLeftRadius + ' ' + c.boxShadow.slice(0, 30)); if(e.getAttribute('aria-pressed') === 'true') k.push(c.backgroundColor); }); return {uit, k}; });
      r.uit.forEach(x => af.add(t + ': ' + x)); r.k.forEach(x => kleur.add(x)); }
    ok('knoppen op elk scherm dezelfde vorm', !af.size, [...af].slice(0, 6)); ok('gekozen item overal hetzelfde vlak', kleur.size === 1, [...kleur]); }
  // 16. gedeelde AI: bestaande melding wordt gedeeld, een getypte update of nieuwe melding niet
  { const r = await p.evaluate(async () => { const bron = dlBeoordeel.toString(); return /deel: true/.test(bron) && /\^\\d\+\$/.test(bron); }); ok('datalekcontrole: alleen bestaande meldingen worden gedeeld', r); }
  // 17. feestdagen: officiële data, normen en AI-planning slaan ze over
  { const r = await p.evaluate(() => { const D = (...a) => new Date(...a), uur = werkdagMs() / 36e5, u = (a, b) => Math.round(werkMs(a, b) / 36e5 * 10) / 10;
      return {j26: [...feestdagen(2026).keys()].join(), j27: [...feestdagen(2027).keys()].join(), koning25: feestdagen(2025).has('2025-04-26'), bev: [feestdagen(2026).has('2026-05-05'), feestdagen(2030).has('2030-05-05')],
        kerst: tdIso(new Date(plusWerk(D(2026, 11, 24, 16, 30), 2 * 36e5))), vrijdag: u(D(2026, 11, 25, 8), D(2026, 11, 25, 17)), week: u(D(2026, 11, 24, 7, 30), D(2026, 11, 28, 7, 30)) === uur, gewoon: u(D(2026, 11, 17, 7, 30), D(2026, 11, 21, 7, 30)) === 2 * uur, wd: wvWerkdagen(D(2026, 3, 27), D(2026, 3, 28)) + '/' + wvWerkdagen(D(2026, 3, 1), D(2026, 4, 1))}; });
    ok('feestdagen 2026 en 2027 kloppen', r.j26 === '2026-01-01,2026-04-05,2026-04-06,2026-04-27,2026-05-14,2026-05-24,2026-05-25,2026-12-25,2026-12-26' && r.j27 === '2027-01-01,2027-03-28,2027-03-29,2027-04-27,2027-05-06,2027-05-16,2027-05-17,2027-12-25,2027-12-26' && r.koning25 && !r.bev[0] && r.bev[1], r);
    ok('normen slaan feestdagen over', r.kerst === '2026-12-28' && r.vrijdag === 0 && r.week && r.gewoon, r); ok('werkdagen in april 2026: zonder Pasen en Koningsdag', r.wd === '1/20', r.wd); }
  // 18. eerlijke cijfers: zelfde deel van de vorige periode, doorlooptijd overal in werkdagen, niet-opgepakte meldingen tellen als te laat
  { const r = await p.evaluate(() => { const Echt = Date, op = (d, p) => { const vast = +new Echt(...d); window.Date = class extends Echt { constructor(...a){ a.length ? super(...a) : super(vast); } static now(){ return vast; } };
        try{ const b = rapBereik(p), f = x => tdIso(new Echt(+x)) + ' ' + String(new Echt(+x).getHours()); return [b.van, b.vVan, b.vTot].map(f).join(' | '); } finally { window.Date = Echt; } };
      return {ma: op([2026, 11, 21, 9], 'week'), mnd: op([2026, 11, 22, 15], 'maand'), kort: op([2027, 2, 31, 9], 'maand'), vm: op([2026, 11, 22, 15], 'vmaand'), vw: op([2026, 9, 28, 9], 'vweek')}; });
    ok('vergelijken met hetzelfde deel van de vorige periode', r.ma === '2026-12-21 0 | 2026-12-14 0 | 2026-12-14 9' && r.mnd === '2026-12-01 0 | 2026-11-01 0 | 2026-11-22 15' && r.kort === '2027-03-01 0 | 2027-02-01 0 | 2027-03-01 0' && r.vm === '2026-11-01 0 | 2026-10-01 0 | 2026-11-01 0' && r.vw === '2026-10-19 0 | 2026-10-12 0 | 2026-10-19 0', r);
    const d = await p.evaluate(() => { const D = (...a) => new Date(...a), x = {aangemaakt: D(2026, 11, 24, 8), statusDatum: D(2026, 11, 28, 8), afgesloten: true}; const oud = items, een = Object.assign({nr: '1', verantw: 'Tim Visser'}, x); items = [een];
      try{ const b = {van: D(2026, 11, 28), tot: D(2026, 11, 29), vVan: D(2026, 11, 21), vTot: D(2026, 11, 22)}; return [doorloopWd(x), rapCijfers(b).doorloop, wvCijfers(b).doorloop]; } finally { items = oud; } });
    ok('doorlooptijd in werkdagen, Rapportage gelijk aan Werkverdeling', d[0] === 1 && d[1] === 1 && d[2] === 1, d);
    const n = await p.evaluate(() => { const oud = items, L = WVL.rijen, team = WV.team, col = WV.collegas, nu = Date.now(), t = new Date(nu - 20 * DAG), m = (nr, extra) => Object.assign({nr, sbid: nr, aangemaakt: t, verantw: '', status: 'Nieuw', sla: true, onderwerp: 'x', type: 'Incident'}, extra);
      WV.collegas = [{naam: 'Tim Visser'}]; items = [m('1', {verantw: 'Tim Visser', status: 'In behandeling'}), m('2'), m('3', {aangemaakt: new Date(nu)})];
      WVL.rijen = [{sb: '1', door: 'Tim Visser', t: new Date(+t + 6e4), act: 'Toewijzen aan mij', at: 108, taak: '', st: ''}, {sb: '2', door: 'Joyce Peeters', t, act: 'Insturen', at: 1, taak: '', st: ''}];
      try{ const b = {van: new Date(nu - 25 * DAG), tot: new Date(nu + 1)}, uit = tm => { WV.team = tm; const rij = [{naam: 'Tim Visser', af: [], iu: [], tot: 0}], h = wvHistorie(b, rij); return [h.norm, h.liggen, rij[0].norm]; }; const a = uit('alle'), s = uit('Service'); WVL.rijen = []; return {a, s, leeg: uit('alle')}; }
      finally { items = oud; WVL.rijen = L; WV.team = team; WV.collegas = col; } });
    ok('niet opgepakte melding telt als te laat in het totaal, niet per collega', String(n.a) === '50,1,100' && String(n.s) === '100,0,100' && n.leeg[1] === 0, n); }
  // 19. account dat zelf mail verstuurt: altijd ernstig, ook als AI 'nee' zegt; gewone mailvragen niet
  { const r = await p.evaluate(async () => { const f = (o, x) => { const q = dlRegels(o, x || '', {}); return q.dl + '/' + q.cyber; };
      const wel = [['Verdachte e-mails vanuit account', 'Er zijn verdachte e-mails verstuurd vanuit het account van een medewerker naar externe contacten.'], ['Rare mail', 'Leveranciers bellen dat ze een vreemde mail van mij hebben gekregen, die heb ik niet gestuurd.'], ['Mail namens mij', 'Er is vanuit mijn account een mail naar 350 contacten gestuurd met een link'], ['Mijn mailbox verstuurt spam', ''], ['Outlook', 'Er zijn mails verstuurd die ik niet zelf heb verstuurd. Deze mails heb ik niet verstuurd.'], ['Account misbruikt', 'Het account is gecompromitteerd'], ['Phishing uit mailbox', 'Via haar mailbox is phishing verstuurd']].map(([o, x]) => [o, f(o, x)]).filter(q => q[1] !== 'ernstig/ernstig');
      const niet = [['Mail komt niet aan', 'Ik heb gisteren een mail verstuurd vanuit mijn account maar die is niet aangekomen'], ['Verdachte mail ontvangen', 'Ik kreeg een verdachte mail van een onbekende afzender. Niet op geklikt.'], ['Toegang gedeelde mailbox', 'Graag toegang tot de mailbox van de balie, zodat ik namens de afdeling kan mailen'], ['Mailbox overgenomen', 'Kan de mailbox van mijn oud-collega worden overgenomen door Sanne?'], ['Nieuwsbrief', 'Ik wil vanuit de mailbox een nieuwsbrief naar 200 adressen sturen'], ['Spam', 'Ik ontvang veel spam in mijn mailbox'], ['Mail niet verstuurd', 'De mail blijft in postvak uit en wordt niet verstuurd'], ['Handtekening', 'Mijn mail stuurt de handtekening niet mee']].map(([o, x]) => [o, f(o, x)]).filter(q => /ernstig/.test(q[1]));
      const ai = aiApi; let b; DL.cache.clear(); const bron = dlBeoordeel.toString().replace('if(DEMO)', 'if(false)'); aiApi = async () => ({datalek: 'nee', cyber: 'nee', criteria: ['nee', 'nee', 'nee', 'nee'], stappen: []}); try{ b = await eval('(' + bron + ')')('nieuw', 'Mijn mailbox verstuurt spam', '', {}); } finally { aiApi = ai; DL.cache.clear(); }
      return {wel, niet, ai: [b.dl, b.cyber, b.stappen.length, b.criteria.join()]}; });
    ok('account verstuurt zelf mail: altijd ernstig', !r.wel.length, r.wel); ok('gewone mailvragen: niet ernstig', !r.niet.length, r.niet); ok('… ook als AI het niet ziet', String(r.ai) === 'ernstig,ernstig,4,3', r.ai); }
  // 20. menu: iconen niet afgesneden, één schaduw voor balk en menu samen
  { await vers(); const r = await p.evaluate(() => ({ico: [...document.querySelectorAll('.rail .r svg.li.gelijk')].filter(e => getComputedStyle(e).overflow !== 'visible').length, rail: getComputedStyle(document.querySelector('.rail')).boxShadow, laag: getComputedStyle(document.querySelector('.app'), '::before').boxShadow !== 'none'})); ok('menu: iconen heel en één schaduw', !r.ico && r.rail === 'none' && r.laag, r); }
  // 21. nieuwe melding: waarschuwing al tijdens het typen, vraag bij aanmaken zonder markering, oud AI-antwoord telt niet
  { await vers(); await p.evaluate(() => nieuweMelding()); await p.waitForSelector('#n-form'); await w(1200);
    await p.click('#n-form [name=ond]'); await p.keyboard.type('Laptop gestolen'); await p.click('#n-form .linkveld'); await p.keyboard.type('Mijn laptop is uit de auto gestolen');
    await w(500); const snel = await p.evaluate(() => { const v = document.querySelector('#n-dl-tip'); return {zicht: !v.hidden, tekst: v.innerText}; });
    ok('nieuwe melding: binnen een halve seconde een waarschuwing', snel.zicht && /Let op: dit lijkt een ernstig datalek/.test(snel.tekst) && /AI kijkt mee/.test(snel.tekst), snel);
    await w(2500); ok('… daarna het oordeel van AI, met uiterste meldtijd', await p.evaluate(() => { const v = document.querySelector('#n-dl-tip'); return !v.hidden && !/AI kijkt mee/.test(v.innerText) && /Datalek melden uiterlijk (zo|ma|di|wo|do|vr|za) \d\d-\d\d \d\d:\d\d/.test(v.innerText); }), await p.evaluate(() => document.querySelector('#n-dl-tip').innerText));
    if(process.env.FOTO) await p.screenshot({path: process.env.FOTO + 'nieuw.png'});
    await p.evaluate(() => { const f = document.querySelector('#n-form'); [f.loc, f.afd].forEach(s => { if(s && !s.value){ s.value = [...s.options].find(o => o.value).value; } }); }); const n0 = await p.evaluate(() => items.length);
    await p.click('#n-maak'); await w(900); ok('aanmaken zonder markering: eerst een vraag', /dit lijkt een ernstig datalek/i.test((await stand()).vraag) && await p.evaluate(() => items.length) === n0, await stand());
    if(process.env.FOTO) await p.screenshot({path: process.env.FOTO + 'vraag.png'});
    await p.click('#vraag [data-v=terug]'); await w(300); ok('… Terug laat het formulier staan', await p.evaluate(() => !!document.querySelector('#n-form') && document.querySelector('#n-form').ond.value === 'Laptop gestolen' && !document.querySelector('#n-maak').disabled));
    await p.click('#n-dl-tip [data-dlnee]'); await w(200); ok('niet van toepassing: advies weg', await p.evaluate(() => document.querySelector('#n-dl-tip').hidden));
    await p.click('#n-form .linkveld'); await p.keyboard.press('End'); await p.keyboard.type('. En mijn mailbox verstuurt spam'); await w(600); ok('… maar komt terug als het ernstiger wordt', await p.evaluate(() => !document.querySelector('#n-dl-tip').hidden && /ernstig cyberincident/.test(document.querySelector('#n-dl-tip').innerText)));
    await p.evaluate(() => { const f = document.querySelector('#n-form'); f.ond.value = 'Printer print niet'; f.tx.value = 'De printer in kamer 3 doet niets'; f.tx.dispatchEvent(new Event('input')); }); await w(2600); ok('gewone melding: geen waarschuwing', await p.evaluate(() => document.querySelector('#n-dl-tip').hidden)); }
  // 22. open melding: advies per veld, er verandert niets tot ✓; × wordt onthouden
  { await vers(); await p.evaluate(() => { const d = AI_DEMO.veldadvies; AI_DEMO.veldadvies = b => { const o = b.melding.statusOpties.find(v => v !== b.melding.status); window._va = b; window._vaO = o; return {adviezen: [{veld: 'status', waarde: o, waarom: 'Proef: de melder is aan zet.'}, {veld: 'type', waarde: 'Bestaat niet', waarom: 'x'}]}; }; }); await open('12602'); await w(4000);
    const a = await p.evaluate(() => ({pil: [...document.querySelectorAll('#detail [data-va]')].map(e => e.dataset.va + ':' + e.innerText.replace(/\s+/g, ' ')), st: document.querySelector('#d-status').value, oud: document.querySelector('#d-status').dataset.oud, o: window._vaO, gew: document.querySelector('#detail').dataset.gewijzigd || ''}));
    ok('open melding: advies onder het veld, waarde onveranderd', a.pil.some(x => x.startsWith('status:') && x.includes(a.o)) && !a.pil.some(x => /Bestaat niet/.test(x)) && a.st === a.oud && !a.gew, a); if(process.env.FOTO) await p.screenshot({path: process.env.FOTO + 'veld.png'});
    await p.click('#detail [data-va=status] [data-vaok]'); await w(400); ok('… ✓ zet de status klaar', await p.evaluate(() => { const s = document.querySelector('#d-status'); return s.selectedOptions[0].textContent.trim() === window._vaO && !document.querySelector('[data-va=status]'); }));
    await vers(); await p.evaluate(() => { AI_DEMO.veldadvies = b => ({adviezen: [{veld: 'status', waarde: b.melding.statusOpties.find(v => v !== b.melding.status), waarom: 'x'}]}); }); await open('12602'); await w(4000); await p.click('#detail [data-va=status] [data-vaweg]'); await w(200); const weg = await p.evaluate(() => vaWeg().length);
    await p.evaluate(() => { document.querySelector('#detail').close(); }); await open('12602'); await w(4000); ok('… × blijft weg', weg === 1 && await p.evaluate(() => !document.querySelector('[data-va=status]')));
    await typ('De mailbox van de melder verstuurt spam naar al zijn contacten'); await w(3500); ok('reactie wijst op een cyberincident: advies komt in beeld', await p.evaluate(() => !document.querySelector('#dl-tip').hidden && /ernstig cyberincident/.test(document.querySelector('#dl-tip').innerText)) && (await stand()).tekst.includes('mailbox'), await p.evaluate(() => document.querySelector('#dl-tip').innerText.slice(0, 200))); }
  // 23. één lichtbron: menu, lijst, uitklapmenu's en vensters gebruiken dezelfde rand; Minder transparantie zet de extra lagen uit
  { await vers(); const r = await p.evaluate(() => { const licht = e => /radial-gradient/.test(getComputedStyle(e).backgroundImage), proef = (tag, c, id) => { const e = document.createElement(tag); if(c) e.className = c; if(id) e.id = id; document.body.append(e); const u = licht(e); e.remove(); return u; };
      const uit = {menu: /radial-gradient/.test(getComputedStyle(document.querySelector('.app'), '::after').backgroundImage), lijst: licht(document.querySelector('#lijst')), pop: ['ikmenu', 'mfmenu', 'kbkeuze', 'linkmenu', 'mbpop'].filter(c => !proef('div', c)), venster: licht(document.querySelector('#vraag')), lagen: ['.glas-gloed', '.glas-kleur'].filter(q => getComputedStyle(document.querySelector(q)).display === 'none' || getComputedStyle(document.querySelector(q)).pointerEvents !== 'none')};
      document.documentElement.classList.add('minder-glas'); uit.minder = getComputedStyle(document.querySelector('.glas-kleur')).display; document.documentElement.classList.remove('minder-glas'); return uit; });
    ok('één lichtrand op menu, lijst, uitklapmenu\'s en vensters', r.menu && r.lijst && !r.pop.length && r.venster && !r.lagen.length && r.minder === 'none', r); }
  // 24. laadscherm: na de overgang is de app echt zichtbaar en blijft er niets van het laadscherm over; traag laden toont de voortgang
  { await vers(); await w(2500); const r = await p.evaluate(() => ({app: !document.querySelector('#app').hidden && getComputedStyle(document.querySelector('#app')).opacity === '1', start: document.querySelector('#s-start').hidden, rest: document.querySelectorAll('.op-vlucht,.op-rand').length, kl: document.documentElement.classList.contains('op-laden'), logo: getComputedStyle(document.querySelector('.rail .logo')).visibility}));
    ok('laadscherm ruimt zichzelf op', r.app && r.start && !r.rest && !r.kl && r.logo === 'visible', r);
    await p.evaluate(() => { laadBegin(); laadKaart('Proef Persoon'); laadScherm(40, 1200, 3000); }); await w(4800);
    const t = await p.evaluate(() => ({groet: document.querySelector('#s-start .groet').innerText, laat: document.querySelector('#laad-voortgang').innerText, op: getComputedStyle(document.querySelector('#laad-voortgang')).opacity, lp: document.querySelector('#intro').style.getPropertyValue('--lp')})); ok('traag laden: begroeting en voortgang in beeld', /Proef/.test(t.groet) && /1\.200 van/.test(t.laat) && +t.op > .9 && t.lp.trim() === '40', t); }
  ok('geen scriptfouten', !alleFouten.length, alleFouten.slice(0, 5));
  await b.close(); srv.close();
  if(fouten.length){ console.log(`\n${fouten.length} controle(s) mislukt`); process.exit(1); } console.log('\ngedragstest: alles ok');
})().catch(e => { console.error(e); process.exit(1); });
