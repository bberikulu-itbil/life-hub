"use strict";
/* Jospar есептеу ядросы: DOM-сыз, тестке ыңғайлы. Күндер — «YYYY-MM-DD» жолдары.
   Әдет: { id, name, kind: good|bad|neutral, steps: [ішкі пункттер], time: "HH:MM"|"", dur: минут, created }
   Күн жазбасы (әдет + күн үшін біреу): { id, habit, date, done: [орындалған пункт нөмірлері], slip, resist, count }
   Тапсырма: { id, title, goal: мақсат id|"", due: күн|"", time, dur, done (items.done бағаны), doneAt: күн|"" }
   Мақсат (SMART): { id, title, why, deadline } — өлшемі: оған байланған тапсырмалардың орындалуы
   Челлендж: { id, name, habits: [әдет id, орындалу ретімен], mins: { әдет id: { times, per } }, icon, color, time, created, end } — әдеттер тобы;
     бір әдет бірнеше челленджде тұра алады, минимумы әр челленджде өзінше (challenge-min.js) */
const MS = 864e5;
const dnum = (s) => { const [y, m, d] = s.split("-").map(Number); return Date.UTC(y, m - 1, d) / MS; };
const dstr = (n) => new Date(n * MS).toISOString().slice(0, 10);
const addDays = (s, n) => dstr(dnum(s) + n);
const daysBetween = (a, b) => dnum(b) - dnum(a);
const HABIT_COLORS = ["blue", "green", "purple", "pink", "red", "teal", "amber", "gray"];
const GOAL_ICONS = ["target", "book", "briefcase", "activity", "star", "globe", "award", "heart", "home", "flame", "code", "sun"];
const KINDS = ["good", "bad", "neutral"];

const scheduled = (h, date) => date >= h.created && !(h.breaks || []).some(b => date >= b.start && (!b.end || date < b.end)) && (!h.days?.length || h.days.includes(new Date(date + "T12:00:00Z").getUTCDay()));
const goalMetric = (g) => ({ current: Math.max(0, Number(g.current) || 0), target: Math.max(0, Number(g.target) || 0) });
const amount = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0;
const trackingOf = h => ["check","timer","counter","steps"].includes(h.tracking) ? h.tracking : h.steps?.length || h.measures?.length ? "steps" : h.target > 0 ? "counter" : "check";
const need = (h) => h.pass === 0 ? 1e-9 : h.target * (h.pass || 1); // «Орындалды» шарты: 1 — мақсатқа жетсе, 0,8 — 80%, 0 — кемі бір жазба
const stepCount = (h) => Math.max(1, h.steps.length); // пунктсіз жақсы әдет — бір «пункт»
const logOf = (S, id, date) => S.logs.find((l) => l.habit === id && l.date === date);

// «Аптасына/айына N рет» әдеті (h.per, h.times): кезеңнің шекарасы және кезеңдегі орындалған күн саны
function periodOf(h, date, weekStart = 1) {
  if (h.per === "days") return { from: addDays(date, 1 - h.times), to: date }; // «N күн сайын»: ағымдағы күнмен аяқталатын N күндік терезе
  if (h.per === "month") return { from: date.slice(0, 8) + "01", to: new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7), 0)).toISOString().slice(0, 10) };
  const from = addDays(date, -((new Date(date + "T12:00:00Z").getUTCDay() - weekStart + 7) % 7));
  return { from, to: addDays(from, 6) };
}
function periodProgress(S, h, date, weekStart = 1) {
  const { from, to } = periodOf(h, date, weekStart);
  const done = S.logs.filter((l) => l.habit === h.id && l.date >= from && l.date <= date && dayStatus(h, l) === "done").length;
  return h.per === "days" ? { from, to, times: 1, done: Math.min(done, 1) } : { from, to, times: h.times, done };
}
// Күні жоспарда бар ма: кезеңдік әдет мақсатқа жеткен соң, сол күні орындалмаса, тізімнен кетеді
const dueOn = (S, h, date, weekStart = 1) => scheduled(h, date) && (!h.per || dayStatus(h, logOf(S, h.id, date)) === "done" || (() => { const p = periodProgress(S, h, date, weekStart); return p.done < p.times; })());
// Соңғы n кезеңнің қаншасы орындалды (аяқталған кезеңдер, ағымдағысы — мақсатқа жетсе ғана)
function periodHits(S, h, today, n, weekStart = 1) {
  let hit = 0, total = 0, date = today;
  for (let i = 0; i < n; i++) {
    const { from, to } = periodOf(h, date, weekStart);
    if (to < h.created) break;
    const done = S.logs.filter((l) => l.habit === h.id && l.date >= from && l.date <= to && dayStatus(h, l) === "done").length, ok = done >= (h.per === "days" ? 1 : h.times);
    if (ok || to < today) { total++; if (ok) hit++; }
    date = addDays(from, -1);
  }
  return { hit, total };
}

