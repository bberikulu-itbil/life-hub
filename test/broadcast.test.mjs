// Run: node --test test/broadcast.test.mjs   (all names and numbers below are made up)
import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizePhone, parseContacts, columnName, parseTable, matchTable, addressName, greeting, firstName, genitive, fill, unknownPlaceholders, plan, messagesFor, waLink, BUILTIN_TAGS, normalizeTelegram, parsePeople, tgLink, linkFor } from "../broadcast/lib.js";

const TABLE = [
  "Аты жөні\tАнасы\tАнасының номері\tӘкесі\tӘкесінің номері",
  "Серіков Ален\tСерікова Айжан Боранқызы\t87010000001\t\t",
  '"Ахметов Тимур \n"\tАхметова Сара Нұрқызы\t87010000002\tАхметов Ерлан Болатұлы\t87010000003',
  "Омаров Сұлтан\tОмарова Дина Маратовна\t\tОмаров Бауыржан Ерікұлы\t87010000004",
  "Нұрланұлы Әли\tЖақсыбаева Гүл Сериковна\t87010000005\tНұрлан Асқар\tмұғалім",
  "Қайрат Алдияр\tҚайратова Зере Нұрқызы\t87010000006\tҚайратов Нұр Асанұлы\t87010000007",
  "Қайрат Данияр\tҚайратова Зере Нұрқызы\t87010000006\tҚайратов Нұр Асанұлы\t87010000007",
].join("\n");
const contacts = () => parseContacts(TABLE).contacts;

test("phones", () => {
  assert.equal(normalizePhone("+7 (701) 123-45-67"), "77011234567");
  assert.equal(normalizePhone("87011234567"), "77011234567");
  assert.equal(normalizePhone("мұғалім"), null);
});

test("contacts keep parents without a number", () => {
  const { contacts: cs, bad } = parseContacts(TABLE);
  assert.equal(cs.length, 11);
  assert.deepEqual(cs.filter((c) => !c.phone).map((c) => [c.parent, c.note ?? ""]), [["Омарова Дина Маратовна", ""], ["Нұрлан Асқар", "мұғалім"]]);
  assert.equal(cs[1].student, "Ахметов Тимур");
  assert.deepEqual(bad, []);
  assert.deepEqual(parseContacts("Әли Нұрланов; Нұрлан Сейітұлы; +7 701 123 45 67").contacts, [{ student: "Әли Нұрланов", parent: "Нұрлан Сейітұлы", phone: "77011234567", role: "" }]);
});

test("audiences", () => {
  const n = (a, o) => plan(contacts(), a, o).messages.length;
  assert.equal(n("mother_first"), 5);               // 6 students, the twins' mother gets one message
  assert.equal(n("mother_first", { perStudent: true }), 6);
  assert.equal(n("father"), 3);                      // Тимур, Сұлтан, twins (shared)
  assert.equal(n("both"), 7);
  assert.equal(n("all"), 7);
  const { notes } = plan(contacts(), "mother_first");
  assert.deepEqual(notes, [{ student: "Омаров Сұлтан", text: "анасының нөмірі жоқ, әкесіне жіберіледі" }]);
  const fathers = plan(contacts(), "father").notes.map((x) => [x.student, x.text]);
  assert.deepEqual(fathers, [["Серіков Ален", "әкесі тізімде жоқ"], ["Нұрланұлы Әли", "әкесінің нөмірі жоқ"]]);
  const cs = contacts(); cs.find((c) => c.student === "Ахметов Тимур" && c.role === "әке").primary = true;
  assert.equal(plan(cs, "primary").messages.find((m) => m.students[0] === "Ахметов Тимур").contact.role, "әке");
  cs.push({ student: "Серіков Ален", parent: "Серікова Гүл", phone: "77019999999", role: "туысы", nearby: true });
  assert.deepEqual(plan(cs, "nearby").messages.map((m) => m.phone), ["77019999999"]);
});

test("naming styles", () => {
  assert.equal(addressName("Айтбекова Маржан Саматовна"), "Маржан Саматовна");
  assert.equal(addressName("Айтбекова Маржан Саматовна", "title", "ана"), "Маржан апай");
  assert.equal(addressName("Шахаров Кунанбай Атамуратович", "title"), "Кунанбай ағай");
  assert.equal(addressName("Айтбекова Маржан Саматовна", "name"), "Маржан");
  assert.equal(addressName("айтбекова маржан саматовна", "full"), "Айтбекова Маржан Саматовна");
  assert.equal(addressName("Қабылов қызы Гүлсім", "title"), "Гүлсім апай");
  assert.equal(addressName("Нұрлан Сейітұлы"), "Нұрлан Сейітұлы");
  assert.equal(addressName("Камигат Жанарбек", "title"), "Жанарбек");          // no gender known, no title guessed
  assert.equal(addressName("Камигат Жанарбек", "title", "әке"), "Жанарбек ағай");
  assert.equal(firstName("Нұрланұлы Әли "), "Әли");
});

