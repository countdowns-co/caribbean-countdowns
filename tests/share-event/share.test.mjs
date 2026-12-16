// Tests of the share action (public/scripts/share-event.js, CCShare.share) with a stubbed navigator, canvas and document.
//   node --test tests/share-event/
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SRC = fs.readFileSync(path.join(ROOT, "public/scripts/share-event.js"), "utf8");
const DAY = 86400000;
const ORIGIN = "https://caribbean.countdowns.co";

// Unhandled rejections from the vm realm reach this process: collect them and fail the test that caused one.
const unhandled = [];
process.on("unhandledRejection", (r) => unhandled.push(r));
async function settle() {
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
}
async function noUnhandled() {
  await settle();
  assert.deepEqual(unhandled.splice(0), []);
}

function thrower(name) {
  return function () {
    throw new Error("network/storage call not allowed: " + name);
  };
}

// A canvas 2D context that accepts every call; measureText is 10 px per character.
function makeCtx() {
  return new Proxy(
    {},
    {
      get(t, k) {
        if (k in t) return t[k];
        if (k === "measureText") return (s) => ({ width: String(s).length * 10 });
        if (typeof k === "string" && k.startsWith("create")) return () => ({ addColorStop() {} });
        return () => {};
      },
      set(t, k, v) {
        t[k] = v;
        return true;
      },
    },
  );
}

function env(opts = {}) {
  const calls = { share: [], canShare: [], clipboard: [], clicks: [], created: [], revoked: [], scripts: [], fontLoads: [], images: [], forbidden: [] };
  // Forbidden APIs: counted (calls.forbidden), then throw. A test can check the count even when share() swallows the throw.
  const thrower = (name) =>
    function () {
      calls.forbidden.push(name);
      throw new Error("network/storage call not allowed: " + name);
    };
  const timers = [];
  function setTimeout(fn, ms) {
    timers.push({ fn, ms, live: true });
    return timers.length;
  }
  function clearTimeout(id) {
    if (timers[id - 1]) timers[id - 1].live = false;
  }
  function flush(filter) {
    for (const t of timers) {
      if (t.live && (!filter || filter(t))) {
        t.live = false;
        t.fn();
      }
    }
  }
  function node(tag) {
    const e = {
      tagName: tag.toUpperCase(),
      attrs: {},
      className: "",
      textContent: "",
      parentNode: null,
      children: [],
      setAttribute(k, v) {
        this.attrs[k] = String(v);
      },
      getAttribute(k) {
        return k in this.attrs ? this.attrs[k] : null;
      },
      appendChild(c) {
        c.parentNode = this;
        this.children.push(c);
        return c;
      },
      removeChild(c) {
        const i = this.children.indexOf(c);
        if (i >= 0) this.children.splice(i, 1);
        c.parentNode = null;
        return c;
      },
      remove() {
        if (this.parentNode) this.parentNode.removeChild(this);
      },
      click() {
        calls.clicks.push({ tag: this.tagName, href: this.href, download: this.download, attached: !!this.parentNode });
      },
    };
    if (tag === "canvas") {
      e.getContext = () => (opts.noCtx ? null : makeCtx());
      e.toBlob = (cb, type) => {
        if (opts.toBlobThrows) throw new Error("SecurityError");
        cb(opts.blobNull ? null : new Blob(["\x89PNG"], { type }));
      };
    }
    if (tag === "script") calls.scripts.push(e);
    return e;
  }
  const body = node("body");
  const head = node("head");
  const document = {
    body,
    head,
    documentElement: node("html"),
    createElement: node,
    querySelector(sel) {
      if (sel !== ".cc-toast") return null;
      return body.children.find((c) => c.className === "cc-toast") || null;
    },
    fonts: opts.fonts
      ? {
          load(f) {
            calls.fontLoads.push(f);
            return Promise.resolve([]);
          },
          ready: Promise.resolve(),
        }
      : undefined,
  };
  Object.defineProperty(document, "cookie", { get: () => "", set: thrower("document.cookie") });

  const navigator = {
    sendBeacon: thrower("sendBeacon"),
  };
  if (opts.canShare !== "missing") {
    navigator.canShare = (data) => {
      calls.canShare.push(data);
      return opts.canShare !== false;
    };
  }
  if (opts.share !== "missing") {
    navigator.share = (data) => {
      calls.share.push(data);
      if (opts.shareThrows) throw new TypeError("sync throw");
      if (opts.shareError) {
        const err = new Error(opts.shareError);
        err.name = opts.shareError;
        return Promise.reject(err);
      }
      return Promise.resolve();
    };
  }
  if (opts.clipboard !== "missing") {
    navigator.clipboard = {
      writeText(s) {
        calls.clipboard.push(s);
        return opts.clipboard === "refused" ? Promise.reject(new Error("NotAllowedError")) : Promise.resolve();
      },
    };
  }

  class FakeURL extends URL {
    static createObjectURL(b) {
      calls.created.push(b);
      return "blob:" + ORIGIN + "/" + calls.created.length;
    }
    static revokeObjectURL(u) {
      calls.revoked.push(u);
    }
  }
  class FakeImage {
    constructor() {
      calls.images.push(this);
      this.naturalWidth = 0;
    }
  }
  const storage = {
    getItem: (k) => (k === "lang" ? opts.lang || null : null),
    setItem: thrower("localStorage.setItem"),
    removeItem: thrower("localStorage.removeItem"),
  };

  const ctx = vm.createContext({
    document,
    navigator,
    location: { href: ORIGIN + "/", origin: ORIGIN },
    URL: FakeURL,
    Blob,
    File,
    Image: FakeImage,
    setTimeout,
    clearTimeout,
    localStorage: storage,
    sessionStorage: storage,
    fetch: thrower("fetch"),
    XMLHttpRequest: thrower("XMLHttpRequest"),
    console: { log: thrower("console.log"), error: thrower("console.error"), warn: thrower("console.warn") },
  });
  ctx.window = ctx;
  for (const f of ["event-slug.js", "share-event.js"]) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, "public/scripts", f), "utf8"), ctx, { filename: f });
  }
  return { S: ctx.CCShare, calls, timers, flush, body, document, ctx };
}

