// public/scripts/quiz-share.js: challenge link, outcome, score image, share action, banner. Stub DOM and canvas.
//   node --test tests/quiz/
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SRC = fs.readFileSync(path.join(ROOT, "public/scripts/quiz-share.js"), "utf8");
const LANGS = ["en", "fr", "kr", "es"];
const MAX_W = 1080 - 2 * 80;

function makeEl(tag = "div") {
  const classes = new Set();
  const el = {
    tag,
    children: [],
    attrs: {},
    parentNode: null,
    className: "",
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c) },
    setAttribute(k, v) {
      el.attrs[k] = v;
    },
    appendChild(c) {
      c.parentNode = el;
      el.children.push(c);
      return c;
    },
    removeChild(c) {
      el.children.splice(el.children.indexOf(c), 1);
      c.parentNode = null;
    },
    click() {
      el.clicked = true;
    },
  };
  let text = "";
  Object.defineProperty(el, "textContent", { get: () => text, set: (v) => void (text = String(v)) });
  Object.defineProperty(el, "innerHTML", {
    get: () => "",
    set: () => {
      throw new Error("innerHTML assigned");
    },
  });
  return el;
}

// Canvas stub: measureText is 0.55 * size per char, taken from the current font string; every fillText is recorded.
function makeCanvas({ failBlob = false } = {}) {
  const drawn = [];
  const states = [];
  const ctx = {
    font: "",
    fillText(text, x, y, maxW) {
      const size = Number(/(\d+)px/.exec(ctx.font)?.[1] || 0);
      const w = ctx.measureText(text).width;
      drawn.push({ text, w: maxW ? Math.min(w, maxW) : w, font: ctx.font, x, y });
    },
    measureText(t) {
      const size = Number(/(\d+)px/.exec(ctx.font)?.[1] || 0);
      return { width: String(t).length * size * 0.55 };
    },
    save: () => states.push(1),
    restore: () => states.pop(),
  };
  for (const m of ["fillRect", "beginPath", "moveTo", "arcTo", "closePath", "fill", "stroke", "arc", "rotate", "translate", "scale"]) ctx[m] = () => {};
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    toBlob(cb) {
      cb(failBlob ? null : { size: 1, type: "image/png" });
    },
    drawn,
  };
  return canvas;
}

function env({ hash = "", share = null, clipboard = true, failBlob = false, fonts = false } = {}) {
  const calls = { fetch: 0, storage: 0, shares: [], downloads: 0, clips: [], fontLoads: [] };
  const body = makeEl("body");
  const els = {};
  const canvases = [];
  const document = {
    body,
    documentElement: {},
    getElementById: (id) => (els[id] ??= makeEl()),
    createElement(tag) {
      if (tag === "canvas") {
        const c = makeCanvas({ failBlob });
        canvases.push(c);
        return c;
      }
      const e = makeEl(tag);
      if (tag === "a") e.click = () => void calls.downloads++;
      return e;
    },
    fonts: fonts ? { load: (f) => (calls.fontLoads.push(f), Promise.resolve([])), ready: Promise.resolve() } : undefined,
  };
  const nav = {
    clipboard: clipboard ? { writeText: (t) => (calls.clips.push(t), Promise.resolve()) } : undefined,
  };
  if (share) {
    nav.share = (d) => (calls.shares.push(d), share(d));
    nav.canShare = () => true;
  }
  const trap = () => {
    calls.storage++;
    throw new Error("storage");
  };
  const storage = { getItem: () => null, setItem: trap, removeItem: trap, clear: trap };
  const win = { location: { hash }, localStorage: storage };
  const ctx = vm.createContext({
    window: win,
    document,
    navigator: nav,
    localStorage: storage,
    sessionStorage: storage,
    fetch: () => void calls.fetch++,
    XMLHttpRequest: function () {
      calls.fetch++;
    },
    File: class {
      constructor(parts, name, opts) {
        this.name = name;
        this.type = opts.type;
      }
    },
    URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} },
    setTimeout,
    clearTimeout,
    Promise,
    Intl,
    Math,
    JSON,
    Number,
    String,
    Array,
    Error,
  });
  vm.runInContext(SRC, ctx, { filename: "quiz-share.js" });
  return { Q: win.CCQuizShare, calls, els, body, canvases, win };
}

