// Tests of the share-event slug function (public/scripts/event-slug.js).
//   node --test tests/share-event/
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function load() {
  const ctx = vm.createContext({ window: {} });
  vm.runInContext(fs.readFileSync(path.join(ROOT, "public/scripts/event-slug.js"), "utf8"), ctx, { filename: "event-slug.js" });
  return ctx.window.CCSlug;
}
const T = Date.UTC(2026, 11, 5);

test("plain name", () => {
  assert.equal(load().slugify("Nine Nights of Lights", T), "nine-nights-of-lights-2026");
});
test("accents removed", () => {
  assert.equal(load().slugify("Fête de la Mer à Saint-François", T), "fete-de-la-mer-a-saint-francois-2026");
});
test("symbols and repeated separators", () => {
  assert.equal(load().slugify("  Rum & Rhum!! -- 2nd  ", T), "rum-rhum-2nd-2026");
});
test("empty result falls back to event", () => {
  const s = load();
  assert.equal(s.slugify("日本語", T), "event-2026");
  assert.equal(s.slugify("!!!", T), "event-2026");
});
test("year is UTC year", () => {
  assert.equal(load().slugify("X", Date.UTC(2027, 0, 1, 0, 0, 0)), "x-2027");
  assert.equal(load().slugify("X", Date.UTC(2026, 11, 31, 23, 59, 59)), "x-2026");
});
test("letters NFD does not split: œ æ ø ł ß đ (upper case too)", () => {
  const s = load();
  assert.equal(s.slugify("Semaine Nautique Internationale de Schœlcher", T), "semaine-nautique-internationale-de-schoelcher-2026");
  assert.equal(s.slugify("Fête du cœur", T), "fete-du-coeur-2026");
  assert.equal(s.slugify("Straße", Date.UTC(2027, 3, 1)), "strasse-2027");
  assert.equal(s.slugify("ŒUVRE Æsir Øresund Łódź ẞ Đakovo", T), "oeuvre-aesir-oresund-lodz-ss-dakovo-2026");
});
const card = (name, start) => ({ getAttribute: (k) => ({ "data-name": name, "data-start": String(start) })[k] });
test("bySlug picks earliest start on equal slugs, null on unknown", () => {
  const s = load();
  const a = card("Carnival", Date.UTC(2026, 5, 2));
  const b = card("Carnival", Date.UTC(2026, 1, 2));
  const c = card("Other", Date.UTC(2026, 1, 2));
  assert.equal(s.bySlug([a, b, c], "carnival-2026"), b);
  assert.equal(s.bySlug([a, b, c], "nope-2026"), null);
});
