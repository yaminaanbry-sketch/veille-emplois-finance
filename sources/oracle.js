// Connecteur Oracle Recruiting Cloud (JPMorgan Chase) : API publique « recruitingCEJobRequisitions »
// utilisée par le site carrières officiel, sans authentification.
import { getJson } from '../lib/http.js';

const QUERIES = [
  { label: 'Ireland', q: 'location=Ireland' },
  { label: 'Luxembourg', q: 'location=Luxembourg' },
  { label: 'Switzerland', q: 'location=Switzerland' },
  { label: 'France', q: 'location=France' },
  { label: 'United Kingdom', q: 'locationId=300000000289276' },
];

export async function fetchOracle({ host, site, employer }, log = () => {}) {
  const found = new Map();
  for (const { q } of QUERIES) {
    for (let offset = 0; offset < 2000; offset += 200) {
      const url = `https://${host}/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=${site},limit=200,offset=${offset},${q},sortBy=POSTING_DATES_DESC`;
      const data = await getJson(url);
      const res = data.items?.[0];
      const list = res?.requisitionList || [];
      for (const r of list) {
        const locs = [r.PrimaryLocation, ...(r.secondaryLocations || []).map((s) => s.Name)].filter(Boolean);
        found.set(r.Id, {
          nativeId: r.Id,
          title: r.Title,
          employer,
          location: [...new Set(locs)].join(' ; '),
          category: [r.JobFunction, r.JobFamily].filter(Boolean).join(' / '),
          contractRaw: [r.ContractType, r.JobType, r.WorkerType, r.JobSchedule].filter(Boolean).join(', '),
          postedAt: r.PostedDate ? new Date(r.PostedDate).toISOString() : null,
          url: `https://${host}/hcmUI/CandidateExperience/en/sites/${site}/job/${r.Id}`,
          description: r.ShortDescriptionStr || '',
        });
      }
      if (offset + list.length >= (res?.TotalJobsCount || 0) || list.length === 0) break;
    }
  }
  log(`${found.size} offres trouvées (avant filtrage par ville)`);
  return [...found.values()];
}

/** Détail d'une offre (description complète) via l'API publique. */
export async function oracleDetail({ host, site }, id) {
  const url = `https://${host}/hcmRestApi/resources/latest/recruitingCEJobRequisitionDetails?expand=all&onlyData=true&finder=ById;Id=%22${id}%22,siteNumber=${site}`;
  const d = (await getJson(url)).items?.[0];
  if (!d) return {};
  const { stripTags } = await import('../lib/http.js');
  const description = stripTags([d.ExternalDescriptionStr, d.ExternalResponsibilitiesStr, d.ExternalQualificationsStr, d.CorporateDescriptionStr].filter(Boolean).join('\n')).slice(0, 8000);
  return {
    description,
    contractRaw: [d.ContractType, d.RequisitionType, d.JobSchedule, d.WorkerType].filter(Boolean).join(', ') || undefined,
    validThrough: d.ExternalPostedEndDate || undefined,
  };
}
