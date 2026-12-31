"use strict";
/* FinSaulyq есептеу ядросы: DOM-сыз, тестке ыңғайлы. Күндер — «YYYY-MM-DD» жолдары. */
const MS = 864e5;
const dnum = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d) / MS; };
const dstr = (n) => new Date(n * MS).toISOString().slice(0, 10);
const addDays = (s, n) => dstr(dnum(s) + n);
const daysBetween = (a, b) => dnum(b) - dnum(a);

// Цикл/Төлемгер: { every: күн, first: алғашқы күн, last: соңғы төлем күні, price }
// every = 0 — циклсіз бақыланатын төлем. Алғашқы цикл күні first арқылы, кейінгісі last арқылы есептеледі.
const cycleAnchor = (c) => c.last || c.first || "";
const cycleDaysLeft = (c, today) => (c.every > 0 && cycleAnchor(c) ? c.last ? c.every - daysBetween(c.last, today) : daysBetween(today, c.first) : Infinity);
const stockPct = (c, today) => (c.every > 0 ? Math.max(0, Math.min(100, Math.round(cycleDaysLeft(c, today) / c.every * 100))) : 100);
const nextBuy = (c) => (c.every > 0 && cycleAnchor(c) ? c.last ? addDays(c.last, c.every) : c.first : "");

// Бренд салыстыру: ₸/күн, үздігі және ең қымбатқа қарағандағы жылдық үнем
function brandMatch(brands) {
  const rows = brands.map((b) => ({ ...b, perDay: b.price / b.days }));
  const min = Math.min(...rows.map((r) => r.perDay));
  const max = Math.max(...rows.map((r) => r.perDay));
  return { rows, best: rows.findIndex((r) => r.perDay === min), yearSaving: Math.round((max - min) * 365) };
}

// Мақсат: { id, target, saved (бастапқы жинақ), months, start }; жарналар — { goalId, amount }
const goalSaved = (g, contribs = []) => g.saved + contribs.reduce((t, c) => t + (c.goalId === g.id ? c.amount : 0), 0);
const goalsView = (S) => S.goals.map((g) => ({ ...g, saved: goalSaved(g, S.contribs) }));

// → осы айға керек жарна (g.saved — жиналған толық сома, goalsView беретін)
function goalMonthly(g, today) {
  const [sy, sm] = g.start.split("-").map(Number), [ty, tm] = today.split("-").map(Number);
  const left = Math.max(1, g.months - ((ty - sy) * 12 + (tm - sm)));
  return Math.ceil(Math.max(0, g.target - g.saved) / left);
}

// [from, to] аралығындағы (күн нөмірлері) сатып алулар саны; мерзімі өтіп кеткені бүгін алынады
function buysIn(c, from, to, today) {
  let d = Math.max(dnum(nextBuy(c)), dnum(today)), n = 0;
  while (d <= to) { if (d >= from) n++; d += c.every; }
  return n;
}

// Бөліп-төлем: { id, name, total, months, start (бірінші төлем күні), paid (төленген ай саны) }
const instMonthly = (i) => Math.round(i.total / i.months);
const instDone = (i) => i.paid >= i.months;
const instLeft = (i) => (instDone(i) ? 0 : Math.max(0, i.total - i.paid * instMonthly(i)));
const instPay = (i) => (i.paid + 1 >= i.months ? instLeft(i) : instMonthly(i)); // соңғы төлем қалдықты жабады
const instDue = (i) => { const [y, m, d] = i.start.split("-").map(Number); return dstr(Date.UTC(y, m - 1 + i.paid, Math.min(d, 28)) / MS); };

// i-ші айдағы (0 = осы ай) төлем: соңғы төлем қалдықты жабады
function instIn(x, i, today) {
  if (instDone(x)) return 0;
  const [y, m] = today.split("-").map(Number), [dy, dm] = instDue(x).split("-").map(Number), j = i - Math.max(0, (dy - y) * 12 + dm - m), rest = x.months - x.paid;
  return j < 0 || j >= rest ? 0 : j === rest - 1 ? instLeft(x) - instMonthly(x) * (rest - 1) : instMonthly(x);
}

