/* Unit tests for the support Worker — run: node --test workers/support/test.mjs
 * D1 is simulated with node:sqlite (real SQL from schema.sql); Node >= 22.13. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import worker from "./index.js";
import { issueChallenge, verifyChallenge, checkSolution, hasLeadingZeroBits } from "./pow.js";
import { normalizeWord, isBanned } from "./words.js";

const SCHEMA = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");

function fakeD1() {
  const db = new DatabaseSync(":memory:");
  db.exec(SCHEMA);
  return {
    raw: db,
    prepare(sql) {
      const st = db.prepare(sql); let args = [];
      const o = {
        bind(...a) { args = a; return o; },
        async run() { const r = st.run(...args); return { success: true, meta: { changes: Number(r.changes) } }; },
        async first() { const r = st.get(...args); return r ? { ...r } : null; },
        async all() { return { results: st.all(...args).map((r) => ({ ...r })) }; },
      };
      return o;
    },
  };
}

function makeEnv(overrides = {}) {
  const d1 = fakeD1();
  return { DB: d1, d1, SALT_SECRET: "test-secret", POW_BITS: "8", RATE_LIMITER: { limit: async () => ({ success: true }) }, ...overrides };
}

async function solve(nonce, bits) {
  for (let i = 0; ; i++) if (await checkSolution(nonce, String(i), bits)) return String(i);
}

async function getChallenge(env) {
  const res = await worker.fetch(new Request("https://caribbean.countdowns.co/api/support/challenge", { headers: { "User-Agent": "UA-A" } }), env);
  assert.equal(res.status, 200);
  return res.json();
}

async function send(env, word, { ua = "UA-A", lang = "fr", challenge, extra = {} } = {}) {
  const ch = challenge || await getChallenge(env);
  const body = { word, lang, nonce: ch.nonce, exp: ch.exp, sig: ch.sig, solution: await solve(ch.nonce, ch.bits), hp: "", ...extra };
  const res = await worker.fetch(new Request("https://caribbean.countdowns.co/api/support/word", {
    method: "POST", headers: { "Content-Type": "application/json", "User-Agent": ua }, body: JSON.stringify(body),
  }), env);
  return { res, json: await res.json(), ch };
}

const rows = (env, sql = "SELECT * FROM words ORDER BY id") => env.d1.raw.prepare(sql).all();
const setSetting = (env, k, v) => env.d1.raw.prepare("INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)").run(k, v);

test("challenge: signature valide, refusée après 5 minutes et si falsifiée", async () => {
  const env = makeEnv(); const now = Date.now();
  const c = await issueChallenge(env, now);
  assert.match(c.nonce, /^[0-9a-f]{16}$/); assert.equal(c.bits, 8);
  assert.equal(await verifyChallenge(env, c, now + 1000), true);
  assert.equal(await verifyChallenge(env, c, now + 301 * 1000), false);
  assert.equal(await verifyChallenge(env, { ...c, sig: c.sig.replace(/.$/, c.sig.endsWith("0") ? "1" : "0") }, now), false);
  assert.equal(await verifyChallenge(env, { ...c, exp: c.exp + 600 }, now), false);
});

test("par défaut le défi demande 15 bits", async () => {
  const env = makeEnv(); delete env.POW_BITS;
  assert.equal((await issueChallenge(env)).bits, 15);
});

test("solution : acceptée à n bits, mauvaise solution refusée", async () => {
  assert.equal(hasLeadingZeroBits(new Uint8Array([0, 0x1f]), 11), true);
  assert.equal(hasLeadingZeroBits(new Uint8Array([0, 0x1f]), 12), false);
  const s = await solve("abcdabcdabcdabcd", 8);
  assert.equal(await checkSolution("abcdabcdabcdabcd", s, 8), true);
  assert.equal(await checkSolution("abcdabcdabcdabcd", "x", 8), false);
  assert.equal(await checkSolution("abcdabcdabcdabcd", "1".repeat(20), 8), false);
});

test("POST valide en mode approve → 201 et ligne pending", async () => {
  const env = makeEnv();
  const { res, json } = await send(env, "Mangrove");
  assert.equal(res.status, 201); assert.deepEqual(json, { ok: true });
  const r = await rows(env);
  assert.equal(r.length, 1); assert.equal(r[0].word, "mangrove"); assert.equal(r[0].status, "pending"); assert.equal(r[0].lang, "fr");
  assert.match(r[0].day, /^\d{4}-\d{2}-\d{2}$/);
});

test("mode auto → ligne approved ; bascule prise en compte sans redéploiement", async () => {
  const env = makeEnv();
  await send(env, "alpha", { ua: "UA-1" });
  setSetting(env, "mode", "auto");
  await send(env, "bravo", { ua: "UA-2" });
  const r = await rows(env);
  assert.deepEqual(r.map((x) => x.status), ["pending", "approved"]);
});

test("mot interdit (réglage banned et liste de base) → 422 word_not_allowed, appareil non consommé", async () => {
  const env = makeEnv(); setSetting(env, "banned", JSON.stringify(["Mauvaisôt"]));
  const a = await send(env, "mauvaisot");
  assert.equal(a.res.status, 422); assert.equal(a.json.error, "word_not_allowed");
  assert.equal((await rows(env)).length, 0);
  const b = await send(env, "merci");
  assert.equal(b.res.status, 201);
  const base = await send(env, "viagra", { ua: "UA-2" });
  assert.equal(base.res.status, 422);
});

test("mode auto ne publie jamais un mot interdit", async () => {
  const env = makeEnv(); setSetting(env, "mode", "auto"); setSetting(env, "banned", '["interdit"]');
  const a = await send(env, "interdit");
  assert.equal(a.res.status, 422); assert.equal((await rows(env)).length, 0);
});

test("mot invalide (chiffre, lien, 2 lettres, 25 lettres, largeur nulle, <script>, espace) → 400 invalid_word", async () => {
  const env = makeEnv();
  for (const [i, w] of ["abc1", "http://x.fr", "ab", "a".repeat(25), "man​grove", "<script>", "deux mots", "--abc", "a--b", "", 42, null].entries()) {
    const { res, json } = await send(env, w, { ua: "UA-" + i });
    assert.equal(res.status, 400, String(w)); assert.equal(json.error, "invalid_word", String(w));
  }
  assert.equal((await rows(env)).length, 0);
});

test("NFC, minuscules et apostrophe typographique : « École » → « école », « l’eau » → « l'eau »", () => {
  assert.equal(normalizeWord("École"), "école");
  assert.equal(normalizeWord("École"), "école");
  assert.equal(normalizeWord("l’eau"), "l'eau");
  assert.equal(normalizeWord("Ti-punch"), "ti-punch");
  assert.equal(normalizeWord("abc"), "abc");
  assert.equal(normalizeWord("ab"), null);
  assert.equal(isBanned("Mérdé", ["merde"]), true);
  assert.equal(isBanned("l'eau", ["leau"]), true);
  assert.equal(isBanned("merci", []), false);
});

test("langue inconnue → 400 invalid_lang", async () => {
  const env = makeEnv();
  const { res, json } = await send(env, "merci", { lang: "de" });
  assert.equal(res.status, 400); assert.equal(json.error, "invalid_lang");
});

test("deuxième envoi du jour depuis le même appareil → 429 already_today, une seule ligne", async () => {
  const env = makeEnv();
  assert.equal((await send(env, "premier")).res.status, 201);
  const b = await send(env, "second");
  assert.equal(b.res.status, 429); assert.equal(b.json.error, "already_today");
  assert.equal((await rows(env)).length, 1);
});

test("deux appareils différents le même jour → deux lignes", async () => {
  const env = makeEnv();
  assert.equal((await send(env, "premier", { ua: "UA-1" })).res.status, 201);
  assert.equal((await send(env, "second", { ua: "UA-2" })).res.status, 201);
  assert.equal((await rows(env)).length, 2);
});

test("défi rejoué avec un autre User-Agent → 409 challenge_used", async () => {
  const env = makeEnv();
  const a = await send(env, "premier", { ua: "UA-1" });
  assert.equal(a.res.status, 201);
  const b = await send(env, "second", { ua: "UA-2", challenge: a.ch });
  assert.equal(b.res.status, 409); assert.equal(b.json.error, "challenge_used");
  assert.equal((await rows(env)).length, 1);
});

test("signature falsifiée, solution fausse et défi expiré → 400", async () => {
  const env = makeEnv(); const ch = await getChallenge(env);
  const bad = { ...ch, sig: "0".repeat(64) };
  const a = await send(env, "merci", { challenge: bad });
  assert.equal(a.res.status, 400); assert.equal(a.json.error, "bad_challenge");
  const res = await worker.fetch(new Request("https://caribbean.countdowns.co/api/support/word", {
    method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "UA-S" },
    body: JSON.stringify({ word: "merci", lang: "fr", nonce: ch.nonce, exp: ch.exp, sig: ch.sig, solution: "zzz", hp: "" }),
  }), env);
  assert.equal(res.status, 400); assert.equal((await res.json()).error, "bad_solution");
  const old = await issueChallenge(env, Date.now() - 400 * 1000);
  const c = await send(env, "merci", { challenge: old });
  assert.equal(c.res.status, 400); assert.equal(c.json.error, "bad_challenge");
});

test("champ hp rempli → 400 bad_request", async () => {
  const env = makeEnv();
  const { res, json } = await send(env, "merci", { extra: { hp: "je suis un robot" } });
  assert.equal(res.status, 400); assert.equal(json.error, "bad_request");
});

test("plafond : au-delà de 300 mots dans la journée → 503 busy, appareil non consommé", async () => {
  const env = makeEnv(); const day = new Date().toISOString().slice(0, 10);
  const ins = env.d1.raw.prepare("INSERT INTO words(word,lang,day,status,created_at,updated_at) VALUES(?,?,?,?,?,?)");
  for (let i = 0; i < 300; i++) ins.run("mot" + i, "fr", day, "pending", "x", "x");
  const { res, json } = await send(env, "merci");
  assert.equal(res.status, 503); assert.equal(json.error, "busy");
  assert.equal((await rows(env, "SELECT * FROM devices")).length, 0);
});

test("corps invalide, trop gros, mauvais type → 400 / 413 / 415 ; champs inconnus ignorés", async () => {
  const env = makeEnv();
  const mk = (body, ct = "application/json") => worker.fetch(new Request("https://caribbean.countdowns.co/api/support/word", { method: "POST", headers: { "Content-Type": ct }, body }), env);
  assert.equal((await mk("{pas du json")).status, 400);
  assert.equal((await mk("x".repeat(5000))).status, 413);
  assert.equal((await mk("{}", "text/plain")).status, 415);
  const { res } = await send(env, "merci", { extra: { admin: true, status: "approved", id: 1 } });
  assert.equal(res.status, 201);
  const r = await rows(env); assert.equal(r[0].status, "pending");
});

test("wall : agrège seulement approved, tri nombre puis alphabétique, 60 mots maximum, total et since", async () => {
  const env = makeEnv();
  const ins = env.d1.raw.prepare("INSERT INTO words(word,lang,day,status,created_at,updated_at) VALUES(?,?,?,?,?,?)");
  for (const [w, d, s] of [["mer", "2026-12-12", "approved"], ["mer", "2026-12-13", "approved"], ["ciel", "2026-12-13", "approved"], ["anse", "2026-12-14", "approved"], ["secret", "2026-12-14", "pending"], ["rejeté", "2026-12-14", "rejected"]]) ins.run(w, "fr", d, s, "x", "x");
  for (let i = 0; i < 70; i++) ins.run("zz" + String(i).padStart(2, "0"), "fr", "2026-12-15", "approved", "x", "x");
  const res = await worker.fetch(new Request("https://caribbean.countdowns.co/api/support/wall"), env);
  assert.equal(res.status, 200); const j = await res.json();
  assert.equal(j.total, 74); assert.equal(j.since, "2026-12-12");
  assert.equal(j.words.length, 60);
  assert.deepEqual(j.words.slice(0, 3), [{ w: "mer", n: 2 }, { w: "anse", n: 1 }, { w: "ciel", n: 1 }]);
  assert.equal(JSON.stringify(j).includes("secret"), false); assert.equal(JSON.stringify(j).includes("rejeté"), false);
  assert.match(res.headers.get("Cache-Control"), /max-age=300/);
});

test("wall vide → total 0 et aucun mot ; D1 en erreur → réponse dégradée 200", async () => {
  const env = makeEnv();
  const j = await (await worker.fetch(new Request("https://caribbean.countdowns.co/api/support/wall"), env)).json();
  assert.deepEqual(j, { total: 0, since: null, words: [] });
  const broken = makeEnv({ DB: { prepare() { throw new Error("D1 down"); } } });
  const res = await worker.fetch(new Request("https://caribbean.countdowns.co/api/support/wall"), broken);
  assert.equal(res.status, 200); const d = await res.json();
  assert.equal(d.total, 0); assert.equal(d.degraded, true); assert.deepEqual(d.words, []);
});

test("purge : retire devices et nonces de plus de 2 jours, pending > 60 jours, rejected > 30 jours, garde approved", async () => {
  const env = makeEnv(); const now = Date.parse("2026-12-20T12:00:00Z");
  const sql = env.d1.raw;
  sql.exec("INSERT INTO devices VALUES ('2026-12-17','old'),('2026-12-19','keep'),('2026-12-20','today')");
  sql.exec("INSERT INTO nonces VALUES ('n-old','2026-12-17'),('n-keep','2026-12-19')");
  const ins = sql.prepare("INSERT INTO words(word,lang,day,status,created_at,updated_at) VALUES(?,?,?,?,?,?)");
  ins.run("p-old", "fr", "d", "pending", "2026-10-01T00:00:00Z", "2026-10-01T00:00:00Z");
  ins.run("p-new", "fr", "d", "pending", "2026-12-10T00:00:00Z", "2026-12-10T00:00:00Z");
  ins.run("r-old", "fr", "d", "rejected", "2026-12-01T00:00:00Z", "2026-11-10T00:00:00Z");
  ins.run("r-new", "fr", "d", "rejected", "2026-12-01T00:00:00Z", "2026-12-15T00:00:00Z");
  ins.run("a-old", "fr", "d", "approved", "2025-01-01T00:00:00Z", "2025-01-01T00:00:00Z");
  await worker.scheduled({ scheduledTime: now }, env);
  const left = sql.prepare("SELECT word FROM words ORDER BY word").all().map((r) => r.word);
  assert.deepEqual(left, ["a-old", "p-new", "r-new"]);
  assert.deepEqual(sql.prepare("SELECT hash FROM devices ORDER BY hash").all().map((r) => r.hash), ["keep", "today"]);
  assert.deepEqual(sql.prepare("SELECT nonce FROM nonces").all().map((r) => r.nonce), ["n-keep"]);
});

test("limite de débit dépassée → 429 ; méthode et chemin inconnus → 405 / 404", async () => {
  const env = makeEnv({ RATE_LIMITER: { limit: async () => ({ success: false }) } });
  const r1 = await worker.fetch(new Request("https://caribbean.countdowns.co/api/support/challenge"), env);
  assert.equal(r1.status, 429);
  const ok = makeEnv();
  assert.equal((await worker.fetch(new Request("https://caribbean.countdowns.co/api/support/word"), ok)).status, 405);
  assert.equal((await worker.fetch(new Request("https://caribbean.countdowns.co/api/support/wall", { method: "POST" }), ok)).status, 405);
  assert.equal((await worker.fetch(new Request("https://caribbean.countdowns.co/api/support/nope"), ok)).status, 404);
});

test("sans SALT_SECRET le Worker refuse de signer des défis : 500 misconfigured", async () => {
  const env = makeEnv({ SALT_SECRET: "" });
  const r1 = await worker.fetch(new Request("https://caribbean.countdowns.co/api/support/challenge"), env);
  assert.equal(r1.status, 500); assert.equal((await r1.json()).error, "misconfigured");
  const r2 = await worker.fetch(new Request("https://caribbean.countdowns.co/api/support/word", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }), env);
  assert.equal(r2.status, 500);
  const r3 = await worker.fetch(new Request("https://caribbean.countdowns.co/api/support/wall"), env);
  assert.equal(r3.status, 200, "le mur reste lisible");
});

test("aucune adresse IP, navigateur ni message stockés : tables devices et words sans clair", async () => {
  const env = makeEnv();
  await worker.fetch(new Request("https://caribbean.countdowns.co/api/support/challenge", { headers: { "User-Agent": "UA-SECRET-STRING", "CF-Connecting-IP": "9.9.9.9" } }), env);
  const ch = await getChallenge(env);
  const body = { word: "merci", lang: "fr", nonce: ch.nonce, exp: ch.exp, sig: ch.sig, solution: await solve(ch.nonce, ch.bits), hp: "" };
  await worker.fetch(new Request("https://caribbean.countdowns.co/api/support/word", { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": "UA-SECRET-STRING", "CF-Connecting-IP": "9.9.9.9" }, body: JSON.stringify(body) }), env);
  const dump = JSON.stringify([env.d1.raw.prepare("SELECT * FROM devices").all(), env.d1.raw.prepare("SELECT * FROM words").all(), env.d1.raw.prepare("SELECT * FROM nonces").all()]);
  assert.equal(dump.includes("9.9.9.9"), false); assert.equal(dump.includes("UA-SECRET-STRING"), false);
});

/* ---- words-cli (approval script) ---- */
import { run } from "./words-cli.mjs";

