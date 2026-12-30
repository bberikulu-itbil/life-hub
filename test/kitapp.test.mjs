import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chunkText, tfOf, rank } = createRequire(import.meta.url)("../kitapp/rag.js");

test("chunkText keeps every word and respects the limit", () => {
  const text = Array.from({ length: 300 }, (_, i) => `Сөйлем ${i} осында.`).join(" ");
  const parts = chunkText(text, 200);
  assert.ok(parts.every((p) => p.length <= 200));
  assert.equal(parts.join(" ").replace(/\s+/g, " "), text);
});

test("rank finds the chunk with the query word, even with a Kazakh suffix", () => {
  const mk = (text, n) => ({ text, n, tf: tfOf(text) });
  const chunks = [mk("Бүгін ауа райы жақсы, күн ашық.", 0), mk("Алгоритмдер есепті шешу қадамдары болып табылады.", 1), mk("Қала тұрғындары базарға барды.", 2)];
  assert.equal(rank("алгоритмнің мағынасы қандай?", chunks, 1)[0].n, 1);
});

test("rank falls back to an even sample when nothing matches", () => {
  const chunks = Array.from({ length: 20 }, (_, n) => ({ text: "x", n, tf: {} }));
  const out = rank("жоқсөзжоқ", chunks, 4);
  assert.deepEqual(out.map((c) => c.n), [0, 5, 10, 15]);
});

const KS = createRequire(import.meta.url)("../kitapp/kstats.js");
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h).getTime();
const sess = (day, secs) => ({ day, secs });

test("summarize: streak counts back from today, or from yesterday if today is empty", () => {
  const now = at(2026, 10, 24);
  const s = KS.summarize([sess("2026-10-24", 300), sess("2026-10-23", 90), sess("2026-10-22", 60), sess("2026-10-20", 600)], now);
  assert.equal(s.streak, 3);
  assert.equal(s.today, 300);
  assert.equal(s.week, 1050);
  const y = KS.summarize([sess("2026-10-23", 120), sess("2026-10-22", 120)], now);
  assert.equal(y.streak, 2);
  assert.equal(KS.summarize([sess("2026-10-24", 30)], now).streak, 0); // 1 минуттан аз күн есепке кірмейді
});

test("daysAgo crosses month borders and remaining needs enough data", () => {
  assert.equal(KS.daysAgo(at(2026, 3, 1), 1), "2026-02-28");
  assert.equal(KS.remaining(60, 50), null);
  assert.equal(KS.remaining(3600, 25), 3600 / 25 * 75);
  assert.equal(KS.fmtDur(5400), "1 сағ 30 мин");
});

const KSP = createRequire(import.meta.url)("../kitapp/kspeed.js");

test("orp picks a letter inside the word, skipping leading punctuation", () => {
  assert.equal(KSP.orp("а"), 0);
  assert.equal(KSP.orp("кітап"), 1);
  assert.equal(KSP.orp("«кітап»"), 2);
  assert.equal(KSP.orp("информатика"), 3);
});

test("chunkAt stops at a sentence end and delayFor slows down there", () => {
  const w = ["Бүгін", "жақсы", "күн.", "Ертең", "жаңбыр"];
  assert.deepEqual(KSP.chunkAt(w, 0, 4).words, ["Бүгін", "жақсы", "күн."]);
  assert.equal(KSP.chunkAt(w, 5, 2), null);
  assert.ok(KSP.delayFor(["күн."], 300) > KSP.delayFor(["күн"], 300));
  assert.equal(KSP.delayFor(["күн."], 300, KSP.opts(0, false)), 200);
});

test("stagesFor grows with the baseline and every stage is faster than the last start", () => {
  const s = KSP.stagesFor(200);
  assert.equal(s[0].from, 200);
  assert.ok(s.every((x) => x.to > x.from));
  assert.ok(KSP.stagesFor(300)[3].from > s[3].from);
  assert.equal(KSP.rampWpm(200, 300, 2), 300);
});

