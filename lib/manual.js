// Ajout manuel d'une offre à partir de son URL (lecture de la page, sans jamais postuler).
import { db, canonicalUrl } from './store.js';
import { getText, decode } from './http.js';
import { parseJobPosting, fromJobPosting } from './jsonld.js';

export function findByUrl(url) {
  const c = canonicalUrl(url);
  const all = [...Object.values(db.offers.jobs), ...Object.values(db.track.manual)];
  return all.find((j) => canonicalUrl(j.url) === c);
}

export async function addManual({ url, title, employer, location, contractRaw }) {
  if (!/^https?:\/\//i.test(url || '')) throw new Error('URL invalide');
  const existing = findByUrl(url);
  if (existing) return { job: existing, duplicate: true };

  let fetched = {}, fetchError = null;
  try {
    const html = await getText(url, { retries: 1, timeout: 20000 });
    fetched = fromJobPosting(parseJobPosting(html));
    const meta = (p) => decode((html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${p}["'][^>]+content=["']([^"']*)`, 'i')) || [])[1] || '');
    fetched.title ||= meta('og:title') || decode((html.match(/<title>([^<]*)<\/title>/i) || [])[1] || '').trim();
    fetched.employer = meta('og:site_name');
    const jp = parseJobPosting(html);
    if (jp?.hiringOrganization?.name) fetched.employer = jp.hiringOrganization.name;
  } catch (e) { fetchError = e.message; }

  const id = `manual:${Date.now().toString(36)}`;
  const job = {
    id, sourceId: 'manual', url,
    title: title || fetched.title || 'Offre sans titre (à compléter)',
    employer: employer || fetched.employer || new URL(url).hostname.replace(/^www\.|^careers\.|^jobs\./g, ''),
    location: location || fetched.location || '',
    contractRaw: contractRaw || fetched.contractRaw || '',
    postedAt: fetched.postedAt || null,
    description: fetched.description || '',
    category: fetched.category || '',
    firstSeen: new Date().toISOString(), active: true, fetchError,
  };
  db.track.manual[id] = job;
  db.track.state[id] = { ...(db.track.state[id] || {}), saved: true, updatedAt: job.firstSeen };
  db.saveTrack();
  return { job, duplicate: false };
}