// Жақсы: барлық пункт белгіленсе орындалды. Жаман: сүрінбесе — автоматты орындалды. Бейтарап: бақылау ғана.
function dayStatus(h, log) {
  if(h.kind === "good" && h.tracking) {
    const mode=trackingOf(h);
    if(mode === "timer" || mode === "counter") return h.target > 0 && amount(log?.count) >= need(h) ? "done" : "todo";
    if(mode === "check") return log?.done?.includes(0) ? "done" : "todo";
    const hasSteps=h.steps.length || h.measures?.length;
    return hasSteps && h.steps.every((_,i)=>log?.done?.includes(i)) && (h.measures || []).every(step=>amount(log?.values?.[step.id])>=step.target) ? "done" : "todo";
  }
  if (h.kind === "good") { const d = new Set(log?.done); const stepsDone = (!h.steps.length || h.steps.every((_, i) => d.has(i))) && (h.measures || []).every(step => amount(log?.values?.[step.id]) >= step.target); return (h.target > 0 ? amount(log?.count) >= need(h) && stepsDone : (h.steps.length || h.measures?.length ? stepsDone : d.has(0))) ? "done" : "todo"; }
  if (h.kind === "bad") return log?.slip ? "slip" : "done";
  return "tally";
}

// Серия/ең ұзақ серия. Жақсы әдетте бүгін де есептеледі; жаманда бүгін күн жабылғанша есептелмейді (ертең расталады)
function runs(S, h, today) {
  if (h.per) return { cur: 0, best: 0 }; // кезеңдік әдетте күн сайынғы қатар мағынасыз
  const m = new Map(S.logs.filter((l) => l.habit === h.id).map((l) => [l.date, l]));
  const ok = (d) => dayStatus(h, m.get(d)) === "done";
  const bad = h.kind === "bad", last = bad ? addDays(today, -1) : today;
  let cur = 0, best = 0, run = 0;
  for (let d = h.created; dnum(d) <= dnum(last); d = addDays(d, 1)) { if (!scheduled(h, d)) continue; run = ok(d) ? run + 1 : 0; best = Math.max(best, run); }
  if (h.kind === "neutral") return { cur: 0, best: 0 };
  cur = run; // соңғы күнге дейінгі қатар
  if (!bad && !ok(today)) { // жақсы әдет: бүгін әлі орындалмаса, серия үзілмейді — кешегіге дейін санаймыз
    cur = 0;
    for (let d = addDays(today, -1); dnum(d) >= dnum(h.created) && (!scheduled(h, d) || ok(d)); d = addDays(d, -1)) { if (scheduled(h, d)) cur++; }
  }
  if (bad && m.get(today)?.slip) cur = 0;
  return { cur, best };
}

// Соңғы `days` күндегі орындалу: { done, total } (бейтараптан — null). Бүгін: жақсы әдет орындалса ғана есептеледі, жаман әдет бүгін есептелмейді
function rate(S, h, today, days = 30) {
  if (h.kind === "neutral") return null;
  const m = new Map(S.logs.filter((l) => l.habit === h.id).map((l) => [l.date, l]));
  let done = 0, total = 0;
  for (let d = dnum(h.created) > dnum(today) - days + 1 ? h.created : addDays(today, 1 - days); dnum(d) <= dnum(today); d = addDays(d, 1)) {
    if (!scheduled(h, d)) continue;
    const ok = dayStatus(h, m.get(d)) === "done";
    if (h.per && !ok) continue; // кезеңдік әдетте өткізілген күн — сәтсіздік емес
    if (d === today && (h.kind === "bad" || !ok)) continue;
    total++; if (ok) done++;
  }
  return { done, total };
}

