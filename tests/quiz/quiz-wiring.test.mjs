// The two quiz scripts call CCQuizShare: banner at start, marks and round data at the end, share button, language switch.
//   node --test tests/quiz/
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

function makeEl(id) {
  const classes = new Set();
  const el = {
    id, children: [], style: {}, disabled: false, textContent: "", className: "", tagName: "DIV", attrs: {}, handlers: {},
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), toggle: () => {}, contains: (c) => classes.has(c) },
    appendChild: (c) => (el.children.push(c), c),
    removeChild: (c) => el.children.splice(el.children.indexOf(c), 1),
    get firstChild() { return el.children[0] || null; },
    getAttribute: (k) => el.attrs[k] ?? null,
    addEventListener: (t, fn) => (el.handlers[t] = fn),
    scrollIntoView() {},
  };
  Object.defineProperty(el, "innerHTML", { get: () => "", set: () => void (el.children.length = 0) });
  return el;
}

function load(script, data) {
  const els = {};
  const get = (id) => (els[id] ??= makeEl(id));
  get("quiz-data").attrs["data-questions"] = JSON.stringify(data);
  const log = [];
  const win = {
    CCQuizShare: {
      challengeBanner: (l) => log.push(["banner", l]),
      resultLine: (s, l) => log.push(["line", s, l]),
      share: (r, l) => log.push(["share", r, l]),
    },
  };
  const ctx = vm.createContext({
    document: { documentElement: {}, getElementById: get, querySelector: () => null, querySelectorAll: () => [], createElement: () => makeEl("") },
    localStorage: { getItem: () => null, setItem() {} },
    fetch: () => Promise.resolve({}),
    window: win, Math, JSON,
  });
  vm.runInContext(read(script), ctx);
  const run = (c) => vm.runInContext(c, ctx);
  function play(right) {
    const n = run("sessionQuestions.length");
    for (let i = 0; i < n; i++) {
      const a = run(`sessionQuestions[${i}].answer`);
      run(`selectAnswer(${i < right ? a : (a + 1) % 4})`);
      run("nextQuestion()");
    }
  }
  return { els, log, run, play, win };
}

const eco = JSON.parse(read("src/data/eco-quiz-questions.json"));
const ngo = JSON.parse(read("src/data/quiz-questions.json"));
const CASES = [
  ["public/scripts/ngo-quiz.js", ngo, "ngo"],
  ["public/scripts/events-quiz.js", { events: [], eco }, "events"],
];

test("events: round.mixed is true with 20+ event questions and false below", () => {
  const evq = (i) => {
    const o = (t) => ({ q: "Q" + i, opts: ["a", "b", "c", "d"], explain: t });
    return { type: "t" + (i % 6), answer: 0, en: o("e"), fr: o("e"), kr: o("e"), es: o("e") };
  };
  const full = load("public/scripts/events-quiz.js", { events: Array.from({ length: 24 }, (_, i) => evq(i)), eco });
  full.play(2);
  full.els["btn-share"].handlers.click();
  const r = full.log.find((e) => e[0] === "share")[1];
  assert.equal(r.mixed, true);
  const low = load("public/scripts/events-quiz.js", { events: [], eco });
  low.play(2);
  low.els["btn-share"].handlers.click();
  assert.equal(low.log.find((e) => e[0] === "share")[1].mixed, false);
});

for (const [script, data, quiz] of CASES) {
  test(`${quiz}: banner at start, round data and outcome line at the end, share button uses them`, () => {
    const t = load(script, data);
    assert.equal(t.log[0][0], "banner");
    t.play(3);
    const line = t.log.find((e) => e[0] === "line");
    assert.deepEqual(line, ["line", 3, "en"]);
    t.els["btn-share"].handlers.click();
    const [, r, lang] = t.log.find((e) => e[0] === "share");
    assert.equal(lang, "en");
    assert.equal(r.quiz, quiz);
    assert.equal(r.score, 3);
    assert.equal(r.total, 5);
    assert.deepEqual(JSON.parse(JSON.stringify(r.marks)), [true, true, true, false, false]);
    assert.equal(r.passed, true);
  });

  test(`${quiz}: language switch repaints the banner after a replay`, () => {
    const t = load(script, data);
    t.play(1);
    t.els["btn-replay"].handlers.click();
    t.log.length = 0;
    t.win.setLang("fr");
    assert.ok(t.log.some((e) => e[0] === "banner" && e[1] === "fr"));
  });

  test(`${quiz}: works when quiz-share.js is missing`, () => {
    const t = load(script, data);
    delete t.win.CCQuizShare;
    t.play(2);
    t.els["btn-share"].handlers.click();
    t.win.setLang("es");
  });
}
