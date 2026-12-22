// Events quiz question generator. Pure module: no I/O, no network, no storage.
// Importable from Astro (build time) and from `node --test`.
//
// Known limitation: country names are used exactly as given in the data, in
// all four languages (the data holds one spelling per country).
// Event names are never translated. Numbers are written the same everywhere.

/**
 * @typedef {{q: string, opts: string[], explain: string}} LangBlock
 * @typedef {{
 *   type: "month"|"country"|"type"|"edition",
 *   answer: number,
 *   answerText: string,
 *   en: LangBlock, fr: LangBlock, kr: LangBlock, es: LangBlock
 * }} Question
 * @typedef {{
 *   id?: string, name?: string, startDate?: string, endDate?: string,
 *   city?: string, country?: string, type?: string,
 *   edition?: number, firstYear?: number, status?: string
 * }} EventRecord
 */

export const LANGS = ["en", "fr", "kr", "es"];

/** Month names per language (kr = Kreyol). */
export const MONTHS = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  fr: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
  kr: ["Janvye", "Fevriye", "Mas", "Avril", "Me", "Jen", "Jiyè", "Out", "Sèptanm", "Oktòb", "Novanm", "Desanm"],
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
};

/** Event type labels per language. */
export const TYPE_LABELS = {
  music: { en: "Music", fr: "Musique", kr: "Mizik", es: "Música" },
  sport: { en: "Sport", fr: "Sport", kr: "Espò", es: "Deporte" },
  sailing: { en: "Sailing", fr: "Voile", kr: "Navigasyon", es: "Vela" },
  art: { en: "Art", fr: "Art", kr: "Atizay", es: "Arte" },
  carnival: { en: "Carnival", fr: "Carnaval", kr: "Kanaval", es: "Carnaval" },
  food: { en: "Food", fr: "Gastronomie", kr: "Manje", es: "Gastronomía" },
  culture: { en: "Culture", fr: "Culture", kr: "Kilti", es: "Cultura" },
  other: { en: "Other", fr: "Autre", kr: "Lòt", es: "Otro" },
};

const TEMPLATES = {
  month: {
    en: (n, y) => `In which month did ${n} take place in ${y}?`,
    fr: (n, y) => `En quel mois a eu lieu ${n} en ${y} ?`,
    kr: (n, y) => `Nan ki mwa ${n} te fèt an ${y} ?`,
    es: (n, y) => `¿En qué mes se celebró ${n} en ${y}?`,
  },
  country: {
    en: (n) => `In which country is ${n} held?`,
    fr: (n) => `Dans quel pays se tient ${n} ?`,
    kr: (n) => `Nan ki peyi ${n} ap fèt ?`,
    es: (n) => `¿En qué país se celebra ${n}?`,
  },
  type: {
    en: (n) => `What kind of event is ${n}?`,
    fr: (n) => `Quel type d'événement est ${n} ?`,
    kr: (n) => `Ki kalite evènman ${n} ye ?`,
    es: (n) => `¿Qué tipo de evento es ${n}?`,
  },
  edition: {
    en: (n, y) => `Which edition of ${n} took place in ${y}?`,
    fr: (n, y) => `Quelle édition de ${n} a eu lieu en ${y} ?`,
    kr: (n, y) => `Ki edisyon ${n} ki te fèt an ${y} ?`,
    es: (n, y) => `¿Qué edición de ${n} se celebró en ${y}?`,
  },
};

const EDITION_WORD = { en: "edition", fr: "édition", kr: "edisyon", es: "edición" };

/** Seeded PRNG (mulberry32). @param {number} seed */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates shuffle, returns a new array. */
function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const nonEmpty = (v) => typeof v === "string" && v.trim() !== "";

/** Country names that denote the same place; never offered together. */
const SAME_PLACE_GROUPS = [
  ["Tobago", "Trinidad and Tobago"],
  ["Saint-Martin", "Sint-Maarten"],
  ["Marie-Galante", "Guadeloupe"],
];

/**
 * Words that give a country away when they appear in an event name
 * (whole-word, case and accent insensitive). The country itself is always
 * included; twins (same place) share each other's aliases.
 */
const COUNTRY_ALIASES = {
  "Sint-Maarten": ["Maarten", "Martin", "SXM"],
  "Saint-Martin": ["Maarten", "Martin", "SXM"],
  "Antigua and Barbuda": ["Antigua", "Barbuda"],
  "Saint Kitts and Nevis": ["Kitts", "Nevis"],
  "Cayman Islands": ["Cayman"],
  "British Virgin Islands": ["BVI", "Virgin"],
  "US Virgin Islands": ["USVI", "Virgin"],
  "French Guiana": ["Guyane", "Guiana"],
  "Saint Lucia": ["Lucia", "Lucian", "Sainte-Lucie"],
  "Saint Vincent and the Grenadines": ["Vincent", "Grenadines"],
  "St. Barth": ["Barth", "Barths", "Saint-Barthelemy"],
  "Trinidad and Tobago": ["Trinidad", "Tobago", "T&T"],
  Tobago: ["Trinidad", "Tobago", "T&T"],
  "Turks and Caicos Islands": ["Turks", "Caicos", "TCI"],
  "Dominican Republic": ["Dominicana", "Dominican", "Dominicano"],
  Martinique: ["Martinik", "Martiniquaise", "Madinina", "Martinica"],
  Guadeloupe: ["Gwada", "Gwadloup", "Karukera", "Transkarukera"],
  "Marie-Galante": ["Galante", "Karukera"],
  "Puerto Rico": ["Boricua"],
};

