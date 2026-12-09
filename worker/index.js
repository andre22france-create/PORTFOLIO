// worker/index.js — Cloudflare Worker davanti agli asset statici.
// Alla PRIMA visita sceglie la lingua dalla nazione del visitatore: Italia (e San Marino / Città del Vaticano) → /it/, resto del mondo → inglese.
// Non interviene se: il visitatore ha già scelto una lingua con il selettore IT | EN (cookie "lang"), è un crawler/anteprima social
// (Google deve poter vedere entrambe le versioni), la nazione non è nota. Tutto il resto passa agli asset senza modifiche.
const ITALIAN = new Set(['IT', 'SM', 'VA']);
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|facebot|whatsapp|telegram|linkedin|pinterest|embedly|preview|lighthouse|headless|curl|wget|python|axios|go-http/i;

export default {
  async fetch(request, env) {
    if (request.method === 'GET' || request.method === 'HEAD') {
      const redirect = langRedirect(request);
      if (redirect) return redirect;
    }
    return env.ASSETS.fetch(request);
  },
};

export function langRedirect(request) {
  const cookie = request.headers.get('Cookie') || '';
  if (/(?:^|;\s*)lang=(it|en)(?:;|$)/.test(cookie)) return null; // scelta esplicita del visitatore
  if (BOT.test(request.headers.get('User-Agent') || '')) return null;
  const country = String((request.cf && request.cf.country) || request.headers.get('CF-IPCountry') || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(country) || country === 'XX' || country === 'T1') return null; // nazione sconosciuta o Tor
  const want = ITALIAN.has(country) ? 'it' : 'en';
  const url = new URL(request.url);
  const onIt = url.pathname === '/it' || url.pathname.startsWith('/it/');
  if (want === 'it' && !onIt) url.pathname = '/it' + url.pathname;
  else if (want === 'en' && onIt) url.pathname = url.pathname.replace(/^\/it(?=\/|$)/, '') || '/';
  else return null;
  return new Response(null, { status: 302, headers: { Location: url.toString(), 'Cache-Control': 'no-store', Vary: 'Cookie' } });
}
