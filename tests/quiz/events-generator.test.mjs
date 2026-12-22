import { test } from "node:test";
import assert from "node:assert/strict";
import { buildEventQuestions, MONTHS, TYPE_LABELS } from "../../src/lib/events-quiz.mjs";

const TODAY = "2026-12-22";
const LANGS = ["en", "fr", "kr", "es"];
const COUNTRIES = ["Martinique", "Guadeloupe", "Jamaica", "Barbados", "Trinidad", "Haiti"];
const TYPES = ["music", "sport", "sailing", "art", "carnival", "food"];

let n = 0;
function ev(over = {}) {
  n += 1;
  return {
    id: `evt_${String(n).padStart(6, "0")}`,
    name: `Fest ${n}`,
    startDate: "2026-03-12",
    endDate: "2026-03-14",
    city: `City${n}`,
    country: COUNTRIES[n % COUNTRIES.length],
    type: TYPES[n % TYPES.length],
    ...over,
  };
}

/** Background events so that distractors always exist. */
function filler() {
  return COUNTRIES.map((country, i) =>
    ev({ name: `Filler ${i}`, country, type: TYPES[i], startDate: `2025-0${i + 1}-05`, endDate: `2025-0${i + 1}-06` }),
  );
}

function forEvent(events, name) {
  return buildEventQuestions(events, TODAY, 1).filter((q) => q.en.q.includes(name));
}

test("skips an event ending today", () => {
  const e = ev({ name: "EndsToday", startDate: "2026-12-20", endDate: "2026-12-22" });
  assert.equal(forEvent([e, ...filler()], "EndsToday").length, 0);
});

test("keeps an event that ended yesterday", () => {
  const e = ev({ name: "EndedYest", startDate: "2026-12-20", endDate: "2026-12-21" });
  assert.ok(forEvent([e, ...filler()], "EndedYest").length > 0);
});

test("skips live and upcoming events", () => {
  const live = ev({ name: "LiveOne", startDate: "2026-12-20", endDate: "2026-12-25" });
  const next = ev({ name: "NextOne", startDate: "2027-01-10", endDate: "2027-01-12" });
  const out = buildEventQuestions([live, next, ...filler()], TODAY, 1);
  assert.equal(out.filter((q) => /LiveOne|NextOne/.test(q.en.q)).length, 0);
});

test("skips any event with a non-empty status field", () => {
  const a = ev({ name: "Cancelled1", status: "cancelled" });
  const b = ev({ name: "Postponed1", status: "postponed" });
  const out = buildEventQuestions([a, b, ...filler()], TODAY, 1);
  assert.equal(out.filter((q) => /Cancelled1|Postponed1/.test(q.en.q)).length, 0);
});

test("skips a rescheduled event", () => {
  const a = ev({ name: "Resched1", status: "rescheduled" });
  assert.equal(forEvent([a, ...filler()], "Resched1").length, 0);
});

test("an empty status string does not exclude the event", () => {
  const a = ev({ name: "EmptyStatus", status: "" });
  assert.ok(forEvent([a, ...filler()], "EmptyStatus").length > 0);
});

test("skips events missing a required field", () => {
  for (const f of ["name", "city", "country", "type", "startDate", "endDate"]) {
    const e = ev({ name: "MissingF", [f]: "" });
    const out = buildEventQuestions([e, ...filler()], TODAY, 1);
    assert.equal(out.filter((q) => q.en.q.includes("MissingF")).length, 0, f);
  }
});

test("every question has 4 distinct options and an answer index in range", () => {
  const events = [...filler(), ev({ edition: 3, firstYear: 2024, startDate: "2026-05-01", endDate: "2026-05-02" })];
  const out = buildEventQuestions(events, TODAY, 7);
  assert.ok(out.length > 0);
  for (const q of out) {
    assert.ok(["month", "country", "type", "edition"].includes(q.type));
    assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3);
    for (const l of LANGS) {
      assert.equal(q[l].opts.length, 4);
      assert.equal(new Set(q[l].opts).size, 4, `${q.type} ${l}`);
      assert.ok(q[l].q && q[l].explain);
    }
  }
});

