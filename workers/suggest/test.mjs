/* Unit tests for the suggest Worker — run: node --test test.mjs
 * Mocks env (R2 put + rate limiter); uses global Request/Response (Node 18+). */
import test from "node:test";
import assert from "node:assert/strict";
import worker from "./index.js";

function makeEnv(overrides = {}) {
  const puts = [];
  return {
    puts,
    CARIBBEAN_DATA: { put: async (key, value) => { puts.push({ key, value }); } },
    RATE_LIMITER: { limit: async () => ({ success: true }) },
    ...overrides,
  };
}

function post(body, headers = {}) {
  return new Request("https://caribbean.countdowns.co/api/suggest", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "1.2.3.4", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const VALID = {
  name: "Test Fest", website: "https://example.com", description: "A test festival.",
  startDate: "2026-08-01", endDate: "2026-08-02", city: "Le Moule",
  country: "Guadeloupe", timezone: "America/Guadeloupe", type: "music",
  details: ["zouk", "kompa"], image: "https://example.com/img.webp",
  tickets: [{ name: "Website", url: "https://example.com/tickets" }],
  eco: ["water", "reusable"], notes: "2nd edition",
  edition: "2", firstYear: "2025", attendance: "200_1000",
  organizer: "association", priceRange: "€25-60",
};

test("valid POST → 201, object stored under suggestions/, no PII", async () => {
  const env = makeEnv();
  const res = await worker.fetch(post(VALID), env);
  assert.equal(res.status, 201);
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(env.puts.length, 1);
  assert.match(env.puts[0].key, /^suggestions\/\d{4}-\d{2}-\d{2}-[0-9a-f-]{8}\.json$/);
  const stored = JSON.parse(env.puts[0].value);
  assert.ok(stored.receivedAt);
  assert.equal(stored.suggestion.name, "Test Fest");
  assert.ok(!env.puts[0].value.includes("1.2.3.4"));
});

test("CORS header restricted to site origin", async () => {
  const res = await worker.fetch(post(VALID), makeEnv());
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), "https://caribbean.countdowns.co");
});

test("OPTIONS preflight → 204", async () => {
  const req = new Request("https://caribbean.countdowns.co/api/suggest", { method: "OPTIONS" });
  const res = await worker.fetch(req, makeEnv());
  assert.equal(res.status, 204);
});

test("GET → 405", async () => {
  const req = new Request("https://caribbean.countdowns.co/api/suggest", { method: "GET" });
  const res = await worker.fetch(req, makeEnv());
  assert.equal(res.status, 405);
});

test("wrong Content-Type → 415", async () => {
  const res = await worker.fetch(post(VALID, { "Content-Type": "text/plain" }), makeEnv());
  assert.equal(res.status, 415);
});

test("oversized body → 413", async () => {
  const big = { ...VALID, description: "x".repeat(11 * 1024) };
  const res = await worker.fetch(post(big), makeEnv());
  assert.equal(res.status, 413);
});

test("rate limited → 429, nothing stored", async () => {
  const env = makeEnv({ RATE_LIMITER: { limit: async () => ({ success: false }) } });
  const res = await worker.fetch(post(VALID), env);
  assert.equal(res.status, 429);
  assert.equal(env.puts.length, 0);
});

test("invalid JSON → 400", async () => {
  const res = await worker.fetch(post("{nope"), makeEnv());
  assert.equal(res.status, 400);
});

test("missing required fields → 400 with field", async () => {
  for (const [omit, field] of [["name", "name"], ["startDate", "dates"], ["country", "country"], ["type", "type"]]) {
    const bad = { ...VALID }; delete bad[omit];
    const res = await worker.fetch(post(bad), makeEnv());
    assert.equal(res.status, 400, omit);
    assert.equal((await res.json()).field, field);
  }
});

test("bad date format → 400", async () => {
  const res = await worker.fetch(post({ ...VALID, startDate: "01/08/2026" }), makeEnv());
  assert.equal(res.status, 400);
});

test("former type values are rejected (they match no homepage filter)", async () => {
  for (const old of ["music festival", "sailing race"]) {
    const res = await worker.fetch(post({ ...VALID, type: old }), makeEnv());
    assert.equal(res.status, 400, old);
    assert.equal((await res.json()).field, "type");
  }
});

