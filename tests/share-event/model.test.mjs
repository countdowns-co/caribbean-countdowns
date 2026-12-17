// Tests of the share model (public/scripts/share-event.js, pure parts).
//   node --test tests/share-event/
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function load(stored) {
  const localStorage = {
    getItem(k) {
      if (stored === "throw") throw new Error("denied");
      return k === "lang" && stored !== undefined ? stored : null;
    },
  };
  const ctx = vm.createContext({ window: {}, localStorage });
  for (const f of ["event-slug.js", "share-event.js"]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, "public/scripts", f), "utf8"), ctx, { filename: f });
  }
  return ctx.window.CCShare;
}

const DAY = 86400000;
const START = Date.UTC(2026, 11, 20);
const END = Date.UTC(2026, 11, 22);

function el(attrs, text, children) {
  return {
    nodeType: 1,
    textContent: text || "",
    childNodes: children || [],
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
  };
}
function txt(s) {
  return { nodeType: 3, textContent: s, childNodes: [], getAttribute: () => null };
}
function makeCard({ img } = {}) {
  const loc = el({}, "", [el({ "aria-hidden": "true" }, "🇬🇵"), txt(" Pointe-à-Pitre, Guadeloupe")]);
  loc.textContent = "🇬🇵  Pointe-à-Pitre, Guadeloupe";
  const parts = {
    ".dloc": loc,
    ".ddates": el({}, " Dec 20–22, 2026 "),
    ".dtag .t-en": el({}, "Music"),
    ".dtag .t-fr": el({}, "Musique"),
    ".dtag .t-kr": el({}, "Mizik"),
    ".dtag .t-es": el({}, "Música"),
  };
  if (img) parts[".dposter-img"] = el(img);
  return {
    getAttribute: (k) => ({ "data-name": "Nine Nights of Lights", "data-start": String(START), "data-end": String(END) })[k] ?? null,
    querySelector: (s) => parts[s] || null,
  };
}

test("countdownParts rules", () => {
  const S = load();
  assert.deepEqual({ ...S.countdownParts(3 * DAY + 1) }, { n: 3, unit: "d" });
  assert.deepEqual({ ...S.countdownParts(DAY) }, { n: 1, unit: "d" });
  assert.deepEqual({ ...S.countdownParts(DAY - 1) }, { n: 23, unit: "h" }); // 86399999 ms: the card shows 0d 23h
  assert.deepEqual({ ...S.countdownParts(23 * 3600000) }, { n: 23, unit: "h" });
  assert.deepEqual({ ...S.countdownParts(2 * 3600000 - 1) }, { n: 1, unit: "h" });
  assert.deepEqual({ ...S.countdownParts(59 * 60000) }, { n: 1, unit: "h" });
  assert.deepEqual({ ...S.countdownParts(1) }, { n: 1, unit: "h" });
  assert.deepEqual({ ...S.countdownParts(-5) }, { n: 1, unit: "h" });
});

test("readCard upcoming, data-src image, no flag in place", () => {
  const S = load();
  const m = S.readCard(makeCard({ img: { "data-src": "https://img/x.jpg" } }), "fr", START - 3 * DAY - 5);
  assert.equal(m.name, "Nine Nights of Lights");
  assert.equal(m.place, "Pointe-à-Pitre, Guadeloupe");
  assert.equal(m.dates, "Dec 20–22, 2026");
  assert.equal(m.typeLabel, "Musique");
  assert.equal(m.imageUrl, "https://img/x.jpg");
  assert.equal(m.state, "upcoming");
  assert.equal(m.n, 3);
  assert.equal(m.unit, "d");
  assert.equal(m.link, "https://caribbean.countdowns.co/#nine-nights-of-lights-2026");
  assert.equal(m.text, `${m.name} · ${m.dates} · ${m.link}`);
  assert.ok(m.text.endsWith(m.link));
  assert.ok(!JSON.stringify(m).includes("evt_"));
});

test("readCard type label per language and unknown language", () => {
  const S = load();
  const c = makeCard();
  assert.equal(S.readCard(c, "kr", 0).typeLabel, "Mizik");
  assert.equal(S.readCard(c, "es", 0).typeLabel, "Música");
  assert.equal(S.readCard(c, "xx", 0).typeLabel, "Music");
});

test("readCard src wins, null without img, live counts to end", () => {
  const S = load();
  assert.equal(S.readCard(makeCard({ img: { src: "/a.jpg", "data-src": "/b.jpg" } }), "en", 0).imageUrl, "/a.jpg");
  assert.equal(S.readCard(makeCard(), "en", 0).imageUrl, null);
  const m = S.readCard(makeCard(), "en", START + 1000);
  assert.equal(m.state, "live");
  assert.equal(m.n, 1);
  assert.equal(m.unit, "d");
  const h = S.readCard(makeCard(), "en", END - 30 * 60000);
  assert.equal(h.state, "live");
  assert.deepEqual([h.n, h.unit], [1, "h"]);
});

test("LABELS complete in 4 languages", () => {
  const S = load();
  const keys = Object.keys(S.LABELS.en).sort();
  assert.equal(keys.length, 12);
  for (const k of ["hour", "startsIn", "endsIn", "imageSaved", "wantToGo", "visit"]) assert.ok(keys.includes(k), k);
  for (const l of ["en", "fr", "kr", "es"]) {
    assert.deepEqual(Object.keys(S.LABELS[l]).sort(), keys);
    for (const k of keys) assert.ok(typeof S.LABELS[l][k] === "string" && S.LABELS[l][k].trim() !== "", l + "." + k);
  }
  assert.equal(S.LABELS.en.days, "DAYS");
  assert.equal(S.LABELS.en.startsIn, "STARTS IN");
  assert.equal(S.LABELS.en.endsIn, "ENDS IN");
  assert.equal(S.LABELS.en.savedAndCopied, "Image saved, link copied");
  assert.equal(S.LABELS.en.hour, "HOUR");
  assert.deepEqual(
    ["en", "fr", "kr", "es"].map((l) => S.LABELS[l].wantToGo),
    ["Want to go?", "Envie d’y aller ?", "An nou alé ?", "¿Vamos?"],
  );
  assert.deepEqual(
    ["en", "fr", "kr", "es"].map((l) => S.LABELS[l].visit),
    [
      "More details on caribbean.countdowns.co",
      "Plus de détails sur caribbean.countdowns.co",
      "Plis détay asi caribbean.countdowns.co",
      "Más detalles en caribbean.countdowns.co",
    ],
  );
});

test("startsIn / endsIn are the same words as the countdown label on the website card (EventCard.astro)", () => {
  const S = load();
  const card = fs.readFileSync(path.join(ROOT, "src/components/EventCard.astro"), "utf8");
  for (const l of ["en", "fr", "kr", "es"]) {
    for (const [cls, key] of [
      ["lb-start", "startsIn"],
      ["lb-end", "endsIn"],
    ]) {
      const block = card.slice(card.indexOf(cls));
      const m = block.match(new RegExp('<span class="t-' + l + '">([^<]+)</span>'));
      assert.ok(m, l + " " + cls);
      assert.equal(S.LABELS[l][key], m[1].toUpperCase(), l + " " + key);
    }
  }
});

test("getLang guarded", () => {
  assert.equal(load("fr").getLang(), "fr");
  assert.equal(load("zz").getLang(), "en");
  assert.equal(load().getLang(), "en");
  assert.equal(load("throw").getLang(), "en");
});