test("genitive", () => {
  const cases = { "Рамазан": "Рамазанның", "Әли": "Әлидің", "Салих": "Салихтың", "Берік": "Беріктің", "Нұрислам": "Нұрисламның",
    "Онур": "Онурдың", "Данияр": "Даниярдың", "Ахмад": "Ахмадтың", "Асау-Барақ": "Асау-Барақтың", "Айсұлтан": "Айсұлтанның",
    "Әсел": "Әселдің", "Алдияр мен Данияр": "Алдияр мен Даниярдың", "Сағадат": "Сағадаттың", "Ерғали": "Ерғалидың" };
  for (const [w, g] of Object.entries(cases)) assert.equal(genitive(w), g, w);
});

test("data table: header, matching in any word order, per-student messages", () => {
  const t = parseTable("Аты жөні\tМатематика\tҚазақ тілі\tЖалпы балл\nАлен Серіков\t18\t16\t34\nТимур\t20\t19\t39\nҚайрат Алдияр\t15\t\t15\nҚайрат Данияр\t17\t18\t35\nБөтен Адам\t1\t1\t2");
  assert.deepEqual(t.headers, ["Аты жөні", "Математика", "Қазақ тілі", "Жалпы балл"]);
  const students = [...new Set(contacts().map((c) => c.student))];
  const m = matchTable(t, students);
  assert.equal(m.col, 0);
  assert.deepEqual(m.unmatched, ["Бөтен Адам"]);
  assert.deepEqual(m.missing, ["Омаров Сұлтан", "Нұрланұлы Әли"]);
  assert.deepEqual(parseTable("Ален\t18\nТимур\t20").headers, ["Баған 1", "Баған 2"]);

  // typed without Kazakh letters, and a surname spelled differently: matched, the guess is reported
  const t2 = parseTable("Аты\tБалл\nАлен Серіков\t1\nСултан Омаров\t2\nӘли Нұрланов\t3\nБөтен Адам\t4\nДанияр Қайратов\t5");
  const m2 = matchTable(t2, students);
  assert.equal(m2.byStudent.get("Омаров Сұлтан")[1], "2");
  assert.equal(m2.byStudent.get("Нұрланұлы Әли")[1], "3");
  assert.deepEqual(m2.guessed, [["Әли Нұрланов", "Нұрланұлы Әли"], ["Данияр Қайратов", "Қайрат Данияр"]]);
  assert.deepEqual(m2.unmatched, ["Бөтен Адам"]);
  assert.deepEqual(m2.missing, ["Ахметов Тимур", "Қайрат Алдияр"]);

  const template = "Құрметті {Алушы}! {Оқушы аты:ның} нәтижесі: Математика — {Математика}, Қазақ тілі — {Қазақ тілі}. Жалпы: {Жалпы балл}.";
  const { messages } = messagesFor({ contacts: contacts(), template, table: t, audience: "mother_first", naming: "title" });
  assert.equal(messages.length, 6); // twins split: each child has own grades
  const ali = messages.find((x) => x.students[0] === "Серіков Ален");
  assert.equal(ali.text, "Құрметті Айжан апай! Аленнің нәтижесі: Математика — 18, Қазақ тілі — 16. Жалпы: 34.");
  assert.deepEqual(messages.find((x) => x.students[0] === "Қайрат Алдияр").empty, ["Қазақ тілі"]);
  assert.equal(messages.find((x) => x.students[0] === "Омаров Сұлтан").noRow, true);
});

test("tags, old placeholders, links", () => {
  assert.deepEqual(unknownPlaceholders("{Алушы} {ата_ана} {Математика} {date}", [...BUILTIN_TAGS, "Математика"]), ["date"]);
  assert.equal(fill("Құрметті {ата_ана}! {оқушы}", { "Алушы": "Зере", "Оқушы аты": "Алдияр мен Данияр" }), "Құрметті Зере! Алдияр мен Данияр");
  const { messages } = messagesFor({ contacts: contacts(), template: "Құрметті {Алушы}! {Оқушы аты}", audience: "both" });
  assert.equal(messages.find((x) => x.phone === "77010000006").text, "Құрметті Зере Нұрқызы! Алдияр мен Данияр");
  assert.equal(waLink("77011234567", "a b"), "https://wa.me/77011234567?text=a%20b");
});

