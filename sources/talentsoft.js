// Connecteur Talentsoft (Cegid) : flux RSS officiels « offerRss.ashx » publiés par l'employeur.
// Chaque flux est plafonné à 20 offres : on interroge un flux par pays ciblé et, s'il est plein,
// on le subdivise par type de contrat puis par métier jusqu'à passer sous le plafond.
import { getText, decode, stripTags } from '../lib/http.js';

const CAP = 20;
// Identifiants Talentsoft des pays ciblés (communs aux sites Amundi et CA CIB).
const COUNTRIES = { 100: 'Ireland', 119: 'Luxembourg', 176: 'Switzerland', 79: 'France', 162: 'United Kingdom' };

async function listFacets(base) {
  const html = await getText(`${base}/job/all-rss-feeds.aspx?LCID=2057`);
  const ids = (name) => [...new Set([...html.matchAll(new RegExp(`${name}=(\\d+)`, 'g'))].map((m) => m[1]))];
  return { contracts: ids('Rss_Contract'), profiles: ids('Rss_Profile') };
}

function parseFeed(xml) {
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => {
    const tag = (n) => decode((it.match(new RegExp(`<${n}>([\\s\\S]*?)</${n}>`)) || [])[1] || '').trim();
    const cats = [...it.matchAll(/<category>([\s\S]*?)<\/category>/g)].map((m) => decode(m[1]).trim());
    const link = tag('link');
    const descHtml = tag('description');
    const field = (label) => (descHtml.match(new RegExp(`<b>\\s*${label}\\s*:\\s*</b>([^<]*)`, 'i')) || [])[1]?.trim();
    const rawTitle = tag('title');
    return {
      nativeId: (link.match(/idOffre=(\d+)/i) || [])[1] || link,
      ref: (link.match(/offerReference=([^&]+)/i) || [])[1],
      title: rawTitle.replace(/^\d{4}-\d+\s*-\s*/, '').replace(/Intitul[ée] du poste\s*/i, '').replace(/\s+/g, ' ').trim(),
      url: link.replace(/&idOrigine=\d+/i, ''),
      category: (cats[0] || '').replace(/^Types of Jobs\//i, ''),
      contractRaw: cats[1] || field('Contract type') || '',
      city: field('City') || cats.slice(2).filter(Boolean).join(', '),
      entity: field('Entity'),
      postedAt: tag('pubDate') ? new Date(tag('pubDate').replace(/ Z$/, ' GMT')).toISOString() : null,
      description: stripTags(descHtml).slice(0, 6000),
    };
  });
}

export async function fetchTalentsoft({ base, employer }, log = () => {}) {
  const facets = await listFacets(base);
  const found = new Map();
  let requests = 0;

  async function crawl(params, depth, country) {
    const qs = new URLSearchParams({ LCID: '2057', ...params });
    const xml = await getText(`${base}/handlers/offerRss.ashx?${qs}`);
    requests++;
    if (!/<rss[\s>]/i.test(xml)) {
      // Le site renvoie une page HTML (maintenance, fermeture temporaire…) au lieu du flux.
      const text = stripTags(xml.replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')).replace(/\s+/g, ' ').trim();
      throw new Error(`Le site ne renvoie pas de flux RSS : « ${text.slice(0, 220)}${text.length > 220 ? '…' : ''} »`);
    }
    const items = parseFeed(xml);
    for (const it of items) {
      const prev = found.get(it.nativeId);
      const countries = new Set([...(prev?.countries || []), country]);
      found.set(it.nativeId, { ...it, countries });
    }
    if (items.length < CAP) return;
    // Flux plein : on subdivise.
    if (depth === 0) for (const c of facets.contracts) await crawl({ ...params, Rss_Contract: c }, 1, country);
    else if (depth === 1) for (const p of facets.profiles) await crawl({ ...params, Rss_Profile: p }, 2, country);
    else log(`Flux encore plein après subdivision (${qs}) : quelques offres peuvent manquer.`);
  }

  for (const [id, name] of Object.entries(COUNTRIES)) await crawl({ Rss_JobCountry: id }, 0, name);
  log(`${requests} flux RSS lus`);

  return [...found.values()].map((it) => ({
    nativeId: it.nativeId,
    ref: it.ref,
    title: it.title,
    employer: it.entity && !/^amundi,|^cr[ée]dit agricole cib/i.test(it.entity) && it.entity.length < 60 ? `${employer} (${it.entity})` : employer,
    location: [it.city, ...it.countries].filter(Boolean).join(', '),
    contractRaw: it.contractRaw,
    category: it.category,
    postedAt: it.postedAt,
    url: it.url,
    description: it.description,
  }));
}