test("every current filter type is accepted", async () => {
  for (const t of ["music", "sport", "sailing", "art", "carnival", "culture", "food", "other"]) {
    const res = await worker.fetch(post({ ...VALID, type: t }), makeEnv());
    assert.equal(res.status, 201, t);
  }
});

test("unknown type → 400", async () => {
  const res = await worker.fetch(post({ ...VALID, type: "rave" }), makeEnv());
  assert.equal(res.status, 400);
});

test("non-http image URL → 400", async () => {
  const res = await worker.fetch(post({ ...VALID, image: "javascript:alert(1)" }), makeEnv());
  assert.equal(res.status, 400);
});

test("name over 120 chars → 400", async () => {
  const res = await worker.fetch(post({ ...VALID, name: "x".repeat(121) }), makeEnv());
  assert.equal(res.status, 400);
});

test("unknown eco id → 400", async () => {
  const res = await worker.fetch(post({ ...VALID, eco: ["greenwashing"] }), makeEnv());
  assert.equal(res.status, 400);
});

test("bad ticket shape → 400", async () => {
  const res = await worker.fetch(post({ ...VALID, tickets: ["not-an-object"] }), makeEnv());
  assert.equal(res.status, 400);
});

test("new optional fields stored when valid", async () => {
  const env = makeEnv();
  const res = await worker.fetch(post(VALID), env);
  assert.equal(res.status, 201);
  const stored = JSON.parse(env.puts[0].value);
  assert.equal(stored.suggestion.edition, "2");
  assert.equal(stored.suggestion.firstYear, "2025");
  assert.equal(stored.suggestion.attendance, "200_1000");
  assert.equal(stored.suggestion.organizer, "association");
  assert.equal(stored.suggestion.priceRange, "€25-60");
});

test("new optional fields blank by default", async () => {
  const bare = { ...VALID };
  delete bare.edition; delete bare.firstYear; delete bare.attendance;
  delete bare.organizer; delete bare.priceRange;
  const env = makeEnv();
  const res = await worker.fetch(post(bare), env);
  assert.equal(res.status, 201);
  const stored = JSON.parse(env.puts[0].value);
  assert.equal(stored.suggestion.edition, "");
  assert.equal(stored.suggestion.firstYear, "");
});

test("non-numeric edition → 400", async () => {
  const res = await worker.fetch(post({ ...VALID, edition: "two" }), makeEnv());
  assert.equal(res.status, 400);
  assert.equal((await res.json()).field, "edition");
});

test("bad firstYear format → 400", async () => {
  const res = await worker.fetch(post({ ...VALID, firstYear: "25" }), makeEnv());
  assert.equal(res.status, 400);
  assert.equal((await res.json()).field, "firstYear");
});

test("unknown attendance value → 400", async () => {
  const res = await worker.fetch(post({ ...VALID, attendance: "huge" }), makeEnv());
  assert.equal(res.status, 400);
  assert.equal((await res.json()).field, "attendance");
});

test("unknown organizer value → 400", async () => {
  const res = await worker.fetch(post({ ...VALID, organizer: "wizard" }), makeEnv());
  assert.equal(res.status, 400);
  assert.equal((await res.json()).field, "organizer");
});

test("priceRange over 60 chars → 400", async () => {
  const res = await worker.fetch(post({ ...VALID, priceRange: "x".repeat(61) }), makeEnv());
  assert.equal(res.status, 400);
  assert.equal((await res.json()).field, "priceRange");
});

test("unknown keys are dropped, never stored", async () => {
  const env = makeEnv();
  const res = await worker.fetch(post({ ...VALID, email: "leak@example.com", admin: true }), env);
  assert.equal(res.status, 201);
  assert.ok(!env.puts[0].value.includes("leak@example.com"));
  assert.ok(!("admin" in JSON.parse(env.puts[0].value).suggestion));
});

test("register links are stored separately from tickets", async () => {
  const env = makeEnv();
  const res = await worker.fetch(post({ ...VALID, register: [{ url: "https://example.com/signup", name: "ignored" }] }), env);
  assert.equal(res.status, 201);
  const s = JSON.parse(env.puts[0].value).suggestion;
  assert.deepEqual(s.register, [{ url: "https://example.com/signup" }]);
  assert.deepEqual(s.tickets, [{ name: "Website", url: "https://example.com/tickets" }]);
});

