"use strict";
/* Challenge ішіндегі минимумдар: «аптасына кемінде 4 рет», «күніне кемінде 3 рет».
   Минимум әдеттің өзінде емес, challenge-дағы мүшелігінде сақталады: бір әдет екі challenge-да екі түрлі минимуммен тұра алады.
   Модельге тәуелсіз: әр функция әдетті (h), минимумды (min) және challenge мерзімін (range) жеке алады.
     min   = { times: N, per: "day"|"week"|"month"|"challenge" }
     range = { start: "YYYY-MM-DD", end: "YYYY-MM-DD"|"" }
   Санау ережесі:
     per "day"  — сол күнгі рет саны: санауыш әдетте log.count, басқа әдетте орындалса 1.
     per басқа  — кезеңдегі орындалған күн саны (core.js-тегі periodProgress-пен бірдей).
     sum: true  — күн емес, жалпы мөлшер саналады: санауышта log.count қосындысы (бет, рет, минут),
                  таймерде минут (секунд / 60). Мысалы { times: 100, per: "month", sum: true } — айына кемінде 100 бет. */
const CM_JO = typeof JO !== "undefined" ? JO : require("./core.js");
const MIN_PERS = ["day", "week", "month", "challenge"];
const MIN_LIMIT = { day: 1000, week: 7, month: 31, challenge: 3650 }, SUM_LIMIT = 100000;

// Сервердегі жарамсыз мән — null (минимумсыз мүше)
function minOf(v) {
  const sum = v?.sum === true && v.per !== "day"; // күніне — бұрыннан мөлшер саналады
  if (!v || typeof v !== "object" || !MIN_PERS.includes(v.per) || !Number.isInteger(v.times) || v.times < 1 || v.times > (sum ? SUM_LIMIT : MIN_LIMIT[v.per])) return null;
  return sum ? { times: v.times, per: v.per, sum: true } : { times: v.times, per: v.per };
}
// Жалпы мөлшерді санауға болатын әдет: санауыш не таймер
const canSum = (h) => h?.kind === "good" && ["counter", "timer"].includes(CM_JO.trackingOf(h));
// Бір күндегі мөлшер (sum режимі): санауышта log.count, таймерде минут; басқа әдетте орындалса 1
function amountOn(h, log) {
  if (!canSum(h)) return dayHit(h, log) ? 1 : 0;
  const v = cmAmount(log?.count);
  return CM_JO.trackingOf(h) === "timer" ? v / 60 : v;
}

const cmAmount = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0;
// Бір күндегі «рет» саны
function unitsOn(h, log) {
  if (h.kind === "good" && CM_JO.trackingOf(h) === "counter") return Math.floor(cmAmount(log?.count));
  return dayHit(h, log) ? 1 : 0;
}
// Күн «орындалды» ма: санауышта меже қойылмаса, кемі бір жазба жеткілікті
function dayHit(h, log) {
  if (h.kind === "good" && CM_JO.trackingOf(h) === "counter" && !(h.target > 0)) return cmAmount(log?.count) > 0;
  return CM_JO.dayStatus(h, log) === "done";
}

// Күн кіретін кезең, challenge мерзімімен қиылған
function minPeriod(min, date, range, weekStart = 1) {
  let from, to;
  if (min.per === "day") from = to = date;
  else if (min.per === "challenge") { from = range.start; to = range.end || ""; }
  else ({ from, to } = CM_JO.periodOf({ per: min.per }, date, weekStart));
  if (from < range.start) from = range.start;
  if (range.end && (!to || to > range.end)) to = range.end;
  return { from, to };
}

// `date` кіретін кезеңдегі прогресс, `today` күнге дейін санайды: { from, to, times, done, met, left }
function minProgress(S, h, min, range, date, weekStart = 1, today = date) {
  const { from, to } = minPeriod(min, date, range, weekStart), last = to && to < today ? to : today;
  let done = 0;
  if (min.per === "day") {
    if (date < h.created || !CM_JO.scheduled(h, date)) return { from, to, times: min.times, done: 0, met: false, left: min.times, off: true }; // жоспарда жоқ күн — өткізілген емес
    done = unitsOn(h, CM_JO.logOf(S, h.id, date));
  }
  else {
    const m = new Map(S.logs.filter((l) => l.habit === h.id).map((l) => [l.date, l]));
    // Жаман әдетте күн жабылмай есептелмейді (core.js-тегі rate сияқты)
    for (let d = from < h.created ? h.created : from; d <= last; d = CM_JO.addDays(d, 1)) {
      if ((h.kind === "bad" && d === today) || !CM_JO.scheduled(h, d)) continue;
      if (min.sum) done += amountOn(h, m.get(d)); else if (dayHit(h, m.get(d))) done++;
    }
    done = Math.round(done * 100) / 100;
  }
  return { from, to, times: min.times, done, met: done >= min.times, left: Math.max(min.times - done, 0) };
}

// Challenge басынан бүгінге дейінгі кезеңдер: аяқталған кезеңдер есептеледі, ағымдағысы — минимумға жетсе ғана
function minHistory(S, h, min, range, today, weekStart = 1) {
  let hit = 0, total = 0;
  const end = range.end && range.end < today ? range.end : today;
  for (let date = range.start < h.created ? h.created : range.start; date <= end;) {
    const p = minProgress(S, h, min, range, date, weekStart, today), closed = p.to && p.to < today;
    if (!p.off && (p.met || closed)) { total++; if (p.met) hit++; }
    if (!p.to) break;
    date = CM_JO.addDays(p.to, 1);
  }
  return { hit, total, pct: total ? Math.round(hit / total * 100) : null };
}

// Challenge бойынша жиынтық. items: [{ habit: id, min }] — минимумсыз мүшелер есепке кірмейді
function challengeMins(S, items, range, today, weekStart = 1) {
  const rows = [];
  for (const it of items || []) {
    const min = minOf(it.min), h = min && S.habits.find((x) => x.id === it.habit);
    if (!h || h.kind === "neutral") continue;
    rows.push({ habit: h.id, min, now: minProgress(S, h, min, range, today, weekStart), history: minHistory(S, h, min, range, today, weekStart) });
  }
  return { rows, met: rows.filter((r) => r.now.met).length, total: rows.length };
}

// Интерфейс мәтіні: «Аптасына кемінде 4 рет · 2/4»
// sum режимінде өлшем бірлігі әдеттен алынады: «Айына кемінде 100 бет · 37/100»
const MIN_WORD = { day: "Күніне", week: "Аптасына", month: "Айына", challenge: "Challenge бойы" };
const minUnit = (min, h) => min.sum && canSum(h) ? (CM_JO.trackingOf(h) === "timer" ? "мин" : h.unit || "рет") : min.sum ? "күн" : "рет";
const minLabel = (min, p, h) => `${MIN_WORD[min.per]} кемінде ${min.times} ${minUnit(min, h)}` + (p ? ` · ${Math.min(Math.floor(p.done), 99999)}/${p.times}` : "");

const CM = { MIN_PERS, SUM_LIMIT, minOf, canSum, amountOn, minUnit, unitsOn, dayHit, minPeriod, minProgress, minHistory, challengeMins, minLabel };
if (typeof module !== "undefined") module.exports = CM;
