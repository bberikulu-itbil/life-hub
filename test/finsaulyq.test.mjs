import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const FS = createRequire(import.meta.url)("../finsaulyq/core.js");

const S = (over = {}) => ({ settings: { capital: 0, income: 0, fixed: 0 }, tx: [], cycles: [], goals: [], ...over });

test("brandMatch: ₸/күн және жылдық үнем (А 75.0, Б 48.9)", () => {
  const r = FS.brandMatch([{ name: "А", price: 1650, days: 22 }, { name: "Б", price: 2200, days: 45 }]);
  assert.equal(r.best, 1);
  assert.equal(r.rows[0].perDay, 75);
  assert.equal(r.rows[1].perDay.toFixed(1), "48.9");
  assert.equal(r.yearSaving, 9531);
});

test("цикл: қалған күн, қор пайызы, келесі сатып алу", () => {
  const c = { every: 45, last: "2026-10-01", price: 1000 };
  assert.equal(FS.cycleDaysLeft(c, "2026-10-26"), 20);
  assert.equal(FS.stockPct(c, "2026-10-26"), 44);
  assert.equal(FS.nextBuy(c), "2026-11-15");
  assert.equal(FS.stockPct(c, "2027-03-01"), 0); // мерзімі өтсе, теріс болмайды
});

test("goalMonthly: қалған соманы қалған айға бөледі, ең аз 1 ай", () => {
  const g = { target: 600000, saved: 0, months: 6, start: "2026-10-01" };
  assert.equal(FS.goalMonthly(g, "2026-10-26"), 100000);
  assert.equal(FS.goalMonthly(g, "2026-12-05"), 150000); // 4 ай қалды
  assert.equal(FS.goalMonthly({ ...g, saved: 700000 }, "2026-10-26"), 0);
  assert.equal(FS.goalMonthly(g, "2028-01-01"), 600000); // мерзімі өтті — бір айда
});

test("forecast: тұрақты шығын + циклдер + мақсат жарнасы", () => {
  const s = S({
    settings: { capital: 0, income: 0, fixed: 50000 },
    cycles: [{ every: 21, last: "2026-10-20", price: 3000 }], // келесісі 11-10, содан 12-01, 12-22
    goals: [{ target: 300000, saved: 0, months: 3, start: "2026-10-01" }],
  });
  const f = FS.forecast(s, "2026-10-26", 3);
  assert.deepEqual(f.map((x) => x.month), ["2026-10", "2026-11", "2026-12"]);
  assert.deepEqual(f.map((x) => x.cycles), [0, 3000, 6000]);
  assert.equal(f[1].total, 50000 + 3000 + 100000);
});

test("forecast: мерзімі өткен цикл бүгін алынады", () => {
  const s = S({ cycles: [{ every: 30, last: "2026-09-01", price: 500 }] }); // келесісі 10-01, өтіп кеткен
  assert.equal(FS.forecast(s, "2026-10-26", 1)[0].cycles, 500);
});

test("monthTotals және balance", () => {
  const s = S({
    settings: { capital: 10000, income: 0, fixed: 0 },
    tx: [
      { kind: "income", amount: 5000, category: "Жалақы", date: "2026-10-05" },
      { kind: "expense", amount: 1200, category: "Тамақ", date: "2026-10-10" },
      { kind: "expense", amount: 800, category: "Тамақ", date: "2026-10-12" },
      { kind: "expense", amount: 999, category: "Көлік", date: "2026-09-30" }, // басқа ай
    ],
  });
  const m = FS.monthTotals(s.tx, "2026-10-26");
  assert.deepEqual([m.income, m.expense, m.byCat["Тамақ"], m.byCat["Көлік"]], [5000, 2000, 2000, undefined]);
  assert.equal(FS.balance(s), 10000 + 5000 - 1200 - 800 - 999);
});

