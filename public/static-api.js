// Mode « site statique » (GitHub Pages) : mêmes routes que le serveur local, mais
// les offres viennent de fichiers JSON générés chaque jour et votre suivi est gardé
// dans le stockage local du navigateur (localStorage). Rien n'est envoyé à un serveur.
import { enrich, ZONES, CONTRACTS, FAMILIES, LEVELS } from './classify.js';

const LS = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};
const K_STATE = 'suivi.state', K_VIEWS = 'suivi.views', K_MANUAL = 'suivi.manual';

let cache = null;
async function data(force = false) {
  if (!cache || force) {
    const [j, s] = await Promise.all([
      fetch('data/jobs.json', { cache: 'no-store' }).then((r) => r.json()),
      fetch('data/sources.json', { cache: 'no-store' }).then((r) => r.json()),
    ]);
    cache = { ...j, sources: s };
  }
  return cache;
}

export function canonicalUrl(u) {
  try {
    const x = new URL(u);
    x.hash = '';
    for (const k of [...x.searchParams.keys()]) if (/^(utm_|lcid$|idorigine$|source$|src$|ref$|gh_src$)/i.test(k)) x.searchParams.delete(k);
    x.hostname = x.hostname.replace(/^www\./, '');
    return (x.origin + x.pathname.replace(/\/+$/, '') + (x.search || '')).toLowerCase();
  } catch { return String(u || '').toLowerCase(); }
}

function manualJobs() {
  return Object.values(LS.get(K_MANUAL, {})).map((j) => {
    const e = enrich({ ...j, description: '' });
    e.sector = 'Ajout manuel';
    e.snippet = '';
    return e;
  });
}

export async function staticApi(url, opts = {}) {
  const method = opts.method || 'GET';
  const body = opts.body || {};
  const d = await data();
  const state = LS.get(K_STATE, {});
  let m;

  if (url === '/api/jobs') {
    const jobs = [...d.jobs, ...manualJobs()]
      .filter((j) => j.active || state[j.id])
      .map((j) => ({ ...j, state: state[j.id] || {} }));
    return { jobs, lastFullSync: d.lastFullSync };
  }
  if (url === '/api/meta') return { zones: ZONES, contracts: CONTRACTS, families: FAMILIES, levels: LEVELS, sectors: d.sectors || [] };
  if (url === '/api/views') {
    if (method === 'PUT') { LS.set(K_VIEWS, body); return body; }
    return LS.get(K_VIEWS, d.defaultViews);
  }
  if ((m = url.match(/^\/api\/state\/(.+)$/))) {
    const id = decodeURIComponent(m[1]);
    const st = { ...(state[id] || {}), ...body, updatedAt: new Date().toISOString() };
    state[id] = st; LS.set(K_STATE, state);
    return st;
  }
  if (url === '/api/manual' && method === 'POST') {
    if (!/^https?:\/\//i.test(body.url || '')) throw new Error('URL invalide');
    const c = canonicalUrl(body.url);
    const manual = LS.get(K_MANUAL, {});
    const existing = [...d.jobs, ...Object.values(manual)].find((j) => canonicalUrl(j.url) === c);
    if (existing) return { job: existing, duplicate: true };
    const id = `manual:${Date.now().toString(36)}`;
    const job = {
      id, sourceId: 'manual', url: body.url, active: true, firstSeen: new Date().toISOString(),
      title: body.title || 'Offre sans titre (à compléter)',
      employer: body.employer || new URL(body.url).hostname.replace(/^www\.|^careers\.|^jobs\./g, ''),
      location: body.location || '', contractRaw: body.contractRaw || '',
      fetchError: body.title ? null : 'le site ne peut pas lire la page depuis le navigateur',
    };
    manual[id] = job; LS.set(K_MANUAL, manual);
    state[id] = { saved: true, updatedAt: job.firstSeen }; LS.set(K_STATE, state);
    return { job, duplicate: false };
  }
  if ((m = url.match(/^\/api\/manual\/(.+)$/))) {
    const id = decodeURIComponent(m[1]);
    const manual = LS.get(K_MANUAL, {});
    if (!manual[id]) throw new Error('Introuvable');
    if (method === 'DELETE') { delete manual[id]; delete state[id]; LS.set(K_STATE, state); }
    else Object.assign(manual[id], body);
    LS.set(K_MANUAL, manual);
    return manual[id] || { ok: true };
  }
  if (url === '/api/sources') {
    return { sources: [...d.sources, { id: 'manual', employer: 'Ajouts manuels', method: 'URL saisie par vous', status: 'manual', coverage: 'Toute annonce', count: Object.keys(LS.get(K_MANUAL, {})).length }], lastFullSync: d.lastFullSync };
  }
  if (url === '/api/sync' && method === 'POST') { const f = await data(true); return { finishedAt: f.lastFullSync, static: true }; }
  if (url === '/api/sync') return { idle: true };
  throw new Error('Route inconnue');
}

// Sauvegarde / restauration du suivi (pour passer d'un appareil à l'autre).
export function exportTracking() {
  const payload = { exportedAt: new Date().toISOString(), state: LS.get(K_STATE, {}), views: LS.get(K_VIEWS, null), manual: LS.get(K_MANUAL, {}) };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 1)], { type: 'application/json' }));
  a.download = `mon-suivi-${payload.exportedAt.slice(0, 10)}.json`;
  a.click();
}
export async function importTracking(file) {
  const p = JSON.parse(await file.text());
  if (!p.state) throw new Error('Fichier non reconnu');
  LS.set(K_STATE, { ...LS.get(K_STATE, {}), ...p.state });
  LS.set(K_MANUAL, { ...LS.get(K_MANUAL, {}), ...(p.manual || {}) });
  if (p.views) LS.set(K_VIEWS, p.views);
}
