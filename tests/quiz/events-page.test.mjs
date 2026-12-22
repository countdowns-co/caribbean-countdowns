// public/scripts/events-quiz.js with a minimal DOM stub, plus the built page.
//   node --test tests/quiz/
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildEventQuestions } from "../../src/lib/events-quiz.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SRC = fs.readFileSync(path.join(ROOT, "public/scripts/events-quiz.js"), "utf8");
const ECO = JSON.parse(fs.readFileSync(path.join(ROOT, "src/data/eco-quiz-questions.json"), "utf8"));

// Inline fixtures: pull-request CI has no src/data/events-*.json.
const COUNTRIES = ["Martinique", "Guadeloupe", "Jamaica", "Barbados", "Trinidad", "Haiti"];
const TYPES = ["music", "sport", "sailing", "art", "carnival", "food"];
function fixtureEvents(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({
      id: `evt_${String(i).padStart(6, "0")}`,
      name: `Fest ${i}`,
      startDate: `2026-${String((i % 11) + 1).padStart(2, "0")}-10`,
      endDate: `2026-${String((i % 11) + 1).padStart(2, "0")}-12`,
      city: `City${i}`,
      country: COUNTRIES[i % COUNTRIES.length],
      type: TYPES[i % TYPES.length],
      edition: (i % 7) + 2,
      firstYear: 2000,
    });
  }
  return out;
}
const EVENTQ = buildEventQuestions(fixtureEvents(60), "2026-12-22", 7);