// Талдау: кезеңдегі апта күндері бойынша орындалу және күн сайынғы мән (жоспарлы күндер; rate-пен бірдей ереже)
function habitStats(S, h, today, days) {
  const m = new Map(S.logs.filter((l) => l.habit === h.id).map((l) => [l.date, l]));
  const wd = Array.from({ length: 7 }, () => ({ done: 0, total: 0 })), series = []; let sum = 0;
  for (let d = dnum(h.created) > dnum(today) - days + 1 ? h.created : addDays(today, 1 - days); dnum(d) <= dnum(today); d = addDays(d, 1)) {
    if (!scheduled(h, d)) continue;
    const l = m.get(d), ok = dayStatus(h, l) === "done";
    if (h.per && !ok) continue;
    if (d === today && (h.kind === "bad" || !ok)) continue;
    const w = wd[new Date(d + "T12:00:00Z").getUTCDay()]; w.total++; if (ok) w.done++;
    const value = amount(l?.count); sum += value; series.push({ date: d, value });
  }
  return { wd, series, avg: series.length ? sum / series.length : 0 };
}

// Челлендж — әдеттер тобы. Орындалу әдеттің өз күн жазбасынан алынады: әдетті бір рет орындасаң
// (бөлек те, челлендж ішінде де), ол өзі тұрған барлық челленджде есептеледі.
const challengeHabits = (S, c) => c.habits.map((id) => S.habits.find((h) => h.id === id)).filter((h) => h && h.state !== "archived");
// Күндегі күйі: сол күні жоспарда бар әдеттер (бейтарап бақылау әдеті санға кірмейді)
function challengeDay(S, c, date, weekStart = 1) {
  const items = challengeHabits(S, c).filter((h) => h.kind !== "neutral" && dueOn(S, h, date, weekStart)).map((h) => ({ habit: h, status: dayStatus(h, logOf(S, h.id, date)) }));
  const done = items.filter((x) => x.status === "done").length;
  return { items, done, total: items.length, complete: items.length > 0 && done === items.length };
}
// Челлендж толық орындалған күндер қатары. Әдеті жоспарланбаған күн қатарды үзбейді; бүгін әлі бітпесе де үзілмейді
function challengeRuns(S, c, today, weekStart = 1) {
  let run = 0, best = 0;
  for (let d = c.created; d <= today; d = addDays(d, 1)) {
    const day = challengeDay(S, c, d, weekStart);
    if (!day.total) continue;
    if (day.complete) run++; else if (d !== today) run = 0;
    best = Math.max(best, run);
  }
  return { cur: run, best };
}
// Әдет қай челлендждерде тұр
const habitChallenges = (S, id) => (S.challenges || []).filter((c) => c.habits.includes(id));
// Әдеттің челлендждерін өзгерту: таңдалғанына соңынан қосылады, таңдалмағанынан алынады. Өзгерген челлендждер қайтады
function setHabitChallenges(S, id, ids) {
  const want = new Set(ids), changed = [];
  for (const c of S.challenges || []) {
    const has = c.habits.includes(id);
    if (has === want.has(c.id)) continue;
    const mins = has && c.mins ? Object.fromEntries(Object.entries(c.mins).filter(([k]) => k !== id)) : c.mins; // шыққан әдеттің минимумы да кетеді
    changed.push({ ...c, habits: has ? c.habits.filter((x) => x !== id) : [...c.habits, id], ...(mins ? { mins } : {}) });
  }
  return changed;
}

// Қосалқы тапсырмалар негізгі тапсырмамен бірге сақталады.
const taskStepProgress = t => ({done:t.done ? t.subtasks?.length || 0 : (t.subtasks || []).filter(s => s.done).length,total:t.subtasks?.length || 0}); // Hub/ассистент тапсырманы жапса, қадамдары жабылмайды: орындалған тапсырма — барлық қадам орындалған
function taskWithSubtasks(t, subtasks, date) {
  const done = subtasks.length ? subtasks.every(s => s.done) : t.done;
  return {...t,subtasks,done,doneAt:done ? t.done && t.doneAt ? t.doneAt : date : ""};
}
function toggleTaskState(t,date) {
  const done=!t.done;
  return {...t,done,doneAt:done ? date : "",...(t.subtasks?.length ? {subtasks:t.subtasks.map(s=>({...s,done}))} : {})};
}
// Мақсат: байланған тапсырмалар бойынша прогресс
const goalProgress = (S, g) => { const t = S.tasks.filter((x) => x.goal === g.id); return { done: t.filter((x) => x.done).length, total: t.length }; };