test("normCat: регистр мен бос орын бір санатқа келеді", () => {
  assert.deepEqual(["тамақ", " ТАМАҚ ", "Тамақ"].map(FS.normCat), ["Тамақ", "Тамақ", "Тамақ"]);
  assert.equal(FS.normCat("  "), "Басқа");
  const m = FS.monthTotals([{ kind: "expense", amount: 1, category: "тамақ", date: "2026-10-01" }, { kind: "expense", amount: 2, category: "Тамақ", date: "2026-10-02" }], "2026-10-26");
  assert.deepEqual(m.byCat, { Тамақ: 3 });
});

test("жарна: қолжетімді қалдықтан шығады, мақсат жиналған соманы көрсетеді", () => {
  const s = S({ settings: { capital: 100000, income: 0, fixed: 0 }, goals: [{ id: "g", target: 300000, saved: 20000, months: 3, start: "2026-10-01" }], contribs: [{ goalId: "g", amount: 30000 }, { goalId: "x", amount: 5 }] });
  assert.equal(FS.balance(s), 100000 - 30000 - 5);
  assert.equal(FS.goalSaved(s.goals[0], s.contribs), 50000);
  assert.equal(FS.forecast(s, "2026-10-26", 1)[0].goals, Math.ceil(250000 / 3)); // жарна қалған соманы азайтады
});

test("fromRow: ассистент жазған money жолы (дата жоқ, аз әріппен, сома жолмен)", () => {
  const e = FS.fromRow({ id: "a", app: "money", created_at: "2026-10-20T10:00:00+05:00", data: { amount: "2500", kind: "expense", category: "тамақ", currency: "KZT" } });
  assert.deepEqual(e, { id: "a", kind: "expense", amount: 2500, category: "Тамақ", note: "", date: "2026-10-20" });
});

test("fromRow: жарамсыз жолдар және бөтен қолданбалар өткізіліп жіберіледі", () => {
  const r = (app, data) => FS.fromRow({ id: "z", app, data, created_at: "2026-10-01T00:00:00Z" });
  assert.equal(r("money", { amount: "abc", kind: "expense" }), null);
  assert.equal(r("money", { amount: 5, kind: "transfer" }), null);
  assert.equal(r("fs_cycle", { price: 5, every: -1, last: "2026-10-01" }), null);
  assert.equal(r("lang", { word: "x" }), null);
});

test("toRow ↔ fromRow: цикл мен tx айналып келеді, tx-ке валюта қосылады", () => {
  const c = { id: "c1", name: "Паста", price: 1500, every: 45, buffer: 3, cat: "Тұрмыс", last: "2026-10-01" };
  assert.deepEqual(FS.fromRow({ ...FS.toRow("cycles", c), created_at: "2026-10-01T00:00:00Z" }), c);
  const t = { id: "t1", kind: "income", amount: 5, category: "Жалақы", note: "", date: "2026-10-05" };
  const row = FS.toRow("tx", t);
  assert.equal(row.app, "money"); assert.equal(row.data.currency, "KZT"); assert.equal(row.data.id, undefined);
  assert.deepEqual(FS.fromRow({ ...row, created_at: "2026-10-05T00:00:00Z" }), t);
});

test("mergePull: сервер негіз, кезектегі put үстінен жазады, del жасырады, басқа құрылғыда өшкен кетеді", () => {
  const T = (id, amount) => ({ id, kind: "expense", amount, category: "Тамақ", note: "", date: "2026-10-01" });
  const row = (id, amount) => FS.toRow("tx", T(id, amount));
  const S0 = { settings: { capital: 1, income: 2, fixed: 3, hide: true }, settingsId: null, tx: [T("local-edit", 999), T("gone", 1), T("new-local", 7), T("del-me", 4)], cycles: [], goals: [], stock: [], matches: [], contribs: [],
    pending: [{ k: "tx", id: "local-edit", op: "put" }, { k: "tx", id: "new-local", op: "put" }, { k: "tx", id: "del-me", op: "del" }] };
  const rows = [row("local-edit", 10), row("del-me", 4), row("remote", 5), { id: "s", app: "fs_settings", created_at: "2026-10-01T00:00:00Z", data: { capital: 50, income: 60, fixed: 70 } }];
  const m = FS.mergePull(S0, rows);
  assert.deepEqual(m.tx.map((x) => [x.id, x.amount]).sort(), [["local-edit", 999], ["new-local", 7], ["remote", 5]]);
  assert.deepEqual(m.settings, { capital: 50, income: 60, fixed: 70, city: "Астана", hide: true }); // hide — тек құрылғыда
  assert.equal(m.settingsId, "s");
  const m2 = FS.mergePull({ ...S0, pending: [{ k: "settings", id: "s", op: "put" }] }, rows);
  assert.equal(m2.settings.capital, 1); // жіберілмеген баптау сервердікін ауыстырады
});