function el(attrs, text, children) {
  return {
    nodeType: 1,
    textContent: text || "",
    childNodes: children || [],
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
  };
}
function makeCard({ start = Date.now() + 3 * DAY, end = start + 2 * DAY, img } = {}) {
  const parts = {
    ".dloc": el({}, "Pointe-à-Pitre, Guadeloupe"),
    ".ddates": el({}, "Dec 20–22, 2026"),
    ".dtag .t-en": el({}, "Music"),
    ".dtag .t-fr": el({}, "Musique"),
  };
  if (img) parts[".dposter-img"] = el(img);
  const year = new Date(start).getUTCFullYear();
  return {
    year,
    getAttribute: (k) => ({ "data-name": "Nine Nights of Lights", "data-start": String(start), "data-end": String(end) })[k] ?? null,
    querySelector: (s) => parts[s] || null,
  };
}
function toasts(body) {
  return body.children.filter((c) => c.className === "cc-toast");
}

test("canShare true: share called once with exactly { files: [<slug>.png image/png], text }, no url", async () => {
  const { S, calls, body } = env();
  const card = makeCard();
  await S.share(card);
  assert.equal(calls.share.length, 1);
  const data = calls.share[0];
  assert.deepEqual(Object.keys(data).sort(), ["files", "text"]);
  assert.ok(!("url" in data));
  assert.equal(data.files.length, 1);
  const f = data.files[0];
  assert.ok(f instanceof File);
  assert.equal(f.name, `nine-nights-of-lights-${card.year}.png`);
  assert.equal(f.type, "image/png");
  assert.equal(data.text, `Nine Nights of Lights · Dec 20–22, 2026 · ${ORIGIN}/#nine-nights-of-lights-${card.year}`);
  assert.equal(calls.canShare.length, 1);
  assert.equal(calls.canShare[0].files[0], f);
  assert.equal(calls.clicks.length, 0);
  assert.equal(toasts(body).length, 0);
  await noUnhandled();
});

