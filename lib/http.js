// Petit client HTTP : user-agent explicite, délai max, quelques tentatives.
const UA = 'Mozilla/5.0 (compatible; VeilleEmploisFinance/0.1; usage personnel)';

export async function get(url, { headers = {}, timeout = 30000, retries = 2, method = 'GET', body } = {}) {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(url, {
        method, body, signal: ctrl.signal, redirect: 'follow',
        headers: { 'User-Agent': UA, 'Accept-Language': 'en-GB,en;q=0.9,fr;q=0.8', ...headers },
      });
      clearTimeout(t);
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`HTTP ${res.status} sur ${new URL(url).host}`);
        if (res.headers.get('cf-mitigated')) lastErr = new Error(`HTTP ${res.status} : contrôle anti-robot (Cloudflare) sur ${new URL(url).host}`);
        if (attempt < retries) { await sleep(1500 * (attempt + 1)); continue; }
        throw lastErr;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status} sur ${new URL(url).host}`);
      return res;
    } catch (e) {
      clearTimeout(t);
      lastErr = e.name === 'AbortError' ? new Error(`Délai dépassé (${timeout / 1000}s) sur ${new URL(url).host}`) : e;
      if (/HTTP 4\d\d/.test(lastErr.message) && !/429/.test(lastErr.message)) throw lastErr;
      if (attempt < retries) { await sleep(1500 * (attempt + 1)); continue; }
    }
  }
  throw lastErr;
}

export const getText = async (url, opts) => (await get(url, opts)).text();
export const getJson = async (url, opts) => (await get(url, { ...opts, headers: { Accept: 'application/json', ...(opts?.headers || {}) } })).json();
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Exécute fn sur chaque élément avec une concurrence limitée.
export async function pool(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

// Décodage HTML minimal (entités nommées courantes + numériques).
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', eacute: 'é', egrave: 'è', ecirc: 'ê', agrave: 'à', acirc: 'â', ccedil: 'ç', ocirc: 'ô', ucirc: 'û', ugrave: 'ù', icirc: 'î', iuml: 'ï', euml: 'ë', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…', euro: '€', pound: '£', laquo: '«', raquo: '»', Eacute: 'É' };
export function decode(s = '') {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10));
    return ENT[e] ?? m;
  });
}
export const stripTags = (s = '') => decode(String(s).replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|div|h\d)>/gi, '\n').replace(/<[^>]+>/g, ' ')).replace(/[ \t ]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