// Сандық мақсаттың қарқыны: басынан мерзіміне дейін бірқалыпты өссе, бүгін қанша болуы керек
function goalPace(g, today) {
  const { current, target } = goalMetric(g), start = g.start || g.history?.[0]?.date;
  if (!(target > 0) || !start || start >= g.deadline) return null;
  const total = daysBetween(start, g.deadline), el = Math.min(Math.max(daysBetween(start, today), 0), total), left = Math.max(daysBetween(today, g.deadline), 0);
  const expected = Math.round(target * el / total), diff = current - expected, rest = Math.max(target - current, 0);
  return { start, total, expected, diff, left, state: current >= target ? "done" : diff < 0 ? "behind" : diff > 0 ? "ahead" : "on", perWeek: left > 0 ? Math.round(rest / (left / 7) * 10) / 10 : rest };
}
// Осы аптада мақсат бойынша қанша өскені (апта басындағы нәтижеден)
function goalWeekGain(g, today, weekStart = 1) {
  const from = periodOf({ per: "week" }, today, weekStart).from, hist = [...(g.history || [])].sort((a, b) => a.date.localeCompare(b.date));
  const before = hist.filter((e) => e.date < from).pop(), base = before ? before.current : (hist[0]?.current ?? goalMetric(g).current);
  return Math.max(goalMetric(g).current - base, 0);
}

// Мақсаттың қадамдары және бүгінге дейінгі жоспарланған әдет күндері.
function goalOverview(S, g, today) {
  const tasks = goalProgress(S, g), habits = S.habits.filter(h => h.goal === g.id && h.kind !== "neutral");
  let done = tasks.done, total = tasks.total;
  for (const hb of habits) {
    const end = g.deadline < today ? g.deadline : today;
    for (let d = hb.created; d <= end; d = addDays(d, 1)) {
      if (!scheduled(hb, d) || (hb.kind === "bad" && d === today)) continue;
      total++; if (dayStatus(hb, logOf(S, hb.id, d)) === "done") done++;
    }
  }
  return { done, total, pct: total ? Math.round(done / total * 100) : 0 };
}

// .ics экспорт (Google/Apple күнтізбесіне бір реттік импорт): орындалмаған тапсырмалар мен мақсат мерзімдері
function icsOf(S, now = new Date()) {
  const ymd = (d) => d.replace(/-/g, ""), esc = (t) => String(t).replace(/[\\;,]/g, "\\$&").replace(/\s+/g, " ").trim(), stamp = now.toISOString().replace(/[-:]|\.\d+/g, "");
  const ev = (uid, title, date, time, dur) => {
    const L = ["BEGIN:VEVENT", `UID:${uid}@jospar`, `DTSTAMP:${stamp}`, `SUMMARY:${esc(title)}`];
    if (time) { const e = new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8), +time.slice(0, 2), +time.slice(3, 5) + (dur || 30))).toISOString().replace(/[-:]|\.\d+/g, "").slice(0, 15); L.push(`DTSTART:${ymd(date)}T${time.replace(":", "")}00`, `DTEND:${e}`); }
    else L.push(`DTSTART;VALUE=DATE:${ymd(date)}`, `DTEND;VALUE=DATE:${ymd(addDays(date, 1))}`);
    return L.concat("END:VEVENT");
  };
  const out = S.tasks.filter((t) => t.due && !t.done).flatMap((t) => ev(t.id, t.title, t.due, t.time, t.dur)).concat(S.goals.filter((g) => g.deadline).flatMap((g) => ev("goal-" + g.id, "Мақсат мерзімі: " + g.title, g.deadline)));
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Jospar//KK", ...out, "END:VCALENDAR"].join("\r\n");
}

// Күнтізбе: айдың 6 аптасы (42 күн), апта басынан басталады
const monthGrid = (month, weekStart = 1) => { const first = month.slice(0, 7) + "-01", from = addDays(first, -((new Date(first + "T12:00:00Z").getUTCDay() - weekStart + 7) % 7)); return Array.from({ length: 42 }, (_, i) => addDays(from, i)); };
// Күннің мазмұны: сол күнгі әдеттер, тапсырмалар, мерзімі келген мақсаттар және орындалу саны
function dayAgenda(S, date, weekStart = 1) {
  const habits = S.habits.filter((h) => dueOn(S, h, date, weekStart)), tasks = S.tasks.filter((x) => x.due === date), goals = S.goals.filter((g) => g.deadline === date);
  const goods = habits.filter((h) => h.kind === "good"), habitDone = goods.filter((h) => dayStatus(h, logOf(S, h.id, date)) === "done").length, taskDone = tasks.filter((x) => x.done).length;
  return { habits, tasks, goals, habitDone, habitTotal: goods.length, done: habitDone + taskDone, total: goods.length + tasks.length };
}