test("answerText equals the English option at answer", () => {
  const out = buildEventQuestions([...filler(), ev({ edition: 2, firstYear: 2025 })], TODAY, 3);
  for (const q of out) assert.equal(q.answerText, q.en.opts[q.answer]);
});

test("month question is skipped for an event spanning two months", () => {
  const e = ev({ name: "TwoMonths", startDate: "2026-03-30", endDate: "2026-04-02" });
  const types = forEvent([e, ...filler()], "TwoMonths").map((q) => q.type);
  assert.ok(!types.includes("month"));
  assert.ok(types.includes("country"));
});

test("month question has the right month in all languages", () => {
  const e = ev({ name: "MonthOne", startDate: "2026-03-12", endDate: "2026-03-14" });
  const q = forEvent([e, ...filler()], "MonthOne").find((x) => x.type === "month");
  assert.ok(q);
  assert.equal(q.answerText, "March");
  for (const l of LANGS) assert.equal(q[l].opts[q.answer], MONTHS[l][2]);
  assert.ok(q.en.q.includes("2026"));
});

test("edition question needs a positive integer edition", () => {
  for (const edition of [0, -1, 2.5, "3", undefined, null]) {
    const e = ev({ name: "EdBad", edition });
    const types = forEvent([e, ...filler()], "EdBad").map((q) => q.type);
    assert.ok(!types.includes("edition"), String(edition));
  }
  const ok = ev({ name: "EdOk", edition: 4 });
  assert.ok(forEvent([ok, ...filler()], "EdOk").some((q) => q.type === "edition"));
});

test("edition question is skipped when edition != year - firstYear + 1", () => {
  const bad = ev({ name: "EdMismatch", edition: 5, firstYear: 2024 });
  assert.ok(!forEvent([bad, ...filler()], "EdMismatch").some((q) => q.type === "edition"));
  const good = ev({ name: "EdMatch", edition: 3, firstYear: 2024 });
  const q = forEvent([good, ...filler()], "EdMatch").find((x) => x.type === "edition");
  assert.ok(q);
  assert.equal(q.answerText, "3");
});

test("edition options never go below 1", () => {
  const e = ev({ name: "EdTwo", edition: 2, firstYear: 2025 });
  for (let seed = 0; seed < 30; seed++) {
    const q = buildEventQuestions([e, ...filler()], TODAY, seed).find((x) => x.type === "edition");
    assert.ok(q);
    for (const o of q.en.opts) assert.ok(Number(o) >= 1);
    assert.equal(q.answerText, "2");
  }
});

test("edition 1 now yields 4 distinct options, all >= 1, including the answer", () => {
  const e = ev({ name: "EdFirst", edition: 1, firstYear: 2026 });
  for (let seed = 0; seed < 30; seed++) {
    const q = buildEventQuestions([e, ...filler()], TODAY, seed).find((x) => x.type === "edition" && x.en.q.includes("EdFirst"));
    assert.ok(q);
    assert.equal(new Set(q.en.opts).size, 4);
    assert.ok(q.en.opts.includes("1"));
    for (const o of q.en.opts) assert.ok(Number(o) >= 1);
  }
});

test("edition options are never below 1 for editions 1 to 5", () => {
  for (let edition = 1; edition <= 5; edition++) {
    const e = ev({ name: `EdRange${"abcde"[edition - 1]}x`, edition });
    for (let seed = 0; seed < 20; seed++) {
      const q = buildEventQuestions([e, ...filler()], TODAY, seed).find((x) => x.type === "edition" && x.en.q.includes(`EdRange${"abcde"[edition - 1]}x`));
      assert.ok(q);
      assert.equal(new Set(q.en.opts).size, 4);
      assert.equal(q.answerText, String(edition));
      for (const o of q.en.opts) assert.ok(Number(o) >= 1);
    }
  }
});

