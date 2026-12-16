// Tests of the home page share wiring (public/scripts/share-loader.js): lazy load, preload, delegation, load failure.
//   node --test tests/share-event/
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (f) => fs.readFileSync(path.join(ROOT, "public/scripts", f), "utf8");
const ORIGIN = "https://caribbean.countdowns.co";
const START = Date.UTC(2026, 11, 20);

const unhandled = [];
process.on("unhandledRejection", (r) => unhandled.push(r));
async function settle() {
  for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
}
function thrower(name) {
  return function () {
    throw new Error("not allowed: " + name);
  };
}

function env({ lang, clipboard } = {}) {
  const listeners = {};
  const scripts = [];
  const shared = [];
  const copied = [];
  const timers = [];
  function node(tag) {
    return {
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
        if (c.tagName === "SCRIPT") scripts.push(c);
        return c;
      },
      removeChild(c) {
        this.children.splice(this.children.indexOf(c), 1);
        c.parentNode = null;
        return c;
      },
    };
  }
  const body = node("body");
  const head = node("head");
  const document = {
    body,
    head,
    createElement: node,
    querySelector: (sel) => (sel === ".cc-toast" ? body.children.find((c) => c.className === "cc-toast") || null : null),
    addEventListener(type, fn, capture) {
      (listeners[type] = listeners[type] || []).push({ fn, capture });
    },
    removeEventListener(type, fn) {
      listeners[type] = (listeners[type] || []).filter((l) => l.fn !== fn);
    },
  };
  Object.defineProperty(document, "cookie", { get: () => "", set: thrower("cookie") });
  const navigator = { sendBeacon: thrower("sendBeacon") };
  if (clipboard !== "missing") {
    navigator.clipboard = {
      writeText(s) {
        copied.push(s);
        return clipboard === "refused" ? Promise.reject(new Error("NotAllowedError")) : Promise.resolve();
      },
    };
  }
  const ctx = vm.createContext({
    document,
    navigator,
    localStorage: { getItem: (k) => (k === "lang" ? lang || null : null), setItem: thrower("setItem") },
    setTimeout(fn, ms) {
      timers.push({ fn, ms, live: true });
      return timers.length;
    },
    clearTimeout(id) {
      if (timers[id - 1]) timers[id - 1].live = false;
    },
    fetch: thrower("fetch"),
    XMLHttpRequest: thrower("XMLHttpRequest"),
    console: { log: thrower("console.log"), error: thrower("console.error") },
  });
  ctx.window = ctx;
  vm.runInContext(read("event-slug.js"), ctx, { filename: "event-slug.js" });
  vm.runInContext(read("share-loader.js"), ctx, { filename: "share-loader.js" });

  const card = {
    getAttribute: (k) => ({ "data-name": "Nine Nights of Lights", "data-start": String(START) })[k] ?? null,
  };
  const button = { closest: (s) => (s === ".dshare" ? button : s === ".dcard" ? card : null) };
  const icon = { closest: (s) => (s === ".dshare" ? button : s === ".dcard" ? card : null) }; // an svg inside the button
  const other = { closest: () => null };
  function fire(type, target) {
    const ev = { type, target, prevented: false, preventDefault() {
      this.prevented = true;
    } };
    for (const l of (listeners[type] || []).slice()) l.fn(ev);
    return ev;
  }
  function loadOk() {
    ctx.CCShare = {
      share(c) {
        shared.push(c);
        return Promise.resolve();
      },
    };
    scripts[scripts.length - 1].onload();
  }
  function loadFail() {
    scripts[scripts.length - 1].onerror();
  }
  const toasts = () => body.children.filter((c) => c.className === "cc-toast");
  const flushToast = () => timers.forEach((t) => t.live && t.ms === 3000 && ((t.live = false), t.fn()));
  return { ctx, scripts, shared, copied, card, button, icon, other, fire, loadOk, loadFail, toasts, flushToast, listeners, timers };
}

test("script injected once for two taps, same origin src, both taps share the card", async () => {
  const e = env();
  const ev = e.fire("click", e.button);
  e.fire("click", e.icon);
  assert.ok(ev.prevented);
  assert.equal(e.scripts.length, 1);
  assert.equal(e.scripts[0].src, "/scripts/share-event.js");
  e.loadOk();
  await settle();
  assert.deepEqual(e.shared, [e.card, e.card]);
  e.fire("click", e.button);
  await settle();
  assert.equal(e.scripts.length, 1);
  assert.equal(e.shared.length, 3);
  assert.deepEqual(unhandled.splice(0), []);
});

