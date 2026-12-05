import { BASE_BANNED } from './banned.js';

export const LANGS = ['en', 'fr', 'kr', 'es'];
const VALID = /^\p{L}[\p{L}'-]*\p{L}$/u;
const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/['’-]/g, '').toLowerCase();

/* NFC, lowercase, typographic apostrophe → '. Returns null unless the word is 3 to 24 letters
 * (apostrophe or hyphen allowed inside, never doubled). No digit, space, link or hidden character survives. */
export function normalizeWord(raw) {
  if (typeof raw !== 'string') return null;
  const w = raw.normalize('NFC').toLowerCase().replace(/’/g, "'");
  const len = Array.from(w).length;
  if (len < 3 || len > 24) return null;
  if (!VALID.test(w) || /['-]{2}/.test(w)) return null;
  return w;
}

export function isBanned(word, extra = []) {
  const f = fold(word);
  return [...BASE_BANNED, ...extra].some((b) => typeof b === 'string' && fold(b) === f);
}