test("bad register shape, bad URL or more than 5 links → 400", async () => {
  for (const register of [["not-an-object"], [{ url: "javascript:alert(1)" }], Array.from({ length: 6 }, (_, i) => ({ url: `https://example.com/${i}` }))]) {
    const res = await worker.fetch(post({ ...VALID, register }), makeEnv());
    assert.equal(res.status, 400);
    assert.equal((await res.json()).field, "register");
  }
});

test("without the IP header the rate-limit key is per visitor, never a shared placeholder", async () => {
  const keys = [];
  const env = makeEnv({ RATE_LIMITER: { limit: async ({ key }) => { keys.push(key); return { success: true }; } } });
  const as = (ua, country) => {
    const r = new Request("https://caribbean.countdowns.co/api/suggest", {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": ua },
      body: JSON.stringify(VALID),
    });
    Object.defineProperty(r, "cf", { value: { asn: 3215, country } });
    return r;
  };
  await worker.fetch(as("Visitor-A", "FR"), env);
  await worker.fetch(as("Visitor-B", "MQ"), env);
  assert.equal(keys.length, 2);
  assert.notEqual(keys[0], keys[1]);
  assert.ok(keys.every((k) => /^[0-9a-f]{16}$/.test(k)));
});

/* ---- Sport and sailing fields (spec specs/2026-11-29-event-sport-sailing-fields-design.md) ---- */
const SPORT = { ...VALID, type: "sport", details: ["running"], distancesKm: [10, 21.1], elevationGainM: 450, difficulty: "hard", openToAmateurs: true };
const SAIL  = { ...VALID, type: "sailing", details: ["regatta"], boatClasses: ["catamaran", "multihull"], openToAmateurs: false };
async function submit(body) { const env = makeEnv(); const res = await worker.fetch(post(body), env); return { res, env, json: await res.json() }; }

test("sport fields are stored, with the right types", async () => {
  const { res, env } = await submit(SPORT);
  assert.equal(res.status, 201);
  const s = JSON.parse(env.puts[0].value).suggestion;
  assert.deepEqual(s.distancesKm, [10, 21.1]); assert.strictEqual(s.elevationGainM, 450); assert.equal(s.difficulty, "hard"); assert.strictEqual(s.openToAmateurs, true);
  assert.ok(!("boatClasses" in s));
});

test("sailing fields are stored", async () => {
  const { res, env } = await submit(SAIL);
  assert.equal(res.status, 201);
  const s = JSON.parse(env.puts[0].value).suggestion;
  assert.deepEqual(s.boatClasses, ["catamaran", "multihull"]); assert.strictEqual(s.openToAmateurs, false);
  assert.ok(!("distancesKm" in s) && !("difficulty" in s) && !("elevationGainM" in s));
});

test("an old payload without the new fields stores no new key", async () => {
  const { res, env } = await submit(VALID);
  assert.equal(res.status, 201);
  const s = JSON.parse(env.puts[0].value).suggestion;
  for (const k of ["distancesKm", "elevationGainM", "difficulty", "boatClasses", "openToAmateurs"]) assert.ok(!(k in s), k);
});

test("elevation sent as digits is stored as a number", async () => {
  const { res, env } = await submit({ ...SPORT, elevationGainM: "300" });
  assert.equal(res.status, 201); assert.strictEqual(JSON.parse(env.puts[0].value).suggestion.elevationGainM, 300);
});

test("D+ and D- per race are stored as lists in the order of the distances", async () => {
  const { res, env } = await submit({ ...SPORT, distancesKm: [6, 10, 21], elevationGainM: [130, "310", 920], elevationLossM: [130, 310, 920] });
  assert.equal(res.status, 201);
  const s = JSON.parse(env.puts[0].value).suggestion;
  assert.deepEqual(s.elevationGainM, [130, 310, 920]); assert.deepEqual(s.elevationLossM, [130, 310, 920]);
});

test("a single D- number is accepted and an empty D- list is ignored", async () => {
  const a = await submit({ ...SPORT, elevationLossM: 400 });
  assert.equal(a.res.status, 201); assert.strictEqual(JSON.parse(a.env.puts[0].value).suggestion.elevationLossM, 400);
  const b = await submit({ ...SPORT, elevationLossM: [] });
  assert.equal(b.res.status, 201); assert.ok(!("elevationLossM" in JSON.parse(b.env.puts[0].value).suggestion));
});

