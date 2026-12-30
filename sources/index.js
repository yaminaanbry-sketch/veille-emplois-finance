// Registre des sources. « status » : connected = collecte automatique ; manual = non connectée.
import { fetchTalentsoft } from './talentsoft.js';
import { fetchRadancy } from './radancy.js';
import { fetchOracle, oracleDetail } from './oracle.js';
import { fetchSitemap } from './sitemap.js';
import { fetchWorkday } from './workday.js';
import { fetchJobPosting } from '../lib/jsonld.js';
import { fetchGreenhouse, fetchSmartRecruiters, smartRecruitersDetail, fetchAshby } from './boards.js';

// Secteurs (filtre « Secteur » de l'interface).
export const SECTORS = ['Banque', 'Gestion d’actifs', 'Hedge funds & trading', 'Private equity & dette privée', 'Services aux fonds', 'Fintech'];

const RADANCY_NOTE = 'Filtre pays Irlande, Luxembourg, Suisse, France, Royaume-Uni → filtré sur vos 5 villes';
const gh = (id, employer, slug, sector) => ({ id, employer, sector, site: `https://job-boards.greenhouse.io/${slug}`, method: 'API publique Greenhouse', coverage: 'Toutes les offres publiées → filtré sur vos 5 villes', run: (log) => fetchGreenhouse({ slug, employer }, log) });
const sr = (id, employer, slug, sector) => ({ id, employer, sector, site: `https://jobs.smartrecruiters.com/${slug}`, method: 'API publique SmartRecruiters', coverage: 'Toutes les offres publiées → filtré sur vos 5 villes', run: (log) => fetchSmartRecruiters({ slug, employer }, log), detail: smartRecruitersDetail });
const ashby = (id, employer, slug, sector) => ({ id, employer, sector, site: `https://jobs.ashbyhq.com/${slug}`, method: 'API publique Ashby', coverage: 'Toutes les offres publiées → filtré sur vos 5 villes', run: (log) => fetchAshby({ slug, employer }, log) });

const HF = 'Hedge funds & trading';