import vm from "node:vm";
import fs from "node:fs";

test("cleanText joins hyphenated words and drops bare page numbers", () => {
  const ctx = vm.createContext({ supabase: { createClient: () => ({}) }, esc: (s) => s, localStorage: {} });
  vm.runInContext(fs.readFileSync(new URL("../kitapp/chat.js", import.meta.url), "utf8") + ";this.cleanText=cleanText;this.textChars=textChars;this.epubPageCount=epubPageCount", ctx);
  assert.equal(ctx.cleanText("Кіта-\nпхана — бұл\n12\nорын.  Келесі\nжол"), "Кітапхана — бұл орын. Келесі жол");
  assert.equal(ctx.textChars([{ text: "  Бір   екі  " }, { text: "үш" }]), 10);
  assert.equal(ctx.epubPageCount(1800), 1);
  assert.equal(ctx.epubPageCount(1801), 2);
});

const KC = createRequire(import.meta.url)("../kitapp/kconvert.js");
const it = (str, x, y, size = 10) => ({ str, transform: [size, 0, 0, size, x, y], width: str.length * size * .5, height: size });
const LINE = "Мұғалім сыныпқа кіріп балалармен әңгімені бастады және сұрақ қойды"; // ~65 таңба, толық жол

function fakeBook() {
  const pages = [];
  for (let p = 1; p <= 5; p++) {
    const items = [it("Тәрбие сағатынан естеліктер", 120, 800, 9)];
    let y = 760;
    if (p === 1 || p === 4) { items.push(it(p === 1 ? "1-тарау" : "2-тарау", 150, y, 18)); y -= 30; }
    const L = "абвгдежзик"[p];
    for (let k = 0; k < 6; k++, y -= 14) items.push(it(`${LINE} ${L}${"абвгде"[k]}`, 50, y));
    if (p === 2) { items.push(it("Бұл кіта-", 50, y)); y -= 14; items.push(it("пхана туралы әңгіме болды", 50, y), it("1", 190, y + 4, 6)); y -= 14; }
    items.push(it("Абзац соңы.", 50, y)); y -= 14;
    items.push(it(`Жаңа абзац басталды ${L} ${LINE}`, 62, y)); y -= 14;
    items.push(it(String(p), 300, 40, 9));
    pages.push(KC.linesFromItems(items));
  }
  return pages;
}

test("structure removes page numbers, running headers and footnote marks", () => {
  const { chapters, removed } = KC.structure(fakeBook());
  const text = chapters.flatMap((c) => c.paras).join("\n");
  assert.equal(removed.pageNum, 5);
  assert.equal(removed.header, 5);
  assert.ok(!/Тәрбие сағатынан/.test(text));
  assert.ok(text.includes("Бұл кітапхана туралы әңгіме болды Абзац") || text.includes("Бұл кітапхана туралы әңгіме болды"));
  assert.ok(!/болды 1\b/.test(text));
});

test("structure survives blank pages (picture pages, empty backs)", () => {
  const pages = fakeBook();
  pages.splice(2, 0, [], KC.linesFromItems([it("   ", 50, 700)]));
  const { chapters } = KC.structure(pages);
  assert.deepEqual(chapters.map((c) => c.title), ["1-тарау", "2-тарау"]);
});

test("structure splits chapters by large headings and paragraphs by indent", () => {
  const { chapters } = KC.structure(fakeBook());
  assert.deepEqual(chapters.map((c) => c.title), ["1-тарау", "2-тарау"]);
  assert.ok(chapters[0].paras.some((p) => p.startsWith("Жаңа абзац басталды")));
  assert.ok(chapters[0].paras.every((p) => !/^\d+$/.test(p)));
});

test("structure prefers the PDF outline for chapter titles", () => {
  const { chapters } = KC.structure(fakeBook(), [{ title: "Кіріспе", page: 0 }, { title: "Негізгі бөлім", page: 3 }]);
  assert.deepEqual(chapters.map((c) => c.title), ["Кіріспе", "Негізгі бөлім"]);
  assert.ok(!chapters[0].paras.includes("1-тарау")); // тарау атының қайталануы алынды
});

