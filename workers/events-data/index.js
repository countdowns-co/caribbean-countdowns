/* events-data Worker — caribbean.countdowns.co/api/events/:year
 * R2 binding:  CARIBBEAN_DATA (bucket: caribbean-data)
 * Rate limit:  EVENTS_RL (ratelimit binding — see wrangler.toml)
 * Secrets (wrangler secret put): KEY_MEDIUM, KEY_PREMIUM
 *
 * GET /api/events/2026                          → events-2026.json (tier-filtered)
 * GET /api/events/2026?country=Trinidad%20and%20Tobago → filtered by country (full name)
 * GET /api/events/2026?type=music               → filtered by type
 *
 * Tiers (header X-API-Key, silent fallback to free on missing/unknown key):
 *   free    (no key)   → name, startDate, endDate, country
 *   medium  KEY_MEDIUM → + description, type, website
 *   premium KEY_PREMIUM→ explicit allowlist of known fields (NOT a raw passthrough).
 *                        Also merges in events-{year}-candidates.json (events failing a
 *                        listing criterion, e.g. not yet 2nd edition), tagged listed:false.
 *                        Also merges in events-{year}-premium.json (falls back to the older
 *                        events-{year}-pricerange.json), joined by internal id with name+country as
 *                        fallback: priceRangeEstimate (visitor: watch/attend),
 *                        participantPriceRangeEstimate (entry fee for participants), priceCheckedDate,
 *                        avgAttendance (under_200 | 200_1000 | 1000_plus), attendanceYear and
 *                        attendanceSource. The internal id itself is never returned.
 *                        Free/medium never fetch either object.
 *
 * Security (see caribbean-countdowns-api/api-authorization-audit.html):
 *   A — keys compared in constant time; free traffic rate-limited per IP.
 *   B — premium is an explicit allowlist so a newly-added data field never auto-leaks.
 *   C — CORS is '*' only for anonymous reads; keyed calls require an allowlisted Origin.
 *   D — 404 does not echo the internal R2 object key.
 */

// ---- client-key v1: identical in every Worker (checked by workers/_shared/test.mjs) ----
// Visitor key for rate limits and daily fingerprints, built without the IP address. The zone has the
// "Remove visitor IP headers" Managed Transform ON (visitor IPs are not passed on to the origin), so
// CF-Connecting-IP is absent in Workers and every visitor used to share one key ("unknown"). The key is a
// hash of the network (ASN), the country and the browser string: non-reversible, no IP kept. Devices on the
// same network with the same browser share a key. If the transform is ever switched off, the IP is used.
async function clientKey(request, salt = '') {
  const ip = request.headers.get('CF-Connecting-IP');
  const cf = request.cf || {};
  const raw = ip
    ? `ip:${ip}`
    : `net:${cf.asn ?? ''}:${cf.country ?? ''}:${request.headers.get('User-Agent') ?? ''}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${raw}`));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16);
}
// ---- end client-key ----

const ALLOWED_YEARS   = ['2026', '2027'];
const API_VERSION     = '1';
// First-party origins allowed to send X-API-Key from a browser. Anonymous reads stay open ('*').
const ALLOWED_ORIGINS = ['https://caribbean.countdowns.co'];

