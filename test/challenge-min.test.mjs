import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const CM = createRequire(import.meta.url)("../jospar/challenge-min.js");

// 2026-12-07 — дүйсенбі
const sport = { id: "s", name: "Спорт", kind: "good", steps: [], time: "", dur: 0, w: 1, created: "2026-11-01" };
const water = { id: "w", name: "Су ішу", kind: "good", steps: [], tracking: "counter", target: 0, unit: "стақан", time: "", dur: 0, w: 1, created: "2026-11-01" };
const sugar = { id: "b", name: "Тәтті", kind: "bad", steps: [], time: "", dur: 0, w: 1, created: "2026-11-01" };
const log = (habit, date, o = {}) => ({ id: habit + date, habit, date, done: [], slip: false, resist: 0, count: 0, ...o });
const range = { start: "2026-12-01", end: "" };

test("минимумды тексеру: жарамсыз мән — null", () => {
  assert.deepEqual(CM.minOf({ times: 4, per: "week" }), { times: 4, per: "week" });
  assert.equal(CM.minOf({ times: 8, per: "week" }), null);
  assert.equal(CM.minOf({ times: 0, per: "day" }), null);
  assert.equal(CM.minOf({ times: 2.5, per: "day" }), null);
  assert.equal(CM.minOf({ times: 3, per: "year" }), null);
  assert.equal(CM.minOf(null), null);
});

test("аптасына кемінде 4 рет: орындалған күндер саналады", () => {
  const S = { logs: ["2026-12-07", "2026-12-08", "2026-12-10"].map((d) => log("s", d, { done: [0] })) };
  const p = CM.minProgress(S, sport, { times: 4, per: "week" }, range, "2026-12-11");
  assert.deepEqual([p.from, p.to, p.done, p.met, p.left], ["2026-12-07", "2026-12-13", 3, false, 1]);
  S.logs.push(log("s", "2026-12-11", { done: [0] }));
  assert.equal(CM.minProgress(S, sport, { times: 4, per: "week" }, range, "2026-12-11").met, true);
});

test("күніне кемінде 3 рет: санауыштың мәні саналады", () => {
  const S = { logs: [log("w", "2026-12-11", { count: 2 })] };
  const min = { times: 3, per: "day" };
  assert.deepEqual(CM.minProgress(S, water, min, range, "2026-12-11").done, 2);
  S.logs[0].count = 3;
  assert.equal(CM.minProgress(S, water, min, range, "2026-12-11").met, true);
  assert.equal(CM.minLabel(min, CM.minProgress(S, water, min, range, "2026-12-11")), "Күніне кемінде 3 рет · 3/3");
});

test("кезең challenge басталған күннен қиылады", () => {
  const p = CM.minProgress({ logs: [] }, sport, { times: 2, per: "week" }, { start: "2026-12-10", end: "2026-12-12" }, "2026-12-11");
  assert.deepEqual([p.from, p.to], ["2026-12-10", "2026-12-12"]);
});

test("тарих: аяқталған апталар саналады, ағымдағысы — жетсе ғана", () => {
  const days = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-08"];
  const S = { logs: days.map((d) => log("s", d, { done: [0] })) };
  // 1-апта (1–6 желтоқсан): 4 күн — жетті; 2-апта әлі жүріп жатыр, 1 күн — есептелмейді
  assert.deepEqual(CM.minHistory(S, sport, { times: 4, per: "week" }, range, "2026-12-11"), { hit: 1, total: 1, pct: 100 });
});

test("жаман әдет: бүгін есептелмейді, сүрінген күн — орындалмаған", () => {
  const S = { logs: [log("b", "2026-12-08", { slip: true })] };
  const p = CM.minProgress(S, sugar, { times: 3, per: "week" }, range, "2026-12-10");
  assert.equal(p.done, 2); // 7 мен 9 — таза, 8 — сүрінді, 10 (бүгін) әлі жабылмаған
});

test("challenge жиынтығы: минимумсыз және бейтарап мүшелер есепке кірмейді", () => {
  const S = { habits: [sport, water, { ...sport, id: "n", kind: "neutral" }], logs: [log("w", "2026-12-11", { count: 3 })] };
  const items = [{ habit: "s", min: { times: 4, per: "week" } }, { habit: "w", min: { times: 3, per: "day" } }, { habit: "n", min: { times: 1, per: "day" } }, { habit: "s" }];
  const r = CM.challengeMins(S, items, range, "2026-12-11");
  assert.equal(r.total, 2);
  assert.equal(r.met, 1);
});

test("жалпы мөлшер (sum): айына кемінде 100 бет — беттер қосылады", () => {
  const book = { id: "k", name: "Кітап", kind: "good", steps: [], tracking: "counter", target: 1, unit: "бет", time: "", dur: 0, w: 1, created: "2026-11-01" };
  const min = CM.minOf({ times: 100, per: "challenge", sum: true });
  assert.deepEqual(min, { times: 100, per: "challenge", sum: true });
  const S = { logs: [log("k", "2026-12-02", { count: 40 }), log("k", "2026-12-05", { count: 35 }), log("k", "2026-12-11", { count: 30 })] };
  const p = CM.minProgress(S, book, min, { start: "2026-12-01", end: "2026-12-31" }, "2026-12-11");
  assert.deepEqual([p.done, p.met, p.left], [105, true, 0]);
  assert.equal(CM.minLabel(min, p, book), "Challenge бойы кемінде 100 бет · 105/100");
  // sum-сыз сол минимум 100 күнге тең — 31-ден асатын айлық сан тек sum-да рұқсат
  assert.equal(CM.minOf({ times: 100, per: "month" }), null);
  assert.deepEqual(CM.minOf({ times: 100, per: "month", sum: true }), { times: 100, per: "month", sum: true });
  assert.deepEqual(CM.minOf({ times: 3, per: "day", sum: true }), { times: 3, per: "day" });
});

test("жалпы мөлшер: таймер минутпен, белгі әдеті күнмен саналады", () => {
  const cd = { id: "t", name: "Таймер", kind: "good", steps: [], tracking: "timer", target: 480, unit: "сек", time: "", dur: 0, w: 1, created: "2026-11-01" };
  const S = { logs: [log("t", "2026-12-10", { count: 600 }), log("t", "2026-12-11", { count: 90 })] };
  const p = CM.minProgress(S, cd, { times: 240, per: "challenge", sum: true }, range, "2026-12-11");
  assert.equal(p.done, 11.5);
  assert.equal(CM.minLabel({ times: 240, per: "challenge", sum: true }, p, cd), "Challenge бойы кемінде 240 мин · 11/240");
  assert.equal(CM.canSum(sport), false);
});