export const SOURCES = [
  {
    id: 'amundi', sector: 'Gestion d’actifs', employer: 'Amundi', site: 'https://jobs.amundi.com', method: 'Flux RSS officiels (Talentsoft)',
    coverage: 'Irlande, Luxembourg, Suisse, France, Royaume-Uni → filtré sur vos 5 villes',
    run: (log) => fetchTalentsoft({ base: 'https://jobs.amundi.com', employer: 'Amundi' }, log),
  },
  {
    id: 'cacib', sector: 'Banque', employer: 'Crédit Agricole CIB', site: 'https://jobs.ca-cib.com', method: 'Flux RSS officiels (Talentsoft)',
    coverage: 'Irlande, Luxembourg, Suisse, France, Royaume-Uni → filtré sur vos 5 villes',
    run: (log) => fetchTalentsoft({ base: 'https://jobs.ca-cib.com', employer: 'Crédit Agricole CIB' }, log),
  },
  {
    id: 'sg', sector: 'Banque', employer: 'Société Générale', site: 'https://careers.societegenerale.com', method: 'Sitemap officiel + données schema.org des annonces',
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
    id: 'jpm', sector: 'Banque', employer: 'JPMorgan Chase', site: 'https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001', method: 'API publique Oracle Recruiting (site carrières officiel)',
    coverage: 'Requêtes Irlande, Luxembourg, Suisse, France, Royaume-Uni → filtré sur vos 5 villes',
    run: (log) => fetchOracle({ host: 'jpmc.fa.oraclecloud.com', site: 'CX_1001', employer: 'JPMorgan Chase' }, log),
    detail: (job) => oracleDetail({ host: 'jpmc.fa.oraclecloud.com', site: 'CX_1001' }, job.nativeId),
    detailOnlyInZone: true,
  },
  {
    id: 'citi', sector: 'Banque', employer: 'Citi', site: 'https://jobs.citi.com', method: 'Moteur de recherche officiel (Radancy) + schema.org',
    coverage: 'Filtre pays Irlande, Luxembourg, Suisse, France, Royaume-Uni → filtré sur vos 5 villes',
    run: (log) => fetchRadancy({ base: 'https://jobs.citi.com', employer: 'Citi' }, log),
    detail: (job) => fetchJobPosting(job.url), detailOnlyInZone: true,
  },
  {
    id: 'blackrock', sector: 'Gestion d’actifs', employer: 'BlackRock', site: 'https://careers.blackrock.com', method: 'Moteur de recherche officiel (Radancy) + schema.org',
    coverage: 'Filtre pays Irlande, Luxembourg, Suisse, France, Royaume-Uni → filtré sur vos 5 villes',
    run: (log) => fetchRadancy({ base: 'https://careers.blackrock.com', employer: 'BlackRock' }, log),
    detail: (job) => fetchJobPosting(job.url), detailOnlyInZone: true,
  },
  {
    id: 'ubs', sector: 'Banque', employer: 'UBS', site: 'https://ubs.wd3.myworkdayjobs.com/UBS_Experienced_Professionals', method: 'API Workday du site carrières',
    coverage: 'Recherches Dublin, Luxembourg, Suisse, Paris, Londres',
    note: 'Workday protège ce site par un contrôle anti-robot (Cloudflare) qui bloque les serveurs ; la collecte peut fonctionner depuis une connexion personnelle.',
    run: (log) => fetchWorkday({ host: 'ubs.wd3.myworkdayjobs.com', tenant: 'ubs', site: 'UBS_Experienced_Professionals', employer: 'UBS' }, log),
    detailOnlyInZone: true,
  },
  {
    id: 'barclays', sector: 'Banque', employer: 'Barclays', site: 'https://search.jobs.barclays', method: 'Moteur de recherche officiel (Radancy) + schema.org',
    coverage: RADANCY_NOTE,
    run: (log) => fetchRadancy({ base: 'https://search.jobs.barclays', employer: 'Barclays' }, log),
    detail: (job) => fetchJobPosting(job.url), detailOnlyInZone: true,
  },
  // Hedge funds et sociétés de trading (API publiques Greenhouse)
  gh('squarepoint', 'Squarepoint Capital', 'squarepointcapital', HF),
  gh('qube', 'Qube Research & Technologies', 'quberesearchandtechnologies', HF),
  gh('man', 'Man Group', 'mangroup', HF),
  gh('point72', 'Point72', 'point72', HF),
  gh('schonfeld', 'Schonfeld', 'schonfeld', HF),
  gh('exoduspoint', 'ExodusPoint', 'exoduspoint', HF),
  gh('aqr', 'AQR', 'aqr', HF),
  gh('winton', 'Winton', 'winton', HF),
  gh('quadrature', 'Quadrature Capital', 'quadraturecapital', HF),
  gh('janestreet', 'Jane Street', 'janestreet', HF),
  gh('drw', 'DRW', 'drweng', HF),
  gh('hrt', 'Hudson River Trading', 'wehrtyou', HF),
  gh('jump', 'Jump Trading', 'jumptrading', HF),
  gh('imc', 'IMC Trading', 'imc', HF),
  gh('optiver', 'Optiver', 'optiverus', HF),
  gh('tower', 'Tower Research Capital', 'towerresearchcapital', HF),
  gh('virtu', 'Virtu Financial', 'virtu', HF),
  gh('flowtraders', 'Flow Traders', 'flowtraders', HF),
  // Private equity / dette privée
  ashby('pemberton', 'Pemberton Asset Management', 'pemberton', 'Private equity & dette privée'),
  // Services aux fonds (administration, ManCo)
  sr('iqeq', 'IQ-EQ', 'iqeq', 'Services aux fonds'),
  // Fintech
  gh('ebury', 'Ebury', 'ebury', 'Fintech'),
  gh('traderepublic', 'Trade Republic', 'traderepublicbank', 'Fintech'),
  gh('monzo', 'Monzo', 'monzo', 'Fintech'),
  gh('coinbase', 'Coinbase', 'coinbase', 'Fintech'),
  sr('wise', 'Wise', 'wise', 'Fintech'),
  ashby('qonto', 'Qonto', 'qonto', 'Fintech'),
  {
    id: 'bnp', sector: 'Banque', employer: 'BNP Paribas', site: 'https://group.bnpparibas/en/careers/all-job-offers', method: '—', status: 'manual',
    coverage: 'Non couverte automatiquement',
    note: 'Le site renvoie HTTP 403 aux accès automatisés et aucun flux ni API publics n’ont été trouvés. Ajoutez les offres BNP Paribas avec « Ajouter une offre par URL ».',
  },
];