const FIELDS = {
  free:    ['name', 'startDate', 'endDate', 'country'],
  medium:  ['name', 'startDate', 'endDate', 'country', 'description', 'type', 'website'],
  // Explicit allowlist (was `null` = raw passthrough). Adding a field to the data does NOT
  // expose it until it is listed here — turns a data edit back into a deliberate code decision.
  // 'listed' is stamped by fetch() below (true for events-{year}.json, false for
  // events-{year}-candidates.json) — it is never present in the source JSON files.
  // priceRangeEstimate/participantPriceRangeEstimate/priceCheckedDate and
  // avgAttendance/attendanceYear/attendanceSource come from events-{year}-premium.json
  // (falls back to the older events-{year}-pricerange.json) — premium-only, never on free/medium.
  // priceRangeEstimate = what a visitor pays to watch/attend (free = known free, absent = unknown);
  // participantPriceRangeEstimate = what a participant pays to enter (absent = no entry fee data).
  // Price buckets from 100 up are floors: over_100 = 100-200 EUR ... over_1000 = 1000 EUR and more.
  // avgAttendance = under_200 | 200_1000 | 1000_plus, for the year in attendanceYear, with its source.
  // edition = number of this edition, firstYear = year of the first edition; both come from events-{year}.json
  // and are optional (absent when unknown). Exposed on premium only.
  // status = "rescheduled" | "cancelled" (optional): free and medium never receive such an event (it is
  // dropped below); premium receives it with its status, for the history.
  premium: ['name', 'startDate', 'endDate', 'country', 'description', 'type', 'website',
            'timezone', 'city', 'details', 'image', 'tickets', 'register', 'eco', 'listed',
            'priceRangeEstimate', 'participantPriceRangeEstimate', 'priceCheckedDate',
            'avgAttendance', 'attendanceYear', 'attendanceSource',
            'edition', 'firstYear', 'status'],
};

// Keys copied from an events-{year}-premium.json entry onto the matching event (premium only).
const PREMIUM_ENRICHMENT = ['priceRangeEstimate', 'participantPriceRangeEstimate', 'priceCheckedDate',
                            'avgAttendance', 'attendanceYear', 'attendanceSource'];

// Constant-time key comparison — avoids a timing side-channel on the secret keys.
function safeEq(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  if (ea.byteLength !== eb.byteLength) return false;      // length is not secret
  return crypto.subtle.timingSafeEqual(ea, eb);          // Workers runtime extension
}

// Missing or unknown key → free (no leakage, no 401).
const getTier = (apiKey, env) =>
  !apiKey                           ? 'free'
  : safeEq(apiKey, env.KEY_PREMIUM) ? 'premium'
  : safeEq(apiKey, env.KEY_MEDIUM)  ? 'medium'
  : 'free';

// free/medium: fixed sets, always present → null-fill keeps a stable shape.
// premium: allowlist filtered to present keys → output byte-identical to today for existing
// records, but any field NOT in the list (a future addition) is dropped.
const project = (ev, tier) =>
  tier === 'premium'
    ? Object.fromEntries(FIELDS.premium.filter(f => f in ev).map(f => [f, ev[f]]))
    : Object.fromEntries(FIELDS[tier].map(f => [f, ev[f] ?? null]));

// '*' for anonymous reads; for keyed requests, reflect an allowlisted Origin or grant nothing.
function corsHeaders(request) {
  const hasKey = !!request.headers.get('X-API-Key');
  const origin = request.headers.get('Origin');
  const allow  = !hasKey                                  ? '*'
    : (origin && ALLOWED_ORIGINS.includes(origin))        ? origin
    : null;
  const h = {
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'X-API-Key',
    'Access-Control-Max-Age':       '86400',
  };
  if (allow) { h['Access-Control-Allow-Origin'] = allow; h['Vary'] = 'Origin'; }
  return h;
}