test("structure keeps headings inside a chapter as sub-headings", () => {
  const { chapters } = KC.structure(fakeBook(), [{ title: "Кіріспе", page: 0 }, { title: "Соңы", page: 4 }]);
  assert.deepEqual(chapters[0].heads, ["2-тарау"]);
  assert.ok(chapters[0].paras.includes("2-тарау"));
});

test("chunkAt stops at a chapter boundary", () => {
  const w = ["бір", "екі", "үш", "төрт"];
  assert.deepEqual(KSP.chunkAt(w, 0, 4, new Map([[2, {}]])).words, ["бір", "екі"]);
});

test("goalPlan: daily pace, status against the plan, done and late", () => {
  const set = at(2026, 10, 1), now = at(2026, 10, 11); // 10 күн өтті, мерзім 30 қазан
  const g = { by: "2026-10-30", set, p0: 0 };
  const p = KS.goalPlan(g, 20, now, 300, 3600);
  assert.equal(p.daysLeft, 20);
  assert.equal(p.pctPerDay, 4);                 // (100-20)/20
  assert.equal(p.pagesPerDay, 12);              // 4% × 300 бет
  assert.equal(p.minsPerDay, 3600 / 20 * 4 / 60); // 1% = 180 сек
  assert.equal(p.status, "behind");             // жоспар бойынша ~34% болуы керек еді
  assert.equal(KS.goalPlan(g, 40, now).status, "ahead");
  assert.equal(KS.goalPlan(g, 100, now).status, "done");
  assert.equal(KS.goalPlan({ by: "2026-10-05", set, p0: 0 }, 50, now).status, "late");
});

test("structure uses a table-of-contents page and its page-number offset to find chapters", () => {
  const P = (items) => KC.linesFromItems(items);
  const body = (p, title) => {
    const items = [];
    let y = 760;
    if (title) { items.push(it(title, 150, y, 10)); y -= 40; }       // тақырып мәтінмен бірдей өлшемде
    for (let k = 0; k < 8; k++, y -= 14) items.push(it(`${LINE} ${"абвгдежзик"[p]}${"абвгдеж"[k]}`, 50, y));
    items.push(it(String(p + 10), 200, 40, 9));                     // басылған нөмір = физикалық + 10
    return P(items);
  };
  const toc = P([it("МАЗМҰНЫ", 150, 780, 12), it("Кіріспе", 50, 740), it("..............", 120, 740), it("10", 330, 740),
    it("Бірінші бөлім атауы", 50, 720), it("..............", 160, 720), it("12", 330, 720)]);
  const pages = [toc, body(0, "КІРІСПЕ"), body(1), body(2, "БІРІНШІ БӨЛІМ АТАУЫ"), body(3)];
  const r = KC.structure(pages);
  assert.equal(r.via, "toc");
  assert.deepEqual(r.chapters.map((c) => c.title), ["Кіріспе", "Бірінші бөлім атауы"]);
  assert.ok(!r.chapters.flatMap((c) => c.paras).some((p) => /МАЗМҰНЫ|КІРІСПЕ|\.{5}/.test(p)));
});

test("structure puts a drop cap back at the start of its paragraph", () => {
  const items = [it("Ұ", 50, 732, 34)];
  let y = 760;
  for (let k = 0; k < 6; k++, y -= 14) items.push(it(`${k ? "" : "стаз "}${LINE} ${"абвгде"[k]}`, k < 2 ? 80 : 50, y));
  const r = KC.structure([KC.linesFromItems(items)]);
  assert.ok(r.chapters[0].paras[0].startsWith("Ұстаз " + LINE));
});

test("tidy turns all-caps headings into sentence case", () => {
  assert.equal(KC.tidy("1-ТАРАУ. ТӘУБЕ ЕТУ"), "1-тарау. Тәубе ету");
  assert.equal(KC.tidy("АЛҒЫ СӨЗ"), "Алғы сөз");
  assert.equal(KC.tidy("Абай жолы"), "Абай жолы");
});