// Мақсаттың %: сандық меже болса — нәтиже/меже, әйтпесе қадамдар мен әдеттердің орындалуы
const goalPercent = (S, g, today) => { const { current, target } = goalMetric(g); return target > 0 ? Math.min(100, Math.round(current / target * 100)) : goalOverview(S, g, today).pct; };
const goalDone = (S, g, today) => { const { current, target } = goalMetric(g); if (target > 0) return current >= target; const o = goalOverview(S, g, today); return o.total > 0 && o.done === o.total; };

// Басты бетке түсетін тапсырма: мерзімі бүгін, мерзімі өтіп орындалмаған, не бүгін орындалған
const todayTask = (t, today) => t.due === today;

// Осы айдың статистикасы (ай басынан бүгінге дейін)
function monthStats(S, today) {
  const month = today.slice(0, 7), r = S.habits.filter((h) => h.kind === "good").map((h) => rate(S, h, today, Number(today.slice(8)))).filter((x) => x.total);
  const total = r.reduce((t, x) => t + x.total, 0);
  return { tasksDone: S.tasks.filter((t) => t.done && t.doneAt.startsWith(month)).length, goodPct: total ? Math.round(r.reduce((t, x) => t + x.done, 0) / total * 100) : null,
    fights: S.habits.reduce((t, h) => t + (h.kind === "bad" ? fightDays(S, h, month) : 0), 0), slips: S.logs.filter((l) => l.slip && l.date.startsWith(month)).length };
}

// Күн ұпайы: орындалған тапсырмалар (doneAt) + орындалған жақсы әдеттер + сүрінбеген жаман әдеттер (күн жабылғанда) — әрқайсысы өз салмағымен
function dayPoints(S, date, today) {
  let p = S.tasks.reduce((t, x) => t + (x.done && x.doneAt === date ? wt(x.w) : 0), 0);
  for (const h of S.habits) {
    if (h.kind === "neutral" || !scheduled(h, date) || date > today) continue;
    if (dayStatus(h, logOf(S, h.id, date)) === "done" && (h.kind === "good" || date < today)) p += wt(h.w);
  }
  return p;
}
const weekday = (s) => (new Date(dnum(s) * MS).getUTCDay() + 6) % 7; // дүйсенбі = 0

// Профиль: апта/ай ұпайы, белсенді күндер қатары және соңғы `weeks` аптаның жылу картасы (дүйсенбіден басталады)
function profileStats(S, today, weeks = 13) {
  const start = addDays(today, -weekday(today) - 7 * (weeks - 1)), days = [];
  for (let d = start; d <= today; d = addDays(d, 1)) days.push({ date: d, p: dayPoints(S, d, today) });
  const sum = (from) => days.filter((x) => x.date >= from).reduce((t, x) => t + x.p, 0);
  let cur = 0, best = 0, run = 0;
  for (const x of days) { run = x.p > 0 ? run + 1 : 0; best = Math.max(best, run); }
  for (let i = days.length - 1 - (days.at(-1).p > 0 ? 0 : 1); i >= 0 && days[i].p > 0; i--) cur++; // бүгін әлі бос болса, серия үзілмейді
  return { days, week: sum(addDays(today, -weekday(today))), month: sum(today.slice(0, 8) + "01"), cur, best, max: Math.max(0, ...days.map((x) => x.p)) };
}

// Күрес күндері: «Шыдадым» кемінде бір рет басылған күндер (month: «YYYY-MM» болса, сол ай ғана)
const fightDays = (S, h, month = "") => S.logs.filter((l) => l.habit === h.id && l.resist > 0 && l.date.startsWith(month)).length;

// Қолдау хабарлары: тек қазақша, кінәлаусыз. {n} — осы айдағы күрес күні, {best} — ең ұзақ серия
const RESIST = ["Тоқтай алдың. Бұл — нағыз ерік-жігер.", "Бұл айдағы {n}-ші күрес күнің. Әр күн күшейте түседі.", "Қалау келді де өтті, ал таңдау өзіңде қалды.",
  "Мықтысың. Қазір тоқтау — ертеңгі еркіндік.", "Триггер келді — сен жеңдің. Мұны есепке жаздық.", "Сен әдеттің айтқанын емес, өз шешіміңді жасадың.",
  "Бір күрес — бір қадам. Жалғастыр.", "{n}-ші күрес күні тіркелді. Мақтануға татиды."];
