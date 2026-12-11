import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const JO = createRequire(import.meta.url)("../jospar/core.js");

// 2026-12-11 — жұма
const T = "2026-12-11";
const hab = (id, o = {}) => ({ id, name: id, kind: "good", steps: [], time: "", dur: 0, w: 1, created: "2026-12-01", ...o });
const log = (habit, date, o = {}) => ({ id: habit + date, habit, date, done: [0], slip: false, resist: 0, count: 0, ...o });
const book = hab("book"), squat = hab("squat"), push = hab("push"), tv = hab("tv", { kind: "neutral" });
const morning = { id: "m", name: "Таңғы челлендж", habits: ["book", "squat"], created: "2026-12-08", time: "" };
const sport = { id: "s", name: "Жаттығу", habits: ["squat", "push", "book", "tv"], created: "2026-12-08", time: "" };
const state = (logs = []) => ({ habits: [book, squat, push, tv], logs, tasks: [], goals: [], challenges: [morning, sport] });

test("бір әдет екі челленджде: бір рет орындағаны екеуінде де есептеледі", () => {
  const S = state([log("book", T)]);
  assert.deepEqual([JO.challengeDay(S, morning, T).done, JO.challengeDay(S, morning, T).total], [1, 2]);
  assert.deepEqual([JO.challengeDay(S, sport, T).done, JO.challengeDay(S, sport, T).total], [1, 3]); // бейтарап санға кірмейді
  assert.deepEqual(JO.habitChallenges(S, "book").map((c) => c.id), ["m", "s"]);
  S.logs.push(log("squat", T));
  assert.equal(JO.challengeDay(S, morning, T).complete, true);
  assert.equal(JO.challengeDay(S, sport, T).complete, false);
});

test("челлендж қатары: толық күндер, бүгін бітпесе үзілмейді, өткізілген күн үзеді", () => {
  const days = ["2026-12-08", "2026-12-09", "2026-12-10"], S = state(days.flatMap((d) => [log("book", d), log("squat", d)]));
  assert.deepEqual(JO.challengeRuns(S, morning, T), { cur: 3, best: 3 });
  S.logs.push(log("book", T), log("squat", T));
  assert.deepEqual(JO.challengeRuns(S, morning, T), { cur: 4, best: 4 });
  S.logs = S.logs.filter((l) => !(l.habit === "squat" && l.date === "2026-12-09"));
  assert.deepEqual(JO.challengeRuns(S, morning, T), { cur: 2, best: 2 });
});

test("жоспарланбаған әдет күн санына кірмейді, архивтегі әдет тізімнен шығады", () => {
  const S = state(); S.habits = [{ ...book, days: [1] }, squat, push, { ...tv }]; // кітап тек дүйсенбіде
  assert.equal(JO.challengeDay(S, morning, T).total, 1);
  S.habits[1] = { ...squat, state: "archived" };
  assert.deepEqual(JO.challengeHabits(S, morning).map((h) => h.id), ["book"]);
});

test("әдеттің челлендждерін өзгерту: қосу соңына, алу минимумымен бірге", () => {
  const S = state(); S.challenges[1] = { ...sport, mins: { book: { times: 3, per: "week" }, push: { times: 1, per: "day" } } };
  const changed = JO.setHabitChallenges(S, "push", ["m"]);
  assert.deepEqual(changed.map((c) => [c.id, c.habits, c.mins]), [["m", ["book", "squat", "push"], undefined], ["s", ["squat", "book", "tv"], { book: { times: 3, per: "week" } }]]);
  assert.deepEqual(JO.setHabitChallenges(S, "book", ["m", "s"]), []);
});

test("челлендж жолы: Supabase ↔ күй және жарамсыз мәндер", () => {
  const row = JO.toRow("challenges", { ...morning, mins: { book: { times: 4, per: "week" } }, end: "2027-01-01" });
  assert.equal(row.app, "jo_challenge");
  assert.deepEqual(JO.fromRow(row), { ...morning, mins: { book: { times: 4, per: "week" } }, end: "2027-01-01" });
  assert.equal(JO.fromRow({ id: "x", app: "jo_challenge", data: { name: " ", created: T } }), null);
  const bad = JO.fromRow({ id: "x", app: "jo_challenge", data: { name: "А", created: T, habits: ["a", "a", 5, ""], end: "2026-01-01", mins: { __proto__: null, b: { times: "x" } }, time: "7" } });
  assert.deepEqual(bad, { id: "x", name: "А", habits: ["a"], created: T, time: "" });
});

test("сақтық көшірме: челленджсіз ескі көшірме де ашылады, жоқ әдеттер алынады", () => {
  const base = { version: 1, habits: [JO.toRow("habits", book)].map(JO.fromRow), logs: [], tasks: [], goals: [] };
  assert.deepEqual(JO.restoreEntries(base).challenges, []);
  const r = JO.restoreEntries({ ...base, challenges: [{ ...morning, mins: { squat: { times: 2, per: "week" }, book: { times: 1, per: "day" } } }] });
  assert.deepEqual(r.challenges[0].habits, ["book"]);
  assert.deepEqual(r.challenges[0].mins, { book: { times: 1, per: "day" } });
});

test("синхрон: сервердегі челлендж оқылады, жергілікті өшірілгені қайтпайды", () => {
  const rows = [JO.toRow("challenges", sport), JO.toRow("challenges", morning)];
  assert.deepEqual(JO.mergePull({ ...state(), pending: [] }, rows).challenges.map((c) => c.id), ["s", "m"]); // бір күні ашылғандар — атауы бойынша
  assert.deepEqual(JO.mergePull({ ...state(), pending: [{ k: "challenges", id: "s", op: "del" }] }, rows).challenges.map((c) => c.id), ["m"]);
});

test("челлендж минимумындағы sum белгісі серверден қайтқанда сақталады", () => {
  const row = { id: "c1", app: "jo_challenge", data: { name: "Ч", habits: ["a", "b"], created: "2026-12-11", mins: { a: { times: 100, per: "challenge", sum: true }, b: { times: 4, per: "challenge" } } } };
  const c = JO.fromRow(row);
  assert.deepEqual(c.mins, { a: { times: 100, per: "challenge", sum: true }, b: { times: 4, per: "challenge" } });
  assert.deepEqual(JO.fromRow(JO.toRow("challenges", c)).mins, c.mins);
});