test("wallet: шоттар, аударым, шотсыз қалта; жиынтық balance-пен тең", () => {
  const s = S({
    settings: { capital: 1000, income: 0, fixed: 0 },
    accounts: [{ id: "cash", name: "Қолма-қол", opening: 500 }, { id: "card", name: "Карта", opening: 2000 }],
    tx: [
      { id: "1", kind: "expense", amount: 300, category: "Тамақ", date: "2026-10-01", account: "cash" },
      { id: "2", kind: "income", amount: 5000, category: "Жалақы", date: "2026-10-02", account: "card" },
      { id: "3", kind: "expense", amount: 100, category: "Көлік", date: "2026-10-03" }, // шоты жоқ (ассистент)
      { id: "4", kind: "expense", amount: 7, category: "Көлік", date: "2026-10-03", account: "deleted" }, // шоты өшкен
    ],
    contribs: [{ goalId: "g", amount: 400, account: "card" }],
    transfers: [{ id: "t", from: "card", to: "cash", amount: 1000 }, { id: "u", from: "", to: "cash", amount: 200 }],
  });
  const w = FS.wallet(s), by = Object.fromEntries(w.accounts.map((a) => [a.id, a.balance]));
  assert.equal(by.cash, 500 - 300 + 1000 + 200);
  assert.equal(by.card, 2000 + 5000 - 400 - 1000);
  assert.equal(w.loose, 1000 - 100 - 7 - 200);
  assert.equal(by.cash + by.card + w.loose, FS.balance(s)); // аударым жиынтықты өзгертпейді
});

test("wallet: шот жоқ, жазба жоқ — шотсыз қалта көрінбейді; ескі күйде balance өзгермейді", () => {
  assert.equal(FS.wallet(S()).loose, null);
  const old = S({ settings: { capital: 10, income: 0, fixed: 0 }, tx: [{ id: "1", kind: "income", amount: 5, category: "x", date: "2026-10-01" }] });
  assert.equal(FS.wallet(old).loose, 15); assert.equal(FS.balance(old), 15);
});

test("fromRow: шот және аударым; жарамсыз аударым өткізіледі", () => {
  const r = (app, data) => FS.fromRow({ id: "z", app, data, created_at: "2026-10-01T00:00:00Z" });
  assert.equal(r("money", { amount: 5, kind: "expense", category: "x", date: "2026-10-01", account: "a1" }).account, "a1");
  assert.equal("account" in r("money", { amount: 5, kind: "expense", category: "x", date: "2026-10-01" }), false);
  assert.equal(r("fs_account", { name: "Карта", opening: 0 }).name, "Карта");
  assert.equal(r("fs_transfer", { from: "a", to: "a", amount: 5 }), null);
  assert.equal(r("fs_transfer", { from: "a", to: "b", amount: 0 }), null);
  assert.equal(r("fs_transfer", { from: "", to: "b", amount: 5 }).from, "");
});

test("mergePull: шоттар ашылған ретімен", () => {
  const a = (id) => ({ id, app: "fs_account", created_at: "2026-10-01T00:00:00Z", data: { name: id, opening: 0 } });
  assert.deepEqual(FS.mergePull(S({ pending: [] }), [a("жаңа"), a("ескі")]).accounts.map((x) => x.id), ["ескі", "жаңа"]);
});

