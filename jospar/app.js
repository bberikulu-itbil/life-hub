"use strict";
/* Jospar интерфейсі: Басты бет, Тапсырмалар (+ әдеттер), Мақсат (+ аналитика), Профиль. Деректер осы құрылғыда (localStorage), K2Life-қа кірсең бұлтпен синхрондалады; логика — core.js (JO). */
const KEY = "jospar.v1";
const DEF = { habits: [], logs: [], tasks: [], goals: [], challenges: [], pending: [], synced: false };
const LISTS = ["habits", "logs", "tasks", "goals", "challenges"];
const WD = ["жексенбі", "дүйсенбі", "сейсенбі", "сәрсенбі", "бейсенбі", "жұма", "сенбі"];
const MO = ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"];
let seg = "tasks", openId = null; // Тапсырмалар бетінің бөлімі және ашық әдет
const KIND = { good: "Жақсы әдеттер", bad: "Жаман әдеттер", neutral: "Бейтарап әдеттер" };
const ICONS = {
  flame: '<path d="M12 2c1 5-4 5-2 10 1-2 3-2 3-5 4 3 7 6 7 10a8 8 0 0 1-16 0c0-3 2-6 4-8-1 5 1 5 1 7 3-3 0-8 3-14z"/>',
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  tasks: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  user: '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  repeat: '<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>',
  play: '<polygon points="6 4 20 12 6 20 6 4"/>',
  pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>',
  up: '<polyline points="18 15 12 9 6 15"/>',
  down: '<polyline points="6 9 12 15 18 9"/>',
  plus: '<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>',
  minus: '<line x1="5" y1="12" x2="19" y2="12"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  edit: '<path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/>',
  chevron: '<path d="M9 18l6-6-6-6"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  activity: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  globe: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  award: '<circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/>',
  code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
  sun: '<circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/>',
  heart: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
};

let calMonth = "", calDate = "";
let S = structuredClone(DEF), selectedChallenge = "", challengeRun = -1, selectedGoal = "", tab = "home", habitDate = "", basketTab = "tasks", selectedHabit = "", habitOrigin = "home", selectedTask = "", taskOrigin = "home", goalTab = "goals";
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch { /* бұзылған жазба — бос күйден бастаймыз */ }
if (!S.synced) S.pending = []; // алғашқы синхронда барлығы қайта кезекке қойылады

let preferences = { name:"", avatar:"🌱", timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Qostanay", weekStart:1, textSize:"large" };
try { Object.assign(preferences, JSON.parse(localStorage.getItem("jospar.preferences") || "{}")); new Intl.DateTimeFormat("en", {timeZone:preferences.timeZone}).format(); } catch { preferences.timeZone = "Asia/Qostanay"; }
preferences.name = typeof preferences.name === "string" ? preferences.name : "";
preferences.avatar = typeof preferences.avatar === "string" ? preferences.avatar : "🌱";
preferences.weekStart = preferences.weekStart === 0 ? 0 : 1;
preferences.textSize = ["standard","large","extra"].includes(preferences.textSize) ? preferences.textSize : "large";
const dateParts = () => new Intl.DateTimeFormat("en-CA", {timeZone:preferences.timeZone, year:"numeric", month:"2-digit", day:"2-digit"}).formatToParts(new Date()).reduce((p,x) => (p[x.type]=x.value,p), {});
const localDate = dateParts;
// Күн барлық бетте профильдің уақыт белдеуімен бірдей есептеледі.
const today = () => { const p = localDate(); return `${p.year}-${p.month}-${p.day}`; };
const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { alert("Сақталмады: браузер жадына жазу мүмкін емес."); } };
let undoState = null, checkpoint = JSON.stringify(Object.fromEntries(LISTS.map(k => [k,S[k]])));
const save = () => { undoState = JSON.parse(checkpoint); persist(); checkpoint = JSON.stringify(Object.fromEntries(LISTS.map(k => [k,S[k]]))); render(); Sync.schedule(); };

// Әр өзгеріс кезекке түседі (бұлтқа жіберу үшін); n — кезектегі жазбаның бірегей нөмірі
let seq = Date.now();
function queue(k, id, op) { S.pending = S.pending.filter((p) => !(p.k === k && p.id === id)); S.pending.push({ k, id, op, n: ++seq }); }
function put(k, e) {
  const i = S[k].findIndex((x) => x.id === e.id);
  if (i < 0) S[k].push(e); else S[k][i] = e;
  queue(k, e.id, "put");
}
function rm(k, id) { S[k] = S[k].filter((x) => x.id !== id); queue(k, id, "del"); }

