/* support Worker — caribbean.countdowns.co/api/support/*
 * Word wall for /support/wall/: a visitor sends ONE word (the message never leaves the browser).
 *   GET  /api/support/challenge → { nonce, exp, bits, sig }  (proof-of-work, signed, stateless)
 *   POST /api/support/word      → { word, lang, nonce, exp, sig, solution, hp }
 *   GET  /api/support/wall      → { total, since, words: [{ w, n }] }  (approved words only, cached 5 min)
 * D1 binding: DB · secret: SALT_SECRET · ratelimit: RATE_LIMITER · cron: daily purge.
 * Privacy: no IP, no message, no browser string is stored. One word per device per day uses a one-way
 * hash of network + country + browser, kept 2 days at most. Mode (approve/auto) and extra banned words
 * live in the D1 settings table and change without a deploy. */
import { issueChallenge, verifyChallenge, checkSolution, bitsOf, dayOf } from './pow.js';
import { normalizeWord, isBanned, LANGS } from './words.js';
import { getSettings, insertDevice, useNonce, insertWord, countToday, wall, purge, DAILY_CAP } from './db.js';

const MAX_BODY = 2048;
const HEADERS = { 'Content-Type': 'application/json', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };

function json(obj, status = 200, extra = {}) {
  return new Response(JSON.stringify(obj), { status, headers: { ...HEADERS, 'Cache-Control': 'no-store', ...extra } });
}
const fail = (error, status) => json({ error }, status);

// Visitor key built without the IP address (same idea as the suggest Worker): the zone removes visitor IPs,
// so network (ASN) + country + browser string are hashed with a daily salt. Non-reversible, not stored in clear.
async function deviceKey(request, env, day) {
  const ip = request.headers.get('CF-Connecting-IP');
  const cf = request.cf || {};
  const raw = ip ? `ip:${ip}` : `net:${cf.asn ?? ''}:${cf.country ?? ''}:${request.headers.get('User-Agent') ?? ''}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${env.SALT_SECRET}:${day}:${raw}`));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

async function rateLimited(request, env) {
  const key = (await deviceKey(request, env, 'rate')).slice(0, 16);
  const { success } = await env.RATE_LIMITER.limit({ key });
  return !success;
}

async function handleWord(request, env) {
  const ct = request.headers.get('Content-Type') || '';
  if (!ct.includes('application/json')) return fail('unsupported_media_type', 415);
  const text = await request.text();
  if (text.length > MAX_BODY) return fail('payload_too_large', 413);
  let body;
  try { body = JSON.parse(text); } catch { return fail('bad_json', 400); }
  if (!body || typeof body !== 'object') return fail('bad_json', 400);

  // Only these fields are read; anything else is ignored.
  const { word: rawWord, lang, nonce, exp, sig, solution, hp } = body;
  if (hp !== undefined && hp !== '') return fail('bad_request', 400);
  const now = Date.now();
  if (!(await verifyChallenge(env, { nonce, exp, sig }, now))) return fail('bad_challenge', 400);
  if (!(await checkSolution(nonce, solution, bitsOf(env)))) return fail('bad_solution', 400);
  const word = normalizeWord(rawWord);
  if (!word) return fail('invalid_word', 400);
  if (!LANGS.includes(lang)) return fail('invalid_lang', 400);

  const settings = await getSettings(env.DB);
  if (isBanned(word, settings.banned)) return fail('word_not_allowed', 422);

  const day = dayOf(now);
  if (!(await useNonce(env.DB, nonce, day))) return fail('challenge_used', 409);
  if ((await countToday(env.DB, day)) >= DAILY_CAP) return fail('busy', 503);
  if (!(await insertDevice(env.DB, day, await deviceKey(request, env, day)))) return fail('already_today', 429);

  await insertWord(env.DB, { word, lang, day, status: settings.mode === 'auto' ? 'approved' : 'pending', now });
  return json({ ok: true }, 201);
}

async function handleWall(request, env) {
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const cacheKey = new Request(new URL(request.url).origin + '/api/support/wall');
  if (cache) { const hit = await cache.match(cacheKey); if (hit) return hit; }
  let data; let degraded = false;
  try { data = await wall(env.DB); } catch { data = { total: 0, since: null, words: [] }; degraded = true; }
  const res = json(degraded ? { ...data, degraded: true } : data, 200, { 'Cache-Control': degraded ? 'no-store' : 'public, max-age=300' });
  if (cache && !degraded) await cache.put(cacheKey, res.clone());
  return res;
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname.replace(/\/+$/, '');
    const routes = { '/api/support/challenge': 'GET', '/api/support/word': 'POST', '/api/support/wall': 'GET' };
    if (!(path in routes)) return fail('not_found', 404);
    if (request.method !== routes[path]) return fail('method_not_allowed', 405);

    if (path === '/api/support/wall') return handleWall(request, env);
    if (!env.SALT_SECRET) return fail('misconfigured', 500);
    if (await rateLimited(request, env)) return fail('rate_limited', 429);
    if (path === '/api/support/challenge') return json(await issueChallenge(env));
    return handleWord(request, env);
  },

  async scheduled(event, env) {
    await purge(env.DB, event && event.scheduledTime ? event.scheduledTime : Date.now());
  },
};
