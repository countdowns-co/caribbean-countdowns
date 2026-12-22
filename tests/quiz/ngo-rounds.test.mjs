// Tests of public/scripts/ngo-quiz.js (no round limit) with a minimal DOM stub.
//   node --test tests/quiz/
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SRC = fs.readFileSync(path.join(ROOT, "public/scripts/ngo-quiz.js"), "utf8");
const QUESTIONS = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/quiz-questions.json"), "utf8"));

function makeEl(id) {
  const classes = new Set();
  const el = {
    id,
    children: [],
    style: {},
    disabled: false,
    textContent: "",
    set innerHTML(v) {
      if (v === "") el.children.length = 0;
      el._html = v;
    },
    get innerHTML() {
      return el._html || "";
    },
    className: "",
    tagName: "DIV",
    attrs: {},
    handlers: {},
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      toggle: (c, on) => (on === undefined ? !classes.delete(c) && classes.add(c) : on ? classes.add(c) : classes.delete(c)),
      contains: (c) => classes.has(c),
    },
    appendChild(c) {
      el.children.push(c);
      return c;
    },
    removeChild(c) {
      el.children.splice(el.children.indexOf(c), 1);
    },
    get firstChild() {
      return el.children[0] || null;
    },
    getAttribute: (k) => el.attrs[k] ?? null,
    addEventListener(t, fn) {
      el.handlers[t] = fn;
    },
    scrollIntoView() {},
  };
  return el;
}

function load(storage = {}) {
  const els = {};
  const posts = [];
  const store = { ...storage };
  const get = (id) => (els[id] ??= makeEl(id));
  get("quiz-data").attrs["data-questions"] = JSON.stringify(QUESTIONS);
  const document = {
    documentElement: {},
    getElementById: get,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => makeEl(""),
  };
  const ctx = vm.createContext({
    document,
    localStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => void (store[k] = String(v)),
    },
    fetch: (url, opts) => {
      posts.push({ url, body: JSON.parse(opts.body) });
      return Promise.resolve({});
    },
    window: {},
    Math,
    JSON,
  });
  vm.runInContext(SRC, ctx);
  const run = (code) => vm.runInContext(code, ctx);
  // Play one round to its result screen, answering `right` questions correctly.
  function playRound(right) {
    const n = run("sessionQuestions.length");
    for (let i = 0; i < n; i++) {
      const answer = run(`sessionQuestions[${i}].answer`);
      run(`selectAnswer(${i < right ? answer : (answer + 1) % 4})`);
      run("nextQuestion()");
    }
  }
  return { els, posts, store, run, playRound };
}

test("after three completed rounds the start button is enabled and round 4 has 5 questions", () => {
  const t = load();
  for (let r = 0; r < 3; r++) {
    assert.equal(t.run("sessionQuestions.length"), 5);
    t.playRound(5);
    t.els["btn-replay"].handlers.click();
  }
  assert.equal(JSON.parse(t.store.ngo_quiz_sessions), 3);
  t.playRound(5);
  assert.equal(t.els["btn-start-quiz"].disabled, false);
  assert.notEqual(t.els["btn-replay"].style.display, "none");
  t.els["btn-replay"].handlers.click();
  assert.equal(t.run("sessionQuestions.length"), 5);
  assert.equal(t.run("quizState.active"), true);
});

test("the shown-list resets when fewer than 5 unseen questions remain", () => {
  const shown = QUESTIONS.map((_, i) => i).slice(0, QUESTIONS.length - 3);
  const t = load({ ngo_quiz_shown: JSON.stringify(shown), ngo_quiz_sessions: "3" });
  assert.equal(t.run("sessionQuestions.length"), 5);
  assert.equal(t.store.ngo_quiz_shown, "[]");
  const ids = new Set(t.run("sessionCurrentIndices"));
  assert.equal(ids.size, 5);
});

test("a score of 3/5 posts to /api/ngo-stats and shows the passed text", () => {
  const t = load();
  t.playRound(3);
  assert.deepEqual(t.posts, [{ url: "/api/ngo-stats", body: { score: 3, total: 5 } }]);
  assert.equal(t.els["result-contribution"].textContent, "Round passed — well done!");
});

test("a score of 2/5 posts and shows the 3/5-to-pass hint", () => {
  const t = load();
  t.playRound(2);
  assert.deepEqual(t.posts, [{ url: "/api/ngo-stats", body: { score: 2, total: 5 } }]);
  assert.equal(t.els["result-contribution"].textContent, "Score 3/5 or higher to pass a round — try again!");
});

test('no source string contains "Quiz completed" or "rounds remaining" in any language', () => {
  const bad = /Quiz completed|Quiz terminé|Quiz fini|Quiz completado|rounds? remaining|manches? restantes?|manche rete|rondas? restantes?|completed all|terminé les|fini tout|completado las|MAX_SESSIONS/i;
  assert.ok(!bad.test(SRC), "forbidden limit text still in ngo-quiz.js");
});

test("the round label shows the round number in all four languages and no limit", () => {
  for (const [lang, word] of [["en", "Round 1"], ["fr", "Manche 1"], ["kr", "Manche 1"], ["es", "Ronda 1"]]) {
    const t = load({ lang });
    t.playRound(5);
    assert.equal(t.els["result-round-label"].textContent, word);
  }
});

test("switching language after answering keeps the answered state and Next works", () => {
  const t = load();
  const answer = t.run("sessionQuestions[0].answer");
  const wrong = (answer + 1) % 4;
  t.run(`selectAnswer(${wrong})`);
  t.run('window.setLang("fr")');
  const opts = t.els["quiz-options"].children;
  assert.equal(opts.length, 4);
  assert.ok(opts.every((o) => o.disabled), "options must stay disabled");
  assert.ok(opts[answer].classList.contains("correct"));
  assert.ok(opts[wrong].classList.contains("wrong"));
  assert.match(t.els["quiz-feedback"].textContent, /^Pas tout à fait\. /);
  assert.equal(t.els["quiz-next"].className, "quiz-next visible");
  assert.equal(t.run("quizState.score"), 0);
  t.els["quiz-next"].handlers.click();
  assert.equal(t.run("quizState.current"), 1);
  assert.equal(t.els["quiz-next"].className, "quiz-next");
  assert.ok(t.els["quiz-options"].children.every((o) => !o.disabled));
});

test("Kreyol wrong-answer prefix reads Pa egzakteman", () => {
  const t = load({ lang: "kr" });
  t.run(`selectAnswer(${(t.run("sessionQuestions[0].answer") + 1) % 4})`);
  assert.match(t.els["quiz-feedback"].textContent, /^Pa egzakteman\. /);
});