// Алдағы айлардың болжамы: тұрақты шығын + циклдік тауарлар + мақсатты жарналар
function forecast(S, today, count = 3) {
  const [y, m] = today.split("-").map(Number);
  const goals = goalsView(S).reduce((t, g) => t + (g.saved >= g.target ? 0 : goalMonthly(g, today)), 0);
  return Array.from({ length: count }, (_, i) => {
    const from = Math.max(Date.UTC(y, m - 1 + i, 1) / MS, dnum(today)), to = Date.UTC(y, m + i, 0) / MS;
    const cycles = S.cycles.filter((c) => c.status !== "archived" && c.every > 0).reduce((t, c) => t + cyclePrice(c, S.items, S.settings.payerRecentCount) * buysIn(c, from, to, today), 0);
    const fixed = S.settings.fixed, installments = (S.installments ?? []).reduce((t, x) => t + instIn(x, i, today), 0);
    return { month: dstr(Date.UTC(y, m - 1 + i, 1) / MS).slice(0, 7), fixed, cycles, goals, installments, total: fixed + cycles + goals + installments };
  });
}

// «тамақ», «Тамақ », «ТАМАҚ» — бір санат
const normCat = (c) => { const t = String(c ?? "").trim(); return t ? t[0].toUpperCase() + t.slice(1).toLowerCase() : "Басқа"; };

// Осы айдың кірісі, шығыны және санат бойынша шығын
// Қаржылық ай startDay-ден басталады (1 = күнтізбелік ай). Кезең аты — ол басталған ай (YYYY-MM)
const periodKey = (date, startDay = 1) => { const [y, m, d] = date.split("-").map(Number); return startDay <= 1 || d >= startDay ? date.slice(0, 7) : new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7); };
function periodRange(key, startDay = 1) {
  const [y, m] = key.split("-").map(Number), sd = Math.min(28, Math.max(1, startDay || 1));
  return { from: new Date(Date.UTC(y, m - 1, sd)).toISOString().slice(0, 10), to: new Date(Date.UTC(y, m, sd - 1)).toISOString().slice(0, 10) };
}
const DEBT = "Қарыз";
function monthTotals(tx, today, startDay = 1) {
  const month = periodKey(today, startDay), out = { income: 0, expense: 0, byCat: {}, bySub: {} };
  for (const t of tx) {
    if (periodKey(t.date, startDay) !== month || t.category === DEBT) continue; // қарыз шығын/кіріс емес
    out[t.kind] += t.amount;
    if (t.kind === "expense") { const k = normCat(t.category); out.byCat[k] = (out.byCat[k] || 0) + t.amount; if (t.sub) { out.bySub[k] ||= {}; out.bySub[k][t.sub] = (out.bySub[k][t.sub] || 0) + t.amount; } }
  }
  return out;
}