test("share rejects with AbortError: resolves silently, no toast, no download, no copy", async () => {
  const { S, calls, body } = env({ shareError: "AbortError" });
  await S.share(makeCard());
  assert.equal(calls.share.length, 1);
  assert.equal(calls.clicks.length, 0);
  assert.equal(calls.clipboard.length, 0);
  assert.equal(toasts(body).length, 0);
  await noUnhandled();
});

for (const name of ["NotAllowedError", "InvalidStateError", "DataError"]) {
  test(`share rejects with ${name}: falls back to download + clipboard + toast`, async () => {
    const { S, calls, body } = env({ shareError: name, lang: "fr" });
    const card = makeCard();
    await S.share(card);
    assert.equal(calls.clicks.length, 1);
    assert.equal(calls.clicks[0].download, `nine-nights-of-lights-${card.year}.png`);
    assert.deepEqual(calls.clipboard, [`${ORIGIN}/#nine-nights-of-lights-${card.year}`]);
    const t = toasts(body);
    assert.equal(t.length, 1);
    assert.equal(t[0].textContent, S.LABELS.fr.savedAndCopied);
    await noUnhandled();
  });
}

test("navigator.share throws synchronously: download fallback, not couldNotShare", async () => {
  const { S, calls, body } = env({ shareThrows: true });
  await S.share(makeCard());
  assert.equal(calls.share.length, 1);
  assert.equal(calls.clicks.length, 1);
  assert.equal(calls.clipboard.length, 1);
  const t = toasts(body);
  assert.equal(t.length, 1);
  assert.equal(t[0].textContent, S.LABELS.en.savedAndCopied);
  await noUnhandled();
});

test("blob URL is revoked after 10 s, not at once", async () => {
  const { S, calls, timers, flush } = env({ canShare: "missing" });
  await S.share(makeCard());
  assert.deepEqual(calls.revoked, []);
  assert.ok(timers.some((t) => t.live && t.ms === 10000));
  flush((t) => t.ms === 10000);
  assert.equal(calls.revoked.length, 1);
  await noUnhandled();
});

for (const variant of [{ canShare: "missing" }, { canShare: false }, { share: "missing" }]) {
  test(`fallback when ${JSON.stringify(variant)}: <a download> click, clipboard link, savedAndCopied toast, blob URL revoked`, async () => {
    const { S, calls, body, flush } = env({ ...variant, lang: "es" });
    const card = makeCard();
    await S.share(card);
    assert.equal(calls.share.length, 0);
    assert.equal(calls.clicks.length, 1);
    const c = calls.clicks[0];
    assert.equal(c.tag, "A");
    assert.equal(c.download, `nine-nights-of-lights-${card.year}.png`);
    assert.ok(c.href.startsWith("blob:"));
    assert.equal(calls.created.length, 1);
    assert.equal(calls.created[0].type, "image/png");
    assert.deepEqual(calls.clipboard, [`${ORIGIN}/#nine-nights-of-lights-${card.year}`]);
    const t = toasts(body);
    assert.equal(t.length, 1);
    assert.equal(t[0].getAttribute("role"), "status");
    assert.equal(t[0].textContent, S.LABELS.es.savedAndCopied);
    assert.equal(t[0].attrs.style, undefined);
    // the anchor is not left in the page; the blob URL is revoked once the timers run
    assert.equal(body.children.filter((n) => n.tagName === "A").length, 0);
    flush();
    assert.deepEqual(calls.revoked, [c.href]);
    await noUnhandled();
  });
}

