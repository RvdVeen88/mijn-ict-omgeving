// Controleert dat alle <script>-blokken in index.html geldige JavaScript zijn.
const s = require('fs').readFileSync(process.argv[2] || 'index.html', 'utf8');
const m = [...s.matchAll(/<script>([\s\S]*?)<\/script>/g)];
m.forEach((x, i) => { try{ new Function(x[1]); }catch(e){ console.error(`scriptblok ${i + 1}: ${e.message}`); process.exit(1); } });
console.log(`syntax: ${m.length} scriptblokken ok`);
