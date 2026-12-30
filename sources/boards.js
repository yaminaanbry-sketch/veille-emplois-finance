// Connecteurs pour les plateformes de recrutement qui publient une API publique officielle
// (« job board API ») : Greenhouse, SmartRecruiters, Ashby, Lever. Beaucoup de hedge funds,
// sociétés de trading, fonds de private equity et fintechs les utilisent.
// Chaque fonction ne renvoie que les offres situées dans vos 5 zones (pré-filtrage).
import { getJson, decode, stripTags } from '../lib/http.js';
import { zonesOf } from '../lib/classify.js';

const inZone = (loc) => zonesOf(loc).length > 0;
const uniq = (parts) => [...new Set(parts.filter(Boolean).map((x) => x.trim()))].join(' ; ');
// Annonces génériques (candidature spontanée, vivier…) : ce ne sont pas de vrais postes.
const GENERIC = /register (your )?interest|we.re hiring|jobs page|general application|speculative|talent (pool|community)|expression of interest|open application|candidature spontan/i;
const iso = (d) => { if (!d) return null; const x = new Date(d); return isNaN(x) ? null : x.toISOString(); };

export async function fetchGreenhouse({ slug, employer }, log = () => {}) {
  const d = await getJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`);
  const all = d.jobs || [];
  const out = [];
  for (const j of all) {
    // Lieu de l'annonce ; les bureaux rattachés ne servent que si le lieu est vague (« Multiple locations »…).
    let location = j.location?.name || '';
    if (!location || /multiple|various|global|hybrid|remote|emea|europe/i.test(location) && !inZone(location)) {
      location = uniq([location, ...(j.offices || []).map((o) => o.location || o.name)]);
    }
    if (!inZone(location) || GENERIC.test(j.title)) continue;
    out.push({
      nativeId: String(j.id), title: j.title, employer, location, url: j.absolute_url,
      postedAt: iso(j.first_published || j.updated_at),
      category: (j.departments || []).map((x) => x.name).join(' / '),
      contractRaw: (j.metadata || []).filter((m) => /employment|contract|type/i.test(m.name || '')).map((m) => [].concat(m.value || []).join(' ')).join(' '),
      description: stripTags(decode(j.content || '')).slice(0, 8000),
    });
  }
  log(`${all.length} offres publiées, ${out.length} dans vos villes`);
  return out;
}

export async function fetchSmartRecruiters({ slug, employer }, log = () => {}) {
  const out = [];
  let total = 0;
  for (let offset = 0; offset < 3000; offset += 100) {
    const d = await getJson(`https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=100&offset=${offset}`);
    total = d.totalFound || 0;
    for (const p of d.content || []) {
      const l = p.location || {};
      const location = l.fullLocation || [l.city, l.region, l.country === 'ie' ? 'Ireland' : l.country === 'gb' ? 'United Kingdom' : l.country === 'fr' ? 'France' : l.country === 'ch' ? 'Switzerland' : l.country === 'lu' ? 'Luxembourg' : l.country].filter(Boolean).join(', ');
      if (!inZone(location) || GENERIC.test(p.name)) continue;
      out.push({
        nativeId: p.id, title: p.name, employer, location, url: `https://jobs.smartrecruiters.com/${slug}/${p.id}`,
        postedAt: iso(p.releasedDate), category: p.function?.label || p.department?.label || '',
        contractRaw: [p.typeOfEmployment?.label, p.experienceLevel?.label].filter(Boolean).join(', '),
        detailUrl: p.ref,
      });
    }
    if (offset + 100 >= total) break;
  }
  log(`${total} offres publiées, ${out.length} dans vos villes`);
  return out;
}

/** Détail SmartRecruiters (description complète) : uniquement pour les offres retenues. */
export async function smartRecruitersDetail(job) {
  if (!job.detailUrl) return {};
  const d = await getJson(job.detailUrl);
  const s = d.jobAd?.sections || {};
  return { description: stripTags([s.jobDescription?.text, s.qualifications?.text, s.additionalInformation?.text].filter(Boolean).join('\n')).slice(0, 8000) };
}

export async function fetchAshby({ slug, employer }, log = () => {}) {
  const d = await getJson(`https://api.ashbyhq.com/posting-api/job-board/${slug}?includeCompensation=true`);
  const all = (d.jobs || []).filter((j) => j.isListed !== false);
  const out = [];
  for (const j of all) {
    const location = uniq([j.location, ...(j.secondaryLocations || []).map((s) => s.location)]);
    if (!inZone(location) || GENERIC.test(j.title)) continue;
    out.push({
      nativeId: j.id, title: j.title, employer, location, url: j.jobUrl || j.applyUrl,
      postedAt: iso(j.publishedAt), category: [j.department, j.team].filter(Boolean).join(' / '),
      contractRaw: j.employmentType || '',
      description: (j.descriptionPlain || stripTags(j.descriptionHtml || '')).slice(0, 8000),
      salaryStructured: j.compensation?.compensationTierSummary || j.compensation?.scrapeableCompensationSalarySummary || undefined,
    });
  }
  log(`${all.length} offres publiées, ${out.length} dans vos villes`);
  return out;
}

export async function fetchLever({ slug, employer }, log = () => {}) {
  const all = await getJson(`https://api.lever.co/v0/postings/${slug}?mode=json`);
  const out = [];
  for (const p of all || []) {
    const location = uniq([p.categories?.location, ...(p.categories?.allLocations || [])]);
    if (!inZone(location) || GENERIC.test(p.text)) continue;
    out.push({
      nativeId: p.id, title: p.text, employer, location, url: p.hostedUrl,
      postedAt: iso(p.createdAt), category: [p.categories?.department, p.categories?.team].filter(Boolean).join(' / '),
      contractRaw: p.categories?.commitment || '', description: (p.descriptionPlain || '').slice(0, 8000),
    });
  }
  log(`${(all || []).length} offres publiées, ${out.length} dans vos villes`);
  return out;
}