function jsonResponse(body, status = 200, extra = {}, cors = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...cors,
      'Content-Type':           'application/json',
      'X-Content-Type-Options': 'nosniff',
      'X-API-Version':          API_VERSION,
      ...extra,
    },
  });
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }
    if (request.method !== 'GET') {
      return jsonResponse({ error: 'Method not allowed' }, 405, {}, cors);
    }

    const url   = new URL(request.url);
    // pathname: /api/events/2026  →  parts: ['api','events','2026']
    const parts = url.pathname.split('/').filter(Boolean);
    const year  = parts[2];

    if (!year || !ALLOWED_YEARS.includes(year)) {
      return jsonResponse({ error: 'Not found', allowedYears: ALLOWED_YEARS }, 404, {}, cors);
    }

    const tier = getTier(request.headers.get('X-API-Key'), env);

    // Abuse control: throttle anonymous/free traffic per IP; medium/premium keys are exempt.
    if (tier === 'free' && env.EVENTS_RL) {
      const { success } = await env.EVENTS_RL.limit({ key: await clientKey(request) });
      if (!success) {
        return jsonResponse({ error: 'Rate limit exceeded' }, 429, { 'Retry-After': '60' }, cors);
      }
    }

    const key    = `events-${year}.json`;
    const object = await env.CARIBBEAN_DATA.get(key);

    if (!object) {
      console.log('events-data miss', key);   // internal only — not echoed to caller
      return jsonResponse({ error: 'Data not available' }, 404, {}, cors);
    }

    let events;
    try {
      events = JSON.parse(await object.text());
    } catch {
      return jsonResponse({ error: 'Data parse error' }, 500, {}, cors);
    }

    // Premium only: merge in events that fail a listing criterion (e.g. not yet
    // a 2nd edition) from a separate R2 object. Free/medium never fetch this —
    // one less R2 read on the hot path, and it keeps them structurally unable
    // to see unlisted events. Missing object (no candidates that year) → [].
    if (tier === 'premium') {
      const candidatesObject = await env.CARIBBEAN_DATA.get(`events-${year}-candidates.json`);
      let candidates = [];
      if (candidatesObject) {
        try {
          candidates = JSON.parse(await candidatesObject.text());
        } catch {
          return jsonResponse({ error: 'Data parse error' }, 500, {}, cors);
        }
      }
      events = [
        ...events.map(e => ({ ...e, listed: true })),
        ...candidates.map(e => ({ ...e, listed: false })),
      ];

      // Premium only: attach the enrichment data (price ranges, attendance) from a separate R2 object,
      // joined by the internal id when both sides have one (survives a rename), otherwise by name+country.
      // events-{year}-premium.json is the current file; events-{year}-pricerange.json is read only while
      // it does not exist yet. Missing both → [], same as candidates.
      // The id is only used here: it is not in any FIELDS list, so it is never returned.
      const premiumObject = await env.CARIBBEAN_DATA.get(`events-${year}-premium.json`)
        || await env.CARIBBEAN_DATA.get(`events-${year}-pricerange.json`);
      let enrichment = [];
      if (premiumObject) {
        try {
          enrichment = JSON.parse(await premiumObject.text());
        } catch {
          return jsonResponse({ error: 'Data parse error' }, 500, {}, cors);
        }
      }
      const enrichById  = new Map(enrichment.filter(p => p.id).map(p => [p.id, p]));
      const enrichByKey = new Map(enrichment.map(p => [`${p.name}::${p.country}`, p]));
      events = events.map(e => {
        const extra = (e.id && enrichById.get(e.id)) || enrichByKey.get(`${e.name}::${e.country}`);
        if (!extra) return e;
        const merged = { ...e };
        for (const k of PREMIUM_ENRICHMENT) if (extra[k] !== undefined) merged[k] = extra[k];
        return merged;
      });
    }

    // An event with a status (rescheduled or cancelled) is hidden from free and medium; premium keeps it.
    if (tier !== 'premium') events = events.filter(e => !e.status);

    // Optional query filters — stackable, applied before tier projection.
    const country = url.searchParams.get('country');
    const type    = url.searchParams.get('type');

    if (country) events = events.filter(e => e.country === country);
    if (type)    events = events.filter(e => e.type    === type);

    // X-Total-Count reflects the (post-filter) result set, before projection.
    const total = events.length;
    events = events.map(e => project(e, tier));

    return jsonResponse(events, 200, {
      'Cache-Control': tier === 'free' ? 'public, max-age=3600' : 'private, max-age=300',
      'X-Total-Count': String(total),
      'X-API-Tier':    tier,
    }, cors);
  },
};
