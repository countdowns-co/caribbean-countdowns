// Tests of the share image text wrapping (public/scripts/share-event.js, wrapLines).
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
  for (const f of ["event-slug.js", "share-event.js"]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, "public/scripts", f), "utf8"), ctx, { filename: f });
  }
  return ctx.window.CCShare;
}

const measure = (s) => s.length * 10;
const MAX = 300; // 30 characters per line

test("short text stays on one line", () => {
  const { wrapLines } = load();
  assert.deepEqual([...wrapLines(measure, "Carnival", MAX, 2)], ["Carnival"]);
});

test("long text gives exactly 2 lines, the second ending with an ellipsis", () => {
  const { wrapLines } = load();
  const text = "The Grand Caribbean Music and Culture Festival of the Lesser Antilles Islands";
  const lines = wrapLines(measure, text, MAX, 2);
  assert.equal(lines.length, 2);
  assert.ok(lines[1].endsWith("…"), lines[1]);
  for (const l of lines) assert.ok(measure(l) <= MAX, l);
  assert.ok(text.startsWith(lines[0]));
});

test("text that fits in exactly 2 lines has no ellipsis", () => {
  const { wrapLines } = load();
  const lines = wrapLines(measure, "Nine Nights of Lights and Music on the Beach", MAX, 2);
  assert.equal(lines.length, 2);
  assert.ok(!lines[1].endsWith("…"));
  assert.equal(lines.join(" "), "Nine Nights of Lights and Music on the Beach");
});

test("one 80-char word with no spaces is hard-broken, at most 2 lines, none too wide", () => {
  const { wrapLines } = load();
  const word = "A".repeat(80);
  const lines = wrapLines(measure, word, MAX, 2);
  assert.ok(lines.length >= 1 && lines.length <= 2);
  for (const l of lines) assert.ok(measure(l) <= MAX, `${l.length} chars`);
  assert.ok(lines[lines.length - 1].endsWith("…"));
});

test("emoji and non-Latin strings do not throw and respect maxLines", () => {
  const { wrapLines } = load();
  for (const text of ["🎉🎶🌴".repeat(30), "日本語".repeat(40), "日本語 フェスティバル ".repeat(10), "Fête 🎉 de la musique 日本語 ".repeat(5)]) {
    const lines = wrapLines(measure, text, MAX, 2);
    assert.ok(lines.length >= 1 && lines.length <= 2, text);
    for (const l of lines) assert.ok(measure(l) <= MAX, l);
  }
});

test("emoji are never split into broken halves", () => {
  const { wrapLines } = load();
  const lines = wrapLines(measure, "🎉".repeat(40), MAX, 2);
  for (const l of lines) assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(l), "lone surrogate");
});

test("empty text gives no lines and maxLines 1 truncates to one line", () => {
  const { wrapLines } = load();
  assert.equal(wrapLines(measure, "", MAX, 2).length, 0);
  const one = wrapLines(measure, "Saint-Pierre et Miquelon, Saint Barthélemy, Guadeloupe", MAX, 1);
  assert.equal(one.length, 1);
  assert.ok(one[0].endsWith("…"));
});