function fakeExec(handlers = {}) {
  const calls = [];
  const exec = async (sql) => {
    calls.push(sql);
    for (const [re, rows] of Object.entries(handlers)) if (new RegExp(re).test(sql)) return typeof rows === "function" ? rows(sql) : rows;
    return [];
  };
  return { exec, calls };
}
const collect = () => { const lines = []; return { out: (s) => lines.push(s), lines }; };
const NOW = Date.parse("2026-12-20T12:00:00Z");

test("cli list : mots pending groupés avec leur nombre et marque des mots interdits", async () => {
  const { exec } = fakeExec({
    "GROUP BY word": [{ word: "mangrove", n: 3, langs: "fr,en" }, { word: "viagra", n: 1, langs: "fr" }],
    "key = 'banned'": [{ value: "[]" }],
  });
  const o = collect();
  assert.equal(await run(["list"], exec, o.out, NOW), 0);
  const text = o.lines.join("\n");
  assert.match(text, /mangrove\s+3\s+fr,en/); assert.match(text, /viagra.*\[interdit\]/);
});

test("cli approve foo bar → un UPDATE par mot normalisé, avec updated_at", async () => {
  const { exec, calls } = fakeExec(); const o = collect();
  assert.equal(await run(["approve", "Mangrove", "L’eau"], exec, o.out, NOW), 0);
  const ups = calls.filter((c) => c.startsWith("UPDATE"));
  assert.equal(ups.length, 2);
  assert.match(ups[0], /status = 'approved'.*updated_at = '2026-12-20T12:00:00.000Z'.*word = 'mangrove' AND status = 'pending'/);
  assert.match(ups[1], /word = 'l''eau'/);
});