test("recalcCycle: цикл-күн — сатып алулар арасындағы күндердің орташасы; бір item болса болжам сақталады", () => {
  const c = { id: "c", every: 45, last: "2026-01-01", price: 1000 };
  const it = (time, cost) => ({ cycleId: "c", time, cost });
  FS.recalcCycle(c, [it("2026-01-01", 1000)]);
  assert.equal(c.every, 45);
  FS.recalcCycle(c, [it("2026-02-20", 1200), it("2026-01-01", 1000), it("2026-03-12", 1100), { cycleId: "x", time: "2030-01-01", cost: 1 }]);
  assert.deepEqual([c.every, c.last, c.price], [Math.round((50 + 20) / 2), "2026-03-12", 1100]);
  assert.equal(FS.perDay({ price: 1100, every: 35 }).toFixed(1), "31.4");
});

test("migrate: ескі цикл бір item алады, қайта жүргізсе қайталанбайды, id тұрақты", () => {
  const s = { settings: { city: "Астана" }, items: [], cycles: [{ id: "abc", name: "Паста", price: 900, every: 40, last: "2026-10-01" }] };
  assert.equal(FS.migrate(s), 1); assert.equal(FS.migrate(s), 0);
  assert.equal(s.items.length, 1);
  assert.deepEqual([s.items[0].id, s.items[0].cycleId, s.items[0].cost, s.items[0].time, s.cycles[0].every, s.cycles[0].status], ["fbc", "abc", 900, "2026-10-01", 40, "active"]);
  assert.equal(FS.itemIdOf("fbc"), "ebc");
});

test("matchCycle және groupReceipt: чек позициясы циклге, қалғаны санатқа; архивтелген цикл сәйкес келмейді", () => {
  const cycles = [{ id: "c1", name: "Тіс пастасы", cat: "күтім" }, { id: "c2", name: "Сүт", cat: "Тамақ", status: "archived" }];
  assert.equal(FS.matchCycle("Паста тіс пастасы 75мл", cycles)?.id, "c1");
  assert.equal(FS.matchCycle("Сүт 1л", cycles), null);
  assert.equal(FS.matchCycle("ab", cycles), null);
  const g = FS.groupReceipt([{ name: "тіс пастасы", price: 900, category: "Тұрмыс" }, { name: "Нан", price: 100, category: "тамақ" }, { name: "Сүт", price: 400, category: "Тамақ" }], cycles);
  assert.deepEqual(g.byCat, { Күтім: 900, Тамақ: 500 });
  assert.deepEqual(g.rows.map((r) => r.cycleId), ["c1", "", ""]);
});

test("fromRow: item жарамды болса ғана; tx.store және settings.city сақталады", () => {
  const r = (app, data) => FS.fromRow({ id: "z", app, data, created_at: "2026-10-01T00:00:00Z" });
  assert.equal(r("fs_item", { cycleId: "c", cost: 5, time: "2026-10-01" }).cost, 5);
  assert.equal(r("fs_item", { cycleId: "c", cost: "x", time: "2026-10-01" }), null);
  assert.equal(r("fs_item", { cycleId: "c", cost: 5, time: "ертең" }), null);
  assert.equal(r("money", { amount: 5, kind: "expense", category: "x", date: "2026-10-01", store: "Magnum" }).store, "Magnum");
  assert.equal(r("fs_settings", { city: " Алматы " }).item.city, "Алматы");
  assert.equal(FS.toRow("settings", { capital: 1, income: 2, fixed: 3, city: "Алматы" }, "s").data.city, "Алматы");
});

