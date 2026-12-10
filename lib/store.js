// Stockage local en fichiers JSON (écriture atomique). Deux fichiers séparés :
//  - data/offres.json : offres collectées + état des sources (régénérable)
//  - data/suivi.json  : vos données personnelles (suivi, notes, vues, offres ajoutées à la main)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = process.env.DATA_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
fs.mkdirSync(DIR, { recursive: true });
const F_OFFERS = path.join(DIR, 'offres.json');
const F_TRACK = path.join(DIR, 'suivi.json');

function load(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return structuredClone(fallback); }
}
function save(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
  fs.renameSync(tmp, file);
}

export const DEFAULT_VIEWS = [
  {
    id: 'invest', name: 'Investissement, marchés et clients',
    keywords: ['Investment Specialist', 'Client Portfolio Manager', 'Product Specialist', 'Portfolio Specialist', 'RFP', 'Sales', 'Structuring', 'Structurer', 'Research', 'Trading', 'Trader'],
    filters: {},
  },
  {
    id: 'risk', name: 'Risque et conformité',
    keywords: ['Fund Risk', 'Portfolio Risk', 'Investment Risk', 'Market Risk', 'Counterparty Risk', 'Counterparty Credit Risk', 'Investment Compliance', 'Risque de marché', 'Risque de contrepartie'],
    filters: {},
  },
];

const offers = load(F_OFFERS, { jobs: {}, sources: {} });
const track = load(F_TRACK, { state: {}, views: DEFAULT_VIEWS, manual: {} });

export const db = {
  offers, track,
  saveOffers: () => save(F_OFFERS, offers),
  saveTrack: () => save(F_TRACK, track),
  dir: DIR,
};

/** URL canonique pour comparer deux liens vers une même annonce. */
export function canonicalUrl(u) {
  try {
    const x = new URL(u);
    x.hash = '';
    for (const k of [...x.searchParams.keys()]) if (/^(utm_|lcid$|idorigine$|source$|src$|ref$|gh_src$)/i.test(k)) x.searchParams.delete(k);
    x.hostname = x.hostname.replace(/^www\./, '');
    return (x.origin + x.pathname.replace(/\/+$/, '') + (x.search || '')).toLowerCase();
  } catch { return String(u || '').toLowerCase(); }
}
