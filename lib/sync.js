// Synchronisation : collecte par source, enrichissement par page de détail, filtrage géographique,
// déduplication et suivi des dates (première détection, dernière présence, clôture).
import { db } from './store.js';
import { SOURCES } from '../sources/index.js';
import { zonesOf } from './classify.js';
import { pool } from './http.js';

const MAX_DETAILS_PER_RUN = 900;
let running = null; // { startedAt, current, done: [], log: [] }

export const syncStatus = () => running;

function sourceState(id) {
  return (db.offers.sources[id] ||= { lastAttempt: null, lastSuccess: null, error: null, count: 0, ignored: {}, log: [] });
}

async function syncSource(src, progress) {
  const st = sourceState(src.id);
  const log = (m) => { st.log.push(m); progress?.(`${src.employer} : ${m}`); };
  st.lastAttempt = new Date().toISOString();
  st.log = [];
  st.ignored ||= {};
  const now = st.lastAttempt;
  let partialErrors = 0;
  try {
    const raw = await src.run(log);
    // Garde-fou : une source qui renvoie soudain 0 offre (maintenance, page d'erreur…) ne doit pas
    // faire retirer toutes ses offres. On signale une erreur et on garde les offres connues.
    if (!raw.length && (st.count || 0) >= 10) {
      throw new Error(`Aucune offre renvoyée alors que la source en comptait ${st.count} : réponse anormale, offres conservées`);
    }
    const existing = db.offers.jobs;
    const kept = [];
    const toDetail = [];

    for (const r of raw) {
      const id = `${src.id}:${r.nativeId}`;
      const prev = existing[id];
      if (r.detailRequired && st.ignored[r.nativeId] && !prev) continue; // déjà vu hors zone
      const merged = { ...(prev || {}), ...Object.fromEntries(Object.entries(r).filter(([, v]) => v !== '' && v != null)) };
      merged.id = id;
      merged.sourceId = src.id;
      merged.sector = src.sector;
      if (r.detailRequired) {
        if (!prev) toDetail.push(merged);
      } else if (src.detail && !prev?.detailFetched && (!src.detailOnlyInZone || zonesOf(merged.location).length)) {
        toDetail.push(merged);
      }
      kept.push(merged);
    }

    const batch = toDetail.slice(0, MAX_DETAILS_PER_RUN);
    if (toDetail.length > batch.length) log(`${toDetail.length - batch.length} pages de détail reportées à la prochaine synchronisation`);
    if (batch.length) log(`Lecture de ${batch.length} pages d'annonce…`);
    await pool(batch, 6, async (job) => {
      try {
        const d = await src.detail(job);
        for (const [k, v] of Object.entries(d)) if (v !== undefined && v !== '' && !(k === 'location' && job.location && !src.detailOverridesLocation && !job.detailRequired)) job[k] = v;
        job.detailFetched = true;
      } catch (e) {
        partialErrors++;
        if (partialErrors <= 3) log(`Détail indisponible (${job.url}) : ${e.message}`);
      }
    });

    let added = 0, active = 0;
    const seen = new Set();
    for (const job of kept) {
      if (job.detailRequired && !job.detailFetched && !existing[job.id]) continue; // détail en échec : on réessaiera
      const zones = zonesOf(job.location);
      if (!zones.length) {
        if (job.detailRequired) st.ignored[job.nativeId] = true;
        continue;
      }
      if (!job.title) continue;
      const expired = src.expireOnValidThrough && job.validThrough && new Date(job.validThrough) < new Date(Date.now() - 86400000);
      if (expired) { if (job.detailRequired) st.ignored[job.nativeId] = true; continue; }
      delete job.needsDetail;
      if (!existing[job.id]) { job.firstSeen = now; added++; }
      job.lastSeen = now;
      job.active = true;
      delete job.closedAt;
      existing[job.id] = job;
      seen.add(job.id);
      active++;
    }
    // Les offres disparues de la source sont marquées clôturées (conservées pour vos candidatures).
    let closed = 0;
    for (const j of Object.values(existing)) {
      if (j.sourceId !== src.id || !j.active || seen.has(j.id)) continue;
      if (!zonesOf(j.location).length) { delete existing[j.id]; continue; } // hors zone (règle affinée), pas une clôture
      j.active = false; j.closedAt = now; closed++;
    }
    st.lastSuccess = now;
    st.count = active;
    st.error = partialErrors ? `${partialErrors} page(s) de détail en erreur (offres réessayées à la prochaine synchronisation)` : null;
    st.lastResult = { added, closed, active };
    log(`${active} offres actives dans vos villes (${added} nouvelles, ${closed} clôturées)`);
  } catch (e) {
    st.error = e.message || String(e);
    log(`Échec : ${st.error}`);
  }
  db.saveOffers();
  return st;
}

/** Lance la synchronisation (toutes les sources connectées ou une seule). */
export function startSync(only) {
  if (running && !running.finishedAt) return running;
  const list = SOURCES.filter((s) => s.status !== 'manual' && (!only || s.id === only));
  running = { startedAt: new Date().toISOString(), current: null, done: [], log: [], total: list.length };
  const progress = (m) => { running.log.push(m); if (running.log.length > 200) running.log.shift(); console.log(`[sync] ${m}`); };
  running.promise = (async () => {
    for (const src of list) {
      running.current = src.employer;
      await syncSource(src, progress);
      running.done.push(src.id);
    }
    running.current = null;
    running.finishedAt = new Date().toISOString();
    db.offers.lastFullSync = only ? db.offers.lastFullSync : running.finishedAt;
    db.saveOffers();
  })();
  return running;
}

// ---------- Synchronisation quotidienne ----------
export function scheduleDaily(hour = Number(process.env.SYNC_HOUR ?? 7)) {
  const next = () => {
    const d = new Date();
    d.setHours(hour, 0, 0, 0);
    if (d <= new Date()) d.setDate(d.getDate() + 1);
    return d;
  };
  const arm = () => {
    const at = next();
    console.log(`[sync] Prochaine synchronisation automatique : ${at.toLocaleString('fr-FR')}`);
    setTimeout(() => { startSync(); arm(); }, at - Date.now());
  };
  arm();
  // Rattrapage si l'ordinateur était éteint à l'heure prévue.
  const last = db.offers.lastFullSync ? new Date(db.offers.lastFullSync) : null;
  if (!last || Date.now() - last > 24 * 3600 * 1000) { console.log('[sync] Dernière synchronisation > 24 h : lancement immédiat'); startSync(); }
}