test("санат/ішкі санат және кіріс көзі: fromRow, monthTotals.bySub", () => {
  const r = (app, data) => FS.fromRow({ id: "z", app, data, created_at: "2026-10-01T00:00:00Z" });
  assert.deepEqual(r("fs_category", { name: "Тамақ", subs: ["Азық", "Кафе"] }).subs, ["Азық", "Кафе"]);
  assert.equal(r("fs_category", { name: " " }), null);
  assert.equal(r("fs_income", { name: "Жалақы", amount: 400000 }).amount, 400000);
  assert.equal(r("fs_income", { name: "Жалақы", amount: 0 }), null);
  assert.equal(r("money", { amount: 5, kind: "expense", category: "тамақ", date: "2026-10-01", sub: "Кафе" }).sub, "Кафе");
  const m = FS.monthTotals([{ kind: "expense", amount: 5, category: "Тамақ", sub: "Кафе", date: "2026-10-01" }, { kind: "expense", amount: 7, category: "тамақ", sub: "Кафе", date: "2026-10-02" }, { kind: "expense", amount: 1, category: "Тамақ", date: "2026-10-02" }], "2026-10-26");
  assert.deepEqual([m.byCat["Тамақ"], m.bySub["Тамақ"]], [13, { Кафе: 12 }]);
});

test("цикл-күн белгісіз (every=0): ескерту/болжам жоқ, 2 сатып алудан кейін өздігінен есептеледі", () => {
  const c = { id: "c", every: 0, last: "2026-10-01", price: 1000 };
  assert.equal(FS.cycleDaysLeft(c, "2026-10-26"), Infinity);
  assert.equal(FS.nextBuy(c), ""); assert.equal(FS.perDay(c), 0);
  assert.equal(FS.forecast({ settings: { fixed: 0 }, cycles: [c], goals: [] }, "2026-10-26", 1)[0].cycles, 0); // әйтпесе шексіз цикл болар еді
  assert.equal(FS.fromRow({ id: "z", app: "fs_cycle", data: { price: 5, every: 0, last: "2026-10-01" }, created_at: "2026-10-01T00:00:00Z" }).every, 0);
  FS.recalcCycle(c, [{ cycleId: "c", time: "2026-10-01", cost: 1000 }, { cycleId: "c", time: "2026-10-31", cost: 1100 }]);
  assert.equal(c.every, 30);
});

test("Төлемгер: бекітілген күндік цикл өзгермейді, екі орташа және цикл ұсынысы есептеледі", () => {
  const c = { id: "p", type: "cycle", intervalLocked: true, every: 40, price: 1000, first: "2026-01-01", last: "2026-01-01" };
  const it = (time, cost) => ({ id: time, cycleId: "p", time, cost });
  const items = [it("2026-01-01", 1000), it("2026-02-10", 1200), it("2026-03-01", 900), it("2026-04-10", 1100), it("2026-05-20", 1300)];
  FS.recalcCycle(c, items);
  assert.equal(c.every, 40);
  assert.equal(c.avgAll, 1100);
  assert.equal(c.avgRecent, 1125);
  assert.equal(c.suggestedEvery, 33); // соңғы үш аралық: 19, 40, 40 күн
  assert.equal(FS.payerStats(c, items, 2).avgRecent, 1200); // X тек негізгі орташа сомаға әсер етеді
  assert.equal(FS.payerStats(c, items, 2).suggestedEvery, 33); // цикл ұсынысы өз терезесін сақтайды
  assert.equal(FS.nextBuy(c), "2026-06-29");
  assert.deepEqual(FS.payerState(c, "2026-06-28"), { kind: "cycle", status: "upcoming", next: "2026-06-29" });
  assert.deepEqual(FS.payerState(c, "2026-06-29"), { kind: "cycle", status: "unpaid", next: "2026-06-29" });
  assert.deepEqual(FS.payerState({ type: "tracked", every: 0 }, "2026-06-29"), { kind: "tracked", status: "tracked", next: "" });
  const planned = { id: "planned", type: "cycle", every: 25, first: "2026-06-15", last: "", price: 5000 };
  assert.equal(FS.nextBuy(planned), "2026-06-15");
  assert.equal(FS.payerState(planned, "2026-06-14").status, "upcoming");
  assert.equal(FS.payerState(planned, "2026-06-15").status, "unpaid");
});

