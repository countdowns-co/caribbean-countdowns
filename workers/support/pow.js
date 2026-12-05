/* Proof-of-work challenge, signed and stateless: the Worker hands out { nonce, exp, bits, sig };
 * the browser finds a number so that SHA-256("<nonce>:<solution>") starts with `bits` zero bits.
 * sig = HMAC-SHA256(SALT_SECRET, "<nonce>.<exp>.<UTC day>"). Replay is stopped by the nonces table. */
const enc = new TextEncoder();
export const DEFAULT_BITS = 15;
export const TTL_SECONDS = 300;

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
export const dayOf = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
export const bitsOf = (env) => Number(env.POW_BITS) || DEFAULT_BITS;

async function hmac(secret, message) {
  const key = await crypto.subtle.importKey('raw', enc.encode(String(secret)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
}

function sameString(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function issueChallenge(env, now = Date.now()) {
  const nonce = [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const exp = Math.floor(now / 1000) + TTL_SECONDS;
  const sig = await hmac(env.SALT_SECRET, `${nonce}.${exp}.${dayOf(now)}`);
  return { nonce, exp, bits: bitsOf(env), sig };
}

export async function verifyChallenge(env, c, now = Date.now()) {
  if (!c || typeof c.nonce !== 'string' || !/^[0-9a-f]{16}$/.test(c.nonce)) return false;
  if (!Number.isInteger(c.exp) || typeof c.sig !== 'string') return false;
  if (c.exp < Math.floor(now / 1000)) return false;
  if (c.exp > Math.floor(now / 1000) + TTL_SECONDS + 5) return false;
  return sameString(c.sig, await hmac(env.SALT_SECRET, `${c.nonce}.${c.exp}.${dayOf(now)}`));
}

export function hasLeadingZeroBits(bytes, bits) {
  let left = bits;
  for (let i = 0; i < bytes.length && left > 0; i++) {
    const take = Math.min(8, left);
    if ((bytes[i] >> (8 - take)) !== 0) return false;
    left -= take;
  }
  return left <= 0;
}

export async function checkSolution(nonce, solution, bits) {
  if (typeof solution !== 'string' || !/^\d{1,12}$/.test(solution)) return false;
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(`${nonce}:${solution}`));
  return hasLeadingZeroBits(new Uint8Array(digest), bits);
}