test("edition options are numbers written the same in all languages", () => {
  const e = ev({ name: "EdSame", edition: 6 });
  const q = forEvent([e, ...filler()], "EdSame").find((x) => x.type === "edition");
  for (const l of LANGS) assert.deepEqual(q[l].opts, q.en.opts);
});

test("a name that appears twice in the same year yields no question", () => {
  const a = ev({ name: "Twin", startDate: "2026-02-01", endDate: "2026-02-02" });
  const b = ev({ name: "Twin", startDate: "2026-08-01", endDate: "2026-08-02" });
  assert.equal(forEvent([a, b, ...filler()], "Twin").length, 0);
});

test("the same name in two different years is allowed and carries the year", () => {
  const a = ev({ name: "Annual", startDate: "2025-02-01", endDate: "2025-02-02" });
  const b = ev({ name: "Annual", startDate: "2026-08-01", endDate: "2026-08-02" });
  const months = forEvent([a, b, ...filler()], "Annual").filter((q) => q.type === "month");
  assert.equal(months.length, 2);
  assert.ok(months.some((q) => q.en.q.includes("2025") && q.answerText === "February"));
  assert.ok(months.some((q) => q.en.q.includes("2026") && q.answerText === "August"));
});

test("country question is skipped when fewer than 4 countries exist", () => {
  const events = ["A", "B", "C"].map((c, i) =>
    ev({ name: `Few${i}`, country: `Land${c}`, type: TYPES[i] }),
  );
  assert.equal(buildEventQuestions(events, TODAY, 1).filter((q) => q.type === "country").length, 0);
  const four = [...events, ev({ name: "Few3", country: "LandD", type: "art" })];
  assert.ok(buildEventQuestions(four, TODAY, 1).some((q) => q.type === "country"));
});

test("type question is skipped when fewer than 4 types exist", () => {
  const events = [0, 1, 2].map((i) => ev({ name: `T${i}`, type: TYPES[i], country: COUNTRIES[i] }));
  assert.equal(buildEventQuestions(events, TODAY, 1).filter((q) => q.type === "type").length, 0);
});

test("type options use the labels in each language", () => {
  const e = ev({ name: "TypeOne", type: "music" });
  const q = forEvent([e, ...filler()], "TypeOne").find((x) => x.type === "type");
  assert.ok(q);
  for (const l of LANGS) assert.equal(q[l].opts[q.answer], TYPE_LABELS.music[l]);
  assert.equal(q.answerText, "Music");
});

test("country answer is the event's country, distractors are other real countries", () => {
  const e = ev({ name: "CountryOne", country: "Jamaica" });
  const events = [e, ...filler()];
  const q = forEvent(events, "CountryOne").find((x) => x.type === "country");
  assert.equal(q.answerText, "Jamaica");
  for (const o of q.en.opts) assert.ok(COUNTRIES.includes(o));
  for (const l of LANGS) assert.deepEqual(q[l].opts, q.en.opts);
});

test("explain contains dates and city, in each language", () => {
  const e = ev({ name: "Explain1", city: "Fort-de-France", startDate: "2026-03-12", endDate: "2026-03-14", edition: 2, firstYear: 2025 });
  const out = forEvent([e, ...filler()], "Explain1");
  assert.ok(out.length >= 3);
  for (const q of out) {
    for (const l of LANGS) {
      assert.ok(q[l].explain.includes("Fort-de-France"), l);
      assert.ok(q[l].explain.includes("12–14"), l);
      assert.ok(q[l].explain.includes("2026"), l);
      assert.ok(q[l].explain.includes(e.country), l);
    }
    assert.ok(q.en.explain.includes("12–14 March 2026"));
    assert.ok(q.fr.explain.includes("12–14 mars 2026"));
  }
});

test("a single-day event is written with one day", () => {
  const e = ev({ name: "OneDay", startDate: "2026-03-12", endDate: "2026-03-12" });
  const q = forEvent([e, ...filler()], "OneDay")[0];
  assert.ok(q.en.explain.includes("12 March 2026"));
  assert.ok(!q.en.explain.includes("–"));
});