test("cli approve --clean n'approuve pas les mots interdits", async () => {
  const { exec, calls } = fakeExec({
    "SELECT DISTINCT word": [{ word: "merci" }, { word: "viagra" }, { word: "extra" }],
    "key = 'banned'": [{ value: '["extra"]' }],
  });
  assert.equal(await run(["approve", "--clean"], exec, collect().out, NOW), 0);
  const ups = calls.filter((c) => c.startsWith("UPDATE"));
  assert.equal(ups.length, 1); assert.match(ups[0], /word = 'merci'/);
});

test("cli : un mot avec guillemet, point-virgule ou chiffre est refusé avant tout SQL", async () => {
  for (const bad of ["a'; DROP TABLE words;--", "abc1", "x y", "ab"]) {
    const { exec, calls } = fakeExec(); const o = collect();
    assert.equal(await run(["approve", bad], exec, o.out, NOW), 1, bad);
    assert.equal(calls.length, 0, bad); assert.match(o.lines.join(" "), /refusé|invalide/i);
  }
  const { exec, calls } = fakeExec();
  assert.equal(await run(["reject", "bon", "mauvais1"], exec, collect().out, NOW), 1);
  assert.equal(calls.length, 0, "aucun SQL si un des mots est invalide");
});

test("cli reject → status rejected", async () => {
  const { exec, calls } = fakeExec();
  assert.equal(await run(["reject", "spam"], exec, collect().out, NOW), 0);
  assert.match(calls.find((c) => c.startsWith("UPDATE")), /status = 'rejected'.*word = 'spam'/);
});