for (const clipboard of ["refused", "missing"]) {
  test(`clipboard ${clipboard}: download still happens, a neutral toast is shown, no rejection`, async () => {
    const { S, calls, body } = env({ canShare: "missing", clipboard });
    await S.share(makeCard());
    assert.equal(calls.clicks.length, 1);
    const t = toasts(body);
    assert.equal(t.length, 1);
    assert.equal(t[0].textContent, S.LABELS.en.imageSaved);
    await noUnhandled();
  });
}

for (const opts of [{ blobNull: true }, { toBlobThrows: true }, { noCtx: true }]) {
  test(`canvas export failure ${JSON.stringify(opts)}: couldNotShare toast, no throw, no share, no download`, async () => {
    const { S, calls, body } = env({ ...opts, lang: "kr" });
    await S.share(makeCard());
    assert.equal(calls.share.length, 0);
    assert.equal(calls.clicks.length, 0);
    const t = toasts(body);
    assert.equal(t.length, 1);
    assert.equal(t[0].textContent, S.LABELS.kr.couldNotShare);
    await noUnhandled();
  });
}

test("toast: removed after about 3 s; a second toast replaces the first", async () => {
  const { S, body, timers, flush } = env({ canShare: "missing", clipboard: "refused" });
  await S.share(makeCard());
  await S.share(makeCard());
  const t = toasts(body);
  assert.equal(t.length, 1);
  const toastTimers = timers.filter((x) => x.live && x.ms >= 2500 && x.ms <= 4000);
  assert.equal(toastTimers.length, 1);
  flush();
  assert.equal(toasts(body).length, 0);
  await noUnhandled();
});

test("ended card: nothing happens (no draw, no share, no toast)", async () => {
  const start = Date.now() - 3 * DAY;
  const { S, calls, body } = env();
  await S.share(makeCard({ start, end: Date.now() - 1000 }));
  assert.equal(calls.share.length, 0);
  assert.equal(calls.canShare.length, 0);
  assert.equal(calls.clicks.length, 0);
  assert.equal(toasts(body).length, 0);
  await noUnhandled();
});

test("a second tap while a share is running does not open a second share", async () => {
  const { S, calls } = env();
  const card = makeCard();
  await Promise.all([S.share(card), S.share(card)]);
  assert.equal(calls.share.length, 1);
  await S.share(card);
  assert.equal(calls.share.length, 2);
  await noUnhandled();
});

test("no fetch, XHR, sendBeacon, cookie or storage write in any path (counted stubs), success paths show no couldNotShare", async () => {
  // Success paths: the share sheet, the visitor closing it, and the download + copy fallback (also when the copy is refused).
  // A forbidden call inside share() would be swallowed into a couldNotShare toast, so both the counter and the toast are checked.
  const success = [{}, { shareError: "AbortError" }, { shareError: "NotAllowedError" }, { canShare: "missing" }, { canShare: "missing", clipboard: "refused" }];
  const failure = [{ blobNull: true }]; // canvas export failure: couldNotShare is the expected outcome there
  let ran = 0;
  for (const o of [...success, ...failure]) {
    const { S, body, flush, calls } = env(o);
    const p = S.share(makeCard({ img: { src: "/images/x.jpg" } }));
    await settle();
    flush((t) => t.ms === 3000); // the stub image never loads: run its timeout
    await p;
    ran++;
    assert.deepEqual(calls.forbidden, [], `forbidden API called with ${JSON.stringify(o)}`);
    const texts = toasts(body).map((t) => t.textContent);
    for (const s of texts) assert.notEqual(s, "");
    const couldNot = Object.values(S.LABELS).map((l) => l.couldNotShare);
    if (success.includes(o)) {
      assert.ok(!texts.some((s) => couldNot.includes(s)), `couldNotShare toast on a success path ${JSON.stringify(o)}: ${texts}`);
      assert.ok(calls.share.length + calls.clicks.length > 0, `nothing shared or downloaded with ${JSON.stringify(o)}`);
    } else {
      assert.ok(texts.some((s) => couldNot.includes(s)), "failure path shows couldNotShare");
    }
  }
  assert.equal(ran, success.length + failure.length);
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|sendBeacon|setItem|document\.cookie|indexedDB/.test(SRC), "forbidden API named in share-event.js");
  await noUnhandled();
});
test("the checks above catch a forbidden call on a success path (fetch from inside navigator.share)", async () => {
  const { S, body, calls, ctx } = env();
  const realShare = ctx.navigator.share;
  ctx.navigator.share = (data) => {
    ctx.fetch("/beacon"); // what a regression would do; share() swallows the throw
    return realShare(data);
  };
  await S.share(makeCard());
  assert.deepEqual(calls.forbidden, ["fetch"]); // counted although it threw
  // The throw is swallowed into the download fallback (no couldNotShare toast): only the counter reveals the regression,
  // which is why the test above asserts calls.forbidden is empty and does not rely on the toast alone.
  const couldNot = Object.values(S.LABELS).map((l) => l.couldNotShare);
  assert.ok(!toasts(body).some((t) => couldNot.includes(t.textContent)));
  assert.equal(calls.clicks.length, 1);
});

