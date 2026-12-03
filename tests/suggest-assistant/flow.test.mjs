// Tests of the guided assistant for "Suggest an event": the generated copy of the form data, then the flow logic.
//   node --test tests/suggest-assistant/
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import os from "node:os";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");

// Loads the given public scripts, in order, into one browser-like context and returns it.
export function load(files) {
  const ctx = vm.createContext({ localStorage: { getItem: () => null }, window: {}, document: { addEventListener() {} } });
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  return ctx;
}
const run = (ctx, code) => vm.runInContext(code, ctx);

test("the generated file is in sync with suggest-event.js", () => {
  const out = execFileSync("node", ["scripts/sync-assistant-data.mjs", "--check"], { cwd: ROOT, encoding: "utf8" });
  assert.match(out, /in sync/);
});

test("generated globals exist and buildPayload works on an empty state", () => {
  const ctx = load(["public/scripts/suggest-shared.generated.js"]);
  assert.ok(run(ctx, "STEPS.length") > 15);
  assert.ok(run(ctx, 'COUNTRIES.includes("Martinique")'));
  assert.equal(run(ctx, "typeof buildPayload"), "function");
  assert.equal(run(ctx, "buildPayload().name"), "");
});

// ---- flow logic (public/scripts/suggest-assistant-flow.js) ----
const FLOW = ["public/scripts/suggest-shared.generated.js", "public/scripts/suggest-assistant-flow.js"];
const flowCtx = () => load(FLOW);

test("essentialQueue ids are name, dates, country, city, type, website in that order", () => {
  const ctx = flowCtx();
  assert.deepEqual(JSON.parse(run(ctx, "JSON.stringify(AssistantFlow.essentialQueue().map(function(s) { return s.id; }))")), ["name", "dates", "country", "city", "type", "website"]);
});

test("canSkip is false for name, dates, country, type and true for city and website", () => {
  const ctx = flowCtx();
  const can = (id) => run(ctx, `AssistantFlow.canSkip(STEPS.filter(function(s) { return s.id === "${id}"; })[0])`);
  for (const id of ["name", "dates", "country", "type"]) assert.equal(can(id), false, id);
  for (const id of ["city", "website"]) assert.equal(can(id), true, id);
});

test("detailQueue has no essential id, no sport step for music, and sportSpecs for sport", () => {
  const ctx = flowCtx();
  run(ctx, 'state.type = "music"');
  const music = run(ctx, "AssistantFlow.detailQueue().map(function(s) { return s.id; })");
  assert.ok(!music.some((id) => ["name", "dates", "country", "city", "type", "website"].includes(id)));
  assert.ok(!music.includes("sportSpecs"));
  run(ctx, 'state.type = "sport"');
  assert.ok(run(ctx, "AssistantFlow.detailQueue().map(function(s) { return s.id; })").includes("sportSpecs"));
});

test("onTypeChange drops the sport fields when the type becomes music", () => {
  const ctx = flowCtx();
  run(ctx, 'state.type = "sport"; state.distancesRaw = ["10"]; state.gainRaw = ["300"]; state.type = "music"; onTypeChange();');
  assert.equal(run(ctx, "state.distancesRaw.length"), 0);
  assert.equal(run(ctx, "state.gainRaw.length"), 0);
});

test("isAnswered is true for a date range with both dates and false for an empty city", () => {
  const ctx = flowCtx();
  const step = (id) => `STEPS.filter(function(s) { return s.id === "${id}"; })[0]`;
  assert.equal(run(ctx, `AssistantFlow.isAnswered(${step("dates")})`), false);
  run(ctx, 'state.startDate = "2027-03-12"; state.endDate = "2027-03-12";');
  assert.equal(run(ctx, `AssistantFlow.isAnswered(${step("dates")})`), true);
  assert.equal(run(ctx, `AssistantFlow.isAnswered(${step("city")})`), false);
});

test("summary lists the essential steps first, then the active detail steps, with their answered flag", () => {
  const ctx = flowCtx();
  run(ctx, 'state.type = "music"; state.name = "Marin Jazz Night";');
  const rows = run(ctx, "AssistantFlow.summary().map(function(r) { return r.id + ':' + r.answered; })");
  assert.equal(rows[0], "name:true");
  assert.equal(rows[1], "dates:false");
  assert.ok(rows.findIndex((r) => r.startsWith("type:")) < rows.findIndex((r) => r.startsWith("description")));
});

test("the sync script fails fast, instead of hanging, when a function in suggest-event.js has no closing brace", () => {
  const src = read("public/scripts/suggest-event.js").replace(/\nfunction buildPayload\(\) \{[\s\S]*?\n\}\n/, "\nfunction buildPayload() {\n  return {};\n");
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "cc-sync-")), "suggest-event.js");
  fs.writeFileSync(tmp, src);
  assert.throws(
    () => execFileSync("node", ["scripts/sync-assistant-data.mjs", "--check"], { cwd: ROOT, encoding: "utf8", timeout: 5000, stdio: "pipe", env: { ...process.env, SUGGEST_SYNC_SOURCE: tmp } }),
    (e) => e.status === 1 && /closing brace/.test(String(e.stderr)),
  );
});