test("Төлемгер баптаулары серверге және кері сақталады", () => {
  const s = { capital: 1, income: 2, fixed: 3, city: "Алматы", payerRecentCount: 2, payerReminderDays: 5, payerAutoLink: false };
  const row = FS.toRow("settings", s, "settings-1");
  const restored = FS.fromRow({ ...row, created_at: "2026-10-01T00:00:00Z" });
  assert.deepEqual(restored.item, s);
});

test("чек: дүкен атауы арқылы Төлемгерді автоматты байланыстырады, бір чек бірнеше Төлемгерге бөлінеді", () => {
  const cycles = [{ id: "hair", name: "Шаш қию", cat: "Күтім" }, { id: "coffee", name: "Кофе", cat: "Тамақ" }];
  const r = FS.groupReceipt([{ name: "Қызмет", price: 10000 }, { name: "Кофе латте", price: 1200 }], cycles, "Басқа", "Шаш қию және Кофе");
  assert.deepEqual(r.rows.map((x) => x.cycleId), ["hair", "coffee"]);
  assert.deepEqual(r.byCat, { Күтім: 10000, Тамақ: 1200 });
});

test("бөліп-төлем: ай сомасы, соңғы төлем қалдықты жабады, келесі күн", () => {
  const i = { total: 1000, months: 3, start: "2026-10-31", paid: 0 };
  assert.equal(FS.instMonthly(i), 333); assert.equal(FS.instPay(i), 333); assert.equal(FS.instDue(i), "2026-10-28");
  assert.equal(FS.instPay({ ...i, paid: 2 }), 334); assert.equal(FS.instLeft({ ...i, paid: 1 }), 667);
  assert.equal(FS.instDue({ ...i, paid: 3 }), "2027-01-28"); assert.ok(FS.instDone({ ...i, paid: 3 })); assert.equal(FS.instLeft({ ...i, paid: 3 }), 0);
});
test("бөліп-төлем: болжам төлемдердің аяғына дейін ғана", () => {
  const s = S({ installments: [{ total: 1000, months: 3, start: "2026-11-05", paid: 0 }] }), f = FS.forecast(s, "2026-10-26", 5).map((r) => r.installments);
  assert.deepEqual(f, [0, 333, 333, 334, 0]);
  assert.equal(FS.forecast(s, "2026-10-26", 2)[1].total, 333);
});
test("бөліп-төлем пен тілек: fromRow жарамсыз жолды өткізбейді", () => {
  assert.ok(FS.fromRow({ id: "a", app: "fs_install", data: { name: "Mac", total: 900000, months: 12, paid: 0, start: "2026-11-05" } }));
  assert.equal(FS.fromRow({ id: "a", app: "fs_install", data: { name: "Mac", total: 900000, months: 0, paid: 0, start: "2026-11-05" } }), null);
  assert.ok(FS.fromRow({ id: "b", app: "fs_wish", data: { name: "Дрон", price: 500000 } })); assert.equal(FS.fromRow({ id: "b", app: "fs_wish", data: { name: "", price: 5 } }), null);
});
test("айдың басы: periodKey/periodRange/monthTotals", () => {
  assert.equal(FS.periodKey("2026-11-10", 25), "2026-10"); assert.equal(FS.periodKey("2026-11-25", 25), "2026-11"); assert.equal(FS.periodKey("2026-01-05", 25), "2025-12"); assert.equal(FS.periodKey("2026-11-10"), "2026-11");
  assert.deepEqual(FS.periodRange("2026-11", 25), { from: "2026-11-25", to: "2026-12-24" }); assert.deepEqual(FS.periodRange("2026-02", 1), { from: "2026-02-01", to: "2026-02-28" });
  const tx = [{ kind: "expense", amount: 100, date: "2026-11-20", category: "а" }, { kind: "expense", amount: 40, date: "2026-11-26", category: "а" }];
  assert.equal(FS.monthTotals(tx, "2026-11-28", 25).expense, 40); assert.equal(FS.monthTotals(tx, "2026-11-28").expense, 140);
});
test("тілек приоритеті: екі бөлек шкала, қажеттілік басым", () => {
  const sc = (need, want) => FS.wishScore({ need, want });
  assert.equal(sc(5, 0), 15); assert.equal(sc(0, 5), 5); assert.ok(sc(4, 0) > sc(2, 5) && sc(2, 5) > sc(0, 5));
  assert.deepEqual([[5, 0], [3, 3], [2, 5], [1, 5], [0, 5], [0, 2]].map(([n, w]) => FS.wishLevel({ need: n, want: w })), [0, 0, 1, 1, 2, 2]);
  assert.deepEqual(FS.wishScores({ kind: "need" }), { need: 4, want: 0 }); assert.deepEqual(FS.wishScores({}), { need: 0, want: 3 }); assert.deepEqual(FS.wishScores({ need: 0, want: 0 }), { need: 0, want: 0 });
});

