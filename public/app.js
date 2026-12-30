// Interface : Nouvelles offres, Mes candidatures, Sources. Aucune candidature n'est envoyée par l'appli :
// les liens ouvrent l'annonce officielle et c'est vous qui postulez.

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s = '') => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'jamais');
const today = () => new Date().toISOString().slice(0, 10);
// En mode site statique (GitHub Pages), window.STATIC est défini et les données sont gérées dans le navigateur.
const STATIC = !!window.STATIC;
const staticMod = STATIC ? await import('./static-api.js') : null;
const serverApi = async (url, opts = {}) => {
  const r = await fetch(url, { ...opts, headers: { 'Content-Type': 'application/json' }, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Erreur ${r.status}`);
  return data;
};
const api = STATIC ? staticMod.staticApi : serverApi;

const STATUSES = [
  ['', 'À postuler'], ['envoyee', 'Candidature envoyée'], ['entretien', 'Entretiens en cours'],
  ['offre', 'Offre reçue'], ['refusee', 'Refusée'], ['abandon', 'Abandonnée'],
];
const statusLabel = (s) => (STATUSES.find(([k]) => k === (s || '')) || STATUSES[0])[1];

const S = {
  jobs: [], meta: null, views: [], lastFullSync: null,
  view: localStorage.getItem('view') || 'all',
  f: JSON.parse(localStorage.getItem('filters') || 'null') || { q: '', since: 'all', zones: [], families: [], levels: [], contracts: [], employers: [], showHidden: false, sort: 'firstSeen' },
};
for (const k of ['zones', 'families', 'levels', 'contracts', 'employers', 'sectors']) S.f[k] ||= [];
const saveFilters = () => { localStorage.setItem('filters', JSON.stringify(S.f)); localStorage.setItem('view', S.view); };

async function loadAll() {
  const [j, meta, views] = await Promise.all([api('/api/jobs'), S.meta || api('/api/meta'), api('/api/views')]);
  S.jobs = j.jobs; S.lastFullSync = j.lastFullSync; S.meta = meta; S.views = views;
  $('#sync-info').textContent = `${STATIC ? 'Offres mises à jour le' : 'Dernière synchro complète :'} ${fmtDateTime(S.lastFullSync)}`;
  updateDueBadge();
}

// ---------- Filtrage ----------
const inView = (job, view) => {
  if (!view) return true;
  const hay = norm(`${job.title} ${job.category || ''}`);
  const kwOk = !view.keywords?.length || view.keywords.some((k) => hay.includes(norm(k)));
  return kwOk && passFilters(job, view.filters || {}, true);
};

function passFilters(job, f, partial = false) {
  if (f.zones?.length && !job.zones.some((z) => f.zones.includes(z))) return false;
  if (f.sectors?.length && !f.sectors.includes(job.sector)) return false;
  if (f.families?.length && !job.families.tags.some((t) => f.families.includes(t))) return false;
  if (f.levels?.length && !f.levels.includes(job.level)) return false;
  if (f.contracts?.length && !f.contracts.includes(job.contract)) return false;
  if (f.employers?.length && !f.employers.includes(job.employer.split(' (')[0])) return false;
  if (partial) return true;
  if (!f.showHidden && job.state.hidden) return false;
  if (f.since && f.since !== 'all') {
    const days = { '1': 1, '7': 7, '30': 30 }[f.since];
    if (Date.now() - new Date(job.firstSeen) > days * 86400000) return false;
  }
  if (f.q) {
    const hay = norm(`${job.title} ${job.employer} ${job.location} ${job.category || ''} ${job.snippet || ''}`);
    if (!norm(f.q).split(/\s+/).filter(Boolean).every((w) => hay.includes(w))) return false;
  }
  return true;
}

const currentView = () => S.views.find((v) => v.id === S.view);
function baseList() {
  let list = S.jobs.filter((j) => j.active);
  if (S.view === 'featured') list = list.filter((j) => j.match.reasons.length);
  else if (S.view !== 'all') list = list.filter((j) => inView(j, currentView()));
  return list;
}

function sortJobs(list) {
  const by = S.f.sort;
  const day = (d) => (d || '').slice(0, 10);
  const keys = (j) => by === 'posted' ? [j.postedAt || j.firstSeen || '', j.firstSeen || '']
    : by === 'match' ? [String(j.match.score + 50).padStart(3, '0'), j.postedAt || '']
    : [day(j.firstSeen), j.postedAt || j.firstSeen || ''];
  return list.sort((a, b) => { const ka = keys(a), kb = keys(b); for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] < kb[i] ? 1 : -1; return 0; });
}

// ---------- Rendu : carte d'offre ----------
const isNew = (j) => Date.now() - new Date(j.firstSeen) < 48 * 3600 * 1000;

function jobCard(j, { compact = false } = {}) {
  const st = j.state || {};
  const showElig = ['Stage', 'Alternance', 'V.I.E.', 'Graduate programme'].includes(j.contract);
  const salary = j.salaryStructured || j.info?.salary;
  const info = [
    salary && `<div><span class="k">Rémunération :</span> ${esc(salary)}</div>`,
    j.info?.visa && `<div><span class="k">Visa / autorisation de travail :</span> ${esc(j.info.visa)}</div>`,
    showElig && j.info?.eligibility && `<div><span class="k">Éligibilité :</span> ${esc(j.info.eligibility)}</div>`,
  ].filter(Boolean).join('');
  return `
  <article class="job ${j.match.reasons.length ? 'feat' : ''} ${st.hidden ? 'dim' : ''}" data-id="${esc(j.id)}">
    <div class="head">
      <div>
        <h3><a href="${esc(j.url)}" target="_blank" rel="noopener noreferrer">${esc(j.title)}</a></h3>
        <div class="sub"><b>${esc(j.employer)}</b> · ${esc(j.location || 'Lieu non précisé')}</div>
        <div class="chips">
          ${isNew(j) ? '<span class="chip new">Nouveau</span>' : ''}
          ${!j.active ? '<span class="chip closed">Retirée du site</span>' : ''}
          ${j.sector ? `<span class="chip type">${esc(j.sector)}</span>` : ''}
          <span class="chip contract">${esc(j.contract)}</span>
          <span class="chip">${esc(j.families.primary)}</span>
          ${!['Non précisé', 'Stage / alternance'].includes(j.level) ? `<span class="chip">${esc(j.level)}</span>` : ''}
          ${st.status ? `<span class="chip status">${esc(statusLabel(st.status))}</span>` : ''}
        </div>
      </div>
      <div class="actions">
        <a class="open" href="${esc(j.url)}" target="_blank" rel="noopener noreferrer">Voir l’annonce ↗</a>
        <button class="star ${st.saved ? 'on' : ''}" data-act="save" title="Enregistrer">${st.saved ? '★ Enregistrée' : '☆ Enregistrer'}</button>
        ${compact ? '' : `<button data-act="hide">${st.hidden ? 'Réafficher' : 'Masquer'}</button>`}
        ${st.status ? '' : '<button data-act="applied" title="Vous avez postulé vous-même sur le site de l’employeur">Candidature envoyée</button>'}
      </div>
    </div>
    ${j.match.reasons.length ? `<div class="why"><b>★ Pourquoi pour vous :</b> ${j.match.reasons.map(esc).join(' · ')}</div>` : ''}
    ${info ? `<div class="info">${info}</div>` : ''}
    <div class="dates">${j.postedAt ? `Publiée le ${fmtDate(j.postedAt)} · ` : 'Date de publication non indiquée · '}Détectée le ${fmtDate(j.firstSeen)}${j.ref || j.nativeId ? ` · Réf. ${esc(j.ref || j.nativeId)}` : ''}${j.closedAt ? ` · retirée le ${fmtDate(j.closedAt)}` : ''}</div>
  </article>`;
}

async function setState(id, patch) {
  const job = S.jobs.find((j) => j.id === id);
  const st = await api(`/api/state/${encodeURIComponent(id)}`, { method: 'PATCH', body: patch });
  if (job) job.state = st;
  updateDueBadge();
  return st;
}

async function onJobAction(e) {
  const btn = e.target.closest('button[data-act]');
  if (!btn) return;
  const id = btn.closest('[data-id]').dataset.id;
  const job = S.jobs.find((j) => j.id === id);
  const st = job.state || {};
  if (btn.dataset.act === 'save') await setState(id, { saved: !st.saved });
  if (btn.dataset.act === 'hide') await setState(id, { hidden: !st.hidden });
  if (btn.dataset.act === 'applied') await setState(id, { status: 'envoyee', appliedAt: st.appliedAt || today(), saved: true });
  render();
}

// ---------- Page : Nouvelles offres ----------
function countBy(list, fn) {
  const m = {};
  for (const j of list) for (const k of [].concat(fn(j))) m[k] = (m[k] || 0) + 1;
  return m;
}

function checkGroup(title, key, values, counts) {
  return `<h4>${title}</h4>` + values.map((v) => `
    <label><input type="checkbox" data-f="${key}" value="${esc(v)}" ${S.f[key].includes(v) ? 'checked' : ''}> ${esc(v)} <span class="count">${counts[v] || 0}</span></label>`).join('');
}

function pageNew() {
  const base = baseList();
  const visible = sortJobs(base.filter((j) => passFilters(j, S.f)));
  const employers = [...new Set(S.jobs.map((j) => j.employer.split(' (')[0]))].sort();
  const tabs = [['all', 'Toutes les offres', S.jobs.filter((j) => j.active).length], ['featured', '★ Mises en avant pour votre profil', S.jobs.filter((j) => j.active && j.match.reasons.length).length],
    ...S.views.map((v) => [v.id, v.name, S.jobs.filter((j) => j.active && inView(j, v)).length])];
  const m = S.meta;
  $('#app').innerHTML = `
  <div class="layout">
    <aside class="filters">
      <h4>Recherche</h4>
      <input type="search" id="q" placeholder="Mot-clé, employeur, ville…" value="${esc(S.f.q)}">
      <h4>Détectées depuis</h4>
      <div class="seg">${[['1', '24 h'], ['7', '7 jours'], ['30', '30 jours'], ['all', 'Toutes']].map(([k, l]) => `<button data-since="${k}" class="${S.f.since === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      ${checkGroup('Localisation', 'zones', m.zones, countBy(base, (j) => j.zones))}
      ${checkGroup('Type', 'sectors', (m.sectors || []).filter((s) => base.some((j) => j.sector === s)), countBy(base, (j) => j.sector))}
      ${checkGroup('Type de contrat', 'contracts', m.contracts, countBy(base, (j) => j.contract))}
      ${checkGroup('Expérience demandée', 'levels', m.levels, countBy(base, (j) => j.level))}
      ${checkGroup('Métier', 'families', m.families, countBy(base, (j) => j.families.tags))}
      ${checkGroup('Employeur', 'employers', employers, countBy(base, (j) => j.employer.split(' (')[0]))}
      <h4>Affichage</h4>
      <label><input type="checkbox" id="showHidden" ${S.f.showHidden ? 'checked' : ''}> Afficher les offres masquées</label>
      <p><button class="link" id="reset">Réinitialiser les filtres</button></p>
    </aside>
    <section>
      <div class="tabs">
        ${tabs.map(([id, name, n]) => `<button class="tab ${S.view === id ? 'on' : ''}" data-view="${esc(id)}">${esc(name)}<span class="n">${n}</span></button>`).join('')}
        <button class="link" id="edit-views">Modifier les vues…</button>
      </div>
      ${S.view !== 'all' && S.view !== 'featured' && currentView() ? `<p class="muted small">Mots-clés de la vue (recherchés dans l’intitulé) : ${currentView().keywords.map(esc).join(', ') || '—'}</p>` : ''}
      ${S.view === 'featured' ? '<p class="muted small">Offres dont l’intitulé ou la description recoupent votre profil (Fund Risk, Investment Compliance, gestion d’actifs, passerelles vers l’investissement et le client), à un niveau junior ou confirmé.</p>' : ''}
      <div class="toolbar">
        <strong>${visible.length} offre${visible.length > 1 ? 's' : ''}</strong>
        <label class="small">Trier par
          <select id="sort">
            <option value="firstSeen" ${S.f.sort === 'firstSeen' ? 'selected' : ''}>Date de première détection</option>
            <option value="posted" ${S.f.sort === 'posted' ? 'selected' : ''}>Date de publication</option>
            <option value="match" ${S.f.sort === 'match' ? 'selected' : ''}>Pertinence pour mon profil</option>
          </select>
        </label>
      </div>
      <div id="list">${visible.length ? visible.slice(0, 300).map((j) => jobCard(j)).join('') : `<div class="empty">${S.jobs.length ? 'Aucune offre ne correspond à ces filtres.' : 'Aucune offre pour l’instant : cliquez sur « Actualiser ».'}</div>`}
      ${visible.length > 300 ? `<p class="muted">300 premières offres affichées sur ${visible.length} : affinez les filtres.</p>` : ''}</div>
    </section>
  </div>`;

  $('#q').addEventListener('input', debounce((e) => { S.f.q = e.target.value; saveFilters(); rerenderKeepFocus(); }, 250));
  $('#app').querySelectorAll('[data-since]').forEach((b) => b.onclick = () => { S.f.since = b.dataset.since; saveFilters(); render(); });
  $('#app').querySelectorAll('input[data-f]').forEach((c) => c.onchange = () => {
    const k = c.dataset.f; S.f[k] = c.checked ? [...S.f[k], c.value] : S.f[k].filter((v) => v !== c.value); saveFilters(); render();
  });
  $('#showHidden').onchange = (e) => { S.f.showHidden = e.target.checked; saveFilters(); render(); };
  $('#sort').onchange = (e) => { S.f.sort = e.target.value; saveFilters(); render(); };
  $('#reset').onclick = () => { S.f = { q: '', since: 'all', zones: [], families: [], levels: [], contracts: [], employers: [], sectors: [], showHidden: false, sort: S.f.sort }; saveFilters(); render(); };
  $('#app').querySelectorAll('[data-view]').forEach((b) => b.onclick = () => { S.view = b.dataset.view; saveFilters(); render(); });
  $('#edit-views').onclick = openViewsEditor;
  $('#list').onclick = onJobAction;
}

function rerenderKeepFocus() {
  const pos = $('#q').selectionStart;
  render();
  const q = $('#q'); q.focus(); q.setSelectionRange(pos, pos);
}
function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

// ---------- Éditeur des vues enregistrées ----------
function openViewsEditor() {
  const dlg = $('#dlg-views');
  const draw = () => {
    $('#views-form').innerHTML = `
      <h2 style="margin-top:0">Vues enregistrées</h2>
      <p class="muted small">Une offre apparaît dans une vue si son intitulé contient au moins un des mots-clés (un par ligne, sans tenir compte des accents ni des majuscules). Vous pouvez aussi y attacher les filtres actuellement cochés (localisation, contrat, expérience, métier, employeur).</p>
      ${S.views.map((v, i) => `
        <div class="view-edit" data-i="${i}">
          <input type="text" data-k="name" value="${esc(v.name)}">
          <textarea data-k="keywords">${esc(v.keywords.join('\n'))}</textarea>
          <div class="form-row small" style="margin-top:6px">
            <span class="muted">Filtres attachés : ${describeFilters(v.filters)}</span>
            <button type="button" data-act="attach">Attacher les filtres actuels</button>
            <button type="button" data-act="detach">Retirer les filtres</button>
            <button type="button" data-act="del" style="margin-left:auto">Supprimer la vue</button>
          </div>
        </div>`).join('')}
      <div class="form-row">
        <button type="button" id="add-view">+ Nouvelle vue</button>
        <span style="flex:1"></span>
        <button value="cancel">Annuler</button>
        <button type="button" class="primary" id="save-views">Enregistrer</button>
      </div>`;
  };
  const collect = () => {
    $('#views-form').querySelectorAll('.view-edit').forEach((el) => {
      const v = S.views[+el.dataset.i];
      v.name = $('[data-k=name]', el).value.trim() || 'Vue';
      v.keywords = $('[data-k=keywords]', el).value.split('\n').map((s) => s.trim()).filter(Boolean);
    });
  };
  const backup = JSON.parse(JSON.stringify(S.views));
  draw();
  $('#views-form').onclick = async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.value === 'cancel') { S.views = backup; return; }
    e.preventDefault();
    collect();
    const i = +b.closest('.view-edit')?.dataset.i;
    if (b.dataset.act === 'attach') S.views[i].filters = { zones: [...S.f.zones], sectors: [...S.f.sectors], contracts: [...S.f.contracts], levels: [...S.f.levels], families: [...S.f.families], employers: [...S.f.employers] };
    if (b.dataset.act === 'detach') S.views[i].filters = {};
    if (b.dataset.act === 'del' && confirm(`Supprimer la vue « ${S.views[i].name} » ?`)) S.views.splice(i, 1);
    if (b.id === 'add-view') S.views.push({ id: 'v' + Date.now().toString(36), name: 'Nouvelle vue', keywords: [], filters: {} });
    if (b.id === 'save-views') { S.views = await api('/api/views', { method: 'PUT', body: S.views }); dlg.close(); render(); return; }
    draw();
  };
  dlg.showModal();
}
function describeFilters(f = {}) {
  const parts = ['zones', 'sectors', 'contracts', 'levels', 'families', 'employers'].flatMap((k) => f[k] || []);
  return parts.length ? esc(parts.join(', ')) : 'aucun';
}

// ---------- Page : Mes candidatures ----------
function updateDueBadge() {
  const n = S.jobs.filter((j) => j.state.followUp && j.state.followUp <= today() && !['refusee', 'abandon', 'offre'].includes(j.state.status)).length;
  const b = $('#due-badge'); b.hidden = !n; b.textContent = n;
}

function pageApplications() {
  const tracked = S.jobs.filter((j) => j.state.saved || j.state.status);
  const due = tracked.filter((j) => j.state.followUp && j.state.followUp <= today() && !['refusee', 'abandon', 'offre'].includes(j.state.status));
  const groups = STATUSES.map(([k, label]) => [k, label, tracked.filter((j) => (j.state.status || '') === k).sort((a, b) => (b.state.updatedAt || '').localeCompare(a.state.updatedAt || ''))]);
  $('#app').innerHTML = `
    <div class="card">
      <h2>Ajouter une offre à partir de son URL</h2>
      <form id="manual" class="form-row">
        <input type="url" name="url" required placeholder="https://… (lien de l’annonce)">
        <input type="text" name="title" placeholder="Intitulé${STATIC ? '' : ' (facultatif)'}">
        <input type="text" name="employer" placeholder="Employeur (facultatif)">
        <input type="text" name="location" placeholder="Ville (facultatif)">
        <button class="primary">Ajouter</button>
      </form>
      ${STATIC ? '<p class="muted small">Indiquez l’intitulé, l’employeur et la ville : sur la version site, la page de l’annonce ne peut pas être lue automatiquement. L’appli ne postule jamais à votre place.</p>' : ''}
      <p class="muted small" ${STATIC ? 'hidden' : ''}>L’appli lit la page pour récupérer l’intitulé, l’employeur et le lieu quand l’annonce les publie ; sinon, complétez les champs. Elle ne postule jamais à votre place.</p>
      <div id="manual-msg"></div>
    </div>
    ${STATIC ? `<div class="card"><h2>Sauvegarde de votre suivi</h2>
      <p class="muted small">Votre suivi (offres enregistrées, candidatures, notes, relances, entretiens) est enregistré uniquement dans ce navigateur, sur cet appareil. Exportez-le pour le sauvegarder ou le transférer sur un autre appareil.</p>
      <div class="form-row"><button id="btn-export">Exporter mon suivi</button>
      <label class="small"><input type="file" id="file-import" accept="application/json" hidden><span class="link" style="cursor:pointer;color:var(--accent)">Importer un fichier de suivi…</span></label></div></div>` : ''}
    ${due.length ? `<div class="alert warn"><b>${due.length} relance${due.length > 1 ? 's' : ''} à faire :</b> ${due.map((j) => esc(`${j.title} (${j.employer})`)).join(' · ')}</div>` : ''}
    ${tracked.length ? '' : '<div class="empty">Aucune offre suivie. Enregistrez une offre (☆) depuis « Nouvelles offres » ou ajoutez-en une par URL.</div>'}
    ${groups.filter(([, , l]) => l.length).map(([k, label, list]) => `
      <div class="group-title">${label} (${list.length})</div>
      <div class="card">${list.map(trackRow).join('')}</div>`).join('')}`;

  if (STATIC) {
    $('#btn-export').onclick = () => staticMod.exportTracking();
    $('#file-import').onchange = async (e) => {
      try { await staticMod.importTracking(e.target.files[0]); await loadAll(); render(); alert('Suivi importé.'); }
      catch (err) { alert(`Import impossible : ${err.message}`); }
    };
  }
  $('#manual').onsubmit = async (e) => {
    e.preventDefault();
    const fd = Object.fromEntries(new FormData(e.target));
    const msg = $('#manual-msg');
    msg.innerHTML = STATIC ? '' : '<p class="muted">Lecture de la page…</p>';
    try {
      const r = await api('/api/manual', { method: 'POST', body: fd });
      if (r.duplicate) {
        await setState(r.job.id, { saved: true });
        msg.innerHTML = `<div class="alert ok">Cette offre était déjà connue (${esc(r.job.title)}) : elle a été ajoutée à vos offres enregistrées.</div>`;
      } else {
        msg.innerHTML = `<div class="alert ${r.job.fetchError ? 'warn' : 'ok'}">Offre ajoutée : ${esc(r.job.title)}${r.job.fetchError ? ` — la page n’a pas pu être lue (${esc(r.job.fetchError)}), complétez les informations ci-dessous.` : ''}</div>`;
      }
      await loadAll();
      const keep = msg.innerHTML; render(); $('#manual-msg').innerHTML = keep;
    } catch (err) { msg.innerHTML = `<div class="alert bad">${esc(err.message)}</div>`; }
  };
  $('#app').addEventListener('change', onTrackChange);
  $('#app').addEventListener('click', onTrackClick);
}

function trackRow(j) {
  const st = j.state;
  const ivs = st.interviews || [];
  const manual = j.sourceId === 'manual';
  const isDue = st.followUp && st.followUp <= today() && !['refusee', 'abandon', 'offre'].includes(st.status);
  return `
  <div class="track" data-id="${esc(j.id)}">
    <div>
      <h3 style="margin:0;font-size:15px"><a href="${esc(j.url)}" target="_blank" rel="noopener noreferrer">${esc(j.title)}</a></h3>
      <div class="muted">${esc(j.employer)} · ${esc(j.location || 'Lieu non précisé')}</div>
      <div class="chips"><span class="chip contract">${esc(j.contract)}</span>${!j.active ? '<span class="chip closed">Retirée du site</span>' : ''}${manual ? '<span class="chip">Ajout manuel</span>' : ''}</div>
      <div class="dates">${j.postedAt ? `Publiée le ${fmtDate(j.postedAt)} · ` : ''}Détectée le ${fmtDate(j.firstSeen)}</div>
      ${manual ? `<details style="margin-top:6px"><summary>Modifier les informations</summary>
        <div class="form-row" style="margin-top:6px">
          ${['title', 'employer', 'location', 'contractRaw'].map((k) => `<input type="text" data-manual="${k}" value="${esc(j[k === 'contractRaw' ? 'contractRaw' : k] || '')}" placeholder="${{ title: 'Intitulé', employer: 'Employeur', location: 'Ville', contractRaw: 'Contrat (CDI, Stage…)' }[k]}">`).join('')}
          <button data-act="del-manual">Supprimer</button>
        </div></details>` : ''}
    </div>
    <div class="fields">
      <label>Statut
        <select data-s="status">${STATUSES.map(([k, l]) => `<option value="${k}" ${(st.status || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      </label>
      <label>Candidature envoyée le <input type="date" data-s="appliedAt" value="${esc(st.appliedAt || '')}"></label>
      <label>Date de relance ${isDue ? '<span class="due">· à faire</span>' : ''}<input type="date" data-s="followUp" value="${esc(st.followUp || '')}"></label>
      <label class="wide">Note <textarea data-s="note" placeholder="Contact, points clés, prochaine étape…">${esc(st.note || '')}</textarea></label>
      <div class="wide">
        <div class="small muted">Entretiens</div>
        ${ivs.map((iv, i) => `
          <div class="iv" data-iv="${i}">
            <input type="date" data-iv-k="date" value="${esc(iv.date || '')}">
            <input type="text" data-iv-k="type" value="${esc(iv.type || '')}" placeholder="Type (RH, manager, case study…)">
            <input type="text" data-iv-k="notes" value="${esc(iv.notes || '')}" placeholder="Notes / interlocuteur">
            <button data-act="del-iv" title="Supprimer">✕</button>
          </div>`).join('')}
        <div class="form-row" style="margin-top:6px">
          <button data-act="add-iv">+ Ajouter un entretien</button>
          <span style="flex:1"></span>
          <button data-act="untrack" class="small">Retirer du suivi</button>
        </div>
      </div>
    </div>
  </div>`;
}

async function onTrackChange(e) {
  const row = e.target.closest('.track'); if (!row) return;
  const id = row.dataset.id;
  const job = S.jobs.find((j) => j.id === id);
  const el = e.target;
  if (el.dataset.s) {
    const patch = { [el.dataset.s]: el.value || null };
    if (el.dataset.s === 'status' && el.value === 'envoyee' && !job.state.appliedAt) patch.appliedAt = today();
    if (el.dataset.s === 'status' && el.value === 'entretien' && !(job.state.interviews || []).length) patch.interviews = [{ date: '', type: '', notes: '' }];
    await setState(id, patch);
    if (el.dataset.s === 'status' || patch.interviews) render();
  } else if (el.dataset.ivK) {
    const i = +el.closest('[data-iv]').dataset.iv;
    const ivs = [...(job.state.interviews || [])];
    ivs[i] = { ...ivs[i], [el.dataset.ivK]: el.value };
    await setState(id, { interviews: ivs });
  } else if (el.dataset.manual) {
    await api(`/api/manual/${encodeURIComponent(id)}`, { method: 'PATCH', body: { [el.dataset.manual]: el.value } });
    await loadAll(); render();
  }
}

async function onTrackClick(e) {
  const b = e.target.closest('button[data-act]'); if (!b) return;
  const row = b.closest('.track'); if (!row) return;
  const id = row.dataset.id;
  const job = S.jobs.find((j) => j.id === id);
  const ivs = [...(job.state.interviews || [])];
  if (b.dataset.act === 'add-iv') { ivs.push({ date: '', type: '', notes: '' }); await setState(id, { interviews: ivs, status: ['', 'envoyee', undefined, null].includes(job.state.status) ? 'entretien' : job.state.status }); }
  if (b.dataset.act === 'del-iv') { ivs.splice(+b.closest('[data-iv]').dataset.iv, 1); await setState(id, { interviews: ivs }); }
  if (b.dataset.act === 'untrack' && confirm('Retirer cette offre de votre suivi ? Vos notes seront effacées.')) await setState(id, { saved: false, status: null, appliedAt: null, followUp: null, note: null, interviews: [] });
  if (b.dataset.act === 'del-manual' && confirm('Supprimer cette offre ajoutée manuellement ?')) { await api(`/api/manual/${encodeURIComponent(id)}`, { method: 'DELETE' }); await loadAll(); }
  render();
}

// ---------- Page : Sources ----------
async function pageSources() {
  const { sources } = await api('/api/sources');
  $('#app').innerHTML = `
    <div class="card">
      <h2>Où l’appli cherche</h2>
      <p class="muted">Collecte limitée aux annonces situées à <b>Dublin, Luxembourg, en Suisse, à Paris (et petite couronne) et à Londres</b>. Seules des sources publiques officielles des employeurs sont utilisées (flux RSS, API ou sitemap publiés par leur site carrières). Une offre est identifiée par sa source et sa référence officielle : deux postes distincts portant le même intitulé restent séparés, et une même annonce publiée en plusieurs langues ou dans plusieurs flux n’apparaît qu’une fois. Une offre qui disparaît du site est marquée « retirée » et reste visible dans vos candidatures si vous la suiviez.</p>
      <p class="muted">${STATIC ? `Les offres sont collectées automatiquement chaque jour vers 7 h (heure de Dublin)${window.REPO_ACTIONS_URL ? `. Pour lancer une collecte tout de suite : <a href="${esc(window.REPO_ACTIONS_URL)}" target="_blank" rel="noopener">GitHub → Run workflow</a>` : ''}. « Actualiser » recharge les dernières données.` : 'Synchronisation automatique chaque jour (7 h par défaut, tant que l’appli tourne) et à la demande avec « Actualiser ».'}</p>
    </div>
    <table class="src">
      <thead><tr><th>Type</th><th>Source</th><th>État</th><th>Offres actives</th><th>Dernière tentative</th><th>Dernier succès</th><th>Méthode et couverture</th><th></th></tr></thead>
      <tbody>${sources.map((s) => {
        const state = s.status === 'manual' ? (s.id === 'manual' ? '<span class="st-ok">Actif</span>' : '<span class="st-off">Non connectée</span>') : s.error && s.lastSuccess !== s.lastAttempt ? '<span class="st-err">Erreur</span>' : s.error ? '<span class="st-err">Partiel</span>' : s.lastSuccess ? '<span class="st-ok">OK</span>' : '<span class="st-off">Jamais synchronisée</span>';
        return `<tr>
          <td class="small muted">${esc(s.sector || '')}</td>
          <td><b>${esc(s.employer)}</b>${s.site ? `<br><a class="small" href="${esc(s.site)}" target="_blank" rel="noopener">${esc(s.site.replace(/^https:\/\//, ''))}</a>` : ''}</td>
          <td>${state}${s.error ? `<div class="small" style="color:var(--bad)">${esc(s.error)}</div>` : ''}${s.note ? `<div class="small muted">${esc(s.note)}</div>` : ''}</td>
          <td>${s.count ?? 0}${s.lastResult ? `<div class="small muted">+${s.lastResult.added} nouvelles, ${s.lastResult.closed} retirées</div>` : ''}</td>
          <td class="small">${s.status === 'manual' ? '—' : fmtDateTime(s.lastAttempt)}</td>
          <td class="small">${s.status === 'manual' ? '—' : fmtDateTime(s.lastSuccess)}</td>
          <td class="small">${esc(s.method)}<br><span class="muted">${esc(s.coverage)}</span>${s.log?.length ? `<details><summary>Journal</summary>${s.log.map((l) => `<div>${esc(l)}</div>`).join('')}</details>` : ''}</td>
          <td>${s.status === 'manual' || STATIC ? '' : `<button data-sync="${esc(s.id)}">Synchroniser</button>`}</td>
        </tr>`;
      }).join('')}</tbody>
    </table>`;
  $('#app').querySelectorAll('[data-sync]').forEach((b) => b.onclick = () => runSync(b.dataset.sync));
}

// ---------- Synchronisation ----------
async function runSync(source) {
  const btn = $('#btn-sync');
  btn.disabled = true;
  const bar = $('#sync-progress');
  bar.hidden = false;
  try {
    const first = await api('/api/sync', { method: 'POST', body: source ? { source } : {} });
    let st = first;
    if (!first.static) do {
      await new Promise((r) => setTimeout(r, 1500));
      st = await api('/api/sync');
      bar.textContent = `Synchronisation en cours${st.current ? ` : ${st.current}` : ''} (${st.done?.length || 0}/${st.total || '?'}) — ${st.log?.at(-1) || ''}`;
    } while (st && !st.finishedAt && !st.idle);
    await loadAll();
    bar.textContent = STATIC ? `Données rechargées : offres collectées le ${fmtDateTime(S.lastFullSync)}.` : 'Synchronisation terminée.';
    setTimeout(() => (bar.hidden = true), 4000);
    render();
  } catch (e) {
    bar.textContent = `Erreur : ${e.message}`;
  } finally { btn.disabled = false; }
}
$('#btn-sync').onclick = () => runSync();

// ---------- Routage ----------
function render() {
  const route = (location.hash.match(/^#\/(\w+)/) || [])[1] || 'nouvelles';
  document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === route));
  const app = $('#app');
  const fresh = app.cloneNode(false); app.replaceWith(fresh); // supprime les anciens écouteurs
  if (route === 'candidatures') pageApplications();
  else if (route === 'sources') pageSources();
  else pageNew();
}
window.addEventListener('hashchange', render);

(async () => {
  await loadAll();
  render();
  // Si une synchronisation (automatique) tourne déjà, on affiche sa progression.
  const st = await api('/api/sync');
  if (st && !st.idle && !st.finishedAt) runSync();
})();