const SLIP = ["Бір күн — бүкіл жол емес. Ертең қайта бастаймыз.", "Сүрінуге болады, ең бастысы — қайта тұру.", "Өзіңді кінәлама. Не болғанын байқадың — бұл да жұмыс.",
  "Ең ұзақ қатарың ({best} күн) өзгермейді. Қайта бастау — әлсіздік емес."];
const fill = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k]);
function pickMsg(list, vars, last = -1, rand = Math.random) {
  const ok = list.map((t, i) => i).filter((i) => i !== last && (!/\{best\}/.test(list[i]) || vars.best > 0));
  const i = ok[Math.floor(rand() * ok.length)];
  return { i, text: fill(list[i], vars) };
}


// Өлшенетін қадамдар: секунд, рет немесе еркін өлшем; нәтиже межемен шектелмейді.
function measuresOf(value) {
  if (!Array.isArray(value)) return [];
  const ids = new Set();
  return value.filter(x => x && typeof x.id === "string" && x.id && !ids.has(x.id) && ids.add(x.id) && typeof x.name === "string" && x.name.trim() && ["timer", "counter"].includes(x.mode) && Number.isFinite(x.target) && x.target > 0).map(x => ({ id:x.id, name:x.name.trim(), mode:x.mode, target:x.target, unit:x.mode === "timer" ? "сек" : typeof x.unit === "string" ? x.unit : "рет", increment:Number.isFinite(x.increment) && x.increment > 0 ? x.increment : 1 }));
}
function periodComparison(S, today, weekStart = 1) {
  const day = new Date(today + "T12:00:00Z").getUTCDay(), offset = (day - weekStart + 7) % 7;
  const week = addDays(today, -offset), month = today.slice(0,8) + "01";
  const prevEnd = addDays(month, -1), prevMonth = prevEnd.slice(0,8) + "01";
  const sum = (from, to) => { let n=0; for(let d=from; d<=to; d=addDays(d,1)) n+=dayPoints(S,d,today); return n; };
  const elapsed = daysBetween(month,today);
  return { week:sum(week,today), previousWeek:sum(addDays(week,-7),addDays(today,-7)), month:sum(month,today), previousMonth:sum(prevMonth, addDays(prevMonth, Math.min(elapsed,daysBetween(prevMonth,prevEnd)))) };
}
function restoreEntries(data) {
  if (!data || data.version !== 1) throw new Error("Сақтық көшірме нұсқасы танылмады.");
  const result = {}, allIds = new Set(), logKeys = new Set();
  for(const k of Object.keys(APP_OF)) {
    if(k === "challenges" && data[k] === undefined) { result[k] = []; continue; } // челленджге дейінгі көшірме
    if(!Array.isArray(data[k])) throw new Error("Сақтық көшірме толық емес.");
    result[k] = data[k].map(e => {
      if(!e || typeof e.id !== "string" || !e.id || allIds.has(e.id)) throw new Error("Жазба нөмірі жарамсыз немесе қайталанған.");
      allIds.add(e.id);
      const decoded = fromRow(toRow(k,e));
      if(!decoded) throw new Error("Сақтық көшірмеде жарамсыз жазба бар.");
      if(k === "logs") { const key = decoded.habit + ":" + decoded.date; if(logKeys.has(key)) throw new Error("Бір күнге екі жазба бар."); logKeys.add(key); }
      return decoded;
    });
  }
  const habits = new Set(result.habits.map(h => h.id)), goals = new Set(result.goals.map(g => g.id));
  result.challenges = result.challenges.map(c => { const habitsOf = c.habits.filter(id => habits.has(id)), mins = c.mins && Object.fromEntries(Object.entries(c.mins).filter(([id]) => habitsOf.includes(id))); const { mins: _, ...rest } = c; return { ...rest, habits: habitsOf, ...(mins && Object.keys(mins).length ? { mins } : {}) }; });
  if(result.logs.some(l => !habits.has(l.habit)) || [...result.habits,...result.tasks].some(e => e.goal && !goals.has(e.goal))) throw new Error("Жазбалар арасындағы байланыс толық емес.");
  return result;
}
// ---- Supabase `items` ↔ жергілікті күй ----
const APP_OF = { habits: "jo_habit", logs: "jo_log", tasks: "jo_task", goals: "jo_goal", challenges: "jo_challenge" };
const KEY_OF = Object.fromEntries(Object.entries(APP_OF).map(([k, a]) => [a, k]));
const DATE = /^\d{4}-\d{2}-\d{2}$/, TIME = /^\d{2}:\d{2}$/;
const wt = (v) => (Number.isInteger(v) && v >= 0 && v <= 5 ? v : 1); // салмақ 0–5; 0 — міндетті емес, ұпай бермейді; жоқ болса 1
const text = (v) => typeof v === "string" && v.trim() !== "";
const nn = (v) => Number.isInteger(v) && v >= 0;