test("fromRow: чек белгісі (receipt) және үйренген атаулар (itemCat) қайта оқығанда жоғалмайды", () => {
  const t = FS.fromRow({ id: "x", app: "money", created_at: "2026-11-01T10:00:00+05:00", data: { kind: "expense", amount: 5, category: "Тамақ", date: "2026-11-01", receipt: "R1" } });
  assert.equal(t.receipt, "R1");
  const s = FS.fromRow({ id: "s", app: "fs_settings", data: { itemCat: { "нан": "Тамақ" } } });
  assert.deepEqual(s.item.itemCat, { "нан": "Тамақ" });
});

test("matchCycle: штрих-код атаудан басым; groupReceipt кодты өткізеді", () => {
  const cyc = [{ id: "c1", name: "Grizzly", status: "active", codes: ["4870254132705"] }];
  assert.equal(FS.matchCycle("чипсылар", cyc, "", "4870254132705")?.id, "c1");
  assert.equal(FS.matchCycle("чипсылар", cyc, "", "999"), null);
  assert.equal(FS.groupReceipt([{ name: "чипсылар", price: 5, code: "4870254132705" }], cyc).rows[0].cycleId, "c1");
});

test("#тег: tagsOf, tagTotals (тек шығыс, осы ай, қарызсыз)", () => {
  assert.deepEqual(FS.tagsOf("Автобус #Оқушылар #оқушылар #a_1 mail#x"), ["оқушылар", "a_1"]);
  const tx = [{ kind: "expense", amount: 300, date: "2026-11-10", category: "а", note: "#оқушылар кітап" }, { kind: "expense", amount: 200, date: "2026-11-11", category: "а", note: "bus #оқушылар #жол" },
    { kind: "income", amount: 999, date: "2026-11-11", category: "а", note: "#оқушылар" }, { kind: "expense", amount: 50, date: "2026-10-11", category: "а", note: "#оқушылар" }, { kind: "expense", amount: 70, date: "2026-11-12", category: "Қарыз", note: "#оқушылар" }];
  assert.deepEqual(FS.tagTotals(tx, "2026-11-28"), [["оқушылар", 500], ["жол", 200]]);
});
test("nearPrice: ±15% ішіндегі Төлемгерлер, жақыны алдымен, ең көбі 3", () => {
  const c = (id, price) => ({ id, price, name: id }), cs = [c("a", 1000), c("b", 900), c("c", 1140), c("d", 1160), c("e", 1050), c("f", 980)];
  assert.deepEqual(FS.nearPrice(cs, 1000, [], 4).map((x) => x.id), ["a", "f", "e"]);
  assert.deepEqual(FS.nearPrice(cs, 0, [], 4), []);
});
test("қарыз: қайтарулар, қалдық, fromRow және айлық есепке кірмейді", () => {
  const d = { id: "d", who: "Ержан", dir: "out", total: 1000, pays: [{ date: "2026-11-01", amount: 400 }] };
  assert.equal(FS.debtLeft(d), 600); assert.equal(FS.debtDone({ ...d, pays: [{ amount: 1000 }] }), true); assert.equal(FS.debtLeft({ ...d, pays: [{ amount: 5000 }] }), 0);
  assert.equal(FS.fromRow({ id: "d", app: "fs_debt", data: d }).who, "Ержан");
  assert.equal(FS.fromRow({ id: "d", app: "fs_debt", data: { ...d, dir: "x" } }), null);
  const m = FS.monthTotals([{ kind: "expense", amount: 1000, date: "2026-11-10", category: "Қарыз" }, { kind: "expense", amount: 5, date: "2026-11-10", category: "а" }], "2026-11-28");
  assert.equal(m.expense, 5);
});