// #тег ескертпенің ішінде тұрады (бөлек өріс жоқ, сондықтан синхрон өзгермейді). Тек шығыс, осы ай
const tagsOf = (note) => [...new Set((String(note ?? "").match(/(^|\s)#[\p{L}\p{N}_]+/gu) || []).map((x) => x.trim().slice(1).toLowerCase()))];
function tagTotals(tx, today, startDay = 1) {
  const month = periodKey(today, startDay), m = {};
  for (const t of tx) if (t.kind === "expense" && t.category !== DEBT && periodKey(t.date, startDay) === month) for (const g of tagsOf(t.note)) m[g] = (m[g] || 0) + t.amount;
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}
// Бағасы енгізілген сомаға ±15% жақын Төлемгерлер (ең жақыны алдымен)
const nearPrice = (cycles, amount, items, recent, pct = 0.15) => cycles.map((c) => [c, cyclePrice(c, items, recent)]).filter(([, p]) => p > 0 && amount > 0 && Math.abs(p - amount) <= amount * pct)
  .sort((a, b) => Math.abs(a[1] - amount) - Math.abs(b[1] - amount)).slice(0, 3).map(([c]) => c);
// Қарыз: dir "out" — мен бердім, "in" — мен алдым; pays — қайтарулар тарихы
const debtPaid = (d) => (d.pays || []).reduce((t, p) => t + p.amount, 0);
const debtLeft = (d) => Math.max(0, d.total - debtPaid(d));
const debtDone = (d) => debtLeft(d) <= 0;

// Қолжетімді қалдық: жарна мақсатқа аударылған ақша, сондықтан одан шығады
const signed = (x) => (x.kind === "income" ? x.amount : -x.amount);
const balance = (S) => S.settings.capital + (S.accounts || []).reduce((t, a) => t + a.opening, 0) + S.tx.reduce((t, x) => t + signed(x), 0) - (S.contribs || []).reduce((t, c) => t + c.amount, 0);

// Әмиян: шоттар бойынша қалдық. Шоты жоқ (ескі, ассистент жазған) жазбалар «шотсыз» қалтаға түседі ("" — сол қалта).
function wallet(S) {
  const ids = new Set((S.accounts || []).map((a) => a.id)), own = (id) => (ids.has(id) ? id : "");
  const sum = { "": S.settings.capital }; // шотсыз қалта капиталдан басталады
  for (const a of S.accounts || []) sum[a.id] = a.opening;
  for (const x of S.tx) sum[own(x.account)] += signed(x);
  for (const c of S.contribs || []) sum[own(c.account)] -= c.amount;
  for (const t of S.transfers || []) { sum[own(t.from)] -= t.amount; sum[own(t.to)] += t.amount; }
  const loose = S.tx.some((x) => !ids.has(x.account)) || (S.contribs || []).some((c) => !ids.has(c.account));
  return { accounts: (S.accounts || []).map((a) => ({ ...a, balance: sum[a.id] })), loose: loose || sum[""] !== 0 ? sum[""] : null };
}

// ---- Supabase `items` ↔ жергілікті күй ----
// tx — ассистентпен ортақ `money` (data: kind, amount, category, note, date); қалғаны — fs_* қолданбасына тән
const APP_OF = { categories: "fs_category", incomes: "fs_income", tx: "money", cycles: "fs_cycle", items: "fs_item", goals: "fs_goal", stock: "fs_stock", installments: "fs_install", debts: "fs_debt", wishes: "fs_wish", matches: "fs_match", contribs: "fs_contrib", accounts: "fs_account", transfers: "fs_transfer", products: "fs_product", baskets: "fs_basket", groups: "fs_group", settings: "fs_settings" };
const KEY_OF = Object.fromEntries(Object.entries(APP_OF).map(([k, a]) => [a, k]));
const localDate = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

// Жолды жергілікті жазбаға айналдырады; жарамсыз болса — null (интерфейсті бұзбау үшін)
function fromRow(r) {
  const k = KEY_OF[r.app], d = r.data || {}, n = (v) => Number.isFinite(Number(v)) && v !== "" && v != null;
  if (!k) return null;
  if (k === "tx") return n(d.amount) && (d.kind === "income" || d.kind === "expense")
    ? { id: r.id, kind: d.kind, amount: Number(d.amount), category: normCat(d.category), note: String(d.note ?? ""), date: /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? d.date : localDate(r.created_at), ...(typeof d.account === "string" && d.account ? { account: d.account } : {}), ...(typeof d.store === "string" && d.store ? { store: d.store } : {}), ...(typeof d.sub === "string" && d.sub ? { sub: d.sub } : {}), ...(typeof d.receipt === "string" && d.receipt ? { receipt: d.receipt } : {}), ...(Array.isArray(d.lines) && d.lines.length ? { lines: d.lines.slice(0, 80).filter((l) => l && typeof l.name === "string" && n(l.price)).map((l) => ({ name: l.name, price: Number(l.price), ...(n(l.qty) && Number(l.qty) !== 1 ? { qty: Number(l.qty) } : {}), ...(typeof l.code === "string" && l.code ? { code: l.code } : {}) })) } : {}) } : null;
  if (k === "settings") return { key: "settings", item: { capital: Number(d.capital) || 0, income: Number(d.income) || 0, fixed: Number(d.fixed) || 0, city: typeof d.city === "string" && d.city.trim() ? d.city.trim() : "Астана", ...(d.payerRecentCount != null ? { payerRecentCount: Number(d.payerRecentCount) } : {}), ...(d.payerReminderDays != null ? { payerReminderDays: Number(d.payerReminderDays) } : {}), ...(d.payerAutoLink != null ? { payerAutoLink: d.payerAutoLink !== false } : {}), ...(d.monthStart != null ? { monthStart: Math.min(28, Math.max(1, Math.round(Number(d.monthStart)) || 1)) } : {}), ...(d.itemCat && typeof d.itemCat === "object" ? { itemCat: d.itemCat } : {}) }, id: r.id };
  const ok = { cycles: n(d.price) && n(d.every) && d.every >= 0 && typeof (d.last || d.first) === "string", goals: n(d.target) && n(d.saved) && n(d.months) && typeof d.start === "string",
    installments: typeof d.name === "string" && n(d.total) && d.total > 0 && n(d.months) && d.months >= 1 && n(d.paid) && /^\d{4}-\d{2}-\d{2}$/.test(d.start),
    wishes: typeof d.name === "string" && d.name.trim() && n(d.price) && d.price > 0,
    stock: n(d.qty), matches: Array.isArray(d.brands) && d.brands.length > 1, contribs: n(d.amount) && typeof d.goalId === "string",
    categories: typeof d.name === "string" && d.name.trim() && Array.isArray(d.subs ?? []), incomes: typeof d.name === "string" && d.name.trim() && n(d.amount) && d.amount > 0,
    items: typeof d.cycleId === "string" && n(d.cost) && /^\d{4}-\d{2}-\d{2}$/.test(d.time),
    debts: typeof d.who === "string" && n(d.total) && d.total > 0 && (d.dir === "in" || d.dir === "out") && Array.isArray(d.pays ?? []),
    accounts: typeof d.name === "string" && n(d.opening), transfers: n(d.amount) && d.amount > 0 && typeof d.from === "string" && typeof d.to === "string" && d.from !== d.to,
    products: typeof d.name === "string" && d.name.trim() && n(d.pack) && d.pack > 0, baskets: typeof d.name === "string" && Array.isArray(d.lines), groups: typeof d.name === "string" && Array.isArray(d.entries) }[k];
  return ok ? { id: r.id, ...d } : null;
}
const toRow = (k, e, settingsId) => {
  if (k === "settings") return { id: settingsId, app: APP_OF[k], data: { capital: e.capital, income: e.income, fixed: e.fixed, city: e.city, payerRecentCount: e.payerRecentCount, payerReminderDays: e.payerReminderDays, payerAutoLink: e.payerAutoLink, monthStart: e.monthStart } };
  const { id, ...data } = e;
  return { id, app: APP_OF[k], data: k === "tx" ? { ...data, currency: "KZT" } : data };
};

// Серверден келген жолдар + әлі жіберілмеген өзгерістер → жаңа күй (сервер негіз, кезектегі өзгеріс үстінен жазылады)
function mergePull(S, rows) {
  const next = { tx: [], cycles: [], items: [], categories: [], incomes: [], goals: [], installments: [], debts: [], wishes: [], stock: [], matches: [], contribs: [], accounts: [], transfers: [], products: [], baskets: [], groups: [] }, pend = new Map((S.pending || []).map((p) => [p.k + ":" + p.id, p.op]));
  let settings = null, settingsId = null;
  for (const r of rows) {
    const e = fromRow(r);
    if (!e) continue;
    if (e.key === "settings") { settings = e.item; settingsId = e.id; continue; }
    if (pend.get(KEY_OF[r.app] + ":" + e.id) === "del") continue;
    next[KEY_OF[r.app]].push(e);
  }
  for (const p of S.pending || []) { // кезектегі жазбалар сервер нұсқасын ауыстырады
    if (p.op !== "put" || p.k === "settings") continue;
    const local = S[p.k].find((x) => x.id === p.id);
    if (!local) continue;
    const i = next[p.k].findIndex((x) => x.id === p.id);
    if (i >= 0) next[p.k][i] = local; else next[p.k].push(local);
  }
  next.accounts.reverse(); // жолдар жаңадан ескіге келеді, ал шоттар ашылған ретімен тұрады
  const pendingSettings = (S.pending || []).some((p) => p.k === "settings");
  return { ...next, settings: settings && !pendingSettings ? { ...S.settings, ...settings } : S.settings, settingsId: settingsId || S.settingsId };
}

// ---- Цикл + Item ----
// Item: { id, cycleId, name, cost, amount, store, discount, note, receipt, txId, time, city }
const mean = (xs) => xs.length ? xs.reduce((t, x) => t + x, 0) / xs.length : 0;
const rounded = (n) => Math.round(n * 100) / 100;

// Төлем сомасы: соңғы 4 төлем — негізгі ұсыныс, барлық тарих — салыстыру үшін.
function payerStats(c, items, recentCount = 4) {
  const its = items.filter((i) => i.cycleId === c.id).sort((a, b) => a.time.localeCompare(b.time));
  const amounts = its.map((i) => Number(i.cost)).filter((x) => Number.isFinite(x) && x >= 0);
  const count = Math.max(1, Math.round(Number(recentCount) || 4));
  const recent = amounts.slice(-count);
  const gaps = its.slice(1).map((x, i) => daysBetween(its[i].time, x.time)).filter((g) => g > 0);
  const recentGaps = gaps.slice(-3);
  return {
    count: its.length,
    avgAll: rounded(mean(amounts)),
    avgRecent: rounded(mean(recent)),
    suggestedEvery: recentGaps.length ? Math.max(1, Math.round(mean(recentGaps))) : 0,
    last: its.at(-1)?.time || c.last || c.first || "",
  };
}

// Цикл-күн = сатып алулар арасындағы соңғы 3 аралықтың ұсынысы.
function recalcCycle(c, items, recentCount = 4) {
  const its = items.filter((i) => i.cycleId === c.id).sort((a, b) => a.time.localeCompare(b.time));
  if (!its.length) return c;
  const stats = payerStats(c, items, recentCount);
  c.first ||= its[0].time;
  c.last = stats.last;
  c.price = its[its.length - 1].cost;
  c.avgAll = stats.avgAll;
  c.avgRecent = stats.avgRecent;
  c.suggestedEvery = stats.suggestedEvery;
  // Ескі циклдер бұрынғыдай өздігінен есептеледі. Жаңа Төлемгердің бекітілген циклі өзгермейді.
  if (!c.intervalLocked && stats.suggestedEvery) c.every = stats.suggestedEvery;
  return c;
}
const cyclePrice = (c, items = null, recentCount = 4) => {
  const dynamic = items ? payerStats(c, items, recentCount).avgRecent : 0;
  return Number(dynamic || c.avgRecent || c.price || 0);
};
const perDay = (c) => (c.every > 0 ? cyclePrice(c) / c.every : 0); // баға тиімділігі, ₸/күн
// Ескі цикл (status жоқ) → бір бастапқы item; id цикл id-інен алынады, сондықтан екі құрылғыда да бірдей
const itemIdOf = (cid) => (cid[0] === "f" ? "e" : "f") + cid.slice(1);
function migrate(S) {
  let n = 0;
  for (const c of S.cycles) {
    c.type ||= "cycle";
    if (c.status) continue;
    c.status = "active"; c.alert = true; n++;
    S.items.push({ id: itemIdOf(c.id), cycleId: c.id, name: c.name, cost: c.price, amount: 1, store: "", discount: false, note: "", time: c.last, city: S.settings.city });
  }
  return n;
}
const lc = (s) => String(s).toLowerCase().replace(/\s+/g, " ").trim();
function matchCycle(name, cycles, store = "", code = "") {
  const a = lc(name), b = lc(store);
  if (code) { const byCode = cycles.find((c) => c.status !== "archived" && Array.isArray(c.codes) && c.codes.includes(code)); if (byCode) return byCode; } // штрих-код — ең сенімді сәйкестік
  if (a.length < 3 && b.length < 3) return null;
  const live = cycles.filter((c) => c.status !== "archived").filter((c) => lc(c.name).length >= 3);
  const byName = a.length >= 3 && live.find((c) => {
    const n = lc(c.name);
    return n === a || a.includes(n) || n.includes(a);
  });
  if (byName) return byName;
  return b.length >= 3 && live.find((c) => {
    if (c.status === "archived") return false;
    const n = lc(c.name);
    if (n.length < 3) return false;
    return n === b || b.includes(n) || n.includes(b);
  }) || null;
}
// Чек позициялары → цикл тауарлары мен санат бойынша жиындар
function groupReceipt(pos, cycles, fallbackCat = "Басқа", store = "") {
  const rows = pos.map((p) => { const c = matchCycle(p.name, cycles, store, p.code); return { ...p, cycleId: c?.id || "", category: normCat(c ? c.cat : p.category || fallbackCat), sub: c?.sub || p.sub || "" }; });
  const byCat = {};
  for (const r of rows) byCat[r.category] = (byCat[r.category] || 0) + r.price;
  return { rows, byCat };
}

// Қазіргі циклдің жалғыз күйі: төлем уақытына дейін — келесі төлем, мерзімі келсе — төленбеді.
function payerState(c, today) {
  if (c.every <= 0 || !cycleAnchor(c)) return { kind: "tracked", status: "tracked", next: "" };
  const next = nextBuy(c);
  return { kind: "cycle", status: next <= today ? "unpaid" : "upcoming", next };
}

// Тілек приоритеті — екі бөлек шкала (0–5): қажеттілік = онсыз келетін зиянның ауырлығы (Doyal–Gough), қалау = ықыластың күші.
// Қажеттілік басым (×3), қалау қосымша. Ескі тілектер (kind) шкалаға аударылады.
const wishScores = (w) => ({ need: w.need ?? (w.kind === "need" ? 4 : 0), want: w.want ?? (w.kind === "need" ? 0 : 3) });
const wishScore = (w) => { const x = wishScores(w); return 3 * x.need + x.want; };
const wishLevel = (w) => { const p = wishScore(w); return p >= 12 ? 0 : p >= 7 ? 1 : 2; }; // 0 жоғары, 1 орташа, 2 төмен
// ---- Себеттер мен топтар ----
// Өнім: { id, name, unit: "г"|"мл"|"дана", pack: орам көлемі, prices: { дүкен: орамның бағасы }, match: чектен іздейтін сөз }
// Себет: { id, name, lines: [{ product, qty }] } — qty өнімнің өлшемімен. Топ: { id, name, entries: [{ basket, times }] }
// Бір себет бірнеше топта бола алады. Баға жоқ болса, ойдан қойылмайды: missing санына түседі.
const BSTORES = [["sol", "Солнечный"], ["mag", "Magnum"], ["s3", "Үшінші дүкен"], ["chk", "Соңғы чек"]];
// Соңғы чектегі бір данасының бағасы (атауында match не name сөзі бар позиция)
function receiptPrice(p, tx) {
  const keys = [p.match, p.name].filter(Boolean).map(lc).filter((k) => k.length >= 3);
  let best = null;
  for (const t of tx) for (const l of t.lines || []) if (keys.some((k) => lc(l.name).includes(k)) && (!best || t.date > best.date)) best = { date: t.date, price: l.price / (l.qty || 1) };
  return best?.price ?? null;
}
const productPrice = (p, store, tx = []) => { const v = store === "chk" ? receiptPrice(p, tx) : p?.prices?.[store]; return Number(v) > 0 ? Number(v) : null; };
// → { дүкен: { sum, missing } }; бір жолдың құны = орам бағасы × qty / pack
function basketCost(b, products, tx = [], times = 1) {
  const byId = new Map(products.map((p) => [p.id, p])), out = {};
  for (const [st] of BSTORES) {
    const r = { sum: 0, missing: 0 };
    for (const l of b.lines) { const p = byId.get(l.product), v = productPrice(p, st, tx); if (v == null) r.missing++; else r.sum += v * l.qty / p.pack * times; }
    out[st] = r;
  }
  return out;
}
function groupCost(g, baskets, products, tx = []) { // missing — бағасы жоқ әртүрлі өнім саны (қайталанса бір рет)
  const bById = new Map(baskets.map((b) => [b.id, b])), pById = new Map(products.map((p) => [p.id, p])), out = {};
  for (const [st] of BSTORES) {
    const miss = new Set(); let sum = 0;
    for (const e of g.entries) for (const l of (e.times > 0 && bById.get(e.basket)?.lines) || []) { const p = pById.get(l.product), v = productPrice(p, st, tx); if (v == null) miss.add(l.product); else sum += v * l.qty / p.pack * e.times; }
    out[st] = { sum, missing: miss.size };
  }
  return out;
}
// Барлық бағасы бар дүкендердің ең арзаны; ешқайсысында толық баға болмаса — null
const cheapest = (cost) => BSTORES.map(([st]) => st).filter((st) => cost[st].missing === 0 && cost[st].sum > 0).sort((a, b) => cost[a].sum - cost[b].sum)[0] ?? null;
const FS = { BSTORES, receiptPrice, productPrice, basketCost, groupCost, cheapest, tagsOf, tagTotals, nearPrice, debtPaid, debtLeft, debtDone, DEBT, wishScores, wishScore, wishLevel, periodKey, periodRange, instMonthly, instLeft, instDone, instPay, instDue, instIn, recalcCycle, payerStats, payerState, cyclePrice, perDay, migrate, itemIdOf, matchCycle, groupReceipt, addDays, daysBetween, cycleDaysLeft, stockPct, nextBuy, brandMatch, goalSaved, goalsView, goalMonthly, forecast, normCat, monthTotals, balance, wallet, APP_OF, fromRow, toRow, mergePull };
if (typeof module !== "undefined") module.exports = FS;