const round = (quiz, score, passed = score >= 3) => ({
  quiz,
  score,
  total: 5,
  marks: [0, 1, 2, 3, 4].map((i) => i < score),
  passed,
});

test("parseBeat accepts #beat=0 to #beat=5", () => {
  const { Q } = env();
  for (let n = 0; n <= 5; n++) assert.equal(Q.parseBeat("#beat=" + n), n);
});

test("parseBeat rejects 6, -1, abc, 4x, empty, repeated key, other keys, no hash", () => {
  const { Q } = env();
  for (const h of ["#beat=6", "#beat=-1", "#beat=abc", "#beat=4x", "#beat=", "#beat=4&beat=5", "#beat=4&x=1", "#x=4", "#beat=04", "#beat=4 ", "#BEAT=4", "beat=4", "#beat=%34", "", "#", undefined, null, 4]) {
    assert.equal(Q.parseBeat(h), null, String(h));
  }
});

test("outcome returns beat, tie, lose or null", () => {
  const { Q } = env();
  assert.equal(Q.outcome(4, 3), "beat");
  assert.equal(Q.outcome(3, 3), "tie");
  assert.equal(Q.outcome(2, 3), "lose");
  assert.equal(Q.outcome(5, null), null);
  assert.equal(Q.outcome(5, undefined), null);
});

test("per-language string tables have the same keys in en, fr, kr, es", () => {
  const { Q } = env();
  const keys = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (typeof v === "object" ? keys(v, p + k + ".") : [p + k]));
  const ref = keys(Q.LABELS.en).sort();
  for (const l of LANGS) {
    assert.deepEqual(keys(Q.LABELS[l]).sort(), ref, l);
    const walk = (o) => Object.values(o).forEach((v) => (typeof v === "object" ? walk(v) : assert.ok(v.trim().length > 0, l)));
    walk(Q.LABELS[l]);
  }
});

test("drawImage returns a 1080x1920 canvas for en/fr/kr/es, both quizzes, 0/5, 5/5, passed and not passed", async () => {
  for (const l of LANGS) {
    for (const r of [round("events", 0), round("events", 5), round("ngo", 0), round("ngo", 5), round("ngo", 3, true), round("ngo", 2, false)]) {
      const { Q } = env();
      const c = await Q.drawImage(r, l);
      assert.equal(c.width, 1080);
      assert.equal(c.height, 1920);
    }
  }
});

test("no drawn line is wider than 1080 minus 2*margin, in any language, with long strings", async () => {
  for (const l of LANGS) {
    for (const r of [round("events", 5), round("ngo", 5), round("events", 0), round("ngo", 3, true)]) {
      const e = env();
      // A very long translation: stretch every string of this language 3x in a copy of the labels.
      const lab = e.Q.LABELS[l];
      const keep = JSON.stringify(lab);
      const stretch = (o) => {
        for (const k of Object.keys(o)) {
          if (typeof o[k] === "object") stretch(o[k]);
          else if (!["banner"].includes(k)) o[k] = (o[k] + " ").repeat(3).trim();
        }
      };
      for (const pass of [0, 1]) {
        if (pass === 1) stretch(lab);
        const c = await e.Q.drawImage(r, l);
        assert.ok(c.drawn.length > 5);
        for (const d of c.drawn) assert.ok(d.w <= MAX_W + 0.001, `${l} pass ${pass} "${d.text}" ${d.w}`);
      }
      assert.ok(keep.length > 0);
    }
  }
});

test("wrapLines keeps every line inside the width and ends a clipped text with an ellipsis", () => {
  const { Q } = env();
  const measure = (s) => s.length * 10;
  const lines = Q.wrapLines(measure, "word ".repeat(60), 300, 2);
  assert.equal(lines.length, 2);
  assert.ok(lines[1].endsWith("…"));
  for (const l of lines) assert.ok(measure(l) <= 300);
});