test("cli ban ajoute le mot au réglage sans doublon et rejette ses mots en attente", async () => {
  const { exec, calls } = fakeExec({ "key = 'banned'": [{ value: '["autre","Mauvaisôt"]' }] });
  assert.equal(await run(["ban", "mauvaisot"], exec, collect().out, NOW), 0);
  assert.equal(calls.some((c) => c.includes("INSERT OR REPLACE INTO settings")), false, "déjà présent (comparaison sans accents)");
  const f2 = fakeExec({ "key = 'banned'": [{ value: '["autre"]' }] });
  assert.equal(await run(["ban", "Nouveau"], f2.exec, collect().out, NOW), 0);
  const ins = f2.calls.find((c) => c.includes("INSERT OR REPLACE INTO settings"));
  assert.match(ins, /'banned', '\["autre","nouveau"\]'/);
  assert.ok(f2.calls.some((c) => /status = 'rejected'.*word = 'nouveau' AND status IN \('pending', 'approved'\)/.test(c)), "ban retire aussi les mots déjà approuvés");
});

test("cli remove : un mot déjà approuvé repasse en rejected, les mots en attente ne bougent pas", async () => {
  const { exec, calls } = fakeExec(); const o = collect();
  assert.equal(await run(["remove", "Gênant"], exec, o.out, NOW), 0);
  const up = calls.filter((c) => c.startsWith("UPDATE"));
  assert.equal(up.length, 1);
  assert.match(up[0], /status = 'rejected'.*updated_at = '2026-12-20T12:00:00.000Z'.*word = 'gênant' AND status = 'approved'/);
  const bad = fakeExec(); assert.equal(await run(["remove", "x'; DROP"], bad.exec, collect().out, NOW), 1); assert.equal(bad.calls.length, 0);
});

