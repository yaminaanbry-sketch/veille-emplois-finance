// Registre des sources. « status » : connected = collecte automatique ; manual = non connectée.
import { fetchTalentsoft } from './talentsoft.js';
import { fetchRadancy } from './radancy.js';
import { fetchOracle, oracleDetail } from './oracle.js';
import { fetchSitemap } from './sitemap.js';
import { fetchWorkday } from './workday.js';
import { fetchJobPosting } from '../lib/jsonld.js';

export const SOURCES = [
  {
    id: 'amundi', employer: 'Amundi', site: 'https://jobs.amundi.com', method: 'Flux RSS officiels (Talentsoft)',
    coverage: 'Irlande, Luxembourg, Suisse, France, Royaume-Uni → filtré sur vos 5 villes',
    run: (log) => fetchTalentsoft({ base: 'https://jobs.amundi.com', employer: 'Amundi' }, log),
  },
  {
    id: 'cacib', employer: 'Crédit Agricole CIB', site: 'https://jobs.ca-cib.com', method: 'Flux RSS officiels (Talentsoft)',
    coverage: 'Irlande, Luxembourg, Suisse, France, Royaume-Uni → filtré sur vos 5 villes',
    run: (log) => fetchTalentsoft({ base: 'https://jobs.ca-cib.com', employer: 'Crédit Agricole CIB' }, log),
  },
  {
    id: 'sg', employer: 'Société Générale', site: 'https://careers.societegenerale.com', method: 'Sitemap officiel + données schema.org des annonces',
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
    id: 'jpm', employer: 'JPMorgan Chase', site: 'https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001', method: 'API publique Oracle Recruiting (site carrières officiel)',
    coverage: 'Requêtes Irlande, Luxembourg, Suisse, France, Royaume-Uni → filtré sur vos 5 villes',
    run: (log) => fetchOracle({ host: 'jpmc.fa.oraclecloud.com', site: 'CX_1001', employer: 'JPMorgan Chase' }, log),
    detail: (job) => oracleDetail({ host: 'jpmc.fa.oraclecloud.com', site: 'CX_1001' }, job.nativeId),
    detailOnlyInZone: true,
  },
  {
    id: 'citi', employer: 'Citi', site: 'https://jobs.citi.com', method: 'Moteur de recherche officiel (Radancy) + schema.org',
    coverage: 'Filtre pays Irlande, Luxembourg, Suisse, France, Royaume-Uni → filtré sur vos 5 villes',
    run: (log) => fetchRadancy({ base: 'https://jobs.citi.com', employer: 'Citi' }, log),
    detail: (job) => fetchJobPosting(job.url), detailOnlyInZone: true,
  },
  {
    id: 'blackrock', employer: 'BlackRock', site: 'https://careers.blackrock.com', method: 'Moteur de recherche officiel (Radancy) + schema.org',
    coverage: 'Filtre pays Irlande, Luxembourg, Suisse, France, Royaume-Uni → filtré sur vos 5 villes',
    run: (log) => fetchRadancy({ base: 'https://careers.blackrock.com', employer: 'BlackRock' }, log),
    detail: (job) => fetchJobPosting(job.url), detailOnlyInZone: true,
  },
  {
    id: 'ubs', employer: 'UBS', site: 'https://ubs.wd3.myworkdayjobs.com/UBS_Experienced_Professionals', method: 'API Workday du site carrières',
    coverage: 'Recherches Dublin, Luxembourg, Suisse, Paris, Londres',
    note: 'Workday protège ce site par un contrôle anti-robot (Cloudflare) qui bloque les serveurs ; la collecte peut fonctionner depuis une connexion personnelle.',
    run: (log) => fetchWorkday({ host: 'ubs.wd3.myworkdayjobs.com', tenant: 'ubs', site: 'UBS_Experienced_Professionals', employer: 'UBS' }, log),
    detailOnlyInZone: true,
  },
  {
    id: 'bnp', employer: 'BNP Paribas', site: 'https://group.bnpparibas/en/careers/all-job-offers', method: '—', status: 'manual',
    coverage: 'Non couverte automatiquement',
    note: 'Le site renvoie HTTP 403 aux accès automatisés et aucun flux ni API publics n’ont été trouvés. Ajoutez les offres BNP Paribas avec « Ajouter une offre par URL ».',
  },
];
