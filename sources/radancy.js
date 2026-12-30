// Connecteur Radancy (TalentBrew) : moteur de recherche officiel des sites carrières
// jobs.citi.com et careers.blackrock.com, filtré par pays (identifiants GeoNames).
import { getJson, decode, stripTags } from '../lib/http.js';

const COUNTRIES = { 2963597: 'Ireland', 2960313: 'Luxembourg', 2658434: 'Switzerland', 3017382: 'France', 2635167: 'United Kingdom' };

function parseResults(html, base) {
  // Chaque offre commence par un lien /job/… portant data-job-id ; le bloc s'arrête à l'offre suivante.
  // (La structure varie selon les sites : <li> chez Citi/BlackRock, <div> chez Barclays.)
  const out = [];
  const anchors = [...html.matchAll(/<a\b[^>]*href="(\/job\/[^"]+)"[^>]*data-job-id="(\d+)"[^>]*>([\s\S]*?)<\/a>/g)];
  anchors.forEach((m, i) => {
    const [, href, id, inner] = m;
    const end = i + 1 < anchors.length ? anchors[i + 1].index : html.length;
    const block = html.slice(m.index, end);
    const title = stripTags((inner.match(/<h\d[^>]*>([\s\S]*?)<\/h\d>/) || [, inner])[1]);
    const location = stripTags((block.match(/class="[^"]*location[^"]*"[^>]*>([\s\S]*?)<\/(?:span|div)>/) || [])[1] || '');
    const date = (block.match(/class="[^"]*date[^"]*"[^>]*>([^<]*)</) || [])[1]?.trim();
    out.push({ nativeId: id, title: decode(title), location, url: base + href, postedRaw: date });
  });
  return out;
}

export async function fetchRadancy({ base, employer }, log = () => {}) {
  const found = new Map();
  for (const [geo, country] of Object.entries(COUNTRIES)) {
    for (let page = 1; page <= 30; page++) {
      const qs = new URLSearchParams({
        CurrentPage: page, RecordsPerPage: 100, SearchResultsModuleName: 'Search Results', SearchFiltersModuleName: 'Search Filters', SearchType: 5,
        'FacetFilters[0].ID': geo, 'FacetFilters[0].FacetType': 2, 'FacetFilters[0].Display': country, 'FacetFilters[0].IsApplied': 'true',
      });
      const data = await getJson(`${base}/search-jobs/results?${qs}`, { headers: { 'X-Requested-With': 'XMLHttpRequest' } });
      const html = data.results || '';
      const items = parseResults(html, base);
      for (const it of items) found.set(it.nativeId, { ...it, location: it.location || country });
      const pages = +((html.match(/data-total-pages="(\d+)"/) || [])[1] || 1);
      if (page >= pages || !items.length) break;
    }
  }
  log(`${found.size} offres dans les 5 pays`);
  return [...found.values()].map((it) => {
    let postedAt = null;
    const d = it.postedRaw?.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/); // format MM/DD/YYYY
    if (d) postedAt = new Date(Date.UTC(+d[3], +d[1] - 1, +d[2])).toISOString();
    return { nativeId: it.nativeId, title: it.title, employer, location: it.location, url: it.url, postedAt, needsDetail: true };
  });
}