function h(tag, a = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a)) {
    if (k.startsWith("aria-") && typeof v === "boolean") { e.setAttribute(k,String(v)); continue; }
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kids.flat().filter((x) => x != null && x !== false));
  return e;
}
const ic = (n) => { const s = h("span", { class: "ic", "aria-hidden": "true" }); s.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[n]}</svg>`; return s; };
const sec = (title, ...body) => h("section", { class: "sec" }, h("header", {}, h("h2", {}, title)), ...body);
const empty = (t) => h("p", { class: "empty" }, t);

// Бір диалог — енгізу формалары үшін. fields: { name, label, type (text|number|time|textarea), value, options, optional, min, step }
function ask(title, fields, ok, onDel) {
  const form = h("form", { method: "dialog" }, h("h3", {}, title));
  const dlg = h("dialog", {}, form);
  const visibility = []; let more = null; // f.more: сирек қажет өрістер «Қосымша» ішінде жиналады
  for (const f of fields) {
    if (f.head) { const el = h("h4", { class: "form-head" }, f.head); form.append(el); visibility.push({ f, label: el, input: h("input", {}) }); continue; }
    if (f.type === "weekdays") {
      const selected = f.value?.length ? f.value : [0, 1, 2, 3, 4, 5, 6];
      const hidden = h("input", { type: "hidden", name: f.name, value: selected.join(",") });
      const buttons = [1, 2, 3, 4, 5, 6, 0].map((d) => h("button", { type: "button", "aria-pressed": selected.includes(d), onclick: (e) => {
        const values = hidden.value.split(",").filter(Boolean).map(Number);
        if (values.includes(d) && values.length === 1) return;
        const next = values.includes(d) ? values.filter((n) => n !== d) : [...values, d];
        hidden.value = next.join(","); e.currentTarget.setAttribute("aria-pressed", String(next.includes(d)));
      } }, ["Жс", "Дс", "Сс", "Ср", "Бс", "Жм", "Сб"][d]));
      form.append(h("fieldset", { class: "weekdays" }, h("legend", {}, f.label), hidden, h("div", {}, buttons)));
      continue;
    }
    if (f.type === "checks") { // бірнеше таңдау: басылған ретімен сақталады (челлендждегі әдеттердің реті)
      const hidden = h("input", { type: "hidden", name: f.name, value: (f.value || []).join(",") });
      const buttons = f.options.map(([v, t]) => h("button", { type: "button", "aria-pressed": (f.value || []).includes(v), onclick: (e) => {
        const values = hidden.value.split(",").filter(Boolean), on = values.includes(v), next = on ? values.filter((x) => x !== v) : [...values, v];
        hidden.value = next.join(","); e.currentTarget.setAttribute("aria-pressed", String(!on));
      } }, t));
      form.append(h("fieldset", { class: "checks" }, h("legend", {}, f.label), hidden, f.options.length ? h("div", {}, buttons) : h("p", { class: "muted" }, f.empty || "Таңдайтын ештеңе жоқ.")));
      continue;
    }
    if (f.type === "icons" || f.type === "colors") { // белгіше/түс торы: радио-батырмалар (бос мән — «таңдалмаған»)
      (f.more ? (more ??= h("details", { class: "more" }, h("summary", {}, "Қосымша"))) : form).append(h("fieldset", { class: f.type === "colors" ? "icon-grid color-grid" : "icon-grid" }, h("legend", {}, f.label), ...f.options.map(([k, t]) => h("label", { "aria-label": t, title: t, ...(f.type === "colors" ? { "data-c": k } : {}) }, h("input", { type: "radio", name: f.name, value: k, checked: k === (f.value ?? "") }), f.type === "colors" ? h("span", { class: "swatch" }) : ic(k || "minus")))));
      continue;
    }
    const input = f.options ? h("select", { name: f.name }, f.options.map(([v, t]) => h("option", { value: v }, t)))
      : f.type === "textarea" ? h("textarea", { name: f.name, rows: 4 }, f.value ?? "")
      : h("input", { name: f.name, type: f.type || "text", value: f.value ?? "", required: !f.optional, pattern: f.type ? null : "\\S.*", ...(f.type === "number" ? { min: f.min ?? 0, step: f.step ?? "any", inputmode: "numeric" } : {}) });
    if (f.options) input.value = f.value;
    const label = h("label", {}, f.label, input), box = f.more ? (more ??= h("details", { class: "more" }, h("summary", {}, "Қосымша"))) : form;
    box.append(label); visibility.push({f,label,input});
    if (f.quick) box.append(h("div", { class: "quick" }, f.quick.map(([t, v]) => h("button", { type: "button", onclick: () => { input.value = v; } }, t)))); // жылдам күн таңдау
  }
  if (more) form.append(more);
  const updateVisibility = () => {
    const mode = visibility.find(x=>x.f.name === "tracking")?.input.value;
    const kind = visibility.find(x=>x.f.name === "kind")?.input.value, per = visibility.find(x=>x.f.name === "per")?.input.value;
    for(const {f,label,input} of visibility) {
      const hidden = (f.modes && !f.modes.includes(mode)) || (f.kinds && !f.kinds.includes(kind)) || (f.perOnly && !per);
      label.hidden=Boolean(hidden);
      if(f.modes || f.kinds || f.perOnly) { if(hidden || f.optional) input.removeAttribute("required"); else input.setAttribute("required",""); }
    }
  };
  visibility.find(x=>x.f.name === "tracking")?.input.addEventListener("change",updateVisibility);
  visibility.find(x=>x.f.name === "kind")?.input.addEventListener("change",updateVisibility);
  visibility.find(x=>x.f.name === "per")?.input.addEventListener("change",updateVisibility);
  updateVisibility();
  form.append(h("div", { class: "end" },
    onDel && h("button", { type: "button", class: "ghost danger", onclick: () => { dlg.close(); onDel(); } }, "Өшіру"),
    h("button", { type: "button", class: "ghost", onclick: () => dlg.close() }, "Бас тарту"), h("button", { class: "primary" }, "Сақтау")));
  form.addEventListener("submit", e => { e.preventDefault(); if(ok(Object.fromEntries(new FormData(form))) !== false) dlg.close(); });
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

/* ---------- әрекеттер ---------- */
const selectedDay = () => selectedHabit && habitDate ? habitDate : today();
const dayLog = (hb) => JO.logOf(S, hb.id, selectedDay()) ?? { id: crypto.randomUUID(), habit: hb.id, date: selectedDay(), done: [], slip: false, resist: 0, count: 0 };
function edit(hb, fn) { const l = dayLog(hb); fn(l); put("logs", l); save(); return l; }

const lastMsg = {};
function toast(text, icon) {
  const el = document.getElementById("toast");
  el.replaceChildren(ic(icon), h("span", {}, text)); el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 3500);
}
function say(hb, kind) { // кінәлаусыз қолдау хабары; қатарынан бірдей мәтін шықпайды
  const vars = { n: JO.fightDays(S, hb, today().slice(0, 7)), best: JO.runs(S, hb, today()).best };
  const m = JO.pickMsg(kind === "slip" ? JO.SLIP : JO.RESIST, vars, lastMsg[kind]);
  lastMsg[kind] = m.i;
  toast(m.text, kind === "slip" ? "heart" : "shield");
}
const toggleStep = (hb, i) => edit(hb, (l) => { l.done = l.done.includes(i) ? l.done.filter((x) => x !== i) : [...l.done, i]; });
const slip = (hb) => { if (edit(hb, (l) => { l.slip = !l.slip; }).slip) say(hb, "slip"); };
const resist = (hb) => { edit(hb, (l) => { l.resist++; }); say(hb, "resist"); };
const tally = (hb, d) => edit(hb, (l) => { l.count = Math.max(0, l.count + d); });

/* ---------- Күнделік ---------- */
const timeLabel = (hb) => {
  if (!hb.time) return null;
  if (!hb.dur) return hb.time;
  const [hh, mm] = hb.time.split(":").map(Number), e = (hh * 60 + mm + hb.dur) % 1440;
  return `${hb.time}–${String(Math.floor(e / 60)).padStart(2, "0")}:${String(e % 60).padStart(2, "0")}`;
};
const dot = (cls, on) => h("span", { class: "dot " + (cls || "") }, on && ic(cls === "slip" ? "x" : "check"));
const HABIT_COLOR_NAMES = { "": "Әдепкі", blue: "Көк", green: "Жасыл", purple: "Күлгін", pink: "Қызғылт", red: "Қызыл", teal: "Көгілдір", amber: "Сары", gray: "Сұр" };
const habitMark = (hb) => (hb.icon || hb.color) && h("span", { class: "hmark", "data-c": hb.color || "" }, ic(hb.icon || "repeat"));
// Топ атауымен бөледі; топсыздар алдымен, олардың тақырыбы жоқ
const byGroup = (list, row) => [...new Set(list.map((x) => x.group || ""))].sort((a, b) => (a !== "") - (b !== "") || a.localeCompare(b, "kk")).flatMap((k) => [k ? h("h3", { class: "group" }, k) : null, ...list.filter((x) => (x.group || "") === k).map(row)]);
const main = (name, sub) => h("span", { class: "main" }, h("b", {}, name), sub && h("small", { class: "muted" }, sub));

const periodText = (hb, date) => { const p = JO.periodProgress(S, hb, date, preferences.weekStart); return `${hb.per === "week" ? "Осы аптада" : hb.per === "month" ? "Осы айда" : `Әр ${hb.times} күнде`} ${p.done}/${p.times}`; };
function streakBadge(hb, big=false) {
  if (hb.per) { const p = JO.periodProgress(S, hb, today(), preferences.weekStart); return h("span", { class: "streak-badge" + (p.done >= p.times ? " burning" : "") + (big ? " big" : ""), "aria-label": `${periodText(hb, today())}` }, ic("flame"), h("b", { class: "num" }, `${p.done}/${p.times}`)); }
  const n=JO.runs(S,hb,today()).cur, neutral=hb.kind === "neutral";
  return h("span",{class:"streak-badge"+(n>0 ? " burning":"")+(big ? " big":""),"aria-label":neutral ? "Бақылау әдеті: қатар есептелмейді" : `${n} күн қатарынан`,title:neutral ? "Бұл әдетте тек мөлшер есептеледі" : `Қазіргі қатар: ${n} күн`},ic("flame"),h("b",{class:"num"},neutral ? "—":n));
}

function openHabit(hb) { selectedTask=""; habitOrigin = tab; selectedHabit = hb.id; habitDate = today(); render(); document.getElementById("view").scrollTop = 0; }
function closeHabit() { selectedHabit = ""; habitDate = ""; tab = habitOrigin; render(); }
// Тізімнен бірден орындау: белгілеу, +мөлшер немесе таймер; күрделі әдет (қадамдар, сүрінуді бақылау) — бет арқылы
function quickAction(hb, date, l, st, mode) {
  const done = st === "done" && hb.kind === "good", btn = (icon, label, fn, cls = "") => h("button", { class: "qa " + cls, "aria-label": label, "aria-pressed": cls === "on" ? "true" : null, onclick: fn }, ic(icon));
  const open = () => openHabit(hb);
  if (hb.kind === "good" && mode === "check") return btn("check", `${hb.name}: ${done ? "белгіні алу" : "орындау"}`, () => editAt(hb, date, (lg) => { lg.done = lg.done.includes(0) ? lg.done.filter((x) => x !== 0) : [...lg.done, 0]; }), done ? "on" : "");
  if (hb.kind === "good" && ["counter", "timer"].includes(mode) && !done) {
    if (mode === "counter") return btn("plus", `${hb.name}: +${hb.increment || 1}`, () => writeMeasure(hb, habitMeasure(hb), date, measureValue(hb, habitMeasure(hb), date) + (hb.increment || 1)));
    const active = runningTimer?.habit === hb.id && runningTimer?.step === "$habit" && runningTimer?.date === date;
    return btn(active ? "pause" : "play", `${hb.name}: таймер ${active ? "кідірту" : "бастау"}`, () => active ? stopTimer() : startTimer(hb, habitMeasure(hb), date), active ? "on" : "");
  }
  if (hb.kind === "neutral") return btn("plus", `${hb.name}: +1`, () => tally(hb, 1));
  return h("button", { class: "qa" + (done ? " on" : st === "slip" ? " slip" : ""), "aria-label": `${hb.name}: ашу`, onclick: open }, done ? ic("check") : st === "slip" ? ic("x") : h("span", { class: "qa-n num" }, hb.kind === "good" && hb.steps?.length ? `${l?.done?.length || 0}/${hb.steps.length}` : ""));
}
function dayRow(hb, detail = false) {
  const t = selectedDay(), l = JO.logOf(S, hb.id, t), st = JO.dayStatus(hb, l), r = JO.runs(S, hb, t), tl = timeLabel(hb);
  if (!detail) {
    const mode=JO.trackingOf(hb);
    const sub = [mode === "steps" && hb.measures?.length ? `${hb.measures.filter(step => (l?.values?.[step.id] || 0) >= step.target).length}/${hb.measures.length} қадам` : ["timer","counter"].includes(mode) ? `${mode === "timer" ? clockText(l?.count || 0) : numberText(l?.count || 0)} / ${mode === "timer" ? clockText(hb.target || 0) : hb.target} ${mode === "timer" ? "" : hb.unit || ""}` : hb.kind === "bad" ? (l?.slip ? "Сүрінді" : "Бақылауда") : st === "done" ? "Орындалды" : "Орындау керек", tl || "", hb.per && periodText(hb, t)].filter(Boolean).join(" · ");
    return h("div", { class: "habit habit-overview" }, quickAction(hb, t, l, st, mode),
      h("button", { class: "line", onclick: () => openHabit(hb), "aria-label": `${hb.name}: әдет бетін ашу` }, habitMark(hb), main(hb.name, sub), streakBadge(hb), ic("chevron")));
  }
  const mode=JO.trackingOf(hb);
  if(hb.kind === "good" && hb.tracking && ["timer","counter"].includes(mode)) return measureRow(hb,habitMeasure(hb),t);
  if(hb.kind === "good" && hb.tracking === "check") return h("button",{class:"line","aria-pressed":st === "done",onclick:()=>toggleStep(hb,0)},dot(st === "done" ? "on":"",st === "done"),main(hb.name,st === "done" ? "Орындалды":"Белгілеу"));
  if(hb.kind === "good" && hb.tracking === "steps" && !hb.steps.length && !hb.measures?.length) return empty("Әзірге қадам жоқ. Төмендегі «Қадам қосу» батырмасын басыңыз.");
  let body;
  if (hb.kind === "good" && hb.measures?.length) return h("div", {class:"measured-habit"}, ...hb.measures.map(step => measureRow(hb,step,t)),
    ...hb.steps.map((step,i) => h("button", {class:"step", "aria-pressed":l?.done?.includes(i) || false, onclick:() => toggleStep(hb,i)}, dot(l?.done?.includes(i) ? "on" : "",l?.done?.includes(i)),step)),
    !hb.tracking && hb.target > 0 && h("button", {onclick:() => ask("Жалпы нәтиже", [{name:"count",label:`${hb.target} ${hb.unit || ""}`,type:"number",min:0,value:l?.count || 0}],v => edit(hb,log => {log.count=Number(v.count);} ))}, `${l?.count || 0}/${hb.target} ${hb.unit || ""}`));
  if (hb.kind === "good" && hb.target > 0) {
    const value = l?.count || 0, d = new Set(l?.done);
    body = [h("div", { class: "line" }, dot(st === "done" ? "on" : "", st === "done"), main(hb.name, `${value} / ${hb.target} ${hb.unit || ""}`)),
      bar(Math.min(100, Math.round(value / hb.target * 100))),
      h("div", { class: "quantity-actions" }, h("button", { "aria-label": `Азайту: ${hb.name}`, onclick: () => tally(hb, -1) }, ic("minus")),
        h("button", { class: "primary", onclick: () => tally(hb, 1) }, ic("plus"), `1 ${hb.unit || "рет"}`),
        h("button", { onclick: () => ask("Нәтижені енгізу", [{ name: "count", label: hb.unit || "Нәтиже", type: "number", min: 0, value }], v => edit(hb, log => { log.count = Number(v.count); })) }, "Нәтиже")),
      h("div", { class: "steps" }, hb.steps.map((step, i) => h("button", { class: "step", "aria-pressed": d.has(i), onclick: () => toggleStep(hb, i) }, dot(d.has(i) ? "on" : "", d.has(i)), step)))];
  } else if (hb.kind === "good") {
    const done = st === "done", d = new Set(l?.done), n = hb.steps.length, streak = r.cur ? `Серия: ${r.cur} күн` : "";
    if (!n) body = [h("button", { class: "line", "aria-pressed": done, onclick: () => toggleStep(hb, 0) }, dot(done ? "on" : "", done), main(hb.name, streak))];
    else body = [h("div", { class: "line" }, dot(done ? "on" : "", done), main(hb.name, [`${[...d].filter((i) => i < n).length}/${n}`, streak].filter(Boolean).join(" · "))),
      h("div", { class: "steps" }, hb.steps.map((s, i) => h("button", { class: "step", "aria-pressed": d.has(i), onclick: () => toggleStep(hb, i) }, dot(d.has(i) ? "on" : "", d.has(i)), s)))];
  } else if (hb.kind === "bad") {
    const slipped = st === "slip";
    body = [h("div", { class: "line" }, dot(slipped ? "slip" : "on", true), main(hb.name, `Серия: ${r.cur} күн · Күрес күндері: ${JO.fightDays(S, hb)}`), h("span", { class: "chip " + (slipped ? "bad" : "ok") }, slipped ? "Сүрінді" : t === today() ? "Бақылауда" : "Орындалды")),
      h("div", { class: "acts" }, h("button", { class: "primary", onclick: () => resist(hb) }, ic("shield"), "Шыдадым" + (l?.resist ? ` · ${l.resist}` : "")),
        h("button", { onclick: () => slip(hb) }, slipped ? "Сүріндім дегенді қайтару" : "Сүріндім"))];
  } else {
    body = [h("div", { class: "line" }, main(hb.name, "Бүгін"), h("button", { class: "sm", "aria-label": `Азайту: ${hb.name}`, onclick: () => tally(hb, -1) }, ic("minus")),
      h("span", { class: "count num" }, l?.count || 0), h("button", { class: "sm", "aria-label": `Көбейту: ${hb.name}`, onclick: () => tally(hb, 1) }, ic("plus")))];
  }
  return h("div", { class: "habit" }, tl && h("div", { class: "when" }, tl), h("div", { class: "body" }, body));
}

const dshort = (s) => `${Number(s.slice(8))} ${MO[Number(s.slice(5, 7)) - 1]}`;
const goalName = (t) => S.goals.find((g) => g.id === t.goal)?.title;
const toggleTask = (t) => { put("tasks",JO.toggleTaskState(t,today())); save(); };
const late = (t) => !t.done && t.due !== "" && t.due < today();
const bar = (p) => h("div", { class: "bar", "aria-label": "Орындалу прогресі", role: "progressbar", "aria-valuenow": p, "aria-valuemin": 0, "aria-valuemax": 100 }, h("i", { style: `width:${p}%` }));

// Басты беттегі тапсырма жолы: мерзімі өткені уақыт блогына емес, «Күні бойы» тізімінің басына түседі
function dayTask(t) {
  const tl=timeLabel(t);
  return h("div",{class:"habit"},tl && h("div",{class:"when"},tl),h("div",{class:"body"},taskLine(t)));
}

function planPicker() {
  const t = today(), list = h("div", {}), title = h("h3", { tabindex: "-1" }, "Жоспарға қосу");
  const dlg = h("dialog", { class: "add-sheet" }, h("div", { class: "sheet-heading" }, title, h("button", { class: "ghost sm", "aria-label": "Жабу", onclick: () => dlg.close() }, ic("x"))),
    h("p", { class: "muted" }, "Қоржыннан таңда: тапсырманың күні бүгінге ауысады."), list,
    h("div", { class: "end" }, h("button", { class: "primary", onclick: () => { dlg.close(); taskForm({ due: t }); } }, ic("plus"), "Жаңа тапсырма")));
  const draw = () => {
    const items = S.tasks.filter((x) => !x.done && x.due !== t).sort((a, b) => (a.due || "").localeCompare(b.due || "") || a.title.localeCompare(b.title)); // күнсіздер бірінші
    list.replaceChildren(...(items.length ? items.map((x) => h("button", { class: "menu", onclick: () => { put("tasks", { ...x, due: t }); save(); draw(); } },
      main(x.title, [x.due ? dshort(x.due) : "Күнсіз", x.time, goalName(x)].filter(Boolean).join(" · ")), ic("plus"))) : [empty("Қоржында жоспарлайтын тапсырма жоқ.")]));
  };
  draw(); dlg.addEventListener("close", () => dlg.remove()); document.body.append(dlg); dlg.showModal(); title.focus();
}

// Жоспаргердегі ортақ тізім: әдепкіде тапсырмалар, соңында әдеттер; ретті пайдаланушы ↑ ↓ арқылы өзгертеді
let reorderMode = false, homeOrder = [];
try { homeOrder = JSON.parse(localStorage.getItem("jospar.order") || "[]").filter((x) => typeof x === "string"); } catch {}
function ordered(items) {
  const pos = new Map(homeOrder.map((id, i) => [id, i])), saved = items.filter((x) => pos.has(x.e.id)).sort((a, b) => pos.get(a.e.id) - pos.get(b.e.id));
  return [...saved, ...items.filter((x) => !pos.has(x.e.id))]; // жаңа істер соңына түседі, ретін өзгерткенше әдепкі бойынша
}
function moveItem(items, i, d) {
  const j = i + d; if (j < 0 || j >= items.length) return;
  const ids = items.map((x) => x.e.id); [ids[i], ids[j]] = [ids[j], ids[i]];
  homeOrder = [...ids, ...homeOrder.filter((id) => !ids.includes(id))];
  try { localStorage.setItem("jospar.order", JSON.stringify(homeOrder.slice(0, 500))); } catch {}
  render();
}
// Компьютерде тінтуірмен сүйреу: Бүгін тізімінде ретін өзгерту, «Күні жоқ істер» ↔ «Бүгін» арасында жылжыту (күні өзгереді)
let drag = null;
const canDrag = () => typeof matchMedia === "function" && matchMedia("(hover:hover) and (pointer:fine)").matches;
const clearDrop = () => document.querySelectorAll?.(".drop-before,.drop-after,.drop-target,.dragging").forEach((x) => x.classList.remove("drop-before", "drop-after", "drop-target", "dragging"));
function dragItem(k, e, row) {
  if (!canDrag()) return row;
  const w = h("div", { class: "drag-item", draggable: "true" }, row);
  w.addEventListener("dragstart", (ev) => { drag = { k, id: e.id, done: Boolean(e.done) }; ev.dataTransfer.setData("text/plain", e.id); ev.dataTransfer.effectAllowed = "move"; w.classList.add("dragging"); });
  w.addEventListener("dragend", () => { drag = null; clearDrop(); });
  return w;
}
function dropToday(items, beforeId, t) {
  const d = drag; drag = null; clearDrop();
  if (!d || d.id === beforeId) return;
  if (!items.some((x) => x.e.id === d.id)) { const task = d.k === "t" && S.tasks.find((x) => x.id === d.id); if (!task) return; put("tasks", { ...task, due: t, time: "", dur: 0 }); save(); }
  const ids = items.map((x) => x.e.id).filter((id) => id !== d.id), at = beforeId ? ids.indexOf(beforeId) : -1;
  ids.splice(at < 0 ? ids.length : at, 0, d.id);
  homeOrder = [...ids, ...homeOrder.filter((id) => !ids.includes(id))];
  try { localStorage.setItem("jospar.order", JSON.stringify(homeOrder.slice(0, 500))); } catch {}
  render();
}
function looseList(loose) {
  const s = h("section", { class: "sec loose" + (loose.length ? "" : " empty") }, h("header", { class: "row" }, h("h2", {}, loose.length ? `Күні жоқ істер · ${loose.length}` : "Күні жоқ істер")),
    ...loose.map((x) => dragItem("t", x, taskLine(x))), h("p", { class: "muted helper drag-hint" }, "Бүгінге сүйреп апарыңыз"), quickTask(""));
  s.addEventListener("dragover", (ev) => { if (drag?.k === "t" && !drag.done) { ev.preventDefault(); s.classList.add("drop-target"); } });
  s.addEventListener("dragleave", (ev) => { if (!s.contains(ev.relatedTarget)) s.classList.remove("drop-target"); });
  s.addEventListener("drop", (ev) => { ev.preventDefault(); const d = drag; drag = null; clearDrop(); const task = d?.k === "t" && !d.done && S.tasks.find((x) => x.id === d.id); if (task && task.due) { put("tasks", { ...task, due: "", time: "", dur: 0 }); save(); } });
  return s;
}
function todayList(tasks, habits, t) {
  const items = ordered([...tasks.map((e) => ({ k: "t", e })), ...habits.map((e) => ({ k: "h", e }))]);
  const row = (x, i) => { const r = x.k === "t" ? taskLine(x.e) : dayRow(x.e); if (!reorderMode) { const w = dragItem(x.k, x.e, r); w.addEventListener?.("dragover", (ev) => { if (!drag || drag.id === x.e.id) return; ev.preventDefault(); const after = ev.clientY > w.getBoundingClientRect().top + w.offsetHeight / 2; w.classList.toggle("drop-after", after); w.classList.toggle("drop-before", !after); });
      w.addEventListener?.("dragleave", () => w.classList.remove("drop-before", "drop-after"));
      w.addEventListener?.("drop", (ev) => { ev.preventDefault(); ev.stopPropagation(); const after = ev.clientY > w.getBoundingClientRect().top + w.offsetHeight / 2; dropToday(items, after ? items[i + 1]?.e.id ?? null : x.e.id, t); }); return w; } return h("div", { class: "reorder-item" }, r, h("div", { class: "move" },
    h("button", { class: "ghost sm", disabled: i === 0, "aria-label": `${x.e.title || x.e.name}: жоғары`, onclick: () => moveItem(items, i, -1) }, ic("up")),
    h("button", { class: "ghost sm", disabled: i === items.length - 1, "aria-label": `${x.e.title || x.e.name}: төмен`, onclick: () => moveItem(items, i, 1) }, ic("down")))); };
  const s = h("section", { class: "sec" + (reorderMode ? " reordering" : "") }, h("header", { class: "row" }, h("h2", {}, items.length ? `Бүгін · ${items.length}` : "Бүгін"),
    items.length > 1 && h("button", { class: "ghost sm reorder-toggle", "aria-pressed": reorderMode, onclick: () => { reorderMode = !reorderMode; render(); } }, reorderMode ? "Дайын" : "Реттеу")),
    ...items.map(row), quickTask(t));
  s.addEventListener("dragover", (ev) => { if (drag) { ev.preventDefault(); s.classList.add("drop-target"); } });
  s.addEventListener("dragleave", (ev) => { if (!s.contains(ev.relatedTarget)) s.classList.remove("drop-target"); });
  s.addEventListener("drop", (ev) => { ev.preventDefault(); dropToday(items, null, t); });
  return s;
}
function home() {
  const t=today(),d=new Date(t+"T12:00:00"), habits=S.habits.filter(hb=>JO.dueOn(S,hb,t,preferences.weekStart)).sort((a,b)=>(a.time || "99").localeCompare(b.time || "99"));
  const tasks=S.tasks.filter(x=>JO.todayTask(x,t)).sort((a,b)=>Number(a.done)-Number(b.done)||(a.time || "99").localeCompare(b.time || "99"));
  const loose=S.tasks.filter(x=>!x.due && !x.done); // күнсіз істер бүгінгі санға кірмейді, бірақ көзден таса қалмайды
  const goods=habits.filter(hb=>hb.kind === "good"), done=goods.filter(hb=>JO.dayStatus(hb,JO.logOf(S,hb.id,t)) === "done").length+tasks.filter(x=>x.done).length,total=goods.length+tasks.length;
  return [h("h1",{},"Жоспаргер"),h("p",{class:"muted sub"},`${d.getDate()} ${MO[d.getMonth()]}, ${WD[d.getDay()]}`),viewSwitch("home"),
    total>0 && h("section",{class:"sec today-summary"},h("div",{class:"summary-heading"},h("span",{class:"eyebrow"},"Бүгін орындалды"),h("strong",{class:"summary-number num"},`${done}`,h("span",{class:"muted"},` / ${total}`))),bar(Math.round(done/total*100)),h("p",{class:"muted"},done === total ? "Бүгінгі жоспар орындалды ✓" : `${total-done} іс қалды. Бір қадамнан бастаңыз.`)),
    h("button",{class:"add-plan",onclick:planPicker},ic("plus"),"Жоспарға қосу"),
    challengesToday(t),
    todayList(tasks,habits,t),
    looseList(loose),
    !habits.length && !tasks.length && !loose.length && empty("Бүгінгі жоспарыңыз бос. Төмендегі «+» арқылы алғашқы ісіңізді қосыңыз.")];
}

const GOAL_ICON_NAMES = { target: "Нысана", book: "Кітап", briefcase: "Жұмыс", activity: "Денсаулық", star: "Жұлдыз", globe: "Тіл, әлем", award: "Жетістік", heart: "Жүрек", home: "Үй", flame: "Жалын", code: "Код", sun: "Күн" };
const WEIGHTS = [["1", "1 · жеңіл"], ["2", "2"], ["3", "3 · орташа"], ["4", "4"], ["5", "5 · маңызды"], ["0", "0 · міндетті емес, ұпай бермейді"]];
/* ---------- Әдеттер ---------- */
function habitForm(hb) {
  if(hb?.id && runningTimer?.habit === hb.id) stopTimer();
  ask(hb?.id ? "Әдетті өзгерту" : "Жаңа әдет", [
    { name: "name", label: "Атауы", value: hb?.name },
    { name: "kind", label: "Түрі", options: [["good", "Жақсы · қалыптастыру"], ["bad", "Жаман · арылу"], ["neutral", "Бейтарап · бақылау"]], value: hb?.kind ?? "good" },
    { head: "Қашан?" },
    { name: "per", label: "Қайталану", kinds: ["good"], options: [["", "Күн сайын не таңдалған күндер"], ["week", "Аптасына бірнеше рет"], ["month", "Айына бірнеше рет"], ["days", "Бірнеше күн сайын"]], value: hb?.per || "" },
    { name: "times", label: "Саны · аптасына/айына — рет, «күн сайын» — күн", type: "number", min: 1, step: 1, kinds: ["good"], perOnly: true, value: hb?.times || 1 },
    { name: "days", label: "Қай күндері қайталанады?", type: "weekdays", value: hb?.days },
    { name: "time", label: "Басталу уақыты", type: "time", optional: true, value: hb?.time },
    { name: "dur", label: "Ұзақтығы, минут", type: "number", optional: true, min: 0, step: 1, value: hb?.dur || "" },
    { head: "Қалай өлшенеді?", kinds: ["good"] },
    { name:"tracking", label:"Өлшеу тәсілі", kinds:["good"], options:[["check","Белгілеу"],["timer","Таймер"],["counter","Санақ"],["steps","Қадамдар"]], value:JO.trackingOf(hb || {}) },
    { name: "target", label: "Күндік меже · таймерге секундпен (1 мин = 60)", type: "number", min: 0.001, modes:["timer","counter"], kinds:["good"], value: hb?.target || 1 },
    { name: "unit", label: "Өлшем бірлігі: бет, км, л, рет…", optional: true, modes:["counter"], kinds:["good"], value: hb?.unit },
    { name:"increment",label:"Бір басқанда қосылатын мөлшер",type:"number",min:0.001,modes:["counter"],kinds:["good"],value:hb?.increment || 1 },
    { name: "pass", label: "Орындалды деп саналады", options: [["1", "Мақсатқа жетсе"], ["0.8", "80% жетсе"], ["0", "Кемі бір жазба болса"]], modes: ["timer", "counter"], kinds: ["good"], value: String(hb?.pass ?? 1), more: true },
    { name: "steps", label: "Қарапайым қадамдар: әр жолға біреу. Таймер мен санақты әдет ішіндегі «Қадам қосу» арқылы қосыңыз", type: "textarea", optional:true, modes:["steps"], kinds:["good"], value: hb?.steps?.join("\n") },
    { name: "current", label: "Бүгінгі нәтиже · таймерге секундпен", type: "number", optional: true, modes:["timer","counter"], kinds:["good"], min: 0, value: hb?.id ? JO.logOf(S, hb.id, today())?.count || "" : "" },
    ...(S.challenges.length ? [{ name: "challenges", label: "Челлендждер · бірнешеуін таңдауға болады", type: "checks", options: S.challenges.map((c) => [c.id, c.name]), value: hb?.id ? JO.habitChallenges(S, hb.id).map((c) => c.id) : [] }] : []),
    { name: "group", label: "Топ: Таңертең, Спорт…", optional: true, value: hb?.group, more: true, quick: [...new Set(S.habits.map((x) => x.group).filter(Boolean))].map((g) => [g, g]) },
    { name: "icon", label: "Белгіше", type: "icons", options: [["", "Белгісіз"], ...JO.GOAL_ICONS.map((k) => [k, GOAL_ICON_NAMES[k]])], value: hb?.icon ?? "", more: true },
    { name: "color", label: "Түс", type: "colors", options: Object.entries(HABIT_COLOR_NAMES), value: hb?.color ?? "", more: true },
    { name: "goal", label: "Қай мақсатқа көмектеседі?", options: [["", "Мақсатсыз"], ...S.goals.map((g) => [g.id, g.title])], value: hb?.goal || "", more: true },
    { name: "w", label: "Салмағы · профильдегі ұпайға әсері", options: WEIGHTS, value: String(hb?.w ?? 1), more: true },
  ], (v) => {
    const id = hb?.id ?? crypto.randomUUID();
    put("habits", { ...hb, id, tracking:v.tracking, pass:["0","0.8"].includes(v.pass) ? Number(v.pass) : 1, per: v.kind === "good" && v.per ? v.per : "", times: v.kind === "good" && v.per ? Math.min({ week: 7, month: 31, days: 365 }[v.per], Math.max(1, Math.round(Number(v.times)) || 1)) : 0, increment:Math.max(0.001,Number(v.increment) || 1), target: Math.max(0, Number(v.target) || 0), unit:v.tracking === "timer" ? "сек" : v.unit.trim(), name:v.name.trim(), kind:v.kind, steps: v.kind === "good" ? v.steps.split("\n").map((s) => s.trim()).filter(Boolean) : [],
      days: [...new Set(v.days.split(/[,\s]+/).filter(Boolean).map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))], goal: v.goal || "", group: v.group.trim().slice(0, 30), icon: v.icon || "", color: v.color || "", time: v.time || "", dur: Math.round(Number(v.dur)) || 0, w: Number(v.w), created: hb?.created ?? today() });
    if (v.challenges !== undefined) JO.setHabitChallenges(S, id, v.challenges.split(",").filter(Boolean)).forEach((c) => put("challenges", c));
    const log = JO.logOf(S, id, today()) || { id: crypto.randomUUID(), habit: id, date: today(), done: [], slip: false, resist: 0, count: 0 };
    if (["timer","counter"].includes(v.tracking) && Number(v.current) !== log.count) { log.count = Math.max(0, Number(v.current) || 0); put("logs", log); }
    save();
  }, hb?.id && (() => {
    if (!confirm(`«${hb.name}» және оның тарихы өшіріледі. Жалғастыру ма?`)) return;
    if(runningTimer?.habit === hb.id) stopTimer();
    S.logs.filter((l) => l.habit === hb.id).forEach((l) => rm("logs", l.id));
    JO.setHabitChallenges(S, hb.id, []).forEach((c) => put("challenges", c)); // челлендждерден де алынады
    rm("habits", hb.id); save();
  }));
}

function habitRow(hb) {
  const mode=JO.trackingOf(hb), label=hb.state === "archived" ? "Архивте" : hb.state === "paused" ? "Кідіртілген" : hb.days?.length && hb.days.length<7 ? hb.days.map(d=>WD[d].slice(0,2)).join(", ") : "Күн сайын";
  return h("div",{class:"row habit-overview"},h("button",{class:"line",onclick:()=>openHabit(hb)},habitMark(hb),main(hb.name,[label,["timer","counter"].includes(mode) && `${hb.target} ${hb.unit || "рет"}`].filter(Boolean).join(" · ")),streakBadge(hb),ic("chevron")));
}

/* Әдет күнтізбесі: өткен күнді түзетуге болады, келешек белгіленбейді. */
function habitsPage() {
  const t = today(), date = habitDate || t;
  const active = S.habits.filter((hb) => JO.dueOn(S, hb, date, preferences.weekStart));
  const good = active.filter((hb) => hb.kind === "good");
  const done = good.filter((hb) => JO.dayStatus(hb, JO.logOf(S, hb.id, date)) === "done").length;
  return [h("div", { class: "page-heading" }, h("div", {}, h("h1", {}, "Әдеттер"), h("p", { class: "muted sub" }, "Кішкентай әрекет. Күн сайынғы ілгерілеу.")), h("button", { class: "primary", onclick: () => habitForm() }, ic("plus"), "Әдет қосу")),
    sec("Күнделік", h("div", { class: "date-toolbar" }, h("button", { "aria-label": "Алдыңғы күн", onclick: () => { habitDate = JO.addDays(date, -1); render(); } }, "←"), h("input", { type: "date", value: date, max: t, "aria-label": "Әдеттер күні", onchange: (e) => { if (e.target.value && e.target.value <= t) { habitDate = e.target.value; render(); } } }), h("button", { disabled: date >= t, "aria-label": "Келесі күн", onclick: () => { habitDate = JO.addDays(date, 1); render(); } }, "→"), h("button", { class: "ghost", onclick: () => { habitDate = t; render(); } }, "Бүгін")),
      h("p", { class: "num" }, `${done}/${good.length} жақсы әдет орындалды`), good.length > 0 && bar(Math.round(done / good.length * 100)),
      ...byGroup(active, hb => dayRow(hb)), !active.length && empty("Бұл күнге жоспарланған әдет жоқ.")),
    sec("Менің әдеттерім", h("p", { class: "muted calendar-hint" }, "Соңғы 28 күн · күнді басып, жазбаны өзгертіңіз"),
      ...byGroup(S.habits.filter(hb => !selectedHabit || hb.id === selectedHabit), (hb) => {
        const rate = JO.rate(S, hb, t), run = JO.runs(S, hb, t);
        return h("div", { class: "habit-card" }, habitRow(hb),
          h("small", { class: "muted" }, `${hb.days?.length ? hb.days.map((d) => WD[d]).join(", ") : "Күн сайын"} · Ең ұзақ қатар: ${run.best} күн`),
          rate && h("p", { class: "muted" }, `30 күн: ${rate.done}/${rate.total} · ${rate.total ? Math.round(rate.done / rate.total * 100) : 0}%`),
          h("div", { class: "habit-calendar", "aria-label": "Соңғы 28 күн" }, Array.from({ length: 28 }, (_, i) => {
            const d = JO.addDays(t, i - 27), planned = JO.scheduled(hb, d), log = JO.logOf(S, hb.id, d);
            const st0 = !planned ? "off" : hb.kind === "bad" && d === t && !log?.slip ? "todo" : JO.dayStatus(hb, log), status = st0 === "todo" && log?.count > 0 ? "partial" : st0; // жартылай: жазба бар, межеге жетпеген
            return h("button", { class: "calendar-day " + status + (d === date ? " selected" : ""), "aria-pressed": d === date, title: `${d}: ${!planned ? "Жоспар жоқ" : status === "done" ? "Орындалды" : "Күнді ашу"}`, "aria-label": `${hb.name}, ${d}`, onclick: () => { habitDate = d; selectedHabit = hb.id; render(); } }, h("small", {}, ["Жс", "Дс", "Сс", "Ср", "Бс", "Жм", "Сб"][new Date(d + "T12:00:00Z").getUTCDay()]), h("span", {}, Number(d.slice(8))));
          })));
      }), !S.habits.length && empty("Алғашқы әдетіңізді қосыңыз."))];
}

/* ---------- Тапсырмалар ---------- */
function taskForm(t) {
  const d = today();
  ask(t?.id ? "Тапсырманы өзгерту" : "Жаңа тапсырма", [
    { name: "title", label: "Тапсырма", value: t?.title },
    { name: "due", label: "Күні · бос қалдырсаң, қоржында күнсіз тұрады", type: "date", optional: true, value: t ? t.due : "", quick: [["Бүгін", d], ["Ертең", JO.addDays(d, 1)], ["Күнсіз", ""]] },
    { name: "time", label: "Басталу уақыты (күні болса ғана)", type: "time", optional: true, value: t?.time, more: true },
    { name: "dur", label: "Ұзақтығы, минут", type: "number", optional: true, min: 0, step: 1, value: t?.dur || "", more: true },
    { name: "goal", label: "Мақсат", options: [["", "Мақсатсыз"], ...S.goals.map((g) => [g.id, g.title])], value: t?.goal ?? "", more: true },
    { name: "w", label: "Салмағы · профильдегі ұпайға әсері", options: WEIGHTS, value: String(t?.w ?? 1), more: true },
  ], (v) => {
    put("tasks", { ...t, id: t?.id ?? crypto.randomUUID(), title: v.title.trim(), goal: v.goal || "", due: v.due || "", time: v.due ? v.time || "" : "", dur: v.due && v.time ? Math.round(Number(v.dur)) || 0 : 0, w: Number(v.w), done: t?.done ?? false, doneAt: t?.doneAt ?? "" });
    save();
  }, t?.id && (() => { if (!confirm(`«${t.title}» өшіру ме?`)) return; rm("tasks", t.id); save(); }));
}

// Тізім соңындағы жолға жазып Enter басса — тапсырма бірден қосылады (форма ашылмайды), келесісін жазуға болады
let quickFocus = null;
function quickTask(due) {
  const input = h("input", { class: "quick-input", type: "text", maxlength: 200, placeholder: "Жаңа тапсырма", enterkeyhint: "done", autocomplete: "off", "aria-label": due ? "Жаңа тапсырма · бүгінге" : "Жаңа тапсырма · күнсіз", "data-due": due });
  input.addEventListener("keydown", (e) => {
    const title = input.value.trim();
    if (e.key !== "Enter" || e.isComposing) return;
    e.preventDefault();
    if (!title) return;
    put("tasks", { id: crypto.randomUUID(), title, goal: "", due, time: "", dur: 0, w: 1, done: false, doneAt: "" });
    quickFocus = due; save();
  });
  return h("div", { class: "row quick-task" }, h("span", { class: "qt-dot", "aria-hidden": "true" }), input);
}
function taskLine(t) {
  const p=JO.taskStepProgress(t);
  const sub=[t.due && (late(t) ? `Мерзімі өтті: ${dshort(t.due)}` : dshort(t.due)),timeLabel(t),goalName(t),p.total && `${p.done}/${p.total} қадам`].filter(Boolean).join(" · ");
  return h("div",{class:"row task-row"+(late(t) ? " overdue":"")},
    h("button",{class:"ghost sm","aria-label":`${t.done ? "Қайта ашу" : "Орындау"}: ${t.title}`,"aria-pressed":t.done,onclick:()=>toggleTask(t)},dot(t.done ? "on":"",t.done)),
    h("button",{class:"line",onclick:()=>openTask(t),"aria-label":`${t.title}: ашу`},main(t.title,sub),ic("chevron")),
    );
}
function openTask(t) {taskOrigin=tab;selectedHabit="";selectedTask=t.id;render();document.getElementById("view").scrollTop = 0;}
function updateSubtasks(id,fn) {
  const t=S.tasks.find(t=>t.id===id);if(!t)return;
  const subtasks=(t.subtasks || []).map(s=>({...s}));
  put("tasks",JO.taskWithSubtasks(t,fn(subtasks),today()));save();
}
function subtaskForm(t,step) {
  ask(step ? "Қосалқы қадамды өзгерту":"Қосалқы қадам",[{name:"title",label:"Не істеу керек?",value:step?.title}],v=>updateSubtasks(t.id,list=>step ? list.map(s=>s.id===step.id ? {...s,title:v.title.trim()}:s) : [...list,{id:crypto.randomUUID(),title:v.title.trim(),done:false}]),
    step && (()=>{if(confirm("Осы қадамды өшіру керек пе?"))updateSubtasks(t.id,list=>list.filter(s=>s.id!==step.id));}));
}
function taskDetail() {
  const t=S.tasks.find(t=>t.id===selectedTask);if(!t){selectedTask="";return PAGES[tab]();}
  const p=JO.taskStepProgress(t);
  return [h("button",{class:"ghost",onclick:()=>{selectedTask="";tab=taskOrigin;render();}},"← Артқа"),
    h("div",{class:"page-heading"},h("h1",{},t.title),h("button",{onclick:()=>taskForm(t)},ic("edit"),"Өңдеу")),
    sec("Тапсырма",h("button",{class:"ghost date-action",onclick:()=>ask("Күнін ауыстыру",[{name:"due",label:"Жаңа күн",type:"date",value:t.due || today()}],v=>{put("tasks",{...t,due:v.due});save();})},"Күнін ауыстыру"),h("p",{class:"muted"},[t.due ? `Мерзімі: ${dshort(t.due)}`:"Мерзімсіз",timeLabel(t),goalName(t)].filter(Boolean).join(" · ")),
      h("button",{class:t.done ? "":"primary","aria-pressed":t.done,onclick:()=>toggleTask(t)},ic("check"),t.done ? "Қайта ашу":"Толық орындау")),
    sec("Қосалқы қадамдар",h("p",{class:"muted"},p.total ? `${p.done}/${p.total} қадам орындалды. Барлық қадам біткенде тапсырма автоматты аяқталады.`:"Тапсырманы шағын қадамдарға бөліңіз."),
      p.total > 0 && bar(Math.round(p.done/p.total*100)),
      ...(t.subtasks || []).map(step=>h("div",{class:"row"},h("button",{class:"line","aria-pressed":step.done,onclick:()=>updateSubtasks(t.id,list=>list.map(s=>s.id===step.id ? {...s,done:!s.done}:s))},dot(step.done ? "on":"",step.done),main(step.title)),h("button",{class:"ghost sm","aria-label":`Қадамды өңдеу: ${step.title}`,onclick:()=>subtaskForm(t,step)},ic("edit")))),
      h("button",{class:"primary",onclick:()=>subtaskForm(t)},ic("plus"),"Қадам қосу"))];
}

/* ---------- Әдет беті: тапсырмалар · жоспар · белсенділік ---------- */
function planForm(hb) {
  ask("Жоспар · " + hb.name, [
    { name: "time", label: "Басталу уақыты: бос қалдырсаң, күн тізімінде уақытсыз бекітіледі", type: "time", optional: true, value: hb.time },
    { name: "dur", label: "Ұзақтығы, минут", type: "number", optional: true, min: 0, step: 1, value: hb.dur || "" },
  ], (v) => { put("habits", { ...hb, time: v.time || "", dur: v.time ? Math.round(Number(v.dur)) || 0 : 0 }); save(); });
}

function habitPage(hb) {
  const t = today(), r = JO.runs(S, hb, t), rt = JO.rate(S, hb, t), row = (k, v) => h("div", { class: "row" }, h("span", {}, k), h("b", { class: "num" }, v));
  const start = JO.addDays(t, -JO.weekday(t) - 49), cells = [];
  for (let d = start; d <= t; d = JO.addDays(d, 1)) {
    const l = JO.logOf(S, hb.id, d), on = d >= hb.created && (hb.kind === "neutral" ? l?.count > 0 : JO.dayStatus(hb, l) === "done" && (hb.kind === "good" || d < t));
    cells.push(h("i", { "data-l": on ? 4 : 0, title: dshort(d) }));
  }
  const month = t.slice(0, 7), stat = hb.kind === "neutral" ? row("Осы айда", S.logs.filter((l) => l.habit === hb.id && l.date.startsWith(month)).reduce((s, l) => s + l.count, 0))
    : [row("Серия", r.cur), row("Ең ұзақ серия", r.best), rt?.total && row("Соңғы 30 күн", `${Math.round(rt.done / rt.total * 100)}%`), hb.kind === "bad" && row("Күрес күндері", JO.fightDays(S, hb))];
  return [
    h("div", { class: "end", style: "justify-content:space-between;margin:0" }, h("button", { class: "ghost", onclick: () => { openId = null; render(); } }, ic("back"), "Әдеттер"),
      h("button", { class: "ghost", onclick: () => habitForm(hb) }, ic("edit"), "Өзгерту")),
    h("h1", {}, hb.name), h("p", { class: "muted sub" }, KIND[hb.kind].replace("әдеттер", "әдет") + ` · салмағы: ${hb.w}`),
    sec("Тапсырмалар", hb.kind === "good" ? (hb.steps.length ? hb.steps.map((s) => h("div", { class: "row" }, h("span", {}, s))) : empty("Ішкі пункт жоқ: әдет бір қадам болып саналады. «Өзгерту» арқылы қос."))
      : empty("Ішкі пункттер тек жақсы әдетте болады.")),
    sec("Жоспар", h("div", { class: "row" }, h("span", {}, hb.time ? `Уақытпен: ${timeLabel(hb)}` : "Тізімде бекітілген, уақытсыз"), h("button", { class: "ghost sm", "aria-label": "Жоспарды өзгерту", onclick: () => planForm(hb) }, ic("edit")))),
    sec("Белсенділік · соңғы 8 апта", h("div", { class: "heat", role: "img", "aria-label": "Әдеттің күнделікті орындалуы" }, cells), ...[stat].flat().filter(Boolean)),
  ];
}

let statDays = 30;
function valueChart(series, target) {
  const n = series.length, max = Math.max(target, ...series.map((p) => p.value), 1) * 1.1, x = (i) => n > 1 ? 8 + i * 284 / (n - 1) : 150, y = (v) => 112 - v / max * 104;
  const ty = y(target).toFixed(1), pts = series.map((p, i) => `${x(i).toFixed(1)},${y(p.value).toFixed(1)}`);
  const box = h("div", { class: "vchart", role: "img", "aria-label": "Күн сайынғы мән және мақсат сызығы" });
  box.innerHTML = `<svg viewBox="0 0 300 120"><line class="tg" x1="8" x2="292" y1="${ty}" y2="${ty}"/><polyline points="${pts.join(" ")}"/>${n <= 31 ? pts.map((q) => `<circle cx="${q.split(",")[0]}" cy="${q.split(",")[1]}" r="3.5"/>`).join("") : ""}</svg>`;
  return box;
}
function habitAnalysis(hb) {
  const t = today(), mode = JO.trackingOf(hb), seg = h("div", { class: "segmented", role: "group", "aria-label": "Кезең" }, ...[[7, "Апта"], [30, "Ай"], [90, "3 ай"], [365, "Жыл"]].map(([n, l]) => h("button", { "aria-pressed": statDays === n, onclick: () => { statDays = n; render(); } }, l)));
  const tile = ([label, value]) => h("div", {}, h("b", { class: "num" }, value), h("small", { class: "muted" }, label));
  if (hb.kind === "neutral") return sec("Талдау", seg, h("div", { class: "metric-grid" }, tile(["Кезеңдегі жиыны", numberText(S.logs.filter((l) => l.habit === hb.id && l.date > JO.addDays(t, -statDays) && l.date <= t).reduce((s, l) => s + l.count, 0))])));
  if (hb.per) { const ph = JO.periodHits(S, hb, t, Math.ceil(statDays / ({ week: 7, month: 30, days: hb.times }[hb.per])), preferences.weekStart); return sec("Талдау", seg, h("div", { class: "metric-grid" }, ...[["Кезең орындалу", `${ph.total ? Math.round(ph.hit / ph.total * 100) : 0}%`], ["Осы кезең", periodText(hb, t).split(" ").pop()], ["Орындалған кезең", ph.hit], ["Өткізілген кезең", ph.total - ph.hit], ["Барлығы", JO.rate(S, hb, t, 36500).done]].map(tile))); }
  const rt = JO.rate(S, hb, t, statDays), all = JO.rate(S, hb, t, 36500), run = JO.runs(S, hb, t), st = JO.habitStats(S, hb, t, statDays);
  const num = hb.kind === "good" && ["timer", "counter"].includes(mode) && hb.target > 0, fmt = (v) => mode === "timer" ? clockText(v) : numberText(v), best = Math.max(...st.wd.map((w) => w.total ? w.done / w.total : 0));
  return sec("Талдау", seg,
    h("div", { class: "metric-grid" }, ...[["Орындалу", `${rt.total ? Math.round(rt.done / rt.total * 100) : 0}%`], ["Қазіргі қатар", run.cur], ["Үздік қатар", run.best], ["Барлығы", all.done], ["Өткізілген", rt.total - rt.done], num && ["Орташа", fmt(st.avg)]].filter(Boolean).map(tile)),
    num && st.series.length > 0 && h("div", {}, h("p", { class: "muted calendar-hint" }, `Күн сайынғы мән · сызық: мақсат ${fmt(hb.target)}${hb.unit && mode !== "timer" ? " " + hb.unit : ""}`), valueChart(st.series, hb.target)),
    h("p", { class: "muted calendar-hint" }, "Апта күндері бойынша орындалу"),
    h("div", { class: "wd" }, ...[1, 2, 3, 4, 5, 6, 0].map((i) => { const w = st.wd[i], p = w.total ? Math.round(w.done / w.total * 100) : 0; return h("div", { class: p > 0 && p / 100 === best ? "m" : "", title: `${WD[i]}: ${p}%` }, h("u", { style: `height:${Math.max(p, 4)}%` }), WD[i].slice(0, 2)); })));
}
function tasksPage() {
  if (selectedHabit) {
    const hb = S.habits.find(x => x.id === selectedHabit);
    if (hb) return [h("button", { class: "ghost", onclick: closeHabit }, "← Артқа"),
      h("div", { class: "page-heading" }, h("h1", {}, hb.name), streakBadge(hb,true), h("button", { onclick: () => habitForm(hb) }, ic("edit"), "Өңдеу")),
      JO.habitChallenges(S, hb.id).length > 0 && h("div", { class: "chips", "aria-label": "Челлендждер" }, ...JO.habitChallenges(S, hb.id).map((c) => h("button", { class: "chip", onclick: () => openChallenge(c) }, ic(c.icon || "award"), c.name))),
      sec("Күндік нәтиже", h("div", { class: "date-toolbar" }, h("button", { "aria-label": "Алдыңғы күн", disabled: (habitDate || today()) <= hb.created, onclick: () => { habitDate = JO.addDays(habitDate || today(), -1); render(); } }, "←"), h("input", { type: "date", value: habitDate || today(), min: hb.created, max: today(), "aria-label": "Жазба күні", onchange: e => { if (e.target.value >= hb.created && e.target.value <= today()) { habitDate = e.target.value; render(); } } }), h("button", { "aria-label": "Келесі күн", disabled: (habitDate || today()) >= today(), onclick: () => { habitDate = JO.addDays(habitDate || today(), 1); render(); } }, "→")), hb.per && h("p", { class: "period-note" }, periodText(hb, selectedDay()), hb.per === "days" ? " · мерзімі келгенде орындалады" : " · кезең ішінде кез келген күні орындауға болады"), dayRow(hb, true)),
      habitAnalysis(hb),
      hb.kind === "good" && JO.trackingOf(hb) === "steps" && sec("Қадамдар", h("p", {class:"muted"}, "Әр қадамға таймер немесе санақ таңдаңыз. Межеден артық нәтиже де сақталады."), h("button", {class:"primary",onclick:() => measureForm(hb)}, ic("plus"), "Қадам қосу")),
      sec("Күндік жазба", h("p", {class:"muted"}, JO.logOf(S,hb.id,selectedDay())?.note || "Жазба жоқ"),
        hb.kind === "bad" && h("p", {class:"muted"}, "Сүріну себебі: " + (JO.logOf(S,hb.id,selectedDay())?.reason || "Көрсетілмеген")),
        h("button", {onclick:() => noteForm(hb)}, "Жазба қосу / өзгерту")),
      sec("Фокус", h("p",{class:"muted"},`Осы күні: ${clockText(JO.logOf(S,hb.id,selectedDay())?.focusSeconds || 0)}`), h("button", {onclick:() => startTimer(hb,null,selectedDay())}, "Фокус таймерін бастау")),
      sec("Әдетті басқару", h("p", {class:"muted"}, hb.state === "archived" ? "Архивте" : hb.state === "paused" ? "Кідіртілген" : "Белсенді"),
        h("div", {class:"quantity-actions"}, h("button", {onclick:() => changeHabitState(hb,hb.state ? "active" : "paused")}, hb.state ? "Жалғастыру" : "Кідірту"),
        hb.state !== "archived" && h("button", {onclick:() => changeHabitState(hb,"archived")}, "Архивтеу"))),
      ...habitsPage().slice(2)];
    selectedHabit = "";
  }
  const open=S.tasks.filter(t=>!t.done && basketMatches(t)).sort((a,b)=>(a.due || "9").localeCompare(b.due || "9")),done=S.tasks.filter(t=>t.done && basketMatches(t)).sort((a,b)=>b.doneAt.localeCompare(a.doneAt));
  const loose=open.filter(t=>!t.due), overdue=open.filter(late), upcoming=open.filter(t=>t.due && !late(t)), habits=S.habits.filter(basketMatches);
  return [h("h1",{},"Қоржын"),h("p",{class:"muted sub"},"Барлық істеріңіз бір жерде"),
    h("div",{class:"segmented",role:"group","aria-label":"Жазба түрі"},...[["tasks","Тапсырмалар",S.tasks.length],["habits","Әдеттер",S.habits.length]].map(([id,label,count])=>h("button",{"aria-pressed":basketTab===id,onclick:()=>{basketTab=id;basketFilter="all";render();}},`${label} · ${count}`))),basketControls(),
    ...(basketTab === "tasks" ? [sec(loose.length ? `Күні жоқ · ${loose.length}` : "Күні жоқ",...loose.map(taskLine),quickTask("")),overdue.length>0 && sec(`Мерзімі өткен · ${overdue.length}`,...overdue.map(taskLine)),upcoming.length>0 && sec(`Алдағы істер · ${upcoming.length}`,...upcoming.map(taskLine)),
      done.length>0 && h("details",{class:"sec completed-tasks"},h("summary",{},`Орындалғандар · ${done.length}`),...done.map(taskLine)),
      !open.length && !done.length && empty("Тапсырма табылмады. Іздеу не сүзгіні өзгертіңіз немесе «+» арқылы қосыңыз.")]
      : [challengeList(),habits.length>0 ? sec(`Әдеттер · ${habits.length}`,...byGroup(habits,habitRow)) : empty("Әдет табылмады. Іздеу не сүзгіні өзгертіңіз немесе «+» арқылы қосыңыз.")])];
}

/* ---------- Мақсат (SMART) және аналитика ---------- */
function goalForm(g) {
  ask(g ? "Мақсатты өзгерту" : "Жаңа мақсат", [
    { name: "title", label: "Мақсат: нақты және өлшенетін", value: g?.title },
    { name: "icon", label: "Белгіше", type: "icons", options: JO.GOAL_ICONS.map((k) => [k, GOAL_ICON_NAMES[k]]), value: g?.icon ?? "target" },
    { name: "why", label: "Неге маңызды", type: "textarea", value: g?.why, more: true },
    { name: "target", label: "Сандық меже (мысалы, 12 кітап)", type: "number", optional: true, value: g?.target || "", min: 0, more: true },
    { name: "current", label: "Қазіргі нәтиже", type: "number", optional: true, value: g?.current || "", min: 0, more: true },
    { name: "unit", label: "Өлшем бірлігі (кітап, км, сағат…)", optional: true, value: g?.unit, more: true },
    { name: "deadline", label: "Мерзімі", type: "date", value: g?.deadline ?? JO.addDays(today(), 30), quick: [["1 ай", JO.addDays(today(), 30)], ["3 ай", JO.addDays(today(), 90)], ["Жыл соңы", today().slice(0, 4) + "-12-31"]] },
  ], (v) => { put("goals", { ...g, start: g?.start ?? today(), history:[...(g?.history || []), ...(!g || (Number(v.current)||0) !== g.current ? [{date:today(),current:Math.max(0,Number(v.current)||0)}] : [])], id: g?.id ?? crypto.randomUUID(), title: v.title.trim(), icon: v.icon || "target", why: v.why.trim(), target: Math.max(0, Number(v.target) || 0), current: Math.max(0, Number(v.current) || 0), unit: v.unit.trim(), deadline: v.deadline }); save(); },
  g && (() => {
    if (!confirm(`«${g.title}» өшіру ме? Тапсырмалар қалады, мақсатпен байланысы үзіледі.`)) return;
    S.tasks.filter((t) => t.goal === g.id).forEach((t) => { t.goal = ""; put("tasks", t); });
    S.habits.filter((hb) => hb.goal === g.id).forEach((hb) => { hb.goal = ""; put("habits", hb); });
    rm("goals", g.id); save();
  }));
}

const paceText = (p, g) => { const u = g.unit ? ` ${g.unit}` : ""; return p.state === "behind" ? `Артта · ${-p.diff}${u}` : p.state === "ahead" ? `Алда · ${p.diff}${u}` : p.state === "done" ? "Орындалды" : "Жоспар бойынша"; };
const paceChip = (p, g) => h("span", { class: "pace pace-" + p.state }, paceText(p, g));
// Прогресс сызығы: 25/50/75% межелер және жоспар бойынша күтілетін орын
const mbar = (pct, expected) => h("div", { class: "bar mbar", role: "progressbar", "aria-label": "Мақсат прогресі", "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100 }, h("i", { style: `width:${pct}%` }), ...[25, 50, 75].map((n) => h("span", { class: "tick", style: `left:${n}%` })), expected != null && h("span", { class: "exp", title: "Күтілетін орын", style: `left:${Math.min(expected, 100)}%` }));
function setCurrent(g, v) {
  if (v === JO.goalMetric(g).current) return;
  put("goals", { ...g, current: v, history: [...(g.history || []), { date: today(), current: v }] }); save();
}
function currentForm(g) {
  ask("Нәтижені жаңарту", [{ name: "current", label: `Қазіргі нәтиже${g.unit ? ` (${g.unit})` : ""}`, type: "number", value: JO.goalMetric(g).current, min: 0 }], (v) => setCurrent(g, Math.max(0, Number(v.current) || 0)));
}
// Жоспар (үзік сызық) пен нақты нәтиже (тұтас сызық)
function goalChart(g, p, t) {
  const m = JO.goalMetric(g), pts = [...(g.history || []).filter((e) => e.date >= p.start), { date: t, current: m.current }].sort((a, b) => a.date.localeCompare(b.date)), max = Math.max(m.target, ...pts.map((e) => e.current), 1) * 1.05;
  const x = (d) => (8 + 284 * Math.min(Math.max(JO.daysBetween(p.start, d) / p.total, 0), 1)).toFixed(1), y = (v) => (112 - v / max * 104).toFixed(1), last = pts[pts.length - 1];
  const box = h("div", { class: "vchart", role: "img", "aria-label": `Нәтиже ${m.current} / ${m.target}; жоспар бойынша қазір ${p.expected}` });
  box.innerHTML = `<svg viewBox="0 0 300 120"><line class="tg" x1="${x(p.start)}" y1="${y(0)}" x2="292" y2="${y(m.target)}"/><polyline points="${pts.map((e) => `${x(e.date)},${y(e.current)}`).join(" ")}"/><circle cx="${x(last.date)}" cy="${y(last.current)}" r="3.5"/></svg>`;
  return box;
}

function goalCard(g, t) {
  const m = JO.goalMetric(g), pct = JO.goalPercent(S, g, t), p = JO.goalPace(g, t), left = JO.daysBetween(t, g.deadline), u = g.unit ? ` ${g.unit}` : "";
  return h("button", { class: "goal-card", onclick: () => { selectedGoal = g.id; render(); document.getElementById("view").scrollTop = 0; } },
    h("span", { class: "menu-icon" }, ic(g.icon || "target")), h("span", { class: "main" }, h("b", { class: "goal-title" }, g.title),
      h("small", { class: "muted" }, [m.target > 0 ? `${m.current} / ${m.target}${u}` : `${pct}%`, left >= 0 ? `${left} күн қалды` : `Мерзімі ${-left} күн бұрын өтті`].join(" · ")),
      mbar(pct, p ? Math.round(p.expected / m.target * 100) : null),
      p && h("span", { class: "goal-meta" }, paceChip(p, g), p.state !== "done" && h("small", { class: "muted" }, `Осы апта: ${JO.goalWeekGain(g, t, preferences.weekStart)} / ${numberText(p.perWeek)}${u}`))), ic("chevron"));
}

function goalPage(g) {
  const t = today(), o = JO.goalOverview(S, g, t), p = JO.goalProgress(S, g), metric = JO.goalMetric(g), left = JO.daysBetween(t, g.deadline), pace = JO.goalPace(g, t), u = g.unit ? ` ${g.unit}` : "";
  const linked = S.habits.filter((hb) => hb.goal === g.id), steps = S.tasks.filter((x) => x.goal === g.id).sort((a, b) => Number(a.done) - Number(b.done) || (a.due || "9").localeCompare(b.due || "9"));
  return [
    h("div", { class: "page-heading" }, h("button", { class: "ghost", onclick: () => { selectedGoal = ""; render(); } }, ic("back"), "Мақсаттар"), h("button", { class: "ghost", onclick: () => goalForm(g) }, ic("edit"), "Өзгерту")),
    h("div", { class: "goal-head" }, h("span", { class: "menu-icon" }, ic(g.icon || "target")), h("div", {}, h("h1", {}, g.title),
      h("p", { class: "muted sub" }, left >= 0 ? `Мерзімі: ${dshort(g.deadline)} · ${left} күн қалды` : `Мерзімі ${-left} күн бұрын өтті`))),
    h("section", { class: "sec" },
      h("p", { class: "num goal-big" }, metric.target > 0 ? `${metric.current} / ${metric.target}${u}` : `Орындалуы: ${o.pct}% · ${o.done}/${o.total}`), pace && paceChip(pace, g),
      mbar(JO.goalPercent(S, g, t), pace ? Math.round(pace.expected / metric.target * 100) : null),
      pace && pace.state !== "done" && h("p", { class: "muted" }, `Қалған ${pace.left} күнде аптасына ${numberText(pace.perWeek)}${u} керек · осы аптада +${JO.goalWeekGain(g, t, preferences.weekStart)}`),
      metric.target > 0 && h("div", { class: "goal-actions" }, h("button", { class: "primary", onclick: () => setCurrent(g, metric.current + 1) }, `+1${u}`), h("button", { onclick: () => currentForm(g) }, "Сан енгізу"))),
    pace && sec("Тарих", goalChart(g, pace, t), h("p", { class: "muted" }, "Үзік сызық — жоспар, тұтас сызық — нақты нәтиже")),
    g.why && h("p", { class: "muted" }, g.why),
    sec(`Қадамдар · ${p.done}/${p.total}`, ...steps.map(taskLine), !steps.length && empty("Қадам жоқ: мақсатқа апаратын бір реттік істерді қос."),
      h("button", { onclick: () => taskForm({ goal: g.id, due: "" }) }, ic("plus"), "Қадам қосу")),
    sec(`Әдеттер · ${linked.length}`, ...linked.map(habitRow), !linked.length && empty("Әдет жоқ: мақсатқа көмектесетін тұрақты әдетті қос."),
      h("button", { onclick: () => habitForm({ goal: g.id }) }, ic("repeat"), "Әдет қосу")),
    sec("Келесі қадам және тарих", goalExtras(g)),
  ];
}

// Апталық шолу: апта қадамдары, мақсаттардың апталық өсімі, екі еркін жазба (тек осы құрылғыда)
function reviewView() {
  const t = today(), ws = preferences.weekStart, { from, to } = JO.periodOf({ per: "week" }, t, ws), key = "jospar.review";
  const wk = S.tasks.filter((x) => x.due >= from && x.due <= to), read = () => { try { return JSON.parse(localStorage.getItem(key) || "{}"); } catch { return {}; } }, note = read()[from] || {};
  const save = (k, v) => { try { const all = read(); all[from] = { ...all[from], [k]: v }; localStorage.setItem(key, JSON.stringify(all)); } catch {} };
  const rows = S.goals.filter((g) => !JO.goalDone(S, g, t)).map((g) => { const p = JO.goalPace(g, t), u = g.unit ? ` ${g.unit}` : "", gain = JO.goalWeekGain(g, t, ws); return { g, p, gain, u, met: p ? gain >= p.perWeek : null }; });
  const field = (k, label, tag) => h("label", { class: "field" }, label, h(tag, { value: note[k] || "", oninput: (e) => save(k, e.target.value) }, tag === "textarea" ? note[k] || "" : null));
  return [h("p", { class: "muted sub" }, `${dshort(from)} – ${dshort(to)}`),
    sec("Осы аптада", h("p", { class: "num goal-big" }, `${wk.filter((x) => x.done).length} / ${wk.length} қадам`), bar(wk.length ? Math.round(wk.filter((x) => x.done).length / wk.length * 100) : 0)),
    sec("Мақсаттар бойынша", ...rows.map(({ g, p, gain, u, met }) => h("div", { class: "row" }, h("span", { class: "main" }, h("b", {}, g.title), h("small", { class: "muted" }, p ? `Өсім: +${gain}${u} · керек аптасына ${numberText(p.perWeek)}` : `${JO.goalPercent(S, g, t)}%`)), p && h("span", { class: "pace pace-" + (met ? "on" : "behind") }, met ? "Меже орындалды" : `Жетпеді · ${gain}/${numberText(p.perWeek)}`))),
      !rows.length && empty("Белсенді мақсат жоқ."), rows.some((r) => r.met === false) && h("p", { class: "muted" }, "Меже жетпесе, мақсаттың мерзімін ұзартуға не межесін азайтуға болады.")),
    sec("Жазбалар", field("good", "Не жақсы болды?", "textarea"), field("next", "Келесі аптаға бір қадам", "input"), h("p", { class: "muted" }, "Жазбалар тек осы құрылғыда сақталады."))];
}

function goalsPage() {
  const g = selectedGoal && S.goals.find((x) => x.id === selectedGoal);
  if (g) return goalPage(g);
  selectedGoal = "";
  const t = today(), goals = [...S.goals].sort((a, b) => a.deadline.localeCompare(b.deadline)), isDone = goalTab === "done", list = goals.filter((x) => JO.goalDone(S, x, t) === isDone);
  const tabs = h("div", { class: "segmented", role: "group", "aria-label": "Мақсат бөлімі" }, ...[["goals", "Белсенді"], ["done", "Бітті"], ["review", "Шолу"], ["stats", "Статистика"]].map(([id, label]) => h("button", { "aria-pressed": goalTab === id, onclick: () => { goalTab = id; render(); document.getElementById("view").scrollTop = 0; } }, label)));
  if (goalTab === "stats") return [h("h1", {}, "Мақсаттар"), h("p", { class: "muted sub" }, "Нәтижелеріңіз бір жерде"), tabs, ...statsView()];
  if (goalTab === "review") return [h("h1", {}, "Апталық шолу"), tabs, ...reviewView()];
  return [
    h("div", { class: "page-heading" }, h("div", {}, h("h1", {}, "Мақсаттар"), h("p", { class: "muted sub" }, "Әр мақсатқа бір қадам жақынырақ"))), tabs,
    h("div", { class: "goal-list" }, ...list.map((x) => goalCard(x, t)),
      !list.length && (isDone ? empty("Орындалған мақсат әлі жоқ.") : h("section", { class: "sec empty-state" }, ic("target"), h("h2", {}, "Алғашқы мақсатыңыз"), empty("Межені белгілеңіз. Әдеттер мен тапсырмаларды сол мақсатқа байланыстырыңыз."), h("button", { class: "primary", onclick: () => goalForm() }, "Мақсат қосу")))),
  ];
}

/* ---------- Профиль ---------- */
const CLOUD = { local: "Бұлтқа қосылмаған: деректер тек осы құрылғыда", ok: "Бұлтпен синхрондалды", wait: "Бұлтқа жіберуге күтіп тұр", err: "Бұлт қатесі" };
function exportBackup() {
  const blob = new Blob([JSON.stringify({ version: 1, preferences, exportedAt: new Date().toISOString(), habits: S.habits, logs: S.logs, tasks: S.tasks, goals: S.goals, challenges: S.challenges }, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob), a = h("a", { href: url, download: `jospar-${today()}.json` });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function readingControls() {
  return h("div",{class:"reading-controls",role:"group","aria-label":"Мәтін өлшемі"},...[["standard","Қалыпты"],["large","Ірі"],["extra","Өте ірі"]].map(([id,label])=>h("button",{"aria-pressed":preferences.textSize===id,onclick:()=>{preferences.textSize=id;localStorage.setItem("jospar.preferences",JSON.stringify(preferences));render();}},label)));
}
function statsView() {
  const t=today(),ms=JO.monthStats(S,t),st=JO.profileStats(S,t);
  const activity=Array.from({length:90},(_,i)=>{const date=JO.addDays(t,i-89);return {date,p:JO.dayPoints(S,date,t)};}),max=Math.max(0,...activity.map(x=>x.p));
  const stats=h("div",{class:"stats-grid"},...[[ms.tasksDone,"Тапсырма орындалды"],[ms.goodPct==null ? "—":`${ms.goodPct}%`,"Әдеттердің орындалуы"],[st.cur,"Белсенді күн қатары"],[st.month,"Осы айдағы ұпай"]].map(([value,label])=>h("div",{class:"stat-tile"},h("b",{class:"num"},value),h("span",{class:"muted"},label))));
  return [stats,comparisonPanel(),
    sec("Белсенділік · 90 күн",h("div",{class:"heat",role:"img","aria-label":"Соңғы 90 күннің белсенділігі"},activity.map(x=>h("i",{"data-l":max ? Math.ceil(x.p/max*4):0,title:`${x.date}: ${x.p} ұпай` }))),h("p",{class:"muted helper"},"Қою түс — сол күні көбірек іс орындалған.")),
    sec("Әр әдеттің нәтижесі",...S.habits.map(hb=>{const r=JO.rate(S,hb,t),p=r?.total ? Math.round(r.done/r.total*100):null;return h("div",{class:"analytics-habit"},habitRow(hb),h("p",{class:"muted"},r ? `30 күн: ${r.done}/${r.total} · ${p==null ? "—":p+"%"}`:"Мөлшер бойынша бақылау"),p!=null && bar(p));}),!S.habits.length && empty("Әдет қосқаннан кейін нәтижелер осы жерде көрінеді."))];
}
function signInForm() {
  ask("Аккаунтқа кіру",[{name:"email",label:"Email",type:"email"},{name:"password",label:"Құпиясөз",type:"password"}],v=>{
    Sync.sb.auth.signInWithPassword({email:v.email.trim(),password:v.password}).then(({error})=>{
      if(error){alert("Кіру мүмкін болмады: "+error.message);return;}
      document.querySelector("dialog[open]")?.close();Sync.now();toast("Аккаунтқа кірдіңіз","check");});
    return false; // нәтиже келгенше диалог ашық тұрады
  });
}
async function signOut() {
  const n=S.pending.length;
  if(!confirm(n ? `${n} өзгеріс бұлтқа әлі жіберілмеген, ол осы құрылғыда сақталады. Шығу керек пе?` : "Аккаунттан шығу керек пе? Деректер осы құрылғыда қалады.")) return;
  await Sync.sb.auth.signOut();Sync.email="";Sync.state="local";render();
}
function profilePage() {
  const state=(Sync.state === "local" && S.synced) || (Sync.state === "ok" && S.pending.length) ? "wait":Sync.state, signedIn=Boolean(Sync.email);
  const row=(label,value,fn)=>h("button",{class:"setting-row",onclick:fn},h("span",{},label),h("small",{class:"muted"},value),ic("chevron"));
  const t=today(),ps=JO.profileStats(S,t),tile=(n,l)=>h("div",{class:"profile-tile"},h("b",{class:"num"},String(n)),h("small",{class:"muted"},l));
  return [h("h1",{},"Профиль"),
    sec("Аккаунт",h("div",{class:"profile-identity"},h("span",{class:"avatar","aria-hidden":"true"},preferences.avatar),main(preferences.name || "Есіміңізді қосыңыз",signedIn ? Sync.email : "Аккаунтқа кірмегенсіз")),
      h("p",{class:"muted"},signedIn || state === "err" ? CLOUD[state]+(state === "wait" ? ` · ${S.pending.length} өзгеріс`:"")+(state === "err" ? `: ${Sync.error}`:"") : "Кірсеңіз, жазбаларыңыз бұлтқа сақталады және басқа құрылғыда да ашылады. Кіргенше деректер осы құрылғыда ғана тұрады."),
      h("div",{class:"settings-actions"},signedIn ? [h("button",{disabled:Sync.busy,onclick:()=>Sync.now()},Sync.busy ? "Синхрондалып жатыр…":"Қазір синхрондау"),h("button",{class:"danger",onclick:signOut},"Шығу")] : h("button",{class:"primary",onclick:signInForm},"Кіру"))),
    h("div",{class:"profile-stats"},tile(ps.cur,"күн қатарынан"),tile(ps.week,"ұпай осы аптада"),tile(S.goals.filter(g=>!JO.goalDone(S,g,t)).length,"белсенді мақсат")),
    h("button",{class:"ghost",onclick:()=>{goalTab="stats";go("goals");}},"Толық статистика — Мақсат бөлімінде",ic("chevron")),
    sec("Баптаулар",row("Аты және аватар",preferences.name || "Көрсетілмеген",profileForm),row("Уақыт белдеуі",preferences.timeZone,profileForm),row("Апта басы",preferences.weekStart===0 ? "Жексенбі":"Дүйсенбі",profileForm),
      h("div",{class:"setting-block"},h("b",{},"Мәтін өлшемі"),readingControls())),
    sec("Деректер",h("div",{class:"settings-actions"},h("button",{onclick:exportBackup},"Сақтық көшірме жүктеу"),h("button",{onclick:importBackup},"Көшірмеден қалпына келтіру"),h("button",{disabled:!undoState,onclick:undoLast},"Соңғы әрекетті қайтару")),h("p",{class:"muted helper"},`${S.habits.length} әдет · ${S.tasks.length} тапсырма · ${S.goals.length} мақсат`)),
    sec("Экожүйе",h("a",{class:"setting-row",href:"../"},h("span",{},"K2Life-қа өту"),ic("chevron")))];
}

function plusMenu() {
  const title=h("h3",{tabindex:"-1"},"Жаңа жазба");
  const dlg=h("dialog",{class:"add-sheet"},h("div",{class:"sheet-heading"},title,h("button",{class:"ghost sm","aria-label":"Жабу",onclick:()=>dlg.close()},ic("x"))),
    h("p",{class:"muted"},"Не жоспарлағыңыз келеді?"),
    ...[["Тапсырма","Бір реттік іс және қосалқы қадамдар","tasks",taskForm],["Әдет","Қайталау, таймер немесе санақ","repeat",habitForm],["Челлендж","Бірнеше әдетті бір топқа жинау: таңғы челлендж, жаттығу","award",()=>challengeForm()],["Мақсат","Әдеттер мен істерді бір мақсатқа біріктіру","target",goalForm]].map(([label,sub,icon,fn])=>
      h("button",{class:"menu",onclick:()=>{dlg.close();fn();}},h("span",{class:"menu-icon"},ic(icon)),main(label,sub),ic("chevron"))));
  dlg.addEventListener("close",()=>dlg.remove());document.body.append(dlg);dlg.showModal();title.focus();
}

/* ---------- Күнтізбе ---------- */
const viewSwitch = (cur) => h("div", { class: "segmented view-switch", role: "group", "aria-label": "Көрініс" }, ...[["home", "Күн"], ["calendar", "Күнтізбе"]].map(([id, l]) => h("button", { "aria-pressed": id === cur, onclick: () => { if (id !== cur) { calMonth = ""; calDate = ""; go(id); } } }, l)));
function exportIcs() {
  const a = h("a", { href: URL.createObjectURL(new Blob([JO.icsOf(S)], { type: "text/calendar" })), download: "jospar.ics" });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function calendarPage() {
  const t = today(), ws = preferences.weekStart, month = (calMonth || t.slice(0, 7)) + "-01", date = calDate || (month.slice(0, 7) === t.slice(0, 7) ? t : month);
  const shift = (n) => { const d = new Date(month + "T12:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); calMonth = d.toISOString().slice(0, 7); calDate = ""; render(); };
  const grid = JO.monthGrid(month, ws), names = Array.from({ length: 7 }, (_, i) => ["Жк", "Дс", "Сс", "Ср", "Бс", "Жм", "Сб"][(ws + i) % 7]);
  const cell = (d) => {
    const a = JO.dayAgenda(S, d, ws), out = d.slice(0, 7) !== month.slice(0, 7), tasks = a.tasks.slice().sort((x, y) => Number(x.done) - Number(y.done) || (x.time || "99").localeCompare(y.time || "99"));
    return h("button", { class: "cal-cell" + (out ? " out" : "") + (d === t ? " today" : "") + (d === date ? " selected" : ""), "aria-pressed": d === date, "aria-label": `${+d.slice(8)} ${MO[+d.slice(5, 7) - 1]}: ${a.total ? `${a.done}/${a.total} орындалды` : "жоспар жоқ"}`, onclick: () => { calDate = d; if (out) calMonth = d.slice(0, 7); render(); } },
      h("span", { class: "cal-num num" }, String(+d.slice(8))),
      h("span", { class: "cal-dots", "aria-hidden": "true" }, a.tasks.length ? h("i", { class: "t" }) : null, a.habits.length ? h("i", { class: "h" }) : null, a.goals.length ? h("i", { class: "g" }) : null),
      h("span", { class: "cal-chips", "aria-hidden": "true" }, ...tasks.slice(0, 3).map((x) => h("span", { class: "cal-chip" + (x.done ? " done" : "") }, x.title)), tasks.length > 3 ? h("span", { class: "cal-more" }, `+${tasks.length - 3}`) : null, a.habits.length ? h("span", { class: "cal-habits" }, `Әдет ${a.habitDone}/${a.habitTotal}`) : null));
  };
  const ag = JO.dayAgenda(S, date, ws), dd = new Date(date + "T12:00:00");
  const habitRow = (hb) => { const st = JO.dayStatus(hb, JO.logOf(S, hb.id, date)); return h("div", { class: "row" }, h("button", { class: "line", "aria-label": `${hb.name}: ашу`, onclick: () => { openHabit(hb); habitDate = date; render(); } }, main(hb.name, st === "done" ? "Орындалды" : hb.time || "Әдет"), ic("chevron"))); };
  const panel = sec(`${dd.getDate()} ${MO[dd.getMonth()]}, ${WD[dd.getDay()]}`,
    ag.total ? h("p", { class: "muted" }, `${ag.done} / ${ag.total} орындалды`) : h("p", { class: "muted" }, "Бұл күнге жоспар жоқ."),
    ...ag.tasks.map(taskLine), ...ag.habits.map(habitRow), ...ag.goals.map((g) => h("div", { class: "row" }, main("Мақсат мерзімі", g.title))),
    h("button", { class: "add-plan", onclick: () => taskForm({ due: date }) }, ic("plus"), "Тапсырма қосу"));
  return [h("h1", {}, "Жоспаргер"), viewSwitch("calendar"),
    h("div", { class: "cal-layout" },
      h("section", { class: "sec cal" },
        h("div", { class: "date-toolbar" }, h("button", { "aria-label": "Алдыңғы ай", onclick: () => shift(-1) }, "←"), h("strong", { class: "cal-title" }, `${MO[+month.slice(5, 7) - 1]} ${month.slice(0, 4)}`), h("button", { "aria-label": "Келесі ай", onclick: () => shift(1) }, "→"), h("button", { class: "ghost", onclick: () => { calMonth = ""; calDate = ""; render(); } }, "Бүгін")),
        h("div", { class: "cal-grid cal-head", "aria-hidden": "true" }, ...names.map((n) => h("span", {}, n))),
        h("div", { class: "cal-grid" }, ...grid.map(cell))),
      h("div", { class: "cal-side" }, panel, h("button", { class: "ghost", onclick: exportIcs }, "Google / Apple күнтізбесіне экспорт (.ics)"))) ];
}

const PAGES = { calendar: calendarPage, habits: habitsPage, home, tasks: tasksPage, goals: goalsPage, profile: profilePage };
const NAV = [["home", "Жоспаргер", "home"], ["tasks", "Қоржын", "tasks"], ["+"], ["goals", "Мақсат", "target"], ["profile", "Профиль", "user"]];
const go = (t) => { selectedChallenge = ""; challengeRun = -1; selectedGoal = ""; selectedTask = ""; selectedHabit = ""; habitDate = ""; tab = t; render(); document.getElementById("view").scrollTop = 0; };

function render() {
  document.documentElement?.setAttribute("data-text-size",preferences.textSize);
  if (Sync.busy === false && !S.pending.length) checkpoint = JSON.stringify(Object.fromEntries(LISTS.map(k => [k,S[k]])));
  const view = document.getElementById("view");
  view.setAttribute("data-page", selectedTask || selectedHabit || selectedChallenge ? "detail" : tab);
  view.replaceChildren(...(selectedTask ? taskDetail() : selectedHabit ? tasksPage() : selectedChallenge ? challengePage() : PAGES[tab]()).filter(Boolean));
  if (quickFocus !== null) { view.querySelector?.(`.quick-input[data-due="${quickFocus}"]`)?.focus(); quickFocus = null; }
  renderTimerDock();
  document.getElementById("nav").replaceChildren(...NAV.map(([id, label, icon]) => id === "+"
    ? h("button", { class: "plus", "aria-label": "Қосу", onclick: plusMenu }, ic("plus"), h("span", { class: "plus-label" }, "Жаңа жазба"))
    : h("button", { "aria-current": id === tab || (id === "home" && tab === "calendar") ? "page" : null, onclick: () => go(id) }, ic(icon), label)));
}
/* Өлшенетін қадамдар, құрылғы параметрлері және деректерді басқару. */
let runningTimer = null, basketQuery = "", basketFilter = "all";
try { const saved = JSON.parse(localStorage.getItem("jospar.timer") || "null"); if(saved && typeof saved.habit === "string" && typeof saved.date === "string" && Number.isFinite(saved.startedAt)) runningTimer = saved; } catch {}
const numberText = n => Number(n.toFixed(3)).toLocaleString("kk-KZ");
const clockText = n => `${Math.floor(n/60)}:${String(Math.floor(n%60)).padStart(2,"0")}`;
const timerDelta = timer => Math.max(0,Math.floor((Date.now()-timer.startedAt)/1000));
function editAt(hb,date,fn) {
  const log = JO.logOf(S,hb.id,date) || {id:crypto.randomUUID(),habit:hb.id,date,done:[],slip:false,resist:0,count:0};
  fn(log);put("logs",log);save();
}
function habitMeasure(hb) { return {id:"$habit", name:hb.name, mode:JO.trackingOf(hb) === "timer" ? "timer":"counter", target:hb.target || 1,unit:hb.unit || "рет",increment:hb.increment || 1}; }
const measureValue=(hb,step,date)=>step.id === "$habit" ? JO.logOf(S,hb.id,date)?.count || 0 : JO.logOf(S,hb.id,date)?.values?.[step.id] || 0;
function writeMeasure(hb,step,date,value) {
  editAt(hb,date,log => { const next=Math.max(0,Number(value.toFixed(6))); if(step.id === "$habit") log.count=next;else log.values = {...log.values,[step.id]:next}; });
}
function measureRow(hb,step,date) {
  const value=measureValue(hb,step,date), active = runningTimer?.habit === hb.id && runningTimer?.step === step.id && runningTimer?.date === date, timer = step.mode === "timer", pct = Math.min(100,Math.round(value/step.target*100));
  const enter = () => ask("Нәтиже · "+step.name,[{name:"value",label:timer ? "Нәтиже, секунд" : `Нәтиже, ${step.unit}`,type:"number",value,min:0}],v => writeMeasure(hb,step,date,Number(v.value)));
  const val = h("button",{class:"val",disabled:active,"aria-label":`${step.name}: нәтижені енгізу`,onclick:enter},
    h("b",{class:"num",...(active ? {"data-timer-value":""} : {})},timer ? `${clockText(value + (active ? timerDelta(runningTimer):0))} / ${clockText(step.target)}` : `${numberText(value)} / ${numberText(step.target)} ${step.unit}`), h("small",{},"түртіп енгізу"));
  return h("article",{class:"measure-card"+(pct >= 100 ? " full" : "")},h("div",{class:"row"},main(step.name,timer ? "Таймер" : "Санақ"),h("span",{class:"num pct"},pct+"%"),h("button",{class:"ghost sm","aria-label":`Қадамды өңдеу: ${step.name}`,onclick:() => step.id === "$habit" ? habitForm(hb) : measureForm(hb,step)},ic("edit"))),
    bar(pct),
    h("div",{class:"stepper"+(timer ? " timer" : "")},timer ? [val,h("button",{class:"primary go",onclick:() => active ? stopTimer() : startTimer(hb,step,date)},active ? "Кідірту" : "Бастау")] : [
      h("button",{class:"round","aria-label":`${step.name}: азайту`,onclick:() => writeMeasure(hb,step,date,value-step.increment)},ic("minus")),val,
      h("button",{class:"round primary","aria-label":`${step.name}: көбейту`,onclick:() => writeMeasure(hb,step,date,value+step.increment)},ic("plus"),numberText(step.increment))]));
}
function measureForm(hb,step) {
  if(JO.trackingOf(hb) !== "steps") {alert("Қадам қосу үшін әдеттің өлшеу тәсілін «Қадамдар» деп таңдаңыз.");return;}
  ask(step ? "Қадамды өзгерту" : "Өлшенетін қадам",[
    {name:"name",label:"Қадам атауы",value:step?.name},
    {name:"mode",label:"Өлшеу тәсілі",options:[["counter","Санақ"],["timer","Таймер"]],value:step?.mode || "counter"},
    {name:"target",label:"Меже · таймерге секундпен (1 мин = 60)",type:"number",min:0.001,value:step?.target || 1},
    {name:"unit",label:"Өлшем бірлігі (л, рет, км…). Таймер секундпен өлшенеді",optional:true,value:step?.unit || "рет"},
    {name:"increment",label:"Бір басқанда қосылатын мөлшер / стакан көлемі",type:"number",min:0.001,value:step?.increment || 1}
  ],v => { const updated={id:step?.id || crypto.randomUUID(),name:v.name.trim(),mode:v.mode,target:Number(v.target),unit:v.mode === "timer" ? "сек" : v.unit.trim(),increment:Number(v.increment)};
    if(runningTimer?.habit === hb.id && runningTimer?.step === step?.id) stopTimer();
    const current=S.habits.find(x=>x.id === hb.id) || hb;
    put("habits",{...current,measures:step ? (current.measures || []).map(x=>x.id===step.id ? updated:x) : [...(current.measures || []),updated]});save();
  },step && (() => {if(!confirm("Қадамды алып тастау керек пе?")) return; if(runningTimer?.step===step.id) stopTimer();const current=S.habits.find(x=>x.id===hb.id) || hb;put("habits",{...current,measures:(current.measures || []).filter(x=>x.id!==step.id)});save();}));
}
function startTimer(hb,step,date) {
  if(runningTimer) { if(!confirm("Қазір жүріп тұрған таймерді сақтап, жаңасын бастау керек пе?")) return; stopTimer(); }
  runningTimer={habit:hb.id,step:step?.id || "",date,startedAt:Date.now()};localStorage.setItem("jospar.timer",JSON.stringify(runningTimer));render();
}
function stopTimer() {
  if(!runningTimer) return;
  const timer=runningTimer,hb=S.habits.find(x=>x.id === timer.habit),delta=timerDelta(timer);
  runningTimer=null;localStorage.removeItem("jospar.timer");
  if(hb) editAt(hb,timer.date,log => {if(timer.step === "$habit") log.count+=delta;else if(timer.step) log.values={...log.values,[timer.step]:(log.values?.[timer.step] || 0)+delta};else log.focusSeconds=(log.focusSeconds || 0)+delta;});else render();
}
function renderTimerDock() {
  let dock=document.getElementById("timer-dock");if(!dock){dock=h("aside",{id:"timer-dock","aria-label":"Жүріп тұрған таймер"});document.body.append(dock);}
  if(!runningTimer){dock.hidden=true;return;}dock.hidden=false;
  const hb=S.habits.find(x=>x.id===runningTimer.habit),step=runningTimer.step === "$habit" && hb ? habitMeasure(hb) : hb?.measures?.find(x=>x.id===runningTimer.step);
  const base=runningTimer.step === "$habit" ? JO.logOf(S,runningTimer.habit,runningTimer.date)?.count || 0 : runningTimer.step ? JO.logOf(S,runningTimer.habit,runningTimer.date)?.values?.[runningTimer.step] || 0 : 0;
  dock.replaceChildren(h("button",{class:"ghost",onclick:() => {if(hb){openHabit(hb);habitDate=runningTimer.date;render();}}},main(step?.name || "Фокус",hb?.name || "Әдет")),h("b",{class:"num","data-timer-dock":""},clockText(base+timerDelta(runningTimer))),h("button",{onclick:stopTimer},"Кідірту"));
}
setInterval(() => {
  if(!runningTimer) return;
  const base=runningTimer.step === "$habit" ? JO.logOf(S,runningTimer.habit,runningTimer.date)?.count || 0 : runningTimer.step ? JO.logOf(S,runningTimer.habit,runningTimer.date)?.values?.[runningTimer.step] || 0 : 0;
  document.querySelectorAll("[data-timer-dock]").forEach(el=>{el.textContent=clockText(base+timerDelta(runningTimer));});
  const hb=S.habits.find(x=>x.id===runningTimer.habit),step=runningTimer.step === "$habit" && hb ? habitMeasure(hb) : hb?.measures?.find(x=>x.id===runningTimer.step);
  document.querySelectorAll("[data-timer-value]").forEach(el=>{el.textContent=`${clockText(base+timerDelta(runningTimer))} / ${clockText(step?.target || 0)}`;});
},1000);
function noteForm(hb) {
  const log=JO.logOf(S,hb.id,selectedDay());
  ask("Күндік жазба",[{name:"note",label:"Бүгін қалай өтті?",type:"textarea",value:log?.note,optional:true},...(hb.kind === "bad" ? [{name:"reason",label:"Сүріну себебі немесе байқаған триггер",type:"textarea",optional:true,value:log?.reason}] : [])],v=>edit(hb,l=>{l.note=v.note.trim();if(hb.kind === "bad")l.reason=v.reason.trim();}));
}
function changeHabitState(hb,state) {
  const breaks=[...(hb.breaks || []).map(b=>({...b}))];
  if(state === "active") {const last=breaks.at(-1);if(last && !last.end)last.end=today();}
  else if(!breaks.at(-1) || breaks.at(-1).end) breaks.push({start:today(),end:""});
  put("habits",{...hb,state:state === "active" ? undefined:state,breaks});save();
}
function profileForm() {
  ask("Профиль параметрлері",[
    {name:"name",label:"Атыңыз",optional:true,value:preferences.name},
    {name:"avatar",label:"Аватар белгісі (мысалы, 🌱)",optional:true,value:preferences.avatar},
    {name:"timeZone",label:"Уақыт белдеуі (мысалы, Asia/Qostanay)",value:preferences.timeZone},
    {name:"weekStart",label:"Аптаның бірінші күні",options:[["1","Дүйсенбі"],["0","Жексенбі"]],value:String(preferences.weekStart)}
  ],v=>{try{new Intl.DateTimeFormat("en",{timeZone:v.timeZone.trim()}).format();}catch{alert("Уақыт белдеуі танылмады. Мысалы: Asia/Qostanay");return false;}
    preferences={...preferences,name:v.name.trim(),avatar:[...v.avatar.trim()].slice(0,8).join("") || "🌱",timeZone:v.timeZone.trim(),weekStart:Number(v.weekStart)};
    localStorage.setItem("jospar.preferences",JSON.stringify(preferences));render();});
}
function comparisonPanel() {
  const c=JO.periodComparison(S,today(),preferences.weekStart);
  const card=(label,current,previous)=>h("div",{class:"comparison-tile"},h("span",{class:"eyebrow"},label),h("strong",{class:"num"},`${current} `,h("small",{},"ұпай")),h("p",{class:"muted"},`Бұрын: ${previous} ұпай`),h("span",{class:"change-chip"+(current>=previous ? " positive":"")},`${current-previous>=0 ? "+":""}${current-previous} ұпай`));
  return sec("Алдыңғы кезеңмен салыстыру",h("div",{class:"comparison-grid"},card("Осы апта",c.week,c.previousWeek),card("Осы ай",c.month,c.previousMonth)),h("p",{class:"muted helper"},"Екі кезеңнің бірдей күндері салыстырылады."));
}

function goalExtras(g) {
  const tasks=S.tasks.filter(x=>x.goal===g.id),next=tasks.filter(x=>!x.done).sort((a,b)=>(a.due || "9").localeCompare(b.due || "9"))[0];
  const history=[...tasks.filter(x=>x.done).map(x=>({date:x.doneAt,label:`✓ ${x.title}`})),...(g.history || []).map(x=>({date:x.date,label:`Нәтиже: ${x.current} ${g.unit || ""}`}))].sort((a,b)=>b.date.localeCompare(a.date));
  return h("div",{},h("p",{},next ? `Келесі қадам: ${next.title}` : "Ашық қадам жоқ"),
    h("button",{onclick:()=>taskForm({goal:g.id,due:"",milestone:true})},"Аралық меже қосу"),
    ...tasks.filter(x=>x.milestone).map(x=>h("p",{class:"muted"},`${x.done ? "✓" : "○"} Аралық меже: ${x.title}`)),
    h("details",{},h("summary",{},"Орындалу тарихы және динамика"),...history.slice(0,30).map(e=>h("p",{class:"muted"},`${e.date} · ${e.label}`)),...S.habits.filter(hb=>hb.goal===g.id).map(hb=>{
      const previous=JO.rate(S,hb,JO.addDays(today(),-7),7),current=JO.rate(S,hb,today(),7);
      return h("p",{class:"muted"},`${hb.name}: осы 7 күн ${current ? `${current.done}/${current.total}`:"—"} · алдыңғы 7 күн ${previous ? `${previous.done}/${previous.total}`:"—"}`);
    }),!history.length && empty("Тарих әлі жоқ.")));
}
function undoLast() {
  if(!undoState) return;
  if(runningTimer) {alert("Қайтару алдында таймерді кідіртіңіз.");return;}
  const previous=undoState;undoState=null;
  for(const k of LISTS) {const ids=new Set(previous[k].map(x=>x.id));for(const e of [...S[k]])if(!ids.has(e.id))rm(k,e.id);for(const e of previous[k])put(k,e);}
  persist();checkpoint=JSON.stringify(Object.fromEntries(LISTS.map(k=>[k,S[k]])));render();Sync.schedule();
}
function importBackup() {
  const input=h("input",{type:"file",accept:"application/json,.json"});
  input.addEventListener("change",async()=>{const file=input.files?.[0];if(!file)return;
    try{if(file.size>15*1024*1024)throw new Error("Файл 15 МБ-тан үлкен.");const decoded=JO.restoreEntries(JSON.parse(await file.text()));
      if(runningTimer)throw new Error("Қалпына келтіру алдында таймерді кідіртіңіз.");
      if(!confirm("Көшірмедегі жазбалар қосылады. Бірдей нөмірі бар жазбалар жаңарады, басқа жазбалар сақталады. Жалғастыру керек пе?"))return;
      for(const k of LISTS)for(const entry of decoded[k]) {
        if(k === "logs"){const existing=S.logs.find(l=>l.habit===entry.habit && l.date===entry.date);if(existing && existing.id!==entry.id)rm("logs",existing.id);}
        put(k,entry);
      }save();toast("Сақтық көшірме қалпына келтірілді","check");
    }catch(e){alert(e.message || "Көшірмені оқу мүмкін емес.");}});input.click();
}
function basketControls() {
  return h("div",{class:"basket-tools"},h("input",{id:"basket-search",type:"search",placeholder:"Іздеу…","aria-label":"Қоржыннан іздеу",value:basketQuery,oninput:e=>{basketQuery=e.target.value;render();const field=document.getElementById("basket-search");field?.focus();}}),
    h("select",{"aria-label":"Қоржын сүзгісі",onchange:e=>{basketFilter=e.target.value;render();}},...[['all','Барлығы'],['active','Белсенді'],['late','Мерзімі өткен'],['important','Маңызды · 4–5'],['paused','Кідіртілген'],['archived','Архив']].map(([value,label])=>h("option",{value,selected:basketFilter===value},label))));
}
function basketMatches(e) {
  if(!(e.title || e.name || "").toLocaleLowerCase().includes(basketQuery.toLocaleLowerCase()))return false;
  if(basketFilter === "late")return Boolean(e.due && !e.done && e.due<today());
  if(basketFilter === "important")return e.w>=4;
  if(basketFilter === "paused" || basketFilter === "archived")return e.state===basketFilter;
  if(basketFilter === "active")return !e.done && !e.state;
  return true;
}

/* ---------- Челлендж: әдеттер тобы ----------
   Әдет бөлек те (тізімнен), челлендж ішінде де орындалады — жазба біреу, сондықтан барлық челленджде бірден есептеледі.
   «Бірге орындау» — әдеттерді ретімен бір-бірлеп ашатын режим. */
function challengeForm(c) {
  const usable = S.habits.filter((hb) => hb.state !== "archived" || c?.habits.includes(hb.id));
  ask(c?.id ? "Челленджді өзгерту" : "Жаңа челлендж", [
    { name: "name", label: "Атауы: Таңғы челлендж, Жаттығу…", value: c?.name },
    { name: "habits", label: "Әдеттер · басқан ретіңізбен орындалады", type: "checks", options: usable.map((hb) => [hb.id, hb.name]), value: c?.habits || [], empty: "Алдымен әдет қосыңыз: «+» → Әдет." },
    { name: "end", label: "Аяқталу күні · бос болса, мерзімсіз", type: "date", optional: true, value: c?.end, more: true },
    { name: "time", label: "Басталу уақыты", type: "time", optional: true, value: c?.time, more: true },
    { name: "icon", label: "Белгіше", type: "icons", options: [["", "Белгісіз"], ...JO.GOAL_ICONS.map((k) => [k, GOAL_ICON_NAMES[k]])], value: c?.icon ?? "", more: true },
    { name: "color", label: "Түс", type: "colors", options: Object.entries(HABIT_COLOR_NAMES), value: c?.color ?? "", more: true },
  ], (v) => {
    const ids = v.habits.split(",").filter((id) => S.habits.some((hb) => hb.id === id));
    if (!ids.length) { alert("Челленджге кемінде бір әдет таңдаңыз."); return false; }
    const created = c?.created ?? today();
    if (v.end && v.end < created) { alert("Аяқталу күні басталу күнінен ерте болмауы керек."); return false; }
    const mins = c?.mins ? Object.fromEntries(Object.entries(c.mins).filter(([id]) => ids.includes(id))) : null;
    const { mins: _m, end: _e, ...base } = c || {};
    const next = { ...base, id: c?.id ?? crypto.randomUUID(), name: v.name.trim().slice(0, 40), habits: ids, time: v.time || "", icon: v.icon || "", color: v.color || "", created, ...(v.end ? { end: v.end } : {}), ...(mins && Object.keys(mins).length ? { mins } : {}) };
    put("challenges", next); save();
    if (!c?.id) openChallenge(next);
  }, c?.id && (() => {
    if (!confirm(`«${c.name}» челленджі өшіріледі. Әдеттер мен олардың тарихы сақталады. Жалғастыру ма?`)) return;
    rm("challenges", c.id); selectedChallenge = ""; challengeRun = -1; save();
  }));
}
function openChallenge(c) { selectedTask = ""; selectedHabit = ""; habitDate = ""; selectedChallenge = c.id; challengeRun = -1; render(); document.getElementById("view").scrollTop = 0; }
const challengeMark = (c) => h("span", { class: "hmark", "data-c": c.color || "" }, ic(c.icon || "award"));
function challengeRow(c, t = today()) {
  const d = JO.challengeDay(S, c, t, preferences.weekStart), r = JO.challengeRuns(S, c, t, preferences.weekStart);
  const m = challengeMinSummary(c, t);
  const sub = [d.total ? `Бүгін ${d.done}/${d.total}` : "Бүгін жоспарда жоқ", m.total && `Минимум ${m.met}/${m.total}`, c.time, `${c.habits.length} әдет`].filter(Boolean).join(" · ");
  return h("div", { class: "row habit-overview challenge-row" + (d.complete ? " complete" : "") }, h("button", { class: "line", onclick: () => openChallenge(c), "aria-label": `${c.name}: челлендж бетін ашу` }, challengeMark(c), main(c.name, sub),
    h("span", { class: "streak-badge" + (r.cur > 0 ? " burning" : ""), title: `Толық орындалған күндер қатары: ${r.cur}` }, ic("flame"), h("b", { class: "num" }, r.cur)), ic("chevron")));
}
// Минимумдар (challenge-min.js): мүше әдеттің «аптасына кемінде N рет» сияқты шарты, әр челленджде өзінше
const challengeRange = (c) => ({ start: c.created, end: c.end || "" });
const challengeMinSummary = (c, t = today()) => CM.challengeMins(S, c.habits.map((id) => ({ habit: id, min: c.mins?.[id] })), challengeRange(c), t, preferences.weekStart);
function minForm(c, hb) {
  const cur = CM.minOf(c.mins?.[hb.id]);
  ask(`Минимум · ${hb.name}`, [
    { name: "per", label: "Кезең", options: [["day", "Күніне"], ["week", "Аптасына"], ["month", "Айына"], ["challenge", "Челлендж бойы"]], value: cur?.per || "week" },
    ...(CM.canSum(hb) ? [{ name: "sum", label: "Нені санау", options: [["", "Орындалған күндер"], ["sum", `Жалпы мөлшер · ${CM.minUnit({ sum: true }, hb)}`]], value: cur?.sum ? "sum" : "" }] : []),
    { name: "times", label: CM.canSum(hb) ? "Кемінде қанша · күн не жалпы мөлшер" : "Кемінде неше рет", type: "number", min: 1, step: 1, value: cur?.times || 1 },
  ], (v) => {
    const min = CM.minOf({ times: Math.round(Number(v.times)), per: v.per, sum: v.sum === "sum" });
    if (!min) { alert(v.sum === "sum" ? "Жалпы мөлшер 1-ден кем болмауы керек." : "Бұл кезеңге мұндай сан келмейді: аптасына 7-ден, айына 31-ден аспайды."); return false; }
    const fresh = S.challenges.find((x) => x.id === c.id) || c;
    put("challenges", { ...fresh, mins: { ...(fresh.mins || {}), [hb.id]: min } }); save();
  }, cur && (() => { const fresh = S.challenges.find((x) => x.id === c.id) || c, mins = Object.fromEntries(Object.entries(fresh.mins || {}).filter(([id]) => id !== hb.id)); const { mins: _, ...rest } = fresh; put("challenges", Object.keys(mins).length ? { ...rest, mins } : rest); save(); }));
}
function minSection(c, t) {
  const sum = challengeMinSummary(c, t), byId = new Map(sum.rows.map((r) => [r.habit, r]));
  const habits = JO.challengeHabits(S, c).filter((hb) => hb.kind !== "neutral");
  if (!habits.length) return null;
  return sec(sum.total ? `Минимумдар · ${sum.met}/${sum.total}` : "Минимумдар", h("p", { class: "muted helper" }, "Әдетке осы челленджде ғана шарт қойыңыз: мысалы, аптасына кемінде 4 рет. Басқа челленджде сол әдеттің шарты бөлек болады."),
    ...habits.map((hb) => { const r = byId.get(hb.id);
      return h("div", { class: "row" }, h("button", { class: "line", onclick: () => minForm(c, hb), "aria-label": `${hb.name}: минимумды өзгерту` }, dot(r?.now.met ? "on" : "", r?.now.met), main(hb.name, r ? [CM.minLabel(r.min, r.now, hb), r.history.pct !== null && `кезеңдердің ${r.history.pct}%-ында орындалды`].filter(Boolean).join(" · ") : "Минимум қойылмаған"), ic(r ? "edit" : "plus"))); }));
}
// Жоспаргер: бүгін жоспарда бар челлендждер
function challengesToday(t) {
  const list = S.challenges.filter((c) => JO.challengeDay(S, c, t, preferences.weekStart).total > 0).sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
  return list.length > 0 && sec(`Челлендждер · ${list.length}`, ...list.map((c) => challengeRow(c, t)));
}
// Қоржын → Әдеттер: барлық челлендж
function challengeList() {
  return h("section", { class: "sec" }, h("header", { class: "row" }, h("h2", {}, S.challenges.length ? `Челлендждер · ${S.challenges.length}` : "Челлендждер"), h("button", { class: "ghost sm", onclick: () => challengeForm() }, ic("plus"), "Қосу")),
    ...S.challenges.map((c) => challengeRow(c)), !S.challenges.length && h("p", { class: "muted helper" }, "Бірнеше әдетті бір топқа жинаңыз. Бір әдет бірнеше челленджде тұра алады, ал бір рет орындағаныңыз барлығында есептеледі."));
}
// Қарапайым белгі қойылатын әдет (таймер, санақ, қадамсыз) — «Бәрін белгілеу» тек соларды белгілейді
const simpleHabit = (hb) => hb.kind === "good" && JO.trackingOf(hb) === "check" && !hb.steps.length && !hb.measures?.length;
function markSimple(c, t) {
  for (const { habit, status } of JO.challengeDay(S, c, t, preferences.weekStart).items) {
    if (status === "done" || !simpleHabit(habit)) continue;
    const l = JO.logOf(S, habit.id, t) || { id: crypto.randomUUID(), habit: habit.id, date: t, done: [], slip: false, resist: 0, count: 0 };
    l.done = [...new Set([...l.done, 0])]; put("logs", l);
  }
  save(); if (JO.challengeDay(S, c, t, preferences.weekStart).complete) toast(`«${c.name}» бүгін толық орындалды!`, "award");
}
function challengePage() {
  const c = S.challenges.find((x) => x.id === selectedChallenge);
  if (!c) { selectedChallenge = ""; challengeRun = -1; return PAGES[tab](); }
  const t = today(), d = JO.challengeDay(S, c, t, preferences.weekStart), r = JO.challengeRuns(S, c, t, preferences.weekStart);
  const back = h("button", { class: "ghost", onclick: () => { selectedChallenge = ""; challengeRun = -1; render(); } }, "← Артқа");
  if (challengeRun >= 0 && d.items.length) { // «Бірге орындау»: әдеттер ретімен, бір-бірлеп
    const i = Math.min(challengeRun, d.items.length - 1), hb = d.items[i].habit, last = i === d.items.length - 1;
    const finish = () => { challengeRun = -1; render(); if (JO.challengeDay(S, c, t, preferences.weekStart).complete) toast(`«${c.name}» бүгін толық орындалды!`, "award"); };
    return [h("button", { class: "ghost", onclick: () => { challengeRun = -1; render(); } }, "← Тізімге қайту"),
      h("p", { class: "eyebrow" }, `${c.name} · ${i + 1}/${d.items.length}`), bar(Math.round(d.done / d.items.length * 100)),
      sec(hb.name, dayRow(hb, true), JO.habitChallenges(S, hb.id).length > 1 && h("p", { class: "muted helper" }, `Бұл әдет ${JO.habitChallenges(S, hb.id).map((x) => `«${x.name}»`).join(", ")} челлендждерінде бар: бір орындағаныңыз барлығында есептеледі.`)),
      h("div", { class: "quantity-actions" }, h("button", { disabled: i === 0, onclick: () => { challengeRun = i - 1; render(); } }, "← Алдыңғы"),
        h("button", { class: "primary", onclick: () => { if (last) finish(); else { challengeRun = i + 1; render(); } } }, last ? "Аяқтау" : "Келесі →"))];
  }
  const ids = new Set(d.items.map((x) => x.habit.id)), rest = JO.challengeHabits(S, c).filter((hb) => !ids.has(hb.id));
  const simpleLeft = d.items.filter((x) => x.status !== "done" && simpleHabit(x.habit)).length, firstOpen = d.items.findIndex((x) => x.status !== "done");
  return [back,
    h("div", { class: "page-heading" }, h("h1", {}, c.name), h("button", { onclick: () => challengeForm(c) }, ic("edit"), "Өңдеу")),
    h("p", { class: "muted sub" }, [c.time && `Басталуы: ${c.time}`, c.end && `${dshort(c.end)} дейін`, `Толық орындалған күндер қатары: ${r.cur}`, `ең ұзақ: ${r.best}`].filter(Boolean).join(" · ")),
    d.total > 0 ? h("section", { class: "sec today-summary" }, h("div", { class: "summary-heading" }, h("span", { class: "eyebrow" }, "Бүгін"), h("strong", { class: "summary-number num" }, `${d.done}`, h("span", { class: "muted" }, ` / ${d.total}`))), bar(Math.round(d.done / d.total * 100)),
      h("div", { class: "quantity-actions" }, !d.complete && h("button", { class: "primary", onclick: () => { challengeRun = firstOpen < 0 ? 0 : firstOpen; render(); } }, ic("play"), "Бірге орындау"),
        simpleLeft > 0 && h("button", { onclick: () => markSimple(c, t) }, ic("check"), `Белгілейтіндерін бітіру · ${simpleLeft}`)),
      d.complete && h("p", { class: "muted" }, "Бүгінгі челлендж толық орындалды ✓"))
      : empty("Бүгін бұл челленджде жоспарланған әдет жоқ."),
    d.items.length > 0 && sec("Әдеттер · бөлек орындауға да болады", ...d.items.map((x) => dayRow(x.habit))),
    rest.length > 0 && sec("Бүгін жоспарда жоқ", ...rest.map(habitRow)),
    minSection(c, t),
    !c.habits.length && empty("Челленджде әдет жоқ. «Өңдеу» арқылы қосыңыз.")];
}

addEventListener("online", render);
addEventListener("offline", render);
render();
Sync.start();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});

