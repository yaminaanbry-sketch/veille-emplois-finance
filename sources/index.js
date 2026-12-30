// Registre des sources. « status » : connected = collecte automatique ; manual = non connectée.
import { fetchTalentsoft } from './talentsoft.js';
import { fetchRadancy } from './radancy.js';
import { fetchOracle, oracleDetail } from './oracle.js';
import { fetchSitemap } from './sitemap.js';
import { fetchWorkday } from './workday.js';
import { fetchJobPosting } from '../lib/jsonld.js';
import { fetchGreenhouse, fetchSmartRecruiters, smartRecruitersDetail, fetchAshby, fetchLever } from './boards.js';

// Secteurs (filtre « Secteur » de l'interface).
// Type d'employeur, en un mot (filtre « Type » de l'interface). Pour les banques, le type est affiné
// offre par offre (Asset manager, Wealth, Retail) dans lib/classify.js.
export const SECTORS = ['CIB', 'Asset manager', 'Hedge fund', 'Trading', 'Private equity', 'Wealth', 'Retail', 'Fund services', 'Fintech', 'Exchange'];

const RADANCY_NOTE = 'Filtre pays Irlande, Luxembourg, Suisse, France, Royaume-Uni → filtré sur vos 5 villes';
const gh = (id, employer, slug, sector) => ({ id, employer, sector, site: `https://job-boards.greenhouse.io/${slug}`, method: 'API publique Greenhouse', coverage: 'Toutes les offres publiées → filtré sur vos 5 villes', run: (log) => fetchGreenhouse({ slug, employer }, log) });
const sr = (id, employer, slug, sector) => ({ id, employer, sector, site: `https://jobs.smartrecruiters.com/${slug}`, method: 'API publique SmartRecruiters', coverage: 'Toutes les offres publiées → filtré sur vos 5 villes', run: (log) => fetchSmartRecruiters({ slug, employer }, log), detail: smartRecruitersDetail });
const lever = (id, employer, slug, sector) => ({ id, employer, sector, site: `https://jobs.lever.co/${slug}`, method: 'API publique Lever', coverage: 'Toutes les offres publiées → filtré sur vos 5 villes', run: (log) => fetchLever({ slug, employer }, log) });
const ashby = (id, employer, slug, sector) => ({ id, employer, sector, site: `https://jobs.ashbyhq.com/${slug}`, method: 'API publique Ashby', coverage: 'Toutes les offres publiées → filtré sur vos 5 villes', run: (log) => fetchAshby({ slug, employer }, log) });

const HF = 'Hedge fund';
const TR = 'Trading';
const FT = 'Fintech';

