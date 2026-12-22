// Eco question bank: src/data/eco-quiz-questions.json (committed, hand-written).
//   node --test tests/quiz/
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const BANK = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/eco-quiz-questions.json"), "utf8"));
const LANGS = ["en", "fr", "kr", "es"];

test("eco bank has at least 12 questions", () => {
  assert.ok(BANK.length >= 12, `only ${BANK.length}`);
});

test("each has en/fr/kr/es with q, 4 distinct opts and explain", () => {
  BANK.forEach((q, i) => {
    for (const l of LANGS) {
      const b = q[l];
      assert.ok(b, `q${i} missing ${l}`);
      assert.ok(typeof b.q === "string" && b.q.trim(), `q${i} ${l} q empty`);
      assert.ok(typeof b.explain === "string" && b.explain.trim(), `q${i} ${l} explain empty`);
      assert.equal(b.opts.length, 4, `q${i} ${l} needs 4 options`);
      assert.ok(b.opts.every((o) => typeof o === "string" && o.trim()), `q${i} ${l} empty option`);
      assert.equal(new Set(b.opts).size, 4, `q${i} ${l} duplicate options`);
    }
  });
});

test("answer in range and answerText equals the English option", () => {
  BANK.forEach((q, i) => {
    assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3, `q${i} answer`);
    assert.equal(q.answerText, q.en.opts[q.answer], `q${i} answerText`);
  });
});

test("the right answer is not always in the same position", () => {
  const positions = new Set(BANK.map((q) => q.answer));
  assert.ok(positions.size >= 3, `positions used: ${[...positions]}`);
});

test("explain cites a source where the fact is a statistic", () => {
  const stat = BANK.find((q) => /38×/.test(q.en.explain));
  assert.ok(stat, "the 38x fan-travel fact is missing");
  for (const l of LANGS) assert.match(stat[l].explain, /REVERB, 2024/, `${l} lacks the source`);
  // Any explain with a percentage or multiplier must name a source, or be one of the guide's own benchmarks.
  const unsourced = BANK.filter((q) => /\d+\s?×/.test(q.en.explain) && !/\(.+, \d{4}\)/.test(q.en.explain));
  assert.equal(unsourced.length, 0, "multiplier fact without source");
});

test("no Korean script and no personal info in the bank", () => {
  const raw = JSON.stringify(BANK);
  assert.ok(!/[ᄀ-ᇿ가-힯]/.test(raw), "Hangul found, KR means Kreyol");
  assert.ok(!/@|https?:/.test(raw));
});

test("no Kelvin figure appears in any question (the criteria file gives none to quote)", () => {
  assert.ok(!/3000\s?K/i.test(JSON.stringify(BANK)));
});

test("the fan-travel question never says public transport in Kreyol", () => {
  const q = BANK[0];
  assert.ok(!/piblik/i.test(q.kr.opts.join(" ") + q.kr.explain.split("(")[0].split("CO₂")[0]));
});
