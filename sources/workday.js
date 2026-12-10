// Connecteur Workday (API « cxs » des sites myworkdayjobs.com). Utilisé pour UBS.
// Remarque : certains tenants Workday sont protégés par Cloudflare et refusent les adresses IP
// de serveurs (datacenter) ; l'erreur est alors affichée dans l'onglet Sources.
import { getJson } from '../lib/http.js';

const SEARCHES = ['Dublin', 'Luxembourg', 'Switzerland', 'Zurich', 'Geneva', 'Paris', 'London'];

export async function fetchWorkday({ host, tenant, site, employer }, log = () => {}) {
  const found = new Map();
  for (const searchText of SEARCHES) {
    for (let offset = 0; offset < 1000; offset += 20) {
      const res = await (await import('../lib/http.js')).get(`https://${host}/wday/cxs/${tenant}/${site}/jobs`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ appliedFacets: {}, limit: 20, offset, searchText }),
      });
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) throw new Error(`Réponse non JSON de ${host} (protection anti-robot probable)`);
      const data = await res.json();
      for (const p of data.jobPostings || []) {
        const id = p.bulletFields?.[0] || p.externalPath;
        found.set(id, {
          nativeId: id, title: p.title, employer, location: p.locationsText || '',
          url: `https://${host}/en-US/${site}${p.externalPath}`, postedRaw: p.postedOn, needsDetail: true,
        });
      }
      if (offset + 20 >= (data.total || 0)) break;
    }
  }
  log(`${found.size} offres trouvées`);
  return [...found.values()];
}
