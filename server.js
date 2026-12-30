// Serveur local : API JSON + interface web. Aucune action de candidature n'est jamais effectuée.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './lib/store.js';
import { enrich, ZONES, CONTRACTS, FAMILIES, LEVELS } from './lib/classify.js';
import { SOURCES, SECTORS } from './sources/index.js';
const SECTOR_OF = Object.fromEntries(SOURCES.map((s) => [s.id, s.sector]));
import { startSync, syncStatus, scheduleDaily } from './lib/sync.js';
import { addManual } from './lib/manual.js';

const PORT = Number(process.env.PORT || 3000);
const PUB = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const STATE_FIELDS = ['saved', 'hidden', 'status', 'appliedAt', 'interviews', 'note', 'followUp'];
const MANUAL_FIELDS = ['title', 'employer', 'location', 'contractRaw', 'url', 'postedAt'];

const send = (res, code, data) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(data)); };
const body = (req) => new Promise((ok, ko) => { let b = ''; req.on('data', (c) => { b += c; if (b.length > 1e6) req.destroy(); }); req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch (e) { ko(e); } }); });

function allJobs() {
  const state = db.track.state;
  const out = [];
  for (const j of [...Object.values(db.offers.jobs), ...Object.values(db.track.manual)]) {
    const st = state[j.id];
    if (!j.active && !st) continue; // offre clôturée sans suivi : inutile
    const e = enrich(j);
    e.sector ||= SECTOR_OF[j.sourceId] || 'Ajout manuel';
    if (j.sourceId !== 'manual' && !e.zones.length) continue; // hors de vos 5 villes
    delete e.description; // allège la réponse ; un extrait suffit
    e.snippet = (j.description || '').slice(0, 400);
    e.state = st || {};
    out.push(e);
  }
  return out;
}

function sourcesView() {
  return SOURCES.map((s) => {
    const st = db.offers.sources[s.id] || {};
    return { id: s.id, sector: s.sector, employer: s.employer, site: s.site, method: s.method, coverage: s.coverage, note: s.note, status: s.status || 'connected',
      lastAttempt: st.lastAttempt || null, lastSuccess: st.lastSuccess || null, error: st.error || null, count: st.count || 0, lastResult: st.lastResult, log: st.log || [] };
  }).concat([{ id: 'manual', employer: 'Ajouts manuels', method: 'URL saisie par vous', status: 'manual', coverage: 'Toute annonce', count: Object.keys(db.track.manual).length }]);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    if (p === '/api/jobs' && req.method === 'GET') return send(res, 200, { jobs: allJobs(), lastFullSync: db.offers.lastFullSync || null });
    if (p === '/api/meta') return send(res, 200, { zones: ZONES, contracts: CONTRACTS, families: FAMILIES, levels: LEVELS, sectors: [...SECTORS, 'Ajout manuel'] });
    if (p === '/api/sources') return send(res, 200, { sources: sourcesView(), lastFullSync: db.offers.lastFullSync || null });
    if (p === '/api/sync' && req.method === 'POST') { const { source } = await body(req); const r = startSync(source); return send(res, 202, { ...r, promise: undefined }); }
    if (p === '/api/sync') { const r = syncStatus(); return send(res, 200, r ? { ...r, promise: undefined } : { idle: true }); }
    if (p === '/api/views' && req.method === 'GET') return send(res, 200, db.track.views);
    if (p === '/api/views' && req.method === 'PUT') {
      const v = await body(req);
      if (!Array.isArray(v)) return send(res, 400, { error: 'Liste attendue' });
      db.track.views = v.map((x) => ({ id: String(x.id || Date.now()), name: String(x.name || 'Vue'), keywords: (x.keywords || []).map(String).filter(Boolean), filters: x.filters || {} }));
      db.saveTrack(); return send(res, 200, db.track.views);
    }
    let m;
    if ((m = p.match(/^\/api\/state\/(.+)$/)) && req.method === 'PATCH') {
      const id = decodeURIComponent(m[1]);
      const patch = await body(req);
      const st = (db.track.state[id] ||= {});
      for (const k of STATE_FIELDS) if (k in patch) st[k] = patch[k];
      st.updatedAt = new Date().toISOString();
      db.saveTrack(); return send(res, 200, st);
    }
    if (p === '/api/manual' && req.method === 'POST') return send(res, 201, await addManual(await body(req)));
    if ((m = p.match(/^\/api\/manual\/(.+)$/))) {
      const id = decodeURIComponent(m[1]);
      const job = db.track.manual[id];
      if (!job) return send(res, 404, { error: 'Introuvable' });
      if (req.method === 'PATCH') { const patch = await body(req); for (const k of MANUAL_FIELDS) if (k in patch) job[k] = patch[k]; db.saveTrack(); return send(res, 200, job); }
      if (req.method === 'DELETE') { delete db.track.manual[id]; delete db.track.state[id]; db.saveTrack(); return send(res, 200, { ok: true }); }
    }
    if (p.startsWith('/api/')) return send(res, 404, { error: 'Route inconnue' });
    // Fichiers statiques
    const file = path.join(PUB, p === '/' ? 'index.html' : path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
    if (!file.startsWith(PUB) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(200, { 'Content-Type': TYPES['.html'] }); return fs.createReadStream(path.join(PUB, 'index.html')).pipe(res); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    console.error(e);
    send(res, 500, { error: e.message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Veille emplois finance : http://localhost:${PORT}`);
  if (process.env.NO_SCHEDULE !== '1') scheduleDaily();
});
