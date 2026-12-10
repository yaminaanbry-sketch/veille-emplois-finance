// Lecture des données structurées schema.org/JobPosting publiées dans les pages d'annonce.
import { getText, stripTags, decode } from './http.js';

export function parseJobPosting(html) {
  for (const [, raw] of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try { data = JSON.parse(raw.trim()); } catch { continue; }
    const list = Array.isArray(data) ? data : data['@graph'] || [data];
    const jp = list.find((d) => d && (d['@type'] === 'JobPosting' || (Array.isArray(d['@type']) && d['@type'].includes('JobPosting'))));
    if (jp) return jp;
  }
  return null;
}

const addrText = (loc) => {
  const arr = Array.isArray(loc) ? loc : loc ? [loc] : [];
  return arr.map((l) => {
    const a = l.address || l;
    if (typeof a === 'string') return a;
    return [a.addressLocality, a.addressRegion, a.addressCountry?.name || a.addressCountry].filter(Boolean).join(', ');
  }).filter(Boolean).join(' ; ');
};

const toIso = (d) => { if (!d) return null; const x = new Date(String(d).replace(/\//g, '-')); return isNaN(x) ? null : x.toISOString(); };

/** Convertit un JobPosting en champs d'offre normalisés. */
export function fromJobPosting(jp) {
  if (!jp) return {};
  const sal = jp.baseSalary?.value;
  let salary = '';
  if (sal && (sal.minValue || sal.maxValue || sal.value)) {
    salary = `${sal.minValue ?? sal.value ?? ''}${sal.maxValue ? ' – ' + sal.maxValue : ''} ${jp.baseSalary.currency || ''} ${sal.unitText || ''}`.trim();
  }
  return {
    title: jp.title ? decode(jp.title) : undefined,
    location: addrText(jp.jobLocation) || undefined,
    contractRaw: [].concat(jp.employmentType || []).join(', ') || undefined,
    postedAt: toIso(jp.datePosted),
    validThrough: toIso(jp.validThrough),
    description: jp.description ? stripTags(decode(jp.description)).slice(0, 8000) : undefined,
    salaryStructured: salary || undefined,
    category: jp.occupationalCategory || jp.industry || undefined,
  };
}

export async function fetchJobPosting(url) {
  const html = await getText(url, { retries: 1, timeout: 25000 });
  return fromJobPosting(parseJobPosting(html));
}
