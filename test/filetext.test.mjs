// Run: node --test test/filetext.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const F = createRequire(import.meta.url)("../filetext.js");

test("кесте Markdown болады: бос жол мен бағана түседі, | белгісі бүлдірмейді", () => {
  const gap = []; gap[0] = "Айша"; gap[2] = 5;
  assert.equal(F.mdTable([["Аты", "Сынып", "Баға", ""], [], gap, ["a|b", "7\nБ"]]), "| Аты | Сынып | Баға |\n|---|---|---|\n| Айша |  | 5 |\n| a\\|b | 7 Б |  |");
  assert.equal(F.mdTable([[], [""]]), "");
});
test("Excel күні мен уақыты", () => {
  assert.equal(F.excelDate(45658), "2025-01-01");
  assert.equal(F.excelDate(45658.75), "2025-01-01 18:00");
  assert.equal(F.excelDate(0.375), "09:00");
  for (const [id, code, yes] of [[14, , true], [2, , false], [164, "dd.mm.yyyy", true], [165, '#,##0 "дана"', false], [166, '#,##0 [$тенге-ru-MD]', false], [167, "[h]:mm", true], [168, "[Red]0.00", false]]) assert.equal(F.isDateFormat(id, code), yes, String(code || id));
  assert.equal(F.colIndex("AB12"), 27);
});
test("мәтін файлы: ұзыны кесіледі, босы мен ескі форматы қате береді", async () => {
  const file = (name, body) => ({ name, text: async () => body });
  assert.deepEqual(await F.read(file("a.txt", "сәлем")), { text: "сәлем", cut: false });
  const long = await F.read(file("a.csv", "x".repeat(20001))); assert.equal(long.text.length, 20000); assert.equal(long.cut, true);
  await assert.rejects(F.read(file("a.txt", " \n")), /мәтін жоқ/);
  await assert.rejects(F.read(file("a.xls", "")), /xlsx/);
});
test("ұзын хабар серверге толық жетеді: 4000 таңбадан бөлініп, ретімен", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const historyOf = new Function(`${html.match(/^const historyOf = [\s\S]*?;$/m)[0]} return historyOf;`)();
  const text = "сұрақ" + "ә".repeat(9000), out = historyOf({ data: { msgs: [{ role: "assistant", content: "y".repeat(5000) }, { role: "user", content: text }] } });
  assert.deepEqual(out.map((m) => m.content.length), [5000, 4000, 4000, 1005]);
  assert.equal(out.slice(1).map((m) => m.content).join(""), text);
});
