// Normalisation et classification des offres : zone, contrat, métier, expérience,
// informations explicites (rémunération, visa, éligibilité stage) et adéquation au profil.

const norm = (s = '') => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ---------- Zones géographiques ----------
export const ZONES = ['Dublin', 'Luxembourg', 'Suisse', 'Paris', 'Londres'];

const ZONE_RULES = [
  ['Dublin', /\bdublin\b|(?<!northern )\bireland\b|\birlande\b(?! du nord)|\beire\b/],
  ['Luxembourg', /\b(luxembourg|luxemburg|leudelange|munsbach|strassen|bertrange)\b/],
  ['Suisse', /\b(switzerland|suisse|schweiz|svizzera|geneva|geneve|genf|zurich|lausanne|lugano|basel|bale|bern|berne|zug|nyon|opfikon)\b|,\s*(ge|zh|vd|ti|bs)\s*,\s*switzerland/],
  ['Paris', /\b(paris|ile-de-france|ile de france|la defense|montrouge|puteaux|courbevoie|nanterre|fontenay-sous-bois|fontenay sous bois|saint-denis|levallois|neuilly|issy-les-moulineaux|boulogne-billancourt|guyancourt|saint-quentin-en-yvelines|val de fontenay|rueil|clichy|montreuil|vincennes|ivry|charenton|75\d{3}|92\d{3}|93\d{3}|94\d{3})\b/],
  ['Londres', /\b(london|londres|canary wharf)\b/],
];

/** Renvoie la liste des zones couvertes par une localisation libre (peut en contenir plusieurs). */
export function zonesOf(location = '') {
  const l = norm(location);
  return ZONE_RULES.filter(([, re]) => re.test(l)).map(([z]) => z);
}

// ---------- Type de contrat ----------
export const CONTRACTS = ['CDI', 'CDD', 'Graduate programme', 'V.I.E.', 'Stage', 'Alternance', 'Non précisé'];

export function contractOf(raw = '', title = '') {
  const r = norm(raw), t = norm(title);
  const both = `${r} | ${t}`;
  if (/\bv\.?i\.?e\b|volontariat international|international volunteer/.test(both)) return 'V.I.E.';
  if (/alternan|apprenti|apprentice|work-study|work study/.test(both)) return 'Alternance';
  if (/\bstage\b|stagiaire|intern(ship)?\b|trainee|praktik|summer analyst|off-cycle|off cycle|placement|working student|werkstudent/.test(both)) return 'Stage';
  if (/graduate|grad programme|grad program|analyst program|associate program|programme analyst|new analyst|early careers|v\.?i\.?e graduate/.test(both)) return 'Graduate programme';
  if (/\bcdd\b|fixed[- ]term|temporary|temporaire|contract role|contractor|interim|maternity cover|ftc\b/.test(both)) return 'CDD';
  if (/\bcdi\b|permanent|regular|full[- ]time|indefinite|unbefristet/.test(r)) return 'CDI';
  return 'Non précisé';
}

// ---------- Métier (famille principale + tags) ----------
export const FAMILIES = [
  'Gestion d’actifs & investissement', 'Marchés, trading & structuration', 'Relation client, ventes & produits',
  'Research & analyse', 'Risques', 'Conformité & sécurité financière', 'Banque de financement & M&A',
  'Finance, comptabilité & contrôle', 'Opérations & middle/back office', 'Audit & inspection',
  'Juridique', 'IT, data & quant', 'Autres fonctions',
];