test("cli mode : approve et auto acceptés, autre valeur → code 1 sans SQL", async () => {
  const f = fakeExec();
  assert.equal(await run(["mode", "auto"], f.exec, collect().out, NOW), 0);
  assert.match(f.calls[0], /INSERT OR REPLACE INTO settings.*'mode', 'auto'/);
  const g = fakeExec();
  assert.equal(await run(["mode", "bientot"], g.exec, collect().out, NOW), 1); assert.equal(g.calls.length, 0);
});

test("cli stats affiche pending, approved, rejected, total et le mode", async () => {
  const { exec } = fakeExec({ "GROUP BY status": [{ status: "pending", n: 4 }, { status: "approved", n: 10 }], "key = 'mode'": [{ value: "auto" }] });
  const o = collect(); assert.equal(await run(["stats"], exec, o.out, NOW), 0);
  const t = o.lines.join("\n");
  assert.match(t, /pending\s+4/); assert.match(t, /approved\s+10/); assert.match(t, /rejected\s+0/); assert.match(t, /total\s+14/); assert.match(t, /mode\s+auto/);
});

test("cli commande inconnue ou vide → aide et code 1", async () => {
  const o = collect(); assert.equal(await run([], fakeExec().exec, o.out, NOW), 1);
  assert.match(o.lines.join("\n"), /list.*approve.*reject.*ban.*mode.*stats/s);
  assert.equal(await run(["frobnicate"], fakeExec().exec, collect().out, NOW), 1);
});

