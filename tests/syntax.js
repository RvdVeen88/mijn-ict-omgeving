// Controleert dat alle <script>-blokken in index.html geldige JavaScript zijn.
const s = require('fs').readFileSync(process.argv[2] || 'index.html', 'utf8');
const m = [...s.matchAll(/<script>([\s\S]*?)<\/script>/g)];
m.forEach((x, i) => { try{ new Function(x[1]); }catch(e){ console.error(`scriptblok ${i + 1}: ${e.message}`); process.exit(1); } });
console.log(`syntax: ${m.length} scriptblokken ok`);
// versie.json (het kleine bestand waarmee SubmIT kijkt of er iets nieuws is) moet gelijk zijn aan VERSIE in index.html
{ const v = (s.match(/const VERSIE = '([^']+)'/) || [])[1], j = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '..', 'versie.json'), 'utf8')).versie;
  if(v !== j){ console.error(`versie.json (${j}) is niet gelijk aan VERSIE (${v})`); process.exit(1); } console.log('versie.json gelijk aan ' + v); }