const KT = createRequire(import.meta.url)("../kitapp/translate.js");
test("pageText keeps PDF line ends and squeezes spaces", () => {
  assert.equal(KT.pageText([{ str: "Bir  ", hasEOL: false }, { str: "söz", hasEOL: true }, { str: "iki" }]), "Bir söz\niki");
  assert.equal(KT.pageText([]), "");
});
test("fixTr repairs the legacy Turkish PDF font, leaves other text alone", () => {
  assert.equal(KT.fixTr("Do¤u ‹llerimizin baﬂlamas› y›l›nda ﬁubat"), "Doğu İllerimizin başlaması yılında Şubat");
  assert.equal(KT.fixTr("ﬂower › next"), "flower › next");
});
test("oldTr/trMap: the legacy font is detected per page and mapped letter by letter", () => {
  assert.ok(KT.oldTr("y›l›nda"));
  assert.ok(!KT.oldTr("№ 5 … flower › next"));
  assert.equal(KT.trMap("baﬂlamas›"), "başlaması");
});

// Бұлттық синхрондау: IndexedDB мен Supabase Storage орнына жадтағы көшірмелер
function cloudEnv({ remote = {}, uid = "u1", files = new Map(Object.entries(remote)) } = {}) {
  const db = Object.fromEntries(["books", "versions", "notes", "konspekt", "marks", "sessions", "words", "drills", "trans", "chats"].map((n) => [n, new Map()]));
  const env = { db, files, uid, offline: false, onUpload: null, toasts: [] };
  const key = (n, v) => (["konspekt", "chats"].includes(n) ? v.bookId : v.id);
  const run = async (f) => { try { if (env.offline) throw new Error("offline"); return { data: await f(), error: null }; } catch (e) { return { data: null, error: e }; } };
  const bucket = {
    list: (dir) => run(() => { const names = new Map(); for (const k of files.keys()) if (k.startsWith(dir + "/")) { const [h, ...t] = k.slice(dir.length + 1).split("/"); names.set(h, t.length ? null : k); } return [...names].map(([name, id]) => ({ name, id })); }),
    upload: (k, v) => run(async () => { await env.onUpload?.(k); files.set(k, v); return {}; }),
    download: (k) => run(() => { if (!files.has(k)) throw new Error("Object not found"); return files.get(k); }),
    remove: (ks) => run(() => ks.forEach((k) => files.delete(k))),
  };
  const ctx = vm.createContext({
    db: { transaction: () => ({ objectStore: (n) => ({ put: (v) => db[n].set(key(n, v), v), delete: (k) => db[n].delete(k) }) }) }, done: async () => {}, R: {}, $: () => null, showBook: {}, readerJump() {},
    console: { warn() {} }, Blob, localStorage: {}, setTimeout: () => 0, clearTimeout() {}, addEventListener() {}, document: { addEventListener() {}, querySelector: () => null, activeElement: null }, toast(t) { env.toasts.push(t); },
    view: { dataset: { page: "home" }, contains: () => false }, rerender() { env.rerendered = (env.rerendered || 0) + 1; }, P: {}, pStop() {}, dropChunks: async () => {},
    sb: { auth: { getSession: async () => ({ data: { session: { user: { id: env.uid } } } }) }, storage: { from: () => bucket } },
    get: async (n, k) => db[n].get(k), all: async (n) => [...db[n].values()], byBook: async (n, id) => [...db[n].values()].filter((v) => v.bookId === id),
  });
  vm.runInContext(`var put, del; ${fs.readFileSync(new URL("../kitapp/cloud.js", import.meta.url), "utf8")};this.clState=clState;this.Cl=Cl;this.cloudDirty=cloudDirty;this.cloudSync=cloudSync;this.cloudFlush=cloudFlush;this.cloudRemove=cloudRemove;this.wipeLocal=wipeLocal;`, ctx);
  ctx.put = async (n, v) => { db[n].set(key(n, v), v); if (n !== "drills") ctx.cloudDirty(n === "books" ? v.id : v.bookId); };
  ctx.del = async (n, k) => { db[n].delete(k); };
  ctx.deleteVersion = async (v) => { db.versions.delete(v.id); };
  return Object.assign(env, { ctx });
}
const addBook = async (c, id, size = 10) => { await c.put("books", { id, title: id }); await c.put("versions", { id: "v" + id, bookId: id, type: "pdf", blob: { size } }); };
const remoteBook = (id) => new Blob([JSON.stringify({ v: 1, at: Date.now(), book: { id, title: id }, versions: [], notes: [], marks: [], sessions: [], words: [] })]);