/* ---- support-wall-core (browser logic, no DOM) ---- */
await import("../../public/scripts/support-wall-core.js");
const Core = globalThis.SupportWallCore;

test("core : message vide → aucun candidat et pickWord null", () => {
  assert.deepEqual(Core.candidates(""), []);
  assert.equal(Core.pickWord([]), null);
  assert.deepEqual(Core.candidates("   !!! ... 123"), []);
});

test("core : un seul mot, ponctuation et majuscules", () => {
  assert.deepEqual(Core.candidates("Mangrove"), ["mangrove"]);
  assert.deepEqual(Core.candidates("Merci, MARTINIQUE !"), ["merci", "martinique"]);
});

test("core : accents conservés, élision retirée, trait d'union gardé", () => {
  assert.deepEqual(Core.candidates("L'écosystème et la mangrove"), ["écosystème", "mangrove"]);
  assert.deepEqual(Core.candidates("l’eau d’amour"), ["eau", "amour"]);
  assert.deepEqual(Core.candidates("Un ti-punch"), ["ti-punch"]);
});

test("core : mots vides ignorés dans les 4 langues", () => {
  assert.deepEqual(Core.candidates("Je suis pour la protection des tortues"), ["protection", "tortues"]);
  assert.deepEqual(Core.candidates("I love the sea and the turtles"), ["love", "sea", "turtles"]);
  assert.deepEqual(Core.candidates("Apoyo la protección de las tortugas"), ["apoyo", "protección", "tortugas"]);
  assert.deepEqual(Core.candidates("Nou kontan lanmè nou"), ["kontan", "lanmè"]);
  for (const l of ["en", "fr", "kr", "es"]) assert.ok(Core.STOPWORDS[l].length >= 40, l);
});