const FAMILY_RULES = [
  ['Risques', /\brisk|risque|var\b|stress test|credit officer|credit analyst|counterparty|contrepartie|icaap|ilaap|prudential|model validation|validation des modeles/],
  ['Conformité & sécurité financière', /complian|conformit|\bkyc\b|\baml\b|anti-money|financial security|securite financiere|sanction|financial crime|surveillance|investment restriction/],
  ['Marchés, trading & structuration', /\btrad(er|ing)\b|structur|derivative|derive|\bfx\b|rates|fixed income|equity derivatives|market maker|\bxva\b|delta one|execution|dealing|commodit|global markets|front office|salle des marches/],
  ['Relation client, ventes & produits', /\bsales\b|vente|client|relationship|coverage|business development|distribution|product specialist|investment specialist|\brfp\b|key account|wealth|private bank|banque privee|advisor|conseiller|commercial/],
  ['Research & analyse', /research|recherche|strateg(ist|e)|economist|economiste|equity analyst|credit research|analyste financier|esg analyst|financial analysis/],
  ['Gestion d’actifs & investissement', /portfolio manag|gerant|fund manag|asset manag|gestion d.actifs|investment|investissement|private equity|private debt|infrastructure|real estate|allocation|multi-asset|\betf\b|index|solutions/],
  ['Banque de financement & M&A', /m&a|mergers|acquisition|leveraged|project finance|financement|corporate finance|investment banking|\becm\b|\bdcm\b|origination|syndicat|lending|loan/],
  ['Audit & inspection', /\baudit|inspection/],
  ['Juridique', /legal|juridique|lawyer|juriste|counsel|avocat/],
  ['Finance, comptabilité & contrôle', /accounting|comptab|controller|controle de gestion|financial control|tax\b|fiscal|treasury|tresorerie|reporting|finance business partner|regulatory reporting|fp&a/],
  ['Opérations & middle/back office', /operation|middle office|back office|settlement|reglement|custody|fund admin|transfer agen|reconciliation|trade support|onboarding|collateral|corporate action|valuation|nav\b/],
  ['IT, data & quant', /developer|developpeur|engineer|ingenieur|software|devops|\bdata\b|cloud|cyber|\bit\b|informatique|quant|python|java|architect|technology|tech lead|digital/],
];

export function familiesOf(title = '', category = '') {
  const t = norm(title), c = norm(category);
  const tags = FAMILY_RULES.filter(([, re]) => re.test(t)).map(([f]) => f);
  if (!tags.length) for (const [f, re] of FAMILY_RULES) if (re.test(c)) { tags.push(f); break; }
  // L'intitulé prime : "Risk IT developer" -> IT si le cœur du titre est technique.
  let primary = tags[0] || 'Autres fonctions';
  if (tags.includes('IT, data & quant') && /developer|developpeur|engineer|devops|software|architect|technolog|technical|application support|program manager|\bit\b/.test(t)) primary = 'IT, data & quant';
  return { primary, tags: tags.length ? [...new Set(tags)] : ['Autres fonctions'] };
}

// ---------- Expérience demandée ----------
export const LEVELS = ['Stage / alternance', 'Junior (0-2 ans)', 'Confirmé (3-5 ans)', 'Senior (6 ans et +)', 'Non précisé'];

export function levelOf(title = '', text = '', contract = '') {
  const t = norm(title), x = norm(text);
  if (contract === 'Stage' || contract === 'Alternance') return 'Stage / alternance';
  if (contract === 'Graduate programme' || contract === 'V.I.E.') return 'Junior (0-2 ans)';
  const yrs = [...x.matchAll(/(\d{1,2})\s*(?:\+|-\s*\d{1,2}|to\s*\d{1,2}|a\s*\d{1,2})?\s*(?:years?|ans|annees|yrs)/g)].map((m) => +m[1]).filter((n) => n > 0 && n < 25);
  if (yrs.length) { const n = Math.min(...yrs); return n <= 2 ? 'Junior (0-2 ans)' : n <= 5 ? 'Confirmé (3-5 ans)' : 'Senior (6 ans et +)'; }
  if (/\b(head|director|directeur|managing director|\bmd\b|executive director|vice president|\bvp\b|senior manager|principal|chief|lead\b|responsable)\b/.test(t)) return 'Senior (6 ans et +)';
  if (/\b(associate|senior analyst|confirme|experienced|manager|senior)\b/.test(t)) return 'Confirmé (3-5 ans)';
  if (/\b(junior|graduate|entry|analyst|analyste|assistant)\b/.test(t)) return 'Junior (0-2 ans)';
  return 'Non précisé';
}