// Челлендж минимумдары: әдет id → { times, per }. Мағынасын challenge-min.js (CM.minOf) тексереді, мұнда тек пішіні
const minsOf = (v) => { if (!v || typeof v !== "object" || Array.isArray(v)) return null; const e = Object.entries(v).filter(([k, m]) => k && !["__proto__", "constructor", "prototype"].includes(k) && m && Number.isInteger(m.times) && typeof m.per === "string").map(([k, m]) => [k, { times: m.times, per: m.per, ...(m.sum === true ? { sum: true } : {}) }]); return e.length ? Object.fromEntries(e) : null; };
// Жарамсыз жол — null (интерфейсті бұзбау үшін)
function fromRow(r) {
  const k = KEY_OF[r.app], d = r.data || {};
  if (k === "habits") return typeof d.name === "string" && d.name.trim() && KINDS.includes(d.kind) && DATE.test(d.created)
    ? { id: r.id, name: d.name, kind: d.kind, steps: Array.isArray(d.steps) ? d.steps.filter((s) => typeof s === "string") : [], time: TIME.test(d.time) ? d.time : "", dur: nn(d.dur) ? d.dur : 0, w: wt(d.w), created: d.created,
      ...(["check","timer","counter","steps"].includes(d.tracking) ? {tracking:d.tracking} : {}),
      ...(d.increment !== undefined ? {increment:amount(d.increment) || 1} : {}),
      ...(Array.isArray(d.measures) ? { measures: measuresOf(d.measures) } : {}),
      ...(Array.isArray(d.breaks) ? { breaks:d.breaks.filter(b => b && DATE.test(b.start) && (!b.end || DATE.test(b.end))).map(b => ({start:b.start,end:b.end || ""})) } : {}),
      ...(["week", "month", "days"].includes(d.per) && Number.isInteger(d.times) && d.times >= 1 && d.times <= ({ week: 7, month: 31, days: 365 })[d.per] ? { per: d.per, times: d.times } : {}),
      ...([0, 0.8].includes(d.pass) ? { pass: d.pass } : {}),
      ...(d.state === "paused" || d.state === "archived" ? {state:d.state} : {}),
      ...(GOAL_ICONS.includes(d.icon) ? { icon: d.icon } : {}), ...(HABIT_COLORS.includes(d.color) ? { color: d.color } : {}), ...(typeof d.group === "string" && d.group.trim() ? { group: d.group.trim().slice(0, 30) } : {}),
      ...(Array.isArray(d.days) ? { days: [...new Set(d.days.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))] } : {}), ...(typeof d.goal === "string" ? { goal: d.goal } : {}), ...(d.target !== undefined ? { target: amount(d.target), unit: typeof d.unit === "string" ? d.unit : "" } : {}) } : null;
  if (k === "tasks") return text(d.title)
    ? { id: r.id, title: d.title, goal: typeof d.goal === "string" ? d.goal : "", due: DATE.test(d.due) ? d.due : "", time: TIME.test(d.time) ? d.time : "", dur: nn(d.dur) ? d.dur : 0, w: wt(d.w), ...(Array.isArray(d.subtasks) ? {subtasks:d.subtasks.filter(s=>s && typeof s.id === "string" && s.id && text(s.title)).filter((s,i,a)=>a.findIndex(x=>x.id===s.id)===i).map(s=>({id:s.id,title:s.title.trim(),done:s.done === true}))} : {}),
      ...(d.milestone === true ? {milestone:true} : {}), done: r.done === true, doneAt: r.done === true && DATE.test(d.doneAt) ? d.doneAt : "" } : null;
  if (k === "goals") return text(d.title) && DATE.test(d.deadline) ? { id: r.id, title: d.title, why: typeof d.why === "string" ? d.why : "", deadline: d.deadline, ...(DATE.test(d.start) ? { start: d.start } : {}), ...(GOAL_ICONS.includes(d.icon) ? { icon: d.icon } : {}), ...(Array.isArray(d.history) ? {history:d.history.filter(e => e && DATE.test(e.date) && Number.isFinite(e.current)).map(e => ({date:e.date,current:amount(e.current)}))} : {}), ...(d.target !== undefined || d.current !== undefined ? goalMetric(d) : {}), ...(typeof d.unit === "string" ? { unit: d.unit } : {}) } : null;
  if (k === "challenges") return text(d.name) && DATE.test(d.created)
    ? { id: r.id, name: d.name.trim().slice(0, 40), habits: Array.isArray(d.habits) ? [...new Set(d.habits.filter((x) => typeof x === "string" && x))] : [], created: d.created,
      time: TIME.test(d.time) ? d.time : "", ...(DATE.test(d.end) && d.end >= d.created ? { end: d.end } : {}), ...(minsOf(d.mins) ? { mins: minsOf(d.mins) } : {}), ...(GOAL_ICONS.includes(d.icon) ? { icon: d.icon } : {}), ...(HABIT_COLORS.includes(d.color) ? { color: d.color } : {}) } : null;
  if (k === "logs") return typeof d.habit === "string" && DATE.test(d.date)
    ? { id: r.id, habit: d.habit, date: d.date, done: Array.isArray(d.done) ? d.done.filter(nn) : [], slip: d.slip === true, resist: nn(d.resist) ? d.resist : 0, count: amount(d.count),
      ...(d.values && typeof d.values === "object" && !Array.isArray(d.values) ? {values:Object.fromEntries(Object.entries(d.values).filter(([k,v]) => !["__proto__","constructor","prototype"].includes(k) && Number.isFinite(v) && v >= 0))} : {}),
      ...(d.focusSeconds !== undefined ? {focusSeconds:amount(d.focusSeconds)} : {}),
      ...(typeof d.note === "string" ? {note:d.note} : {}), ...(typeof d.reason === "string" ? {reason:d.reason} : {}) } : null;
  return null;
}
const toRow = (k, e) => {
  const { id, ...data } = e;
  if (k !== "tasks") return { id, app: APP_OF[k], data };
  const { done, ...rest } = data; // «орындалды» — items.done бағанында: K2Life пен ассистент те сол бағанды өзгертеді
  return { id, app: APP_OF[k], data: rest, done };
};