test("the image shows the score, the quiz name and the address", async () => {
  const { Q } = env();
  const c = await Q.drawImage(round("events", 4), "en");
  const texts = c.drawn.map((d) => d.text);
  assert.ok(texts.includes("4/5"));
  assert.ok(texts.includes("EVENTS QUIZ"));
  assert.ok(texts.includes("caribbean.countdowns.co/quiz/"));
  assert.ok(texts.includes("on the Caribbean events quiz"));
  assert.ok(texts.includes("3 questions on events, 2 on eco practices"));
  assert.equal(texts.filter((t) => t === "✓").length, 4);
  assert.equal(texts.filter((t) => t === "✕").length, 1);
  const n = await Q.drawImage(round("ngo", 2, false), "en");
  assert.ok(!n.drawn.some((d) => d.text === "Round passed!"));
  const p = await Q.drawImage(round("ngo", 4, true), "en");
  assert.ok(p.drawn.some((d) => d.text === "Round passed!"));
});

test("an events round with no event questions has no sub line", async () => {
  const { Q } = env();
  const c = await Q.drawImage({ ...round("events", 3), mixed: false }, "en");
  assert.ok(!c.drawn.some((d) => d.text.startsWith("3 questions")));
});

test("the share link is https://caribbean.countdowns.co/quiz/<quiz>/#beat=N", () => {
  const { Q } = env();
  assert.equal(Q.shareLink(round("events", 4)), "https://caribbean.countdowns.co/quiz/events/#beat=4");
  assert.equal(Q.shareLink(round("ngo", 0)), "https://caribbean.countdowns.co/quiz/ngo/#beat=0");
  assert.equal(Q.shareText(round("events", 4), Q.LABELS.en), "I scored 4/5 on the Caribbean events quiz. Can you beat me?");
  assert.equal(Q.shareText(round("ngo", 5), Q.LABELS.en), "I scored 5/5 on the Caribbean marine ecology quiz. Can you beat me?");
});

test("share with a share sheet passes the PNG and a text holding the challenge link, in every language, no network, no storage", async () => {
  for (const l of LANGS) {
    const e = env({ share: () => Promise.resolve() });
    await e.Q.share(round("events", 4), l);
    assert.equal(e.calls.shares.length, 1);
    const d = e.calls.shares[0];
    assert.equal(d.files.length, 1);
    assert.equal(d.files[0].type, "image/png");
    assert.ok(d.text.includes("https://caribbean.countdowns.co/quiz/events/#beat=4"), l);
    assert.ok(d.text.startsWith(e.Q.LABELS[l].head + " 4/5"), l);
    assert.equal(e.calls.fetch, 0);
    assert.equal(e.calls.storage, 0);
  }
});

test("the share button is disabled while the PNG is built and enabled again after success and failure", async () => {
  const ok = env({ share: () => Promise.resolve() });
  const p = ok.Q.share(round("events", 4), "en");
  assert.equal(ok.els["btn-share"].disabled, true);
  await p;
  assert.equal(ok.els["btn-share"].disabled, false);
  const bad = env({ failBlob: true });
  const q = bad.Q.share(round("events", 4), "en");
  assert.equal(bad.els["btn-share"].disabled, true);
  await q;
  assert.equal(bad.els["btn-share"].disabled, false);
});