test("empty values of the new fields are ignored (blank form inputs)", async () => {
  const { res, env } = await submit({ ...SPORT, distancesKm: [], elevationGainM: "", difficulty: "", boatClasses: [], openToAmateurs: null });
  assert.equal(res.status, 201);
  const s = JSON.parse(env.puts[0].value).suggestion;
  for (const k of ["distancesKm", "elevationGainM", "difficulty", "boatClasses", "openToAmateurs"]) assert.ok(!(k in s), k);
});

for (const [name, body, field] of [
  ["distances on a concert", { ...VALID, distancesKm: [5] }, "distancesKm"],
  ["elevation on a regatta", { ...SAIL, elevationGainM: 100 }, "elevationGainM"],
  ["difficulty on a regatta", { ...SAIL, difficulty: "easy" }, "difficulty"],
  ["boat classes on a running event", { ...SPORT, boatClasses: ["dinghy"] }, "boatClasses"],
  ["amateur flag on a concert", { ...VALID, openToAmateurs: true }, "openToAmateurs"],
  ["more than five distances", { ...SPORT, distancesKm: [1, 2, 3, 4, 5, 6] }, "distancesKm"],
  ["duplicate distances", { ...SPORT, distancesKm: [10, 10] }, "distancesKm"],
  ["zero distance", { ...SPORT, distancesKm: [0] }, "distancesKm"],
  ["distance above 1000 km", { ...SPORT, distancesKm: [1001] }, "distancesKm"],
  ["distance as text", { ...SPORT, distancesKm: ["10"] }, "distancesKm"],
  ["distance with four decimals", { ...SPORT, distancesKm: [10.1234] }, "distancesKm"],
  ["fractional elevation", { ...SPORT, elevationGainM: 12.5 }, "elevationGainM"],
  ["zero elevation", { ...SPORT, elevationGainM: 0 }, "elevationGainM"],
  ["elevation above 9000", { ...SPORT, elevationGainM: 9001 }, "elevationGainM"],
  ["elevation as free text", { ...SPORT, elevationGainM: "high" }, "elevationGainM"],
  ["D+ list shorter than the distances", { ...SPORT, distancesKm: [6, 10, 21], elevationGainM: [130, 310] }, "elevationGainM"],
  ["D- list without distances", { ...SPORT, distancesKm: [], elevationLossM: [100] }, "elevationLossM"],
  ["D- of zero in a list", { ...SPORT, distancesKm: [6], elevationLossM: [0] }, "elevationLossM"],
  ["fractional D-", { ...SPORT, elevationLossM: 12.5 }, "elevationLossM"],
  ["D- on a regatta", { ...SAIL, elevationLossM: 100 }, "elevationLossM"],
  ["unknown difficulty", { ...SPORT, difficulty: "extreme" }, "difficulty"],
  ["unknown boat class", { ...SAIL, boatClasses: ["jetski"] }, "boatClasses"],
  ["duplicate boat classes", { ...SAIL, boatClasses: ["ilca", "ilca"] }, "boatClasses"],
  ["amateur flag as text", { ...SPORT, openToAmateurs: "yes" }, "openToAmateurs"],
]) {
  test("refused: " + name, async () => {
    const { res, json, env } = await submit(body);
    assert.equal(res.status, 400); assert.equal(json.field, field); assert.equal(env.puts.length, 0);
  });
}

/* ---- channel: how the visitor entered the suggestion (the guided assistant or, later, the voice step) ---- */
test("channel assistant is stored", async () => {
  const { res, env } = await submit({ ...VALID, channel: "assistant" });
  assert.equal(res.status, 201);
  assert.equal(JSON.parse(env.puts[0].value).suggestion.channel, "assistant");
});

test("channel voice is stored", async () => {
  const { res, env } = await submit({ ...VALID, channel: "voice" });
  assert.equal(res.status, 201);
  assert.equal(JSON.parse(env.puts[0].value).suggestion.channel, "voice");
});

test("an unknown channel is ignored, not refused", async () => {
  const { res, env } = await submit({ ...VALID, channel: "bot" });
  assert.equal(res.status, 201);
  assert.ok(!("channel" in JSON.parse(env.puts[0].value).suggestion));
});

test("no channel stays absent (the classic form sends none)", async () => {
  const { res, env } = await submit(VALID);
  assert.equal(res.status, 201);
  assert.ok(!("channel" in JSON.parse(env.puts[0].value).suggestion));
});