export const SOURCES = [
  {
    id: 'amundi', sector: 'Asset manager', employer: 'Amundi', site: 'https://jobs.amundi.com', method: 'Flux RSS officiels (Talentsoft)',
    coverage: 'Irlande, Luxembourg, Suisse, France, Royaume-Uni → filtré sur vos 5 villes',
    run: (log) => fetchTalentsoft({ base: 'https://jobs.amundi.com', employer: 'Amundi' }, log),
  },
  {
    id: 'cacib', sector: 'CIB', employer: 'Crédit Agricole CIB', site: 'https://jobs.ca-cib.com', method: 'Flux RSS officiels (Talentsoft)',
    coverage: 'Irlande, Luxembourg, Suisse, France, Royaume-Uni → filtré sur vos 5 villes',
    run: (log) => fetchTalentsoft({ base: 'https://jobs.ca-cib.com', employer: 'Crédit Agricole CIB' }, log),
  },
  {
    id: 'indosuez', sector: 'Wealth', employer: 'Indosuez Wealth Management', site: 'https://jobs.ca-indosuez.com', method: 'Flux RSS officiels (Talentsoft)',
    coverage: 'Irlande, Luxembourg, Suisse, France, Royaume-Uni → filtré sur vos 5 villes',
    run: (log) => fetchTalentsoft({ base: 'https://jobs.ca-indosuez.com', employer: 'Indosuez Wealth Management' }, log),
  },
  {
    id: 'sg', sector: 'CIB', employer: 'Société Générale', site: 'https://careers.societegenerale.com', method: 'Sitemap officiel + données schema.org des annonces',
    coverage: 'Toutes les annonces du sitemap → filtré sur vos 5 villes',
    run: (log) => fetchSitemap({
      sitemap: 'https://careers.societegenerale.com/sitemap.xml', employer: 'Société Générale',
      include: /\/(en\/job-offers|offres-d-emploi)\//, refFromUrl: (u) => (u.match(/-([0-9A-Z]{5,})-(?:en|fr)$/) || u.match(/-(\d+)-(?:en|fr)$/) || [])[1],
    }, log),
    detail: async (job) => {
      const d = await fetchJobPosting(job.url);
      // Titre SG : « Intitulé - Métier - Ville, Région, Pays » → on sépare les morceaux.
      const parts = (d.title || '').split(' - ');
      if (parts.length >= 3) { d.title = parts.slice(0, -2).join(' - '); d.category = parts.at(-2); d.location ||= parts.at(-1); }
      return d;
    },
    expireOnValidThrough: true,
  },
  {
    id: 'jpm', sector: 'CIB', employer: 'JPMorgan Chase', site: 'https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001', method: 'API publique Oracle Recruiting (site carrières officiel)',
    coverage: 'Requêtes Irlande, Luxembourg, Suisse, France, Royaume-Uni → filtré sur vos 5 villes',
    run: (log) => fetchOracle({ host: 'jpmc.fa.oraclecloud.com', site: 'CX_1001', employer: 'JPMorgan Chase' }, log),
    detail: (job) => oracleDetail({ host: 'jpmc.fa.oraclecloud.com', site: 'CX_1001' }, job.nativeId),
    detailOnlyInZone: true,
  },
  {
    id: 'citi', sector: 'CIB', employer: 'Citi', site: 'https://jobs.citi.com', method: 'Moteur de recherche officiel (Radancy) + schema.org',
    coverage: 'Filtre pays Irlande, Luxembourg, Suisse, France, Royaume-Uni → filtré sur vos 5 villes',
    run: (log) => fetchRadancy({ base: 'https://jobs.citi.com', employer: 'Citi' }, log),
    detail: (job) => fetchJobPosting(job.url), detailOnlyInZone: true,
  },
  {
    id: 'blackrock', sector: 'Asset manager', employer: 'BlackRock', site: 'https://careers.blackrock.com', method: 'Moteur de recherche officiel (Radancy) + schema.org',
    coverage: 'Filtre pays Irlande, Luxembourg, Suisse, France, Royaume-Uni → filtré sur vos 5 villes',
    run: (log) => fetchRadancy({ base: 'https://careers.blackrock.com', employer: 'BlackRock' }, log),
    detail: (job) => fetchJobPosting(job.url), detailOnlyInZone: true,
  },
  {
    id: 'ubs', sector: 'CIB', employer: 'UBS', site: 'https://ubs.wd3.myworkdayjobs.com/UBS_Experienced_Professionals', method: 'API Workday du site carrières',
    coverage: 'Recherches Dublin, Luxembourg, Suisse, Paris, Londres',
    note: 'Workday protège ce site par un contrôle anti-robot (Cloudflare) qui bloque les serveurs ; la collecte peut fonctionner depuis une connexion personnelle.',
    run: (log) => fetchWorkday({ host: 'ubs.wd3.myworkdayjobs.com', tenant: 'ubs', site: 'UBS_Experienced_Professionals', employer: 'UBS' }, log),
    detailOnlyInZone: true,
  },
  {
    id: 'barclays', sector: 'CIB', employer: 'Barclays', site: 'https://search.jobs.barclays', method: 'Moteur de recherche officiel (Radancy) + schema.org',
    coverage: RADANCY_NOTE,
    run: (log) => fetchRadancy({ base: 'https://search.jobs.barclays', employer: 'Barclays' }, log),
    detail: (job) => fetchJobPosting(job.url), detailOnlyInZone: true,
  },
  // Hedge funds (HF) et sociétés de trading / market makers (TR) — API publiques Greenhouse
  gh('squarepoint', 'Squarepoint Capital', 'squarepointcapital', HF),
  gh('qube', 'Qube Research & Technologies', 'quberesearchandtechnologies', HF),
  gh('man', 'Man Group', 'mangroup', HF),
  gh('point72', 'Point72', 'point72', HF),
  gh('schonfeld', 'Schonfeld', 'schonfeld', HF),
  gh('exoduspoint', 'ExodusPoint', 'exoduspoint', HF),
  gh('aqr', 'AQR', 'aqr', HF),
  gh('winton', 'Winton', 'winton', HF),
  gh('quadrature', 'Quadrature Capital', 'quadraturecapital', HF),
  gh('janestreet', 'Jane Street', 'janestreet', TR),
  gh('drw', 'DRW', 'drweng', TR),
  gh('hrt', 'Hudson River Trading', 'wehrtyou', TR),
  gh('jump', 'Jump Trading', 'jumptrading', TR),
  gh('imc', 'IMC Trading', 'imc', TR),
  gh('optiver', 'Optiver', 'optiverus', TR),
  gh('tower', 'Tower Research Capital', 'towerresearchcapital', TR),
  gh('virtu', 'Virtu Financial', 'virtu', TR),
  gh('flowtraders', 'Flow Traders', 'flowtraders', TR),
  // Private equity / dette privée
  ashby('pemberton', 'Pemberton Asset Management', 'pemberton', 'Private equity'),
  // Services aux fonds (administration, ManCo)
  sr('iqeq', 'IQ-EQ', 'iqeq', 'Fund services'),
  // Fintech
  gh('ebury', 'Ebury', 'ebury', FT),
  gh('traderepublic', 'Trade Republic', 'traderepublicbank', FT),
  gh('monzo', 'Monzo', 'monzo', FT),
  gh('coinbase', 'Coinbase', 'coinbase', FT),
  sr('wise', 'Wise', 'wise', FT),
  ashby('qonto', 'Qonto', 'qonto', FT),
  // Gestion d'actifs, private equity, infrastructure de marché
  sr('lgim', 'Legal & General (LGIM)', 'legalandgeneral', 'Asset manager'),
  gh('generalatlantic', 'General Atlantic', 'generalatlantic', 'Private equity'),
  gh('moonfare', 'Moonfare', 'moonfare', 'Private equity'),
  gh('nasdaq', 'Nasdaq', 'nasdaq', 'Exchange'),
  gh('addepar', 'Addepar', 'addepar1', FT),
  gh('arcesium', 'Arcesium', 'arcesiumllc', FT),
  // Fintech
  gh('stripe', 'Stripe', 'stripe', FT),
  gh('adyen', 'Adyen', 'adyen', FT),
  gh('sumup', 'SumUp', 'sumup', FT),
  gh('gocardless', 'GoCardless', 'gocardless', FT),
  gh('robinhood', 'Robinhood', 'robinhood', FT),
  gh('fireblocks', 'Fireblocks', 'fireblocks', FT),
  gh('tide', 'Tide', 'tide', FT),
  ashby('alan', 'Alan', 'alan', FT),
  ashby('pennylane', 'Pennylane', 'pennylane', FT),
  ashby('ledger', 'Ledger', 'ledger', FT),
  ashby('oaknorth', 'OakNorth', 'oaknorth', FT),
  ashby('fundingcircle', 'Funding Circle', 'fundingcircle', FT),
  ashby('trading212', 'Trading 212', 'trading212', FT),
  ashby('ramp', 'Ramp', 'ramp', FT),
  ashby('moneybox', 'Moneybox', 'moneybox', FT),
  ashby('upvest', 'Upvest', 'upvest', FT),
  ashby('clearbank', 'ClearBank', 'clearbank', FT),
  ashby('pleo', 'Pleo', 'pleo', FT),
  ashby('plaid', 'Plaid', 'plaid', FT),
  ashby('freetrade', 'Freetrade', 'freetrade', FT),
  ashby('mollie', 'Mollie', 'mollie', FT),
  lever('zopa', 'Zopa', 'zopa', FT),
  lever('swile', 'Swile', 'swile', FT),
  lever('younited', 'Younited', 'younited', FT),
  {
    id: 'bnp', sector: 'CIB', employer: 'BNP Paribas', site: 'https://group.bnpparibas/en/careers/all-job-offers', method: '—', status: 'manual',
    coverage: 'Non couverte automatiquement',
    note: 'Le site renvoie HTTP 403 aux accès automatisés et aucun flux ni API publics n’ont été trouvés. Ajoutez les offres BNP Paribas avec « Ajouter une offre par URL ».',
  },
];