test("FR strings shown on the quiz pages use vous, not tu/ton/réessaie", () => {
  const { Q } = env();
  const onPage = ["banner", "beat", "tie", "lose", "button", "savedAndCopied", "imageSaved", "couldNotShare"];
  for (const k of onPage) {
    const v = Q.LABELS.fr[k];
    assert.ok(!/\b(tu|ton|ta|tes|toi|t’|t')|réessaie\b|\bfais\b|\bpeux\b/i.test(v), `fr.${k}: ${v}`);
  }
  assert.equal(Q.LABELS.fr.beat, "Vous avez fait mieux !");
  assert.equal(Q.LABELS.fr.lose, "Pas cette fois, réessayez !");
});

test("share without a share sheet downloads the PNG, copies the link and toasts", async () => {
  const e = env({ share: null });
  await e.Q.share(round("ngo", 5), "fr");
  assert.equal(e.calls.downloads, 1);
  assert.deepEqual(e.calls.clips, ["https://caribbean.countdowns.co/quiz/ngo/#beat=5"]);
  const t = e.body.children.find((c) => c.className === "cc-toast");
  assert.ok(t);
  assert.equal(t.textContent, e.Q.LABELS.fr.savedAndCopied);
  assert.equal(e.calls.fetch + e.calls.storage, 0);
});

test("share with no clipboard still says what happened", async () => {
  const e = env({ clipboard: false });
  await e.Q.share(round("events", 1), "en");
  const t = e.body.children.find((c) => c.className === "cc-toast");
  assert.equal(t.textContent, "Image saved");
});

test("a cancelled share sheet is silent, another share error falls back to download", async () => {
  const a = env({ share: () => Promise.reject(Object.assign(new Error("x"), { name: "AbortError" })) });
  await a.Q.share(round("events", 4), "en");
  assert.equal(a.calls.downloads, 0);
  const b = env({ share: () => Promise.reject(Object.assign(new Error("x"), { name: "NotAllowedError" })) });
  await b.Q.share(round("events", 4), "en");
  assert.equal(b.calls.downloads, 1);
});

test("share with a failing canvas export shows the toast and never throws", async () => {
  const e = env({ failBlob: true });
  await e.Q.share(round("events", 4), "es");
  const t = e.body.children.find((c) => c.className === "cc-toast");
  assert.equal(t.textContent, e.Q.LABELS.es.couldNotShare);
});

test("banner shows Beat N/5 in the page language for a valid hash, hidden otherwise", () => {
  const e = env({ hash: "#beat=4" });
  e.Q.challengeBanner("en");
  const el = e.els["quiz-beat-banner"];
  assert.equal(el.textContent, "Beat 4/5");
  assert.ok(el.classList.contains("visible"));
  e.Q.challengeBanner("fr");
  assert.equal(el.textContent, "À battre : 4/5");
  for (const h of ["#beat=9", "", "#beat=<img src=x onerror=alert(1)>"]) {
    const x = env({ hash: h });
    x.Q.challengeBanner("en");
    assert.equal(x.els["quiz-beat-banner"].textContent, "");
    assert.ok(!x.els["quiz-beat-banner"].classList.contains("visible"));
  }
});

test("outcome line follows the language and uses textContent (innerHTML would throw in the stub)", () => {
  const e = env({ hash: "#beat=3" });
  e.Q.resultLine(5, "en");
  const el = e.els["quiz-beat-outcome"];
  assert.equal(el.textContent, "You beat it!");
  e.Q.resultLine(3, "kr");
  assert.equal(el.textContent, e.Q.LABELS.kr.tie);
  e.Q.resultLine(1, "es");
  assert.equal(el.textContent, e.Q.LABELS.es.lose);
  const none = env({ hash: "#beat=x" });
  none.Q.resultLine(5, "en");
  assert.ok(!none.els["quiz-beat-outcome"].classList.contains("visible"));
});

test("quiz-share.js has no network API, no storage write and no innerHTML", () => {
  assert.ok(!/\bfetch\b|XMLHttpRequest|sendBeacon|WebSocket|EventSource/.test(SRC), "network API");
  assert.ok(!/localStorage|sessionStorage|document\.cookie|indexedDB/.test(SRC), "storage");
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(SRC), "html injection");
});

test("font weights used by the drawing code are 500, 600 and 800 only, all preloaded", async () => {
  const used = new Set([...SRC.matchAll(/\bfont\((\d{3}),/g), ...SRC.matchAll(/\bfitLines\(ctx, (\d{3}),/g)].map((m) => Number(m[1])));
  assert.ok(used.size >= 2);
  for (const w of used) assert.ok([500, 600, 800].includes(w), "weight " + w);
  const e = env({ fonts: true });
  await e.Q.drawImage(round("events", 4), "en");
  const loaded = [...new Set(e.calls.fontLoads.map((f) => Number(f.split(" ")[0])))].sort();
  assert.deepEqual(loaded, [500, 600, 800]);
});