test("group columns: extra Excel columns and their tags", () => {
  const { contacts: cs, extras, extraColumns } = parseContacts([
    "Аты жөні\tАнасы\tАнасының номері\tӘкесі\tӘкесінің номері\tБөлме\tТөлем {қарызы}",
    "Серіков Ален\tСерікова Айжан Боранқызы\t87010000001\t\t\t204\t5000",
    "Ахметов Тимур\tАхметова Сара Нұрқызы\t87010000002\t\t\t\t",
  ].join("\n"));
  assert.deepEqual(extraColumns, ["Бөлме", "Төлем қарызы"]);
  assert.deepEqual(extras, { "Серіков Ален": { "Бөлме": "204", "Төлем қарызы": "5000" } });
  const { messages } = messagesFor({ contacts: cs, template: "{Алушы}: {Оқушы аты} — {Бөлме}", fields: extras, columns: extraColumns });
  assert.deepEqual(messages.map((m) => [m.text, m.empty]), [["Айжан Боранқызы: Ален — 204", []], ["Сара Нұрқызы: Тимур — ", ["Бөлме"]]]);
  assert.equal(columnName("  Туған {күні}: "), "Туған күні");
});

test("telegram: usernames, links, and reach by username or phone", () => {
  assert.equal(normalizeTelegram("@aizhan_s"), "aizhan_s");
  assert.equal(normalizeTelegram("https://t.me/aizhan_s"), "aizhan_s");
  assert.equal(normalizeTelegram("@ab"), null);
  assert.equal(tgLink("@aizhan_s", "Сәлем!"), "https://t.me/aizhan_s?text=%D0%A1%D3%99%D0%BB%D0%B5%D0%BC!");
  assert.equal(tgLink("77010000001", "x"), "https://t.me/+77010000001?text=x");
  assert.equal(linkFor("wa", "77010000001", "x"), "https://wa.me/77010000001?text=x");
  const cs = [
    { student: "Серіков Ален", parent: "Серікова Айжан", role: "ана", phone: null, telegram: "aizhan_s" },
    { student: "Омаров Сұлтан", parent: "Омарова Дина", role: "ана", phone: "77010000002", telegram: null },
  ];
  assert.equal(plan(cs, "mother_first").messages.length, 1); // WhatsApp needs a phone
  const tg = plan(cs, "mother_first", { channel: "tg" });
  assert.deepEqual(tg.messages.map((m) => m.phone), ["@aizhan_s", "77010000002"]);
});

test("people lists: each person is the recipient, own columns become tags", () => {
  const { contacts, extraColumns, bad } = parsePeople("Аты-жөні\tТелефон\tTelegram\tБөлім\nАхметова Сара Нұрқызы\t8 701 000 00 01\t@sara_a\tМатематика\nОмаров Бауыржан\t87010000002\t\tФизика\nБос жол\n");
  assert.equal(contacts.length, 3);
  assert.deepEqual(contacts[0], { student: "Ахметова Сара Нұрқызы", parent: "Ахметова Сара Нұрқызы", role: "өзі", phone: "77010000001", telegram: "sara_a" });
  assert.deepEqual(extraColumns, ["Бөлім"]);
  assert.equal(bad.length, 0);
  const { messages, notes } = messagesFor({ contacts, template: "Құрметті {Алушы}! {Аты}, сіздің бөліміңіз: {Бөлім}.", audience: "all", naming: "title", fields: { "Ахметова Сара Нұрқызы": { "Бөлім": "Математика" } }, columns: ["Бөлім"] });
  assert.equal(messages[0].text, "Құрметті Сара апай! Сара, сіздің бөліміңіз: Математика.");
  assert.equal(notes.find((n) => n.student === "Бос жол").text, "нөмірі жоқ");
});

test("greeting follows the recipient's gender", () => {
  assert.equal(greeting("Айтбекова Маржан Саматовна"), "Сәлеметсіз бе");
  assert.equal(greeting("Шахаров Кунанбай Атамуратович"), "Ассалаумағалейкум");
  assert.equal(greeting("Камигат Жанарбек", "әке"), "Ассалаумағалейкум");
  assert.equal(greeting("Камигат Жанарбек"), "Сәлеметсіз бе"); // unknown gender: neutral
  const contacts = [{ student: "Арманұлы Рамазан", parent: "Арманов Арман Серікұлы", role: "әке", phone: "77010000000" }];
  assert.equal(messagesFor({ contacts, template: "{Сәлем}, {Алушы}!" }).messages[0].text, "Ассалаумағалейкум, Арман Серікұлы!");
});

test("a child listed twice in different word order gets the same table row", () => {
  const table = { headers: ["Аты-жөні", "Балл"], rows: [["Рамазан Арманұлы", "90"]] };
  const m = matchTable(table, ["Арманұлы Рамазан", "Рамазан Арманұлы"]);
  assert.deepEqual(m.missing, []);
  const contacts = [
    { student: "Арманұлы Рамазан", parent: "Айтбекова Маржан Саматовна", role: "ана", phone: "77010000000" },
    { student: "Рамазан Арманұлы", parent: "Рамазан Арманұлы", role: "өзі", phone: null },
  ];
  const { messages } = messagesFor({ contacts, template: "{Сәлем}, {Алушы}! {Балл}", table });
  assert.equal(messages[0].text, "Сәлеметсіз бе, Маржан Саматовна! 90");
  assert.equal(messages[0].noRow, false);
});