test("core : chiffres, liens et mots courts non retenus, doublons retirés", () => {
  assert.deepEqual(Core.candidates("https://exemple.fr www.truc.com a1b2 jean@mail.com en un ok mer mer Mer"), ["mer"]);
});

test("core : pickWord prend le plus long, à égalité le premier", () => {
  assert.equal(Core.pickWord(["mer", "mangrove", "tortues"]), "mangrove");
  assert.equal(Core.pickWord(["lune", "mer", "soleil", "cheval"]), "soleil");
});

test("core : sizeClass monotone de 1 à 6", () => {
  assert.equal(Core.sizeClass(0, 0), 1); assert.equal(Core.sizeClass(1, 1), 1);
  assert.equal(Core.sizeClass(1, 10), 1); assert.equal(Core.sizeClass(10, 10), 6);
  let prev = 0; for (let n = 1; n <= 10; n++) { const c = Core.sizeClass(n, 10); assert.ok(c >= prev && c >= 1 && c <= 6); prev = c; }
});

test("core : leadingZeroBits et solve (12 bits) validés par un calcul indépendant", async () => {
  assert.equal(Core.leadingZeroBits(new Uint8Array([0, 0x1f])), 11);
  assert.equal(Core.leadingZeroBits(new Uint8Array([0xff])), 0);
  assert.equal(Core.leadingZeroBits(new Uint8Array([0, 0, 0])), 24);
  let progress = 0;
  const sol = await Core.solve("0123456789abcdef", 12, () => { progress++; });
  assert.match(sol, /^\d+$/);
  assert.equal(await checkSolution("0123456789abcdef", sol, 12), true, "le Worker accepte la solution du navigateur");
  assert.ok(progress >= 0);
});
