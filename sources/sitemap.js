// Connecteur « sitemap + schema.org » : le site publie la liste de ses annonces dans son sitemap
// officiel, et chaque page d'annonce expose un JobPosting (titre, lieu, contrat, dates).
// Utilisé pour Société Générale. Seules les nouvelles URL sont téléchargées à chaque synchronisation.
import { getText } from '../lib/http.js';

export async function fetchSitemap({ sitemap, include, refFromUrl, employer }, log = () => {}) {
  const xml = await getText(sitemap, { timeout: 60000 });
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim()).filter((u) => include.test(u));
  // Une même annonce existe en plusieurs langues : on garde une URL par référence (anglais en priorité).
  const byRef = new Map();
  for (const u of urls) {
    const ref = refFromUrl(u);
    if (!ref) continue;
    if (!byRef.has(ref) || /-en$/.test(u)) byRef.set(ref, u);
  }
  log(`${byRef.size} annonces listées dans le sitemap`);
  return [...byRef.entries()].map(([ref, url]) => ({ nativeId: ref, ref, url, employer, title: '', location: '', needsDetail: true, detailRequired: true }));
}