test("no question text or data contains evt_", () => {
  const events = [...filler(), ev({ edition: 2, firstYear: 2025 })];
  assert.ok(!JSON.stringify(buildEventQuestions(events, TODAY, 5)).includes("evt_"));
});

test("same seed gives identical output, different seed differs", () => {
  const events = [...filler(), ev({ name: "Seeded", edition: 5 }), ev({ name: "Seeded2" })];
  const a = buildEventQuestions(events, TODAY, 42);
  const b = buildEventQuestions(events, TODAY, 42);
  const c = buildEventQuestions(events, TODAY, 43);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
});

test("does not mutate its input", () => {
  const events = [...filler(), ev()];
  const copy = JSON.parse(JSON.stringify(events));
  buildEventQuestions(events, TODAY, 1);
  assert.deepEqual(events, copy);
});

test("MONTHS and TYPE_LABELS cover every language", () => {
  for (const l of LANGS) assert.equal(MONTHS[l].length, 12);
  assert.deepEqual(MONTHS.kr, ["Janvye", "Fevriye", "Mas", "Avril", "Me", "Jen", "Jiyè", "Out", "Sèptanm", "Oktòb", "Novanm", "Desanm"]);
  for (const t of ["music", "sport", "sailing", "art", "carnival", "food", "culture", "other"]) {
    for (const l of LANGS) assert.ok(TYPE_LABELS[t][l]);
  }
  assert.equal(TYPE_LABELS.music.kr, "Mizik");
});

function countryOptionSets(events, name) {
  const sets = [];
  for (let seed = 0; seed <= 50; seed++) {
    const q = buildEventQuestions(events, TODAY, seed).find((x) => x.type === "country" && x.en.q.includes(name));
    if (q) sets.push(q.en.opts);
  }
  return sets;
}

test("country options never hold two names for the same place", () => {
  const pairs = [["Tobago", "Trinidad and Tobago"], ["Saint-Martin", "Sint-Maarten"]];
  for (const [a, b] of pairs) {
    for (const [mine, twin] of [[a, b], [b, a]]) {
      const events = [
        ev({ name: "Twinned", country: mine, type: "music" }),
        ev({ name: "TwinOther", country: twin, type: "sport" }),
        ev({ name: "O1", country: "Jamaica", type: "art" }),
        ev({ name: "O2", country: "Barbados", type: "food" }),
        ev({ name: "O3", country: "Haiti", type: "carnival" }),
      ];
      const sets = countryOptionSets(events, "Twinned");
      assert.ok(sets.length > 0);
      for (const o of sets) assert.ok(!(o.includes(a) && o.includes(b)), o.join());
    }
  }
});

test("country question is skipped when removing twins leaves fewer than 3 distractors", () => {
  const events = [
    ev({ name: "Twinned", country: "Tobago", type: "music" }),
    ev({ name: "TwinOther", country: "Trinidad and Tobago", type: "sport" }),
    ev({ name: "O1", country: "Jamaica", type: "art" }),
    ev({ name: "O2", country: "Barbados", type: "food" }),
  ];
  assert.equal(countryOptionSets(events, "Twinned").length, 0);
});

test("country question is skipped when the name contains the country", () => {
  const e = ev({ name: "Jamaica Carnival Days", country: "Jamaica" });
  const t = forEvent([e, ...filler()], "Jamaica Carnival Days").map((q) => q.type);
  assert.ok(!t.includes("country"));
  assert.ok(t.includes("month"));
});

test("type question is skipped when the name contains the type label or raw value", () => {
  const a = ev({ name: "Island Music Weekend", type: "music" });
  const b = ev({ name: "Big sailing cup", type: "sailing" });
  const c = ev({ name: "Musicality Gala", type: "music" });
  assert.ok(!forEvent([a, ...filler()], "Island Music Weekend").some((q) => q.type === "type"));
  assert.ok(!forEvent([b, ...filler()], "Big sailing cup").some((q) => q.type === "type"));
  assert.ok(forEvent([c, ...filler()], "Musicality Gala").some((q) => q.type === "type"));
});