// ---------- Informations explicites dans l'annonce ----------
function sentenceAround(text, idx, max = 220) {
  const start = Math.max(text.lastIndexOf('.', idx - 1) + 1, text.lastIndexOf('\n', idx - 1) + 1, idx - max / 2);
  let end = text.slice(idx).search(/[.\n]/);
  end = end < 0 ? Math.min(text.length, idx + max / 2) : Math.min(idx + end + 1, idx + max / 2);
  return text.slice(start, end).replace(/\s+/g, ' ').trim();
}

// Montant explicite (devise + nombre ≥ 4 chiffres ou « k ») dans une phrase parlant de rémunération.
const AMOUNT_RE = /(?:£|€|chf|eur|gbp|usd|\$)\s?\d{2,3}(?:[ ,.'’]\d{3})+|(?:£|€|chf|eur|gbp)\s?\d{2,3}\s?k\b|\d{2,3}(?:[ ,.'’]\d{3})+\s?(?:€|£|chf|eur|gbp|k€)|\d{2,3}\s?k€/i;
const PAY_WORDS = /salar|r[ée]mun[ée]ration|salaire|compensation|\bpay\b|package|brut|gross|per annum|annuel|annual|gratification|stipend|indemnit/i;
const SALARY_RE = { exec: (t) => { const re = new RegExp(AMOUNT_RE.source, 'gi'); let m; while ((m = re.exec(t))) { const s = sentenceAround(t, m.index); if (PAY_WORDS.test(s) && !/trillion|billion|milliard|million|\bbn\b|aum|encours|assets under|plan participants/i.test(s)) return m; } return null; } };
const VISA_RE = /\bvisas?\b|work permit|permis de travail|right to work|eligible to work|authori[sz]ed to work|autorisation de travail|work authori[sz]ation|titre de s[ée]jour/i;
const ELIG_RE = /convention de stage|conventionn|internship agreement|currently enrolled|enrolled in|ann[ée]e de c[ée]sure|gap year|fin d.[ée]tudes|final[- ]year|penultimate|must be a student|[ée]tudiant(?:e)? (?:en|de niveau)|student status|v\.?i\.?e\.? (?:eligibility|eligible)|[âa]g[ée]e? de (?:18 [àa] )?28 ans|under 29|moins de 29 ans|bac\s?\+\s?\d/i;

export function explicitInfo(text = '') {
  const out = {};
  if (!text) return out;
  for (const [key, re] of [['salary', SALARY_RE], ['visa', VISA_RE], ['eligibility', ELIG_RE]]) {
    const m = re.exec(text);
    if (m) {
      const s = sentenceAround(text, m.index);
      out[key] = s;
    }
  }
  return out;
}

// ---------- Adéquation au profil ----------
// Profil : Risk Management Analyst (V.I.E., Amundi Dublin), Fund Risk + Investment Compliance,
// souhaite évoluer vers l'investissement, les marchés ou le client.
// L'intitulé pèse lourd ; la description n'apporte que des signaux spécifiques.
const TITLE_SIGNALS = [
  [/fund risk|portfolio risk|investment risk|risque (de )?portefeuille|risques? (des )?fonds|performance (and|&) risk/, 'Fund / Portfolio Risk : cœur de votre expérience', 5],
  [/investment compliance|investment restriction|investment guideline|conformite (des )?investissements?/, 'Investment Compliance : expérience directe', 5],
  [/client portfolio manag|\bcpm\b|investment specialist|product specialist|portfolio specialist|\brfp\b|request for proposal|investment writer/, 'Rôle investissement/client, passerelle naturelle depuis le risque fonds', 5],
  [/market risk|risque(s)? de marche|counterparty|contrepartie|liquidity risk|risque de liquidite|credit risk|risque de credit/, 'Risque de marché / contrepartie / liquidité : compétences transférables', 4],
  [/structur(ing|er|eur)|\btrad(er|ing)\b|\bsales\b|vente|research|recherche|strategist/, 'Fonction marchés / research : la culture risque est un atout', 3],
  [/\brisk|risque/, 'Fonction risque', 2],
  [/complian|conformite/, 'Conformité', 2],
  [/asset manag|gestion d.actifs|investment|investissement|portfolio|portefeuille|fund|fonds|\betf\b/, 'Gestion d’actifs / investissement', 2],
];
const DESC_SIGNALS = [
  [/ucits|aifmd|\baifm?\b|opcvm|\bfia\b|management company|\bmanco\b|societe de gestion/, 'Cadre UCITS / AIFMD / ManCo', 1],
  [/fund risk|portfolio risk|investment compliance|investment restrictions|investment guidelines/, 'Missions proches de votre poste actuel', 1],
  [/value at risk|\bvar\b|stress test|liquidity risk|risque de liquidite/, 'VaR / stress tests / liquidité', 1],
];