/** @param {string} country @returns {string[]} lower-cased names of the same place */
function twinsOf(country) {
  const c = country.trim().toLowerCase();
  const out = [];
  for (const g of SAME_PLACE_GROUPS) {
    const low = g.map((x) => x.toLowerCase());
    if (low.includes(c)) out.push(...low);
  }
  return out;
}

/** Lower-case, accent-free form used for leak checks. */
const fold = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** True when the event name contains the country or any of its aliases. */
function countryLeaks(name, country) {
  const c = country.trim();
  if (fold(name).includes(fold(c))) return true;
  const words = new Set();
  for (const k of [c, ...SAME_PLACE_GROUPS.filter((g) => g.some((x) => fold(x) === fold(c))).flat()]) {
    for (const key of Object.keys(COUNTRY_ALIASES)) {
      if (fold(key) === fold(k)) COUNTRY_ALIASES[key].forEach((w) => words.add(w));
    }
  }
  const text = fold(name);
  return [...words].some((w) => hasWord(text, fold(w)));
}

const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whole-word, case-insensitive, Unicode-aware match of `word` in `text`. */
function hasWord(text, word) {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(word)}(?![\\p{L}\\p{N}])`, "iu").test(text);
}

/** Type pairs with overlapping meaning: never in one question. */
const TYPE_CONFLICTS = [
  ["culture", "music"],
  ["culture", "art"],
  ["culture", "carnival"],
  ["culture", "food"],
  ["art", "carnival"],
  ["sport", "sailing"],
];
const typesConflict = (a, b) => TYPE_CONFLICTS.some(([x, y]) => (a === x && b === y) || (a === y && b === x));

/**
 * Pick 3 distractor types that do not conflict with the answer or each other.
 * "other" is never used. Returns null when no valid set exists.
 */
function pickTypeDistractors(answer, types, rng) {
  const cands = types.filter((t) => t !== answer && t !== "other" && TYPE_LABELS[t] && !typesConflict(t, answer));
  const combos = [];
  for (let i = 0; i < cands.length; i++)
    for (let j = i + 1; j < cands.length; j++)
      for (let k = j + 1; k < cands.length; k++) {
        const c = [cands[i], cands[j], cands[k]];
        if (!typesConflict(c[0], c[1]) && !typesConflict(c[0], c[2]) && !typesConflict(c[1], c[2])) combos.push(c);
      }
  if (!combos.length) return null;
  return combos[Math.floor(rng() * combos.length)];
}

/** @param {EventRecord} e @param {string} today */
function isEligible(e, today) {
  if (!e || typeof e !== "object") return false;
  if (e.status !== undefined && e.status !== null && String(e.status).trim() !== "") return false;
  for (const f of ["name", "city", "country", "type", "startDate", "endDate"]) {
    if (!nonEmpty(e[f])) return false;
  }
  if (!DATE_RE.test(e.startDate) || !DATE_RE.test(e.endDate)) return false;
  if (e.endDate < e.startDate) return false;
  return e.endDate < today;
}

/** @param {string} start @param {string} end @param {string} lang */
function formatRange(start, end, lang) {
  const [sy, sm, sd] = start.split("-").map(Number);
  const [ey, em, ed] = end.split("-").map(Number);
  const mn = (m) => MONTHS[lang][m - 1];
  if (start === end) return `${sd} ${mn(sm)} ${sy}`;
  if (sy === ey && sm === em) return `${sd}–${ed} ${mn(sm)} ${sy}`;
  if (sy === ey) return `${sd} ${mn(sm)} – ${ed} ${mn(em)} ${sy}`;
  return `${sd} ${mn(sm)} ${sy} – ${ed} ${mn(em)} ${ey}`;
}

function explainLine(e, lang) {
  const when = formatRange(e.startDate, e.endDate, lang);
  const ed = validEdition(e) ? ` (${EDITION_WORD[lang]} ${e.edition})` : "";
  return `${e.name}${ed}, ${when}, ${e.city}, ${e.country}.`;
}

/** Edition is usable only when a positive integer consistent with firstYear. */
function validEdition(e) {
  if (!Number.isInteger(e.edition) || e.edition < 1) return false;
  if (e.firstYear !== undefined && e.firstYear !== null) {
    const year = Number(e.startDate.slice(0, 4));
    if (e.edition !== year - e.firstYear + 1) return false;
  }
  return true;
}

/**
 * Build a question from the right answer index plus per-language option arrays.
 * @returns {Question}
 */
function make(type, e, rng, texts, optsByLang, answerIdxBeforeShuffle) {
  const order = shuffle([0, 1, 2, 3], rng);
  const answer = order.indexOf(answerIdxBeforeShuffle);
  const q = { type, answer, answerText: optsByLang.en[answerIdxBeforeShuffle] };
  for (const l of LANGS) {
    q[l] = {
      q: texts[l],
      opts: order.map((i) => optsByLang[l][i]),
      explain: explainLine(e, l),
    };
  }
  return /** @type {Question} */ (q);
}

/** Pick `n` distinct items from a list using the rng. */
function pick(list, n, rng) {
  return shuffle(list, rng).slice(0, n);
}

/**
 * @param {EventRecord[]} events merged event records
 * @param {string} today YYYY-MM-DD; only events ending strictly before it are used
 * @param {number} seed integer seed; same input gives the same output
 * @returns {Question[]}
 */
export function buildEventQuestions(events, today, seed) {
  const rng = mulberry32(seed);
  const eligible = (Array.isArray(events) ? events : []).filter((e) => isEligible(e, today));

  // Same name twice in the same year: skip both for every question type.
  const counts = new Map();
  for (const e of eligible) {
    const k = `${e.name}|${e.startDate.slice(0, 4)}`;
    counts.set(k, (counts.get(k) || 0) + 1);
  }
  const usable = eligible.filter((e) => counts.get(`${e.name}|${e.startDate.slice(0, 4)}`) === 1);

  // Country and type questions do not depend on the year: one per event name,
  // built from the most recent usable occurrence.
  const latestByName = new Map();
  for (const e of usable) {
    const cur = latestByName.get(e.name);
    if (!cur || e.startDate > cur.startDate) latestByName.set(e.name, e);
  }

  const countries = [...new Set(eligible.map((e) => e.country))];
  const types = [...new Set(eligible.map((e) => e.type))];
  /** @type {Question[]} */
  const out = [];

  for (const e of usable) {
    const year = e.startDate.slice(0, 4);
    const sm = Number(e.startDate.slice(5, 7));
    const sameMonth = e.startDate.slice(0, 7) === e.endDate.slice(0, 7);

    const monthLeak = LANGS.some((l) => hasWord(e.name, MONTHS[l][sm - 1]));
    if (sameMonth && !monthLeak) {
      const others = pick([...Array(12).keys()].filter((m) => m !== sm - 1), 3, rng);
      const idx = [sm - 1, ...others];
      const opts = {};
      for (const l of LANGS) opts[l] = idx.map((m) => MONTHS[l][m]);
      const texts = {};
      for (const l of LANGS) texts[l] = TEMPLATES.month[l](e.name, year);
      out.push(make("month", e, rng, texts, opts, 0));
    }

    if (latestByName.get(e.name) === e) {
      const twins = twinsOf(e.country);
      const otherCountries = countries.filter((c) => c !== e.country && !twins.includes(c.trim().toLowerCase()));
      if (otherCountries.length >= 3 && !countryLeaks(e.name, e.country)) {
        const list = [e.country, ...pick(otherCountries, 3, rng)];
        const opts = {};
        const texts = {};
        for (const l of LANGS) {
          opts[l] = list;
          texts[l] = TEMPLATES.country[l](e.name);
        }
        out.push(make("country", e, rng, texts, opts, 0));
      }

      const typeLeak = TYPE_LABELS[e.type] && (hasWord(e.name, e.type) || hasWord(e.name, TYPE_LABELS[e.type].en));
      const dist = e.type !== "other" && TYPE_LABELS[e.type] && !typeLeak ? pickTypeDistractors(e.type, types, rng) : null;
      if (dist) {
        const list = [e.type, ...dist];
        const opts = {};
        const texts = {};
        for (const l of LANGS) {
          opts[l] = list.map((t) => TYPE_LABELS[t][l]);
          texts[l] = TEMPLATES.type[l](e.name);
        }
        out.push(make("type", e, rng, texts, opts, 0));
      }
    }

    if (validEdition(e) && !new RegExp(`(?<!\\d)${e.edition}(?!\\d)`).test(e.name)) {
      const cands = [...new Set([e.edition - 2, e.edition - 1, e.edition + 1, e.edition + 2, e.edition + 3])].filter((n) => n >= 1);
      if (cands.length >= 3) {
        const list = [e.edition, ...pick(cands, 3, rng)].map(String);
        const opts = {};
        const texts = {};
        for (const l of LANGS) {
          opts[l] = list;
          texts[l] = TEMPLATES.edition[l](e.name, year);
        }
        out.push(make("edition", e, rng, texts, opts, 0));
      }
    }
  }
  return out;
}