test("cloud: a change made while the book is uploading stays in the queue", async () => {
  const e = cloudEnv(), c = e.ctx;
  await addBook(c, "a"); await addBook(c, "b");
  e.onUpload = async (k) => { if (k.endsWith("a/book.json")) { e.onUpload = null; await c.put("notes", { id: "n", bookId: "a", text: "жаңа" }); await c.put("books", { id: "c", title: "c" }); } };
  await c.cloudFlush();
  assert.deepEqual([...c.clState().dirty].sort(), ["a", "c"]);
  await c.cloudFlush();
  assert.equal(c.clState().dirty.length, 0);
  assert.equal(JSON.parse(await e.files.get("u1/a/book.json").text()).notes[0].text, "жаңа");
});

test("cloud: a book over the 50 MB limit does not block the others", async () => {
  const e = cloudEnv(), c = e.ctx;
  await addBook(c, "big", 60 * 1048576); await addBook(c, "ok");
  await c.cloudFlush();
  assert.ok(e.files.has("u1/ok/book.json"));
  assert.deepEqual([...c.clState().dirty], ["big"]);
  assert.match(c.Cl.err, /too large/);
});

test("cloud: a book deleted offline does not come back", async () => {
  const e = cloudEnv(), c = e.ctx;
  await addBook(c, "a"); await c.cloudFlush();
  e.offline = true; await c.cloudRemove("a"); await c.wipeLocal("a");
  e.offline = false; await c.cloudSync();
  assert.equal(e.db.books.size, 0);
  assert.equal(e.files.size, 0);
});

test("cloud: signing in with another account keeps the local library", async () => {
  const e = cloudEnv(), c = e.ctx;
  await addBook(c, "a"); await c.cloudFlush();
  e.uid = "u2"; await c.cloudSync();
  assert.equal(e.db.books.size, 1);
  assert.ok(![...e.files.keys()].some((k) => k.startsWith("u2/")));
});

test("cloud: a pull refreshes book pages but never the chat; a remote delete still applies", async () => {
  const e = cloudEnv({ remote: { "u1/x/book.json": remoteBook("x") } }), c = e.ctx;
  c.view.dataset.page = "";
  await c.cloudSync();
  assert.ok(e.db.books.has("x")); assert.equal(e.rerendered, undefined);
  e.files.clear(); c.view.dataset.page = "home"; await c.cloudSync();
  assert.equal(e.db.books.size, 0); assert.equal(e.rerendered, 1);
});

// Екі құрылғы, бір бұлт
async function twoDevices() {
  const files = new Map(), A = cloudEnv({ files }), B = cloudEnv({ files });
  await addBook(A.ctx, "a"); await A.ctx.cloudFlush(); await B.ctx.cloudSync();
  const texts = (e) => [...e.db.notes.values()].map((n) => n.text).sort();
  const note = (e, id) => e.ctx.put("notes", { id, bookId: "a", text: id });
  const read = (e, page) => e.ctx.put("versions", { ...e.db.versions.get("va"), pos: { page }, pct: page });
  const settle = async () => { for (const e of [A, B, A, B]) await e.ctx.cloudSync(); };
  return { A, B, files, texts, note, read, settle };
}