test("month question is skipped when the name contains the month in any language", () => {
  const cases = [["Festival de Mars", "2026-03-12", "2026-03-14"], ["Julio Fest", "2026-07-01", "2026-07-02"], ["Jiyè Mizik", "2026-07-01", "2026-07-02"], ["August Nights", "2026-08-01", "2026-08-02"]];
  for (const [name, s, e2] of cases) {
    const e = ev({ name, startDate: s, endDate: e2 });
    assert.ok(!forEvent([e, ...filler()], name).some((q) => q.type === "month"), name);
  }
  const ok = ev({ name: "Marsh Run", startDate: "2026-03-12", endDate: "2026-03-14" });
  assert.ok(forEvent([ok, ...filler()], "Marsh Run").some((q) => q.type === "month"));
});

test("edition question is skipped when the name contains the number as a standalone number", () => {
  const a = ev({ name: "Festival 3", edition: 3 });
  const b = ev({ name: "Top 30 Fest", edition: 3 });
  assert.ok(!forEvent([a, ...filler()], "Festival 3").some((q) => q.type === "edition"));
  assert.ok(forEvent([b, ...filler()], "Top 30 Fest").some((q) => q.type === "edition"));
});

// ─── Final-review fixes ─────────────────────────────────────────────────────

const ALL_TYPES = ["music", "sport", "sailing", "art", "carnival", "food", "culture", "other"];
function wideFiller() {
  return ALL_TYPES.map((type, i) =>
    ev({ name: `Wide ${i}`, type, country: COUNTRIES[i % COUNTRIES.length], startDate: `2025-0${(i % 8) + 1}-05`, endDate: `2025-0${(i % 8) + 1}-06` }),
  );
}
function typeQs(events, name, seeds = 51) {
  const res = [];
  for (let s = 0; s < seeds; s++) {
    const q = buildEventQuestions(events, TODAY, s).find((x) => x.type === "type" && x.en.q.includes(name));
    if (q) res.push(q);
  }
  return res;
}
const labelToType = (label) => Object.keys(TYPE_LABELS).find((t) => TYPE_LABELS[t].en === label);

test("type questions never use or offer 'other'", () => {
  const events = [...wideFiller(), ev({ name: "OtherEv", type: "other" }), ev({ name: "MusicEv", type: "music" })];
  assert.equal(typeQs(events, "OtherEv").length, 0);
  const qs = typeQs(events, "MusicEv");
  assert.ok(qs.length > 0);
  for (const q of qs) assert.ok(!q.en.opts.includes("Other"));
});

test("type questions never offer two overlapping types", () => {
  const bad = [["culture", "music"], ["culture", "art"], ["culture", "carnival"], ["culture", "food"], ["art", "carnival"]];
  for (const answer of ["music", "art", "carnival", "food", "culture", "sport", "sailing"]) {
    const events = [...wideFiller(), ev({ name: `Ans${answer}`, type: answer })];
    const qs = typeQs(events, `Ans${answer}`);
    // culture can only pair with sport and sailing: fewer than 3 valid distractors, so it is skipped
    assert.equal(qs.length > 0, answer !== "culture", answer);
    for (const q of qs) {
      const set = new Set(q.en.opts.map(labelToType));
      for (const [a, b] of bad) assert.ok(!(set.has(a) && set.has(b)), `${answer}: ${[...set]}`);
    }
  }
});

test("a type question is skipped when fewer than 3 valid distractors remain", () => {
  const few = ["music", "culture", "art"].map((type, i) => ev({ name: `Few ${i}`, type }));
  assert.equal(typeQs(few, "Few 0").length, 0);
});

test("Marie-Galante and Guadeloupe are never offered together", () => {
  const mk = (name, country) => ev({ name, country, startDate: "2025-03-01", endDate: "2025-03-02" });
  const base = ["Jamaica", "Barbados", "Haiti", "Aruba"].map((c, i) => mk(`Base ${i}`, c));
  for (const [ans, other] of [["Marie-Galante", "Guadeloupe"], ["Guadeloupe", "Marie-Galante"]]) {
    const events = [...base, mk("Subject", ans), mk("Twin", other)];
    for (let s = 0; s < 51; s++) {
      const q = buildEventQuestions(events, TODAY, s).find((x) => x.type === "country" && x.en.q.includes("Subject"));
      assert.ok(q, `seed ${s}`);
      assert.ok(!q.en.opts.includes(other), `${ans} vs ${other} seed ${s}`);
    }
  }
});