// ---- carry-over items

test("countLabel uses the singular hour labels when n === 1 and unit is h", () => {
  const { S } = env();
  for (const l of ["en", "fr", "kr", "es"]) {
    const L = S.LABELS[l];
    assert.equal(S.countLabel({ state: "upcoming", n: 1, unit: "h" }, L), L.hourToGo);
    assert.equal(S.countLabel({ state: "live", n: 1, unit: "h" }, L), L.hourLeft);
    assert.equal(S.countLabel({ state: "upcoming", n: 5, unit: "h" }, L), L.hoursToGo);
    assert.equal(S.countLabel({ state: "live", n: 5, unit: "h" }, L), L.hoursLeft);
    assert.equal(S.countLabel({ state: "upcoming", n: 1, unit: "d" }, L), L.dayToGo);
    assert.equal(S.countLabel({ state: "live", n: 2, unit: "d" }, L), L.daysLeft);
  }
  assert.equal(S.LABELS.en.hourToGo, "HOUR TO GO");
  assert.equal(S.LABELS.en.hourLeft, "HOUR LEFT");
});

test("image load timeout: src cleared and handlers detached, drawing goes on with the fallback", async () => {
  const { S, calls, flush } = env();
  const model = S.readCard(makeCard({ img: { src: "/images/slow.jpg" } }), "en", Date.now());
  const p = S.drawImage(model, "en");
  await settle();
  assert.equal(calls.images.length, 1);
  const img = calls.images[0];
  assert.equal(img.src, ORIGIN + "/images/slow.jpg");
  flush((t) => t.ms === 3000);
  const canvas = await p;
  assert.equal(canvas.width, 1080);
  assert.equal(img.src, "");
  assert.equal(img.onload, null);
  assert.equal(img.onerror, null);
  await noUnhandled();
});

test("getContext null: drawImage rejects with Error('canvas')", async () => {
  const { S } = env({ noCtx: true });
  const model = S.readCard(makeCard(), "en", Date.now());
  await assert.rejects(S.drawImage(model, "en"), (e) => e.name === "Error" && e.message === "canvas");
  await noUnhandled();
});

test("font preload weights match the weights the drawing code uses", async () => {
  const { S, calls } = env({ fonts: true });
  const model = S.readCard(makeCard(), "en", Date.now());
  await S.drawImage(model, "en");
  const loaded = [...new Set(calls.fontLoads.map((f) => Number(f.split(" ")[0])))].sort((a, b) => a - b);
  const used = [...new Set([...SRC.matchAll(/\bfont\((\d{3}),/g)].map((m) => Number(m[1])))].sort((a, b) => a - b);
  assert.ok(used.length >= 2);
  assert.deepEqual(loaded, used);
  await noUnhandled();
});