test("cloud: two devices that both changed a book keep each other's notes and reading time", async () => {
  const { A, B, texts, note, settle } = await twoDevices();
  await note(A, "pc"); await A.ctx.put("sessions", { id: "s1", bookId: "a", secs: 600 }); await A.ctx.cloudFlush();
  await note(B, "phone"); await B.ctx.put("sessions", { id: "s2", bookId: "a", secs: 300 }); await B.ctx.cloudFlush();
  await settle();
  for (const e of [A, B]) { assert.deepEqual(texts(e), ["pc", "phone"]); assert.equal(e.db.sessions.size, 2); }
});

test("cloud: a stale device does not pull the reading place back, but going back on purpose does", async () => {
  const { A, B, read, settle } = await twoDevices(), page = (e) => e.db.versions.get("va").pos.page;
  await read(A, 25); await A.ctx.cloudFlush(); await read(B, 2); await settle();
  assert.deepEqual([page(A), page(B)], [25, 25]);
  await read(A, 5); await settle();
  assert.deepEqual([page(A), page(B)], [5, 5]);
});

test("cloud: a note deleted on one device stays deleted when the other one also changed the book", async () => {
  const { A, B, texts, note, settle } = await twoDevices();
  await note(A, "old"); await settle();
  await A.ctx.del("notes", "old"); A.ctx.cloudDirty("a"); await A.ctx.cloudFlush(); await note(B, "new"); await settle();
  assert.deepEqual([texts(A), texts(B)], [["new"], ["new"]]);
});

test("cloud: both konspekt texts survive; different book fields merge", async () => {
  const { A, B, settle } = await twoDevices();
  await A.ctx.put("konspekt", { bookId: "a", text: "бір" }); await A.ctx.put("books", { ...A.db.books.get("a"), rating: 5 }); await A.ctx.cloudFlush();
  await B.ctx.put("konspekt", { bookId: "a", text: "екі" }); await B.ctx.put("books", { ...B.db.books.get("a"), genre: "роман" }); await settle();
  for (const e of [A, B]) { assert.match(e.db.konspekt.get("a").text, /бір[^]*екі/); assert.equal(e.db.books.get("a").rating, 5); assert.equal(e.db.books.get("a").genre, "роман"); }
});

test("cloud: a version whose file is missing in the cloud is not deleted on the device that has it, and is uploaded again", async () => {
  const { A, B, files, note, settle } = await twoDevices();
  await A.ctx.put("versions", { id: "v2", bookId: "a", type: "epub", blob: { size: 5 } }); await A.ctx.cloudFlush();
  files.delete("u1/a/v2.epub"); await B.ctx.cloudSync(); await note(B, "x"); await settle();
  assert.ok(A.db.versions.get("v2")?.blob);
  await note(A, "y"); await settle();
  assert.ok(files.has("u1/a/v2.epub")); assert.ok(B.db.versions.get("v2")?.blob);
});

test("cloud: a version deleted on one device is deleted everywhere, with its file", async () => {
  const { A, B, files, read, settle } = await twoDevices();
  await A.ctx.put("versions", { id: "v2", bookId: "a", type: "epub", blob: { size: 5 } }); await settle();
  await A.ctx.del("versions", "v2"); A.ctx.cloudDirty("a"); await read(B, 3); await settle();
  assert.deepEqual([A.db.versions.size, B.db.versions.size, files.has("u1/a/v2.epub")], [1, 1, false]);
});

test("cloud: a failed upload warns once and clears after the retry succeeds", async () => {
  const e = cloudEnv(), c = e.ctx;
  await addBook(c, "a"); e.offline = true; await c.cloudFlush(); await c.cloudFlush();
  assert.equal(e.toasts.length, 1); assert.ok(c.Cl.wait > 0); assert.ok(c.Cl.err);
  e.offline = false; await c.cloudFlush();
  assert.equal(c.Cl.err, ""); assert.equal(c.Cl.wait, 0); assert.equal(c.clState().dirty.length, 0);
});