test("failed load: link copied, couldNotShare toast (role status, replaced, removed after 3 s); next tap retries", async () => {
  const e = env({ lang: "fr" });
  e.fire("click", e.button);
  e.loadFail();
  await settle();
  assert.deepEqual(e.copied, [`${ORIGIN}/#nine-nights-of-lights-2026`]);
  let t = e.toasts();
  assert.equal(t.length, 1);
  assert.equal(t[0].getAttribute("role"), "status");
  assert.equal(t[0].textContent, "Impossible de partager cet événement");
  assert.equal(t[0].attrs.style, undefined);
  assert.equal(e.scripts[0].parentNode, null, "failed script tag removed");

  e.fire("click", e.button);
  assert.equal(e.scripts.length, 2, "retry injects a new script");
  e.loadFail();
  await settle();
  t = e.toasts();
  assert.equal(t.length, 1, "second toast replaces the first");
  e.flushToast();
  assert.equal(e.toasts().length, 0);

  e.fire("click", e.button);
  assert.equal(e.scripts.length, 3);
  e.loadOk();
  await settle();
  assert.deepEqual(e.shared, [e.card]);
  assert.deepEqual(unhandled.splice(0), []);
});

for (const clipboard of ["refused", "missing"]) {
  test(`failed load with clipboard ${clipboard}: toast still shown, no rejection`, async () => {
    const e = env({ clipboard });
    e.fire("click", e.button);
    e.loadFail();
    await settle();
    assert.equal(e.toasts().length, 1);
    assert.equal(e.toasts()[0].textContent, "Could not share this event");
    assert.deepEqual(unhandled.splice(0), []);
  });
}

test("load-failure toast text equals share-event.js LABELS.couldNotShare in every language, unknown lang -> en", async () => {
  const sctx = vm.createContext({});
  sctx.window = sctx;
  vm.runInContext(read("share-event.js"), sctx);
  for (const lang of ["en", "fr", "kr", "es", "zz"]) {
    const e = env({ lang });
    e.fire("click", e.button);
    e.loadFail();
    await settle();
    assert.equal(e.toasts()[0].textContent, sctx.CCShare.LABELS[lang === "zz" ? "en" : lang].couldNotShare, lang);
  }
});

test("preload on the first pointerdown on .dshare, not twice; focusin also preloads once", async () => {
  const e = env();
  e.fire("pointerdown", e.other);
  e.fire("focusin", e.other);
  assert.equal(e.scripts.length, 0, "not on other elements");
  e.fire("pointerdown", e.icon);
  assert.equal(e.scripts.length, 1);
  e.fire("pointerdown", e.button);
  e.fire("focusin", e.button);
  assert.equal(e.scripts.length, 1, "no second preload");
  assert.equal((e.listeners.pointerdown || []).length, 0);
  assert.equal((e.listeners.focusin || []).length, 0);
  // the click reuses the pending load
  e.fire("click", e.button);
  assert.equal(e.scripts.length, 1);
  e.loadOk();
  await settle();
  assert.deepEqual(e.shared, [e.card]);

  const f = env();
  f.fire("focusin", f.button);
  f.fire("focusin", f.button);
  assert.equal(f.scripts.length, 1);
  f.loadFail();
  await settle();
  assert.equal(f.toasts().length, 0, "a failed preload is silent");
  f.fire("click", f.button);
  assert.equal(f.scripts.length, 2, "the click retries after a failed preload");
  assert.deepEqual(unhandled.splice(0), []);
});

test("a click outside .dshare does nothing", async () => {
  const e = env();
  const ev = e.fire("click", e.other);
  const ev2 = e.fire("click", {}); // target without closest (text node, window)
  const ev3 = e.fire("click", null);
  assert.ok(!ev.prevented && !ev2.prevented && !ev3.prevented);
  assert.equal(e.scripts.length, 0);
  await settle();
  assert.equal(e.toasts().length, 0);
});

test(".dshare outside a .dcard does nothing", () => {
  const e = env();
  const lone = { closest: (s) => (s === ".dshare" ? lone : null) };
  const ev = e.fire("click", lone);
  assert.ok(!ev.prevented);
  assert.equal(e.scripts.length, 0);
});

test("already loaded share-event.js: no injection, share called directly", async () => {
  const e = env();
  e.ctx.CCShare = { share: (c) => (e.shared.push(c), Promise.resolve()) };
  e.fire("click", e.button);
  await settle();
  assert.equal(e.scripts.length, 0);
  assert.deepEqual(e.shared, [e.card]);
});

test("share-loader.js names no network or storage-write API", () => {
  assert.ok(!/\bfetch\s*\(|XMLHttpRequest|sendBeacon|setItem|document\.cookie|indexedDB|style\s*=/.test(read("share-loader.js")));
});
