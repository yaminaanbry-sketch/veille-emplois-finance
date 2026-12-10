# Veille emplois finance

Application web personnelle qui centralise les offres d’emploi en finance à **Dublin, Luxembourg, en Suisse, à Paris et à Londres**, à partir des sites carrières officiels des employeurs.

L’application **ne postule jamais à votre place** : le bouton « Voir l’annonce ↗ » ouvre l’annonce officielle, et c’est vous qui postulez.

## Démarrage

Prérequis : Node.js 22 ou plus récent (aucune autre dépendance).

```bash
cd veille-emplois-finance
npm start            # puis ouvrir http://localhost:3000
```

Au démarrage, une synchronisation se lance si la dernière date de plus de 24 h. Le bouton **Actualiser** relance une synchronisation complète, et la page **Sources** permet de synchroniser une seule source.

> Si votre réseau passe par un proxy d’entreprise : `NODE_USE_ENV_PROXY=1 npm start` (avec `HTTPS_PROXY` défini).

## Pages

- **Nouvelles offres** : liste triée par date de première détection (ou par date de publication, ou par pertinence). Filtres indépendants par localisation, type de contrat (CDI, CDD, graduate programme, V.I.E., stage, alternance), expérience demandée, métier et employeur, plus une recherche libre et un filtre « détectées depuis 24 h / 7 j / 30 j ».
  - Onglets : *Toutes les offres*, *★ Mises en avant pour votre profil* et vos **vues enregistrées** (*Investissement, marchés et clients* et *Risque et conformité* au départ). « Modifier les vues… » permet de changer les mots-clés, de créer ou supprimer une vue, et d’y attacher les filtres cochés.
  - Pour les offres mises en avant, l’encadré « Pourquoi pour vous » liste les critères qui recoupent votre profil.
  - La rémunération, le sponsoring visa et les conditions d’éligibilité (stages, V.I.E., graduate) ne s’affichent **que si l’annonce les précise** : c’est alors un extrait du texte de l’annonce.
- **Mes candidatures** : offres enregistrées et candidatures, regroupées par statut (à postuler, envoyée, entretiens, offre, refusée, abandonnée), avec date d’envoi, date de relance (les relances arrivées à échéance sont signalées), note et liste des entretiens. Vous pouvez aussi **ajouter une offre à partir de son URL**.
- **Sources** : état de chaque source, date de la dernière tentative et du dernier succès, nombre d’offres actives, erreurs éventuelles et journal.

## Sources réellement couvertes

| Employeur | Méthode | État |
|---|---|---|
| Amundi | Flux RSS officiels Talentsoft (`jobs.amundi.com`) | ✅ connectée |
| Crédit Agricole CIB | Flux RSS officiels Talentsoft (`jobs.ca-cib.com`) | ✅ connectée |
| Société Générale | Sitemap officiel + données schema.org des annonces | ✅ connectée |
| JPMorgan Chase | API publique Oracle Recruiting du site carrières | ✅ connectée |
| Citi | Moteur de recherche officiel `jobs.citi.com` (Radancy) | ✅ connectée |
| BlackRock | Moteur de recherche officiel `careers.blackrock.com` (Radancy) | ✅ connectée |
| UBS | API Workday (`ubs.wd3.myworkdayjobs.com`) | ⚠️ implémentée mais bloquée par Cloudflare depuis un serveur ; à tester depuis votre connexion (l’erreur s’affiche dans *Sources*) |
| BNP Paribas | — | ❌ non connectée : le site refuse les accès automatisés (HTTP 403) et n’a ni flux ni API publics ; utilisez l’ajout par URL |

Points à connaître :

- Les flux Talentsoft sont plafonnés à 20 offres : l’appli les subdivise par pays, puis par contrat et par métier. Un seul sous-flux reste plein (CDI IT de CA CIB en France) : quelques offres IT parisiennes de CA CIB peuvent manquer.
- BlackRock ne publie sur `careers.blackrock.com` qu’une partie de ses offres (262 dans le monde lors des tests).
- « Paris » couvre Paris et la petite couronne (La Défense, Montrouge, Fontenay-sous-Bois, etc.). Les offres situées ailleurs en France, au Royaume-Uni ou en Irlande du Nord sont écartées.

## Déduplication

Chaque offre est identifiée par **sa source et sa référence officielle** (numéro d’offre ou de réquisition). Ainsi :

- une même annonce vue dans plusieurs flux ou publiée en plusieurs langues (ex. SG en français et en anglais) n’apparaît qu’une fois ;
- deux postes distincts portant le même intitulé (deux réquisitions différentes) restent **séparés** : la référence s’affiche sur chaque carte ;
- une offre ajoutée par URL est rapprochée d’une offre existante si les deux liens sont identiques une fois nettoyés (paramètres de suivi `utm_*`, etc.).

Une offre qui disparaît de la source est marquée « Retirée du site ». Si vous la suiviez, elle reste dans *Mes candidatures*.

## Synchronisation quotidienne

1. **Intégrée** : tant que `npm start` tourne, une synchronisation a lieu chaque jour à 7 h (modifiable : `SYNC_HOUR=6 npm start`), avec un rattrapage au démarrage si la dernière a plus de 24 h.
2. **Planificateur du système** (l’appli n’a pas besoin de tourner) : `npm run sync` met à jour les données.
   - macOS / Linux (`crontab -e`) : `0 7 * * * cd /chemin/veille-emplois-finance && /usr/local/bin/node scripts/sync.js >> data/sync.log 2>&1`
   - Windows : Planificateur de tâches → action `node.exe`, argument `scripts\sync.js`, dossier de démarrage = dossier de l’appli.

## Vérifier les liens

```bash
npm run check-links      # ouvre 3 annonces par source et vérifie le code HTTP et l’intitulé
npm test                 # tests de classification (zones, contrats, extraits, déduplication)
```

## Données

Tout reste sur votre ordinateur, dans `data/` :

- `offres.json` : offres collectées et état des sources (régénérable) ;
- `suivi.json` : vos données personnelles (statuts, notes, relances, entretiens, vues, offres ajoutées à la main). Sauvegardez ce fichier.

## Ajouter une source

Créez un connecteur dans `sources/` qui renvoie des offres `{ nativeId, title, employer, location, url, contractRaw?, postedAt?, description? }`, puis déclarez-le dans `sources/index.js`. Connecteurs réutilisables :

- `fetchTalentsoft` : tout site Talentsoft/Cegid (URL en `…/handlers/offerRss.ashx`), par exemple d’autres entités du groupe Crédit Agricole ;
- `fetchRadancy` : sites « TalentBrew » (`/search-jobs`) ;
- `fetchOracle` : sites Oracle Recruiting (`…fa.oraclecloud.com/hcmUI/CandidateExperience`) ;
- `fetchWorkday` : sites `*.myworkdayjobs.com` ;
- `fetchSitemap` + `fetchJobPosting` : tout site dont le sitemap liste les annonces et qui publie des données schema.org `JobPosting`.

N’utilisez que des sources publiques et respectez les conditions d’utilisation des sites.