// Сервер негіз; әлі жіберілмеген жергілікті өзгерістер оның үстінен жазылады
function mergePull(S, rows) {
  const next = Object.fromEntries(Object.keys(APP_OF).map((k) => [k, []])), pend = new Map((S.pending || []).map((p) => [p.k + ":" + p.id, p.op]));
  for (const r of rows) {
    const e = fromRow(r);
    if (e && pend.get(KEY_OF[r.app] + ":" + e.id) !== "del") next[KEY_OF[r.app]].push(e);
  }
  for (const p of S.pending || []) {
    const local = p.op === "put" && S[p.k].find((x) => x.id === p.id);
    if (!local) continue;
    const i = next[p.k].findIndex((x) => x.id === p.id);
    if (i >= 0) next[p.k][i] = local; else next[p.k].push(local);
  }
  next.habits.sort((a, b) => a.created.localeCompare(b.created) || a.name.localeCompare(b.name)); // жолдар жаңадан ескіге келеді
  next.challenges.sort((a, b) => a.created.localeCompare(b.created) || a.name.localeCompare(b.name));
  return next;
}

const JO = { icsOf, monthGrid, dayAgenda, challengeHabits, challengeDay, challengeRuns, habitChallenges, setHabitChallenges, periodOf, periodProgress, periodHits, dueOn, habitStats, GOAL_ICONS, HABIT_COLORS, taskStepProgress, taskWithSubtasks, toggleTaskState, trackingOf, measuresOf, periodComparison, restoreEntries, weekday, dayPoints, profileStats, goalOverview, monthGrid, dayAgenda, goalPace, goalWeekGain, goalPercent, goalDone, scheduled, goalMetric, addDays, daysBetween, stepCount, logOf, dayStatus, runs, rate, goalProgress, todayTask, monthStats, fightDays, RESIST, SLIP, pickMsg, APP_OF, fromRow, toRow, mergePull };
if (typeof module !== "undefined") module.exports = JO;