function makeEl(id) {
  const classes = new Set();
  const el = {
    id,
    children: [],
    style: {},
    disabled: false,
    textContent: "",
    innerHTML: "",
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
  // Assigning innerHTML = "" empties the children, as in a browser.
  Object.defineProperty(el, "innerHTML", {
    get: () => "",
    set: () => void (el.children.length = 0),
  });
  return el;
}

function load({ events = EVENTQ, eco = ECO, storage = {} } = {}) {
  const els = {};
  const store = { ...storage };
  const writes = [];
  const get = (id) => (els[id] ??= makeEl(id));
  get("quiz-data").attrs["data-questions"] = JSON.stringify({ events, eco });
  const document = {
    documentElement: {},
    getElementById: get,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => makeEl(""),
  };
  const win = {};
  const ctx = vm.createContext({
    document,
    localStorage: {
      getItem: (k) => (k in store ? store[k] : null),
      setItem: (k, v) => {
        writes.push(k);
        store[k] = String(v);
      },
    },
    window: win,
    Math,
    JSON,
    console,
  });
  vm.runInContext(SRC, ctx);
  const run = (code) => vm.runInContext(code, ctx);
  const isEco = (q) => ECO.includes(ECO.find((e) => e.en.q === q.en.q));
  function answerCurrent(right = true) {
    const q = run("sessionQuestions[quizState.current]");
    run(`selectAnswer(${right ? q.answer : (q.answer + 1) % 4})`);
  }
  function playRound(right) {
    const n = run("sessionQuestions.length");
    for (let i = 0; i < n; i++) {
      answerCurrent(i < right);
      run("nextQuestion()");
    }
  }
  const round = () => JSON.parse(run("JSON.stringify(sessionQuestions)"));
  return { els, store, writes, run, win, playRound, answerCurrent, round, isEco };
}

test("events-quiz.js has no network call and writes only the lang key", () => {
  assert.ok(!/\bfetch\b|XMLHttpRequest|sendBeacon|WebSocket|EventSource/.test(SRC), "network API in events-quiz.js");
  const writes = [...SRC.matchAll(/localStorage\.(setItem|removeItem|clear)\(\s*([^,)]*)/g)];
  for (const m of writes) assert.equal(m[1] + m[2], 'setItem"lang"', `storage write: ${m[0]}`);
  assert.ok(!/sessionStorage|document\.cookie|indexedDB/.test(SRC));
});

test("a round has 3 event and 2 eco questions with distinct event types", () => {
  for (let k = 0; k < 20; k++) {
    const t = load();
    const r = t.round();
    assert.equal(r.length, 5);
    const eco = r.filter((q) => t.isEco(q));
    const ev = r.filter((q) => !t.isEco(q));
    assert.equal(eco.length, 2);
    assert.equal(ev.length, 3);
    assert.equal(new Set(ev.map((q) => q.type)).size, 3, "event types repeat in a round");
  }
});

test("rounds 2 to 4 do not repeat a question", () => {
  const t = load();
  const seen = new Set();
  for (let r = 0; r < 4; r++) {
    for (const q of t.round()) {
      assert.ok(!seen.has(q.en.q), `repeated: ${q.en.q}`);
      seen.add(q.en.q);
    }
    t.playRound(5);
    t.els["btn-replay"].handlers.click();
  }
  assert.equal(seen.size, 20);
});

test("the memory resets when the pool runs short and rounds keep coming", () => {
  const t = load();
  for (let r = 0; r < 12; r++) {
    assert.equal(t.run("sessionQuestions.length"), 5);
    t.playRound(3);
    t.els["btn-replay"].handlers.click();
  }
  assert.equal(t.run("quizState.active"), true);
});

test("fewer than 20 event questions: the round is eco-only", () => {
  const t = load({ events: EVENTQ.slice(0, 5) });
  const r = t.round();
  assert.equal(r.length, 5);
  assert.ok(r.every((q) => t.isEco(q)));
});

test("a round is never short when there are no event questions", () => {
  const t = load({ events: [] });
  assert.equal(t.round().length, 5);
});

test("the result shows N/5, a message, marks are tracked, replay works", () => {
  const t = load();
  t.playRound(3);
  assert.equal(t.els["result-score"].textContent, "3/5");
  assert.ok(t.els["result-label"].textContent.length > 0);
  assert.equal(t.run("JSON.stringify(marks)"), "[true,true,true,false,false]");
  assert.ok(t.els["quiz-result"].classList.contains("visible"));
  t.els["btn-replay"].handlers.click();
  assert.equal(t.run("quizState.current"), 0);
  assert.equal(t.run("JSON.stringify(marks)"), "[]");
});

test("after an answer the explanation is shown", () => {
  const t = load();
  const q = t.run("sessionQuestions[0]");
  t.answerCurrent(true);
  assert.ok(t.els["quiz-feedback"].textContent.includes(q.en.explain));
});

test("language switch re-renders the current question and keeps the answer state", () => {
  const t = load();
  const q = t.run("sessionQuestions[0]");
  const wrong = (q.answer + 1) % 4;
  t.run(`selectAnswer(${wrong})`);
  t.win.setLang("fr");
  assert.equal(t.els["quiz-question"].textContent, q.fr.q);
  assert.ok(t.els["quiz-feedback"].textContent.includes(q.fr.explain));
  assert.ok(t.els["quiz-feedback"].className.includes("wrong-fb"));
  const opts = t.els["quiz-options"].children;
  assert.equal(opts.length, 4);
  assert.ok(opts.every((b) => b.disabled));
  assert.ok(opts[q.answer].classList.contains("correct"));
  assert.ok(opts[wrong].classList.contains("wrong"));
  assert.ok(t.els["quiz-next"].className.includes("visible"));
  assert.equal(t.run("quizState.score"), 0);
  assert.equal(JSON.stringify(t.writes), '["lang"]');
});

test("language switch before answering keeps the question unanswered", () => {
  const t = load();
  const q = t.run("sessionQuestions[0]");
  t.win.setLang("es");
  assert.equal(t.els["quiz-question"].textContent, q.es.q);
  assert.ok(t.els["quiz-options"].children.every((b) => !b.disabled));
  assert.equal(t.run("quizState.answered"), false);
});

const BUILT = path.join(ROOT, "dist/quiz/events/index.html");
test('the built page contains no "evt_"', (ctx) => {
  if (!fs.existsSync(BUILT)) return ctx.skip("dist/quiz/events/index.html absent: run `npm run build` first");
  const html = fs.readFileSync(BUILT, "utf8");
  assert.ok(!html.includes("evt_"));
  assert.match(html, /id="quiz-data"/);
});

test("language switch on the result screen re-translates the score message and round label", () => {
  const t = load();
  t.playRound(5);
  const label = {};
  for (const [l, word] of [["fr", "Manche 1"], ["kr", "Manche 1"], ["es", "Ronda 1"], ["en", "Round 1"]]) {
    t.win.setLang(l);
    assert.equal(t.els["result-round-label"].textContent, word);
    label[l] = t.els["result-label"].textContent;
  }
  assert.equal(new Set(Object.values(label)).size, 4, "result-label must differ per language");
  assert.match(label.fr, /Excellent/);
  assert.equal(t.els["result-score"].textContent, "5/5");
});

test("a language switch before the result screen leaves the result untouched", () => {
  const t = load();
  t.win.setLang("fr");
  assert.ok(!t.els["result-label"] || t.els["result-label"].textContent === "");
  t.playRound(3);
  assert.equal(t.els["result-round-label"].textContent, "Manche 1");
  assert.equal(t.els["result-score"].textContent, "3/5");
});

test("the wrong-answer Kreyol prefix is not the French calque", () => {
  assert.ok(!SRC.includes("Pa tout a fè"));
  assert.ok(SRC.includes("Pa egzakteman"));
});
