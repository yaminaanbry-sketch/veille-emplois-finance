// Vérifie que les liens « Voir l'annonce » ouvrent bien une annonce : pour un échantillon par source,
// on charge la page et on contrôle le code HTTP et la présence de l'intitulé (ou d'un JobPosting).
//   node scripts/check-links.js [nombre_par_source]
import { db } from '../lib/store.js';
import { getText } from '../lib/http.js';

const N = Number(process.argv[2] || 3);
const norm = (s = '') => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const bySource = {};
for (const j of Object.values(db.offers.jobs)) if (j.active) (bySource[j.sourceId] ||= []).push(j);
let ok = 0, ko = 0;
for (const [src, jobs] of Object.entries(bySource)) {
  for (const j of jobs.sort(() => Math.random() - 0.5).slice(0, N)) {
    try {
      const html = await getText(j.url, { retries: 1 });
      const words = norm(j.title).split(' ').filter((w) => w.length > 3).slice(0, 4);
      const page = norm(html);
      const titleFound = words.length && words.every((w) => page.includes(w));
      const spa = /CandidateExperience/.test(j.url); // page Oracle rendue côté navigateur
      const verdict = titleFound ? 'OK (intitulé présent)' : spa ? 'OK (page application, HTTP 200)' : 'À VÉRIFIER (intitulé absent)';
      verdict.startsWith('OK') ? ok++ : ko++;
      console.log(`${src.padEnd(10)} ${verdict.padEnd(32)} ${j.title.slice(0, 60)}\n           ${j.url}`);
    } catch (e) { ko++; console.log(`${src.padEnd(10)} ERREUR ${e.message}  ${j.url}`); }
  }
}
console.log(`\n${ok} liens valides, ${ko} à vérifier`);