test("себет: дүкендер бойынша сома, жоқ баға ойдан қойылмайды, ең арзаны", () => {
  const products = [{ id: "o", name: "Сұлы", unit: "г", pack: 500, prices: { sol: 1000, mag: 900 } }, { id: "m", name: "Сүт", unit: "мл", pack: 1000, prices: { sol: 500 }, match: "молоко" }];
  const b = { id: "b", name: "Ботқа", lines: [{ product: "o", qty: 50 }, { product: "m", qty: 200 }] };
  const tx = [{ date: "2026-12-01", lines: [{ name: "Молоко 2.5%", price: 1200, qty: 2 }] }, { date: "2026-11-01", lines: [{ name: "молоко", price: 400 }] }];
  const c = FS.basketCost(b, products, tx);
  assert.deepEqual(c.sol, { sum: 200, missing: 0 }); // 1000×50/500 + 500×200/1000
  assert.deepEqual(c.mag, { sum: 90, missing: 1 }); // сүттің бағасы жоқ
  assert.deepEqual(c.chk, { sum: 120, missing: 1 }); // соңғы чек: 600 ₸ бір данасы, сұлы чекте жоқ
  assert.equal(FS.cheapest(c), "sol"); // Magnum арзан көрінеді, бірақ толық емес
  const g = { id: "g", name: "Апта", entries: [{ basket: "b", times: 3 }, { basket: "жоқ", times: 1 }] };
  assert.equal(FS.groupCost(g, [b], products, tx).sol.sum, 600);
  assert.equal(FS.cheapest(FS.basketCost({ lines: [] }, products)), null);
});

test("себет пен топ бұлтқа барып-келеді", () => {
  for (const [k, e] of [["products", { id: "p", name: "Сүт", unit: "мл", pack: 1000, prices: {} }], ["baskets", { id: "b", name: "Ботқа", lines: [] }], ["groups", { id: "g", name: "Таңғы ас", entries: [] }]]) {
    const r = FS.toRow(k, e);
    assert.deepEqual(FS.fromRow(r), e);
  }
  assert.equal(FS.fromRow({ app: "fs_product", id: "x", data: { name: "Сүт", pack: 0 } }), null);
});

test("топ: бағасы жоқ өнім бірнеше себетте қайталанса, бір рет саналады", () => {
  const products = [{ id: "e", name: "Жұмыртқа", unit: "дана", pack: 10, prices: { sol: 1000 } }, { id: "n", name: "Нан", unit: "г", pack: 400, prices: {} }];
  const bs = [{ id: "a", lines: [{ product: "e", qty: 2 }, { product: "n", qty: 60 }] }, { id: "b", lines: [{ product: "e", qty: 3 }, { product: "n", qty: 40 }] }];
  const c = FS.groupCost({ entries: [{ basket: "a", times: 2 }, { basket: "b", times: 1 }] }, bs, products);
  assert.deepEqual(c.sol, { sum: 700, missing: 1 }); // (2×2 + 3) дана × 100 ₸
});
