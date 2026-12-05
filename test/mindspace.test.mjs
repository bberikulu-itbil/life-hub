import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const MS = createRequire(import.meta.url)("../mindspace/core.js");
const note = (id, data, at = "2026-12-01T00:00:00Z") => ({ id, at, data });

test("тегтер мәтіннен алынады, сілтемедегі # есепке кірмейді", () => {
  assert.deepEqual(MS.hashTags("ой #уақыт, #зейін #уақыт a.kz/#x"), ["уақыт", "зейін"]);
});
test("жазба блокқа айналғанда жол жоғалмайды", () => {
  assert.deepEqual(MS.toBlock("Тәубе\n\nбір\n екі "), { text: "Тәубе", steps: [{ t: "бір", c: "" }, { t: "екі", c: "" }] });
});
test("өңдеу бейтаныс өрісті сақтайды; саты қалмаса қарапайым жазба болады", () => {
  assert.deepEqual(MS.applyEdit({ text: "a", steps: [{ t: "x" }], extra: 1 }, { text: " b ", tags: [], steps: [{ t: " ", c: "" }] }), { text: "b", tags: [], extra: 1 });
});
test("іздеу сатылардан да табады, блок пен жазба бөлек", () => {
  const notes = [note("1", { text: "Зейін" }), note("2", { text: "Блок", steps: [{ t: "Ұйқы" }], tags: ["түн"] })];
  assert.deepEqual(MS.find(notes, { block: true, q: "ұйқы" }).map((n) => n.id), ["2"]);
  assert.deepEqual(MS.find(notes, { block: false }).map((n) => n.id), ["1"]);
  assert.deepEqual(MS.find(notes, { block: true, tag: "жоқ" }), []);
});
test("Hub жазбасы оқылады, жарамсыз жол өткізіледі", () => {
  assert.equal(MS.fromRow({ id: "1", app: "ideas", data: { text: "идея" }, created_at: "x" }).data.text, "идея");
  assert.equal(MS.fromRow({ id: "2", app: "ideas", data: {} }), null);
});
test("біріктіру: жіберілмеген өзгеріс пен өшіру сервердің үстінен жазылады", () => {
  const rows = ["a", "b"].map((id) => ({ id, app: "ideas", data: { text: "сервер" }, created_at: "x" }));
  const S = { notes: [note("a", { text: "жергілікті" }), note("c", { text: "жаңа" })], pending: [{ id: "a", op: "put" }, { id: "b", op: "del" }, { id: "c", op: "put" }] };
  assert.deepEqual(MS.mergePull(S, rows).map((n) => n.data.text), ["жергілікті", "жаңа"]);
});