export function profileMatch(job) {
  const title = norm(job.title);
  const desc = norm(`${job.category || ''} ${job.description || ''}`);
  const reasons = [];
  let score = 0, titleHits = 0;
  for (const [re, label, w] of TITLE_SIGNALS) if (re.test(title)) { reasons.push(label); score += w; titleHits++; if (titleHits >= 2) break; }
  for (const [re, label, w] of DESC_SIGNALS) if (re.test(desc)) { reasons.push(label); score += w; }
  if (job.zones?.includes('Dublin')) { reasons.push('À Dublin, votre ville actuelle'); score += 1; }
  else if (job.zones?.includes('Luxembourg')) { reasons.push('Luxembourg : place forte des fonds'); score += 1; }
  if (['Junior (0-2 ans)', 'Confirmé (3-5 ans)'].includes(job.level)) { reasons.push(`Niveau ${job.level.split(' (')[0].toLowerCase()} cohérent avec votre parcours`); score += 1; }
  if (job.contract === 'V.I.E.' || job.contract === 'Graduate programme') { reasons.push(`${job.contract} : format adapté à une évolution rapide`); score += 1; }
  if (job.level === 'Senior (6 ans et +)') score -= 4;
  if (job.level === 'Stage / alternance') score -= 2; // vous êtes déjà en poste
  if (job.families?.primary === 'IT, data & quant') score -= 4;
  if (job.sector === 'Fintech') score -= 4; // « portfolio manager » y désigne souvent un poste commercial
  if (['Juridique', 'Audit & inspection', 'Autres fonctions', 'Finance, comptabilité & contrôle'].includes(job.families?.primary)) score -= 2;
  const featured = titleHits > 0 && score >= 5;
  return { score, reasons: featured ? reasons.slice(0, 4) : [] };
}

// ---------- Type d'employeur, en un mot ----------
// Le type vient de la source ; pour les banques (CIB), il est affiné selon le métier de l'offre.
export function typeOf(job) {
  const t = job.sector || '';
  if (t !== 'CIB') return t;
  const x = norm(`${job.title} ${job.category || ''}`);
  if (/asset management|asset & wealth|asset and wealth|investment management|gestion d.actifs|\bjpmam\b|global alternatives/.test(x)) return 'Asset manager';
  if (/wealth|private bank|banque privee|gestion de fortune|private client|family office/.test(x)) return 'Wealth';
  if (/retail bank|branch|agence|particuliers|consumer bank|personal banking|barclaycard|chase uk|mortgage|credit card|conseiller clientele|banque de detail|community bank/.test(x)) return 'Retail';
  return 'CIB';
}

/** Enrichit un enregistrement brut d'offre avec les champs dérivés. */
export function enrich(job) {
  const zones = zonesOf(job.location);
  const contract = contractOf(job.contractRaw, job.title);
  const families = familiesOf(job.title, job.category);
  const level = levelOf(job.title, job.description, contract);
  const info = explicitInfo(job.description || '');
  const e = { ...job, sector: typeOf(job), zones, contract, families, level, info };
  e.match = profileMatch(e);
  return e;
}
