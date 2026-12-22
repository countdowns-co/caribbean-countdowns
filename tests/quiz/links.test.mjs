import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

test('no source file or sitemap contains "/ngo-quiz" (the script file name is allowed)', () => {
  const hits = [];
  for (const root of ["src", "public"]) {
    for (const f of walk(root)) {
      if (!/\.(astro|ts|js|mjs|css|html|xml|txt|md|json)$/.test(f)) continue;
      if (f.startsWith("src/data/")) continue;
      const text = readFileSync(f, "utf8");
      if (/\/ngo-quiz(?!\.js)/.test(text)) hits.push(f);
    }
  }
  assert.deepEqual(hits, []);
});

test("sitemap lists /quiz/, /quiz/ngo/ and /quiz/events/ once each", () => {
  const xml = readFileSync("public/sitemap.xml", "utf8");
  for (const p of ["/quiz/", "/quiz/ngo/", "/quiz/events/"]) {
    const loc = `<loc>https://caribbean.countdowns.co${p}</loc>`;
    assert.equal(xml.split(loc).length - 1, 1, p);
  }
});

test("quiz pages exist (events page arrives in a later task)", () => {
  statSync("src/pages/quiz.astro");
  statSync("src/pages/quiz/ngo.astro");
});