test("country and type questions are built once per event name, from the latest year", () => {
  const mk = (year, country) => ev({ name: "Repeat Fest", country, startDate: `${year}-03-01`, endDate: `${year}-03-02` });
  const events = [mk(2024, "Haiti"), mk(2025, "Jamaica"), mk(2026, "Barbados"), ...wideFiller()];
  const out = buildEventQuestions(events, TODAY, 4).filter((q) => q.en.q.includes("Repeat Fest"));
  assert.equal(out.filter((q) => q.type === "country").length, 1);
  assert.equal(out.filter((q) => q.type === "type").length, 1);
  assert.equal(out.filter((q) => q.type === "month").length, 3);
  assert.equal(out.find((q) => q.type === "country").answerText, "Barbados");
  const texts = out.map((q) => q.en.q);
  assert.equal(new Set(texts).size, texts.length);
});

test("country question is skipped when the name holds an alias of the country", () => {
  const pairs = [
    ["St. Maarten Heineken Regatta", "Sint-Maarten"],
    ["St Maarten Carnival", "Sint-Maarten"],
    ["Antigua Carnival", "Antigua and Barbuda"],
    ["St. Kitts Music Festival", "Saint Kitts and Nevis"],
    ["Cayman Carnival: One Carnival", "Cayman Islands"],
    ["BVI Restaurant Week", "British Virgin Islands"],
    ["Guyane CUP", "French Guiana"],
    ["Lucian Carnival", "Saint Lucia"],
    ["Transkarukera", "Guadeloupe"],
    ["Madinina Long Fest", "Martinique"],
    ["Saint-Barth Gourmet Festival", "St. Barth"],
    ["Trinidad+Tobago Film Festival", "Trinidad and Tobago"],
    ["Guyané Cup", "French Guiana"],
  ];
  const fill = ["Jamaica", "Barbados", "Haiti", "Aruba", "Bahamas"].map((c, i) =>
    ev({ name: `Pad ${i}`, country: c, startDate: "2025-03-01", endDate: "2025-03-02" }),
  );
  for (const [name, country] of pairs) {
    const e = ev({ name, country, startDate: "2025-03-01", endDate: "2025-03-02" });
    const hit = buildEventQuestions([e, ...fill], TODAY, 1).some((q) => q.type === "country" && q.en.q.includes(name));
    assert.equal(hit, false, name);
  }
  // control: an unrelated name still gets a country question
  const ok = ev({ name: "Plain Fest", country: "Sint-Maarten", startDate: "2025-03-01", endDate: "2025-03-02" });
  assert.ok(buildEventQuestions([ok, ...fill], TODAY, 1).some((q) => q.type === "country" && q.en.q.includes("Plain Fest")));
});

test("French month question uses the neutral word order", () => {
  const out = buildEventQuestions([ev({ name: "Les Fêtes", startDate: "2025-03-01", endDate: "2025-03-02" }), ...filler()], TODAY, 1);
  const q = out.find((x) => x.type === "month" && x.en.q.includes("Les Fêtes"));
  assert.equal(q.fr.q, "En quel mois a eu lieu Les Fêtes en 2025 ?");
});

test("sailing-answer questions never offer sport and vice versa, and are still produced", () => {
  for (const [answer, banned] of [["sailing", "Sport"], ["sport", "Sailing"]]) {
    const events = [...wideFiller(), ev({ name: `Pair${answer}`, type: answer })];
    const qs = typeQs(events, `Pair${answer}`);
    assert.equal(qs.length, 51, answer);
    for (const q of qs) assert.ok(!q.en.opts.includes(banned), `${answer} offers ${banned}`);
  }
});
