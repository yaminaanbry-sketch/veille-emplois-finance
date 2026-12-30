// Génère la version « site statique » (dossier site/) à partir des offres collectées :
//   node scripts/sync.js && node scripts/build-static.js
// Le dossier site/ peut être publié tel quel (GitHub Pages, Netlify, n'importe quel hébergement).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, DEFAULT_VIEWS } from '../lib/store.js';
import { enrich } from '../lib/classify.js';
import { SOURCES, SECTORS } from '../sources/index.js';
const SECTOR_OF = Object.fromEntries(SOURCES.map((s) => [s.id, s.sector]));

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'site');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'data'), { recursive: true });

// Offres enrichies (actives + récemment retirées, pour que le suivi garde leur trace).
const cutoff = Date.now() - 90 * 86400000;
const jobs = [];
for (const j of Object.values(db.offers.jobs)) {
  if (!j.active && new Date(j.closedAt || 0) < cutoff) continue;
  const e = enrich({ ...j, sector: SECTOR_OF[j.sourceId] });
  if (!e.zones.length) continue;
  e.snippet = (j.description || '').slice(0, 300);
  delete e.description;
  jobs.push(e);
}
fs.writeFileSync(path.join(OUT, 'data/jobs.json'), JSON.stringify({ lastFullSync: db.offers.lastFullSync || null, defaultViews: DEFAULT_VIEWS, sectors: [...SECTORS, 'Ajout manuel'], jobs }));

const sources = SOURCES.map((s) => {
  const st = db.offers.sources[s.id] || {};
  return { id: s.id, sector: s.sector, employer: s.employer, site: s.site, method: s.method, coverage: s.coverage, note: s.note, status: s.status || 'connected',
    lastAttempt: st.lastAttempt || null, lastSuccess: st.lastSuccess || null, error: st.error || null, count: st.count || 0, lastResult: st.lastResult, log: st.log || [] };
});
fs.writeFileSync(path.join(OUT, 'data/sources.json'), JSON.stringify(sources));

// Fichiers de l'interface (chemins relatifs pour fonctionner dans un sous-dossier).
for (const f of ['app.js', 'style.css', 'static-api.js']) fs.copyFileSync(path.join(ROOT, 'public', f), path.join(OUT, f));
fs.copyFileSync(path.join(ROOT, 'lib/classify.js'), path.join(OUT, 'classify.js'));
const repo = process.env.GITHUB_REPOSITORY;
const config = `<script>window.STATIC = true;${repo ? ` window.REPO_ACTIONS_URL = ${JSON.stringify(`https://github.com/${repo}/actions/workflows/quotidien.yml`)};` : ''}</script>`;
let html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8')
  .replace('href="/style.css"', 'href="style.css"')
  .replace('<script type="module" src="/app.js"></script>', `${config}\n  <script type="module" src="app.js"></script>`)
  .replace('<head>', '<head>\n  <meta name="robots" content="noindex, nofollow">');
fs.writeFileSync(path.join(OUT, 'index.html'), html);
fs.writeFileSync(path.join(OUT, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
console.log(`Site généré dans site/ : ${jobs.length} offres, dernière collecte ${db.offers.lastFullSync}`);
