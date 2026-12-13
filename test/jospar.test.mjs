import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const JO = createRequire(import.meta.url)("../jospar/core.js");

const T = "2026-10-26";
const good = { id: "g", name: "Таңғы жаттығу", kind: "good", steps: ["Шпагат 10 минут", "Отырып тұру 15 рет"], time: "", dur: 0, w: 1, created: "2026-10-20" };
const bad = { id: "b", name: "Тырнақ тістеу", kind: "bad", steps: [], time: "", dur: 0, w: 1, created: "2026-10-20" };
const log = (habit, date, o = {}) => ({ id: habit + date, habit, date, done: [], slip: false, resist: 0, count: 0, ...o });

test("жақсы әдет: тек барлық пункт белгіленгенде орындалды", () => {
  assert.equal(JO.dayStatus(good, undefined), "todo");
  assert.equal(JO.dayStatus(good, log("g", T, { done: [0] })), "todo");
  assert.equal(JO.dayStatus(good, log("g", T, { done: [0, 1] })), "done");
  const solo = { ...good, steps: [] }; // пунктсіз — бір белгі жеткілікті
  assert.equal(JO.dayStatus(solo, log("g", T, { done: [0] })), "done");
});

test("жаман әдет: автоматты орындалды, сүрінсе — slip", () => {
  assert.equal(JO.dayStatus(bad, undefined), "done");
  assert.equal(JO.dayStatus(bad, log("b", T, { resist: 2 })), "done");
  assert.equal(JO.dayStatus(bad, log("b", T, { slip: true })), "slip");
});

test("жақсы әдет сериясы: бүгін әлі орындалмаса, үзілмейді", () => {
  const S = { logs: ["2026-10-24", "2026-10-25"].map((d) => log("g", d, { done: [0, 1] })) };
  assert.deepEqual(JO.runs(S, good, T), { cur: 2, best: 2 });
  S.logs.push(log("g", T, { done: [0, 1] }));
  assert.deepEqual(JO.runs(S, good, T), { cur: 3, best: 3 });
  assert.deepEqual(JO.runs({ logs: [] }, good, T), { cur: 0, best: 0 });
});

test("жаман әдет сериясы: бүгін күн жабылғанша есептелмейді, сүрінсе 0, ең ұзақ сақталады", () => {
  assert.deepEqual(JO.runs({ logs: [] }, bad, T), { cur: 6, best: 6 }); // 20–25 қазан
  assert.deepEqual(JO.runs({ logs: [] }, { ...bad, created: T }, T), { cur: 0, best: 0 }); // бүгін ашылды
  const S = { logs: [log("b", "2026-10-23", { slip: true })] };
  assert.deepEqual(JO.runs(S, bad, T), { cur: 2, best: 3 }); // 24–25 және бұрынғы 20–22
  S.logs.push(log("b", T, { slip: true }));
  assert.deepEqual(JO.runs(S, bad, T), { cur: 0, best: 3 });
});

test("бейтарап әдетте серия жоқ", () => {
  assert.deepEqual(JO.runs({ logs: [] }, { ...bad, kind: "neutral" }, T), { cur: 0, best: 0 });
});

test("күрес күндері: бір күнде көп басса да бір күн; ай бойынша сүзгі", () => {
  const S = { logs: [log("b", "2026-10-24", { resist: 3 }), log("b", T, { resist: 1 }), log("b", "2026-09-30", { resist: 1 }), log("b", "2026-10-22")] };
  assert.equal(JO.fightDays(S, bad), 3);
  assert.equal(JO.fightDays(S, bad, "2026-10"), 2);
});

test("pickMsg: қайталанбайды, {best} тек 0-ден жоғары болғанда, сан орнына қойылады", () => {
  const r = JO.pickMsg(JO.RESIST, { n: 5 }, 1, () => 0);
  assert.notEqual(r.i, 1);
  assert.ok(!/\{/.test(r.text));
  for (let k = 0; k < 40; k++) assert.ok(!/NaN|undefined|\{/.test(JO.pickMsg(JO.SLIP, { best: 0 }, -1, Math.random).text));
  assert.match(JO.pickMsg(["{best} күн"], { best: 4 }).text, /^4 күн$/);
  for (const t of [...JO.RESIST, ...JO.SLIP]) assert.ok(!/\p{Extended_Pictographic}/u.test(t), "эмодзи болмауы керек");
});

test("fromRow: жарамсыз жолдар — null, жарамдылары түзетіледі", () => {
  const row = (app, data) => ({ id: "x", app, data });
  assert.equal(JO.fromRow(row("jo_habit", { name: " ", kind: "good", created: T })), null);
  assert.equal(JO.fromRow(row("jo_habit", { name: "А", kind: "evil", created: T })), null);
  assert.equal(JO.fromRow(row("jo_log", { habit: "g", date: "ертең" })), null);
  assert.equal(JO.fromRow(row("money", { amount: 1 })), null);
  assert.deepEqual(JO.fromRow(row("jo_habit", { name: "А", kind: "good", created: T, steps: ["a", 5], time: "9:00", dur: -1 })), { id: "x", name: "А", kind: "good", steps: ["a"], time: "", dur: 0, w: 1, created: T });
  assert.deepEqual(JO.fromRow(row("jo_log", { habit: "g", date: T, done: [0, "1", -2], resist: "x" })).done, [0]);
});

test("toRow ↔ fromRow айналымы", () => {
  const r = JO.toRow("habits", good);
  assert.equal(r.app, "jo_habit");
  assert.deepEqual(JO.fromRow(r), good);
});

test("mergePull: сервер негіз, кезектегі өзгеріс жеңеді, кезектегі өшіру қайтып келмейді", () => {
  const rows = [JO.toRow("habits", good), JO.toRow("habits", bad), JO.toRow("logs", log("g", T, { done: [0] }))];
  const local = log("g", T, { done: [0, 1] });
  const S = { habits: [], logs: [local], pending: [{ k: "logs", id: local.id, op: "put", n: 1 }, { k: "habits", id: "b", op: "del", n: 2 }] };
  const m = JO.mergePull(S, [...rows.slice(0, 2), { ...rows[2], id: local.id }]);
  assert.deepEqual(m.habits.map((h) => h.id), ["g"]);
  assert.deepEqual(m.logs[0].done, [0, 1]);
});

const task = (o = {}) => ({ id: "t", title: "ClassFlow коды", goal: "", due: "", time: "", dur: 0, w: 1, done: false, doneAt: "", ...o });

test("rate: жақсы әдет — бүгін тек орындалса есептеледі; жаман — бүгін есептелмейді; бейтарап — null", () => {
  const S = { logs: ["2026-10-24", "2026-10-25"].map((d) => log("g", d, { done: [0, 1] })) };
  assert.deepEqual(JO.rate(S, good, T), { done: 2, total: 6 }); // 20–25: екеуі орындалды, бүгін әлі орындалмады — санамайды
  S.logs.push(log("g", T, { done: [0, 1] }));
  assert.deepEqual(JO.rate(S, good, T), { done: 3, total: 7 });
  assert.deepEqual(JO.rate({ logs: [log("b", "2026-10-23", { slip: true })] }, bad, T), { done: 5, total: 6 }); // 20–25, бүгін жоқ
  assert.deepEqual(JO.rate({ logs: [] }, { ...good, created: "2026-09-01" }, T, 30), { done: 0, total: 29 }); // 30 күндік терезе: 27.09–25.10
  assert.equal(JO.rate({ logs: [] }, { ...bad, kind: "neutral" }, T), null);
});

test("goalProgress: тек осы мақсатқа байланған тапсырмалар", () => {
  const S = { tasks: [task({ id: "1", goal: "G", done: true }), task({ id: "2", goal: "G" }), task({ id: "3", goal: "X", done: true }), task({ id: "4" })] };
  assert.deepEqual(JO.goalProgress(S, { id: "G" }), { done: 1, total: 2 });
  assert.deepEqual(JO.goalProgress(S, { id: "Z" }), { done: 0, total: 0 });
});

test("todayTask: жоспаргерде тек бүгінге белгіленген тапсырмалар", () => {
  const y = "2026-10-25", tm = "2026-10-27";
  assert.ok(JO.todayTask(task({ due: T }), T));
  assert.ok(!JO.todayTask(task({ due: y }), T));
  assert.ok(!JO.todayTask(task({ due: y, done: true, doneAt: T }), T));
  assert.ok(JO.todayTask(task({ due: T, done: true, doneAt: y }), T)); // мерзімі бүгін болса, ертерек орындалса да көрінеді
  assert.ok(!JO.todayTask(task({ due: y, done: true, doneAt: y }), T));
  assert.ok(!JO.todayTask(task({ due: tm }), T));
  assert.ok(!JO.todayTask(task({}), T));
});

test("monthStats: тапсырма, жақсы әдет %, күрес күндері, сүрінулер — тек осы ай", () => {
  const S = {
    habits: [good, bad],
    tasks: [task({ done: true, doneAt: "2026-10-03" }), task({ id: "2", done: true, doneAt: "2026-09-30" }), task({ id: "3" })],
    logs: [log("g", "2026-10-24", { done: [0, 1] }), log("b", "2026-10-22", { resist: 2 }), log("b", "2026-10-23", { slip: true }), log("b", "2026-09-15", { slip: true, resist: 1 })],
  };
  assert.deepEqual(JO.monthStats(S, T), { tasksDone: 1, goodPct: 17, fights: 1, slips: 1 }); // 20–25 қазанда 1/6
  assert.equal(JO.monthStats({ habits: [], tasks: [], logs: [] }, T).goodPct, null);
});

test("fromRow: тапсырма мен мақсат", () => {
  const row = (app, data, done = false) => ({ id: "x", app, data, done });
  assert.equal(JO.fromRow(row("jo_task", { title: "  " })), null);
  assert.equal(JO.fromRow(row("jo_goal", { title: "А", deadline: "жақында" })), null);
  assert.deepEqual(JO.fromRow(row("jo_task", { title: "А", due: "2026-10-30", time: "9", doneAt: "2026-10-26" }, true)), { id: "x", title: "А", goal: "", due: "2026-10-30", time: "", dur: 0, w: 1, done: true, doneAt: "2026-10-26" });
  assert.equal(JO.fromRow(row("jo_task", { title: "А", done: false, doneAt: "2026-10-26" })).doneAt, ""); // орындалмаған — doneAt жоқ
  const g = { id: "x", title: "Олимпиада банкі", why: "Оқушыларға", deadline: "2026-12-20" };
  assert.deepEqual(JO.fromRow(JO.toRow("goals", g)), g);
  assert.deepEqual(JO.fromRow(JO.toRow("tasks", task({ id: "x" }))), task({ id: "x" }));
});

test("mergePull: тапсырма мен мақсат та біріктіріледі", () => {
  const t = task({ id: "t1", title: "Жергілікті", done: true, doneAt: T });
  const S = { habits: [], logs: [], tasks: [t], goals: [], pending: [{ k: "tasks", id: "t1", op: "put", n: 1 }] };
  const m = JO.mergePull(S, [JO.toRow("tasks", task({ id: "t1", title: "Серверде" })), JO.toRow("goals", { id: "g1", title: "М", why: "", deadline: "2026-12-01" })]);
  assert.equal(m.tasks[0].title, "Жергілікті");
  assert.equal(m.goals.length, 1);
});

test("тапсырманың «орындалды» белгісі — items.done бағанында (Hub пен ассистент те сол бағанды өзгертеді)", () => {
  const r = JO.toRow("tasks", task({ id: "x", done: true, doneAt: T }));
  assert.equal(r.done, true);
  assert.ok(!("done" in r.data) && r.data.doneAt === T);
  assert.equal(JO.toRow("goals", { id: "g", title: "М", why: "", deadline: T }).done, undefined); // басқа жазбаларға бағана жазылмайды
  const fromHub = { id: "x", app: "jo_task", data: { title: "А", done: false }, done: true }; // Hub белгілесе, дерек ішіндегі done есептелмейді
  assert.equal(JO.fromRow(fromHub).done, true);
  assert.equal(JO.fromRow({ ...fromHub, done: false, data: { title: "А", done: true } }).done, false);
  assert.equal(JO.fromRow({ id: "x", app: "jo_task", data: { title: "А" } }).done, false); // ассистент жазған жаңа тапсырма
});

test("салмақ: 0–5, жоқ не жарамсыз болса 1; 0 сақталады", () => {
  const r = (w) => JO.fromRow({ id: "x", app: "jo_task", data: { title: "А", w } }).w;
  assert.deepEqual([r(0), r(5), r(3), r(undefined), r(6), r(-1), r("5"), r(2.5)], [0, 5, 3, 1, 1, 1, 1, 1]);
  assert.equal(JO.fromRow(JO.toRow("habits", { ...good, w: 4 })).w, 4);
});

test("dayPoints: тапсырма, жақсы және жаман әдет салмағымен; 0 салмақ пен бейтарап ұпай бермейді", () => {
  const S = { habits: [{ ...good, steps: [], w: 5 }, bad, { id: "n", name: "Су", kind: "neutral", steps: [], time: "", dur: 0, w: 3, created: "2026-10-20" }],
    logs: [log("g", "2026-10-25", { done: [0] }), log("b", "2026-10-24", { slip: true })],
    tasks: [task({ id: "a", done: true, doneAt: "2026-10-25", w: 3 }), task({ id: "z", done: true, doneAt: "2026-10-25", w: 0 }), task({ id: "u", w: 5 })], goals: [], pending: [] };
  assert.equal(JO.dayPoints(S, "2026-10-25", T), 5 + 1 + 3); // жақсы 5 + жаман 1 (сүрінбеген) + тапсырма 3
  assert.equal(JO.dayPoints(S, "2026-10-24", T), 0); // сүрінген күн, ештеңе орындалмаған
  assert.equal(JO.dayPoints(S, T, T), 0); // бүгін: жаман әдет күн жабылғанша есептелмейді
  assert.equal(JO.dayPoints(S, "2026-10-19", T), 0); // әдет құрылғанға дейін
});

test("profileStats: апта/ай ұпайы, қатар, жылу картасы дүйсенбіден басталады", () => {
  const S = { habits: [], logs: [], goals: [], pending: [], tasks: ["2026-10-23", "2026-10-24", "2026-10-26"].map((d, i) => task({ id: "t" + i, done: true, doneAt: d, w: 2 })) };
  const st = JO.profileStats(S, T); // 2026-10-26 — дүйсенбі
  assert.equal(st.days.length, 13 * 7 - 6); // соңғы апта тек дүйсенбі
  assert.equal(new Date(st.days[0].date + "T00:00:00Z").getUTCDay(), 1);
  assert.equal(st.days.at(-1).date, T);
  assert.deepEqual([st.week, st.month, st.cur, st.best, st.max], [2, 6, 1, 2, 2]);
  assert.equal(JO.profileStats(S, "2026-10-27").cur, 1); // бүгін бос — кешегі қатар үзілмейді
  assert.equal(JO.profileStats({ ...S, tasks: [] }, T).max, 0);
});


test("апталық кесте: демалыс күні серияны үзбейді және пайызға кірмейді", () => {
  const hb = { id: "weekly", name: "Оқу", kind: "good", steps: [], created: "2026-11-02", days: [1, 3, 5] };
  const state = { habits: [hb], logs: ["2026-11-02", "2026-11-04"].map(date => ({ habit: hb.id, date, done: [0] })) };
  assert.equal(JO.scheduled(hb, "2026-11-03"), false);
  assert.equal(JO.scheduled(hb, "2026-11-04"), true);
  assert.deepEqual(JO.runs(state, hb, "2026-11-05"), { cur: 2, best: 2 });
  assert.deepEqual(JO.rate(state, hb, "2026-11-05"), { done: 2, total: 2 });
});

test("жаңа мақсат пен әдет өрістері бұлттан қайтқанда сақталады", () => {
  const hb = { id: "weekly", name: "Оқу", kind: "good", steps: [], time: "", dur: 0, created: "2026-11-02", w: 1, days: [1, 3], goal: "books" };
  const goal = { id: "books", title: "12 кітап", why: "Даму", deadline: "2026-12-31", current: 3, target: 12, unit: "кітап" };
  assert.deepEqual(JO.fromRow(JO.toRow("habits", hb)), hb);
  assert.deepEqual(JO.fromRow(JO.toRow("goals", goal)), goal);
});


test("сандық әдет: меже мен ішкі қадамдар бірге орындалады", () => {
  const hb = { ...good, target: 2.5, unit: "км", steps: ["Қыздырыну"] };
  assert.equal(JO.dayStatus(hb, { count: 2.5, done: [] }), "todo");
  assert.equal(JO.dayStatus(hb, { count: 2, done: [0] }), "todo");
  assert.equal(JO.dayStatus(hb, { count: 2.5, done: [0] }), "done");
  assert.equal(JO.dayStatus({ ...hb, steps: [] }, { count: 3 }), "done");
  const row = JO.toRow("habits", { ...hb, id: "metric" });
  assert.equal(JO.fromRow(row).target, 2.5);
  assert.equal(JO.fromRow(row).unit, "км");
  assert.equal(JO.fromRow(JO.toRow("logs", { id: "log", habit: "metric", date: T, count: 2.5 })).count, 2.5);
});

test("мақсаттың прогресіне өз қадамдары мен жоспарланған әдет күндері кіреді", () => {
  const hb = { ...good, id: "h", goal: "G", created: "2026-11-02", steps: [], days: [1,3,5] };
  const S = { habits: [hb], tasks: [task({ goal: "G", done: true }), task({ goal: "X" })], logs: [{ habit: "h", date: "2026-11-02", done: [0] }] };
  assert.deepEqual(JO.goalOverview(S, { id: "G", deadline: "2026-12-31" }, "2026-11-04"), { done: 2, total: 3, pct: 67 });
  assert.deepEqual(JO.goalOverview(S, { id: "empty", deadline: "2026-12-31" }, "2026-11-04"), { done: 0, total: 0, pct: 0 });
});

test("кез келген әдетте таймер, санақ және көлем қадамдары бірге өлшенеді, артығы сақталады", () => {
  const hb = {...good, steps:[], measures:[
    {id:"seconds",name:"Таймер қадамы",mode:"timer",target:60,unit:"сек",increment:1},
    {id:"reps",name:"Санақ қадамы",mode:"counter",target:10,unit:"рет",increment:1},
    {id:"volume",name:"Көлем қадамы",mode:"counter",target:2,unit:"л",increment:0.25}
  ]};
  const entry=log(hb.id,T,{values:{seconds:75,reps:12,volume:2.25}});
  assert.equal(JO.dayStatus(hb,entry),"done");
  assert.equal(JO.dayStatus(hb,{...entry,values:{...entry.values,volume:1.75}}),"todo");
  assert.equal(JO.dayStatus(hb,undefined),"todo");
  assert.deepEqual(JO.fromRow(JO.toRow("habits",hb)).measures,hb.measures);
  assert.deepEqual(JO.fromRow(JO.toRow("logs",entry)).values,entry.values);
  assert.equal(JO.dayStatus({...hb,steps:["Қарапайым қадам"]},entry),"todo");
  assert.equal(JO.dayStatus({...hb,steps:["Қарапайым қадам"]},{...entry,done:[0]}),"done");
});

test("кідіртілген күндер серияны бұзбайды, жалғастырғанда тарих сақталады", () => {
  const hb={...good,steps:[],breaks:[{start:"2026-10-23",end:"2026-10-26"}]};
  const state={habits:[hb],logs:[log(hb.id,"2026-10-20",{done:[0]}),log(hb.id,"2026-10-21",{done:[0]}),log(hb.id,"2026-10-22",{done:[0]})],tasks:[]};
  assert.equal(JO.scheduled(hb,"2026-10-24"),false);
  assert.equal(JO.scheduled(hb,T),true);
  assert.deepEqual(JO.runs(state,hb,T),{cur:3,best:3});
  assert.deepEqual(JO.rate(state,hb,T),{done:3,total:3});
  assert.deepEqual(JO.fromRow(JO.toRow("habits",hb)).breaks,hb.breaks);
});

test("күндік жазба, себеп және фокус бұлт айналымында сақталады", () => {
  const entry=log("g",T,{note:"Жазба",reason:"Себеп",focusSeconds:75,values:{m:2.25}});
  assert.deepEqual(JO.fromRow(JO.toRow("logs",entry)),entry);
});

test("аптаның басталу күні салыстыруға әсер етеді", () => {
  const state={habits:[],logs:[],tasks:[task({done:true,doneAt:"2026-11-01",w:3}),task({done:true,doneAt:"2026-11-02",w:2}),task({done:true,doneAt:"2026-10-26",w:4})]};
  const mon=JO.periodComparison(state,"2026-11-02",1),sun=JO.periodComparison(state,"2026-11-02",0);
  assert.equal(mon.week,2);assert.equal(mon.previousWeek,4);assert.equal(sun.week,5);assert.equal(sun.previousWeek,4);
});

test("көшірме толық тексеріледі: қате байланыс пен қайталанған жазба қабылданбайды", () => {
  const backup={version:1,habits:[good],logs:[log("g",T,{values:{a:75}})],tasks:[],goals:[]};
  assert.equal(JO.restoreEntries(backup).logs[0].values.a,75);
  assert.throws(()=>JO.restoreEntries({...backup,version:9}));
  assert.throws(()=>JO.restoreEntries({...backup,habits:[]}));
  assert.throws(()=>JO.restoreEntries({...backup,logs:[...backup.logs,{...backup.logs[0],id:"other"}]}));
});


test("әдеттің тікелей түрлері жасырын қадамдарға тәуелді емес",()=>{
  const hb={...good,target:60,tracking:"timer",measures:[{id:"old",target:100}]};
  assert.equal(JO.dayStatus(hb,log("g",T,{count:75})),"done");
  assert.equal(JO.dayStatus({...hb,tracking:"counter",target:10},log("g",T,{count:12})),"done");
  assert.equal(JO.dayStatus({...hb,tracking:"check"},log("g",T,{done:[0]})),"done");
  assert.equal(JO.dayStatus({...hb,tracking:"steps"},log("g",T,{count:75})),"todo");
  assert.equal(JO.fromRow(JO.toRow("habits",{...hb,increment:0.25})).tracking,"timer");
  assert.equal(JO.fromRow(JO.toRow("habits",{...hb,increment:0.25})).increment,0.25);
});

test("қосалқы тапсырмалар: соңғы қадам ата-ананы аяқтайды, қайта ашу прогресті қайтарады",()=>{
  const t=task({subtasks:[{id:"one",title:"Бірінші",done:true},{id:"two",title:"Екінші",done:false}]});
  assert.deepEqual(JO.taskStepProgress(t),{done:1,total:2});
  const finished=JO.taskWithSubtasks(t,t.subtasks.map(s=>({...s,done:true})),T);
  assert.equal(finished.done,true);assert.equal(finished.doneAt,T);
  const reopened=JO.taskWithSubtasks(finished,finished.subtasks.map(s=>({...s,done:s.id!=="one"})),T);
  assert.equal(reopened.done,false);assert.equal(reopened.doneAt,"");
  assert.deepEqual(JO.fromRow(JO.toRow("tasks",finished)).subtasks,finished.subtasks);
  assert.equal(JO.toggleTaskState(finished,T).subtasks.every(s=>!s.done),true);
  const added=JO.taskWithSubtasks(finished,[...finished.subtasks,{id:"three",title:"Үшінші",done:false}],T);
  assert.equal(added.done,false);
  assert.equal(JO.taskWithSubtasks(t,t.subtasks.filter(s=>s.id!=="two"),T).done,true);
});

test("мақсат белгішесі: тізімдегісі сақталады, жарамсыз не жоқ болса қосылмайды (интерфейс «target» көрсетеді)", () => {
  const row = (icon) => ({ id: "g", app: "jo_goal", data: { title: "Олимпиада", deadline: "2026-12-20", ...(icon !== undefined && { icon }) } });
  assert.equal(JO.fromRow(row("book")).icon, "book");
  assert.ok(!("icon" in JO.fromRow(row("<script>"))) && !("icon" in JO.fromRow(row())));
  assert.equal(JO.fromRow(JO.toRow("goals", { id: "g", title: "М", why: "", deadline: "2026-12-20", icon: "star" })).icon, "star");
  assert.ok(JO.GOAL_ICONS.includes("target") && new Set(JO.GOAL_ICONS).size === JO.GOAL_ICONS.length);
});

test("Hub не ассистент тапсырманы жапса, қосалқы қадамдар да орындалған есептеледі", () => {
  const t = { subtasks: [{ id: "a", title: "x", done: true }, { id: "b", title: "y", done: false }] };
  assert.deepEqual(JO.taskStepProgress(t), { done: 1, total: 2 });
  assert.deepEqual(JO.taskStepProgress({ ...t, done: true }), { done: 2, total: 2 });
  assert.deepEqual(JO.taskStepProgress({ done: true }), { done: 0, total: 0 });
});

test("әдет: белгіше, түс, топ — тек жарамды мән өтеді", () => {
  const row = (extra) => ({ id: "h", app: "jo_habit", data: { name: "Су", kind: "good", created: "2026-12-01", ...extra } });
  const ok = JO.fromRow(row({ icon: "book", color: "blue", group: "  Таңертең " }));
  assert.deepEqual([ok.icon, ok.color, ok.group], ["book", "blue", "Таңертең"]);
  const bad = JO.fromRow(row({ icon: "<x>", color: "#fff", group: "  " }));
  assert.ok(!("icon" in bad) && !("color" in bad) && !("group" in bad));
  assert.equal(JO.fromRow(JO.toRow("habits", ok)).color, "blue");
});

test("әдет: «орындалды» шарты және талдау", () => {
  const hb = { id: "h", name: "Су", kind: "good", tracking: "counter", target: 10, steps: [], created: "2026-11-30", days: [], pass: 0.8 };
  const log = (date, count) => ({ id: date, habit: "h", date, done: [], count });
  assert.equal(JO.dayStatus(hb, log("x", 8)), "done");
  assert.equal(JO.dayStatus(hb, log("x", 7.9)), "todo");
  assert.equal(JO.dayStatus({ ...hb, pass: 0 }, log("x", 0.1)), "done");
  assert.equal(JO.dayStatus({ ...hb, pass: 0 }, log("x", 0)), "todo");
  assert.equal(JO.dayStatus({ ...hb, pass: undefined }, log("x", 9)), "todo"); // ескі әдет: тек мақсатқа жетсе
  const S = { logs: [log("2026-11-30", 10), log("2026-12-01", 4)] }, st = JO.habitStats(S, hb, "2026-12-02", 30);
  assert.deepEqual(st.series.map((p) => p.value), [10, 4]); // бүгін (орындалмаған) есептелмейді
  assert.equal(st.avg, 7);
  assert.deepEqual([st.wd[1], st.wd[2]], [{ done: 1, total: 1 }, { done: 0, total: 1 }]); // 30 қараша — дүйсенбі, 1 желтоқсан — сейсенбі
  assert.equal(JO.fromRow({ id: "h", app: "jo_habit", data: { name: "Су", kind: "good", created: "2026-12-01", pass: 0.8 } }).pass, 0.8);
  assert.ok(!("pass" in JO.fromRow({ id: "h", app: "jo_habit", data: { name: "Су", kind: "good", created: "2026-12-01", pass: 5 } })));
});

test("әдет: аптасына/айына N рет", () => {
  const hb = { id: "h", name: "Жүгіру", kind: "good", steps: [], created: "2026-11-01", days: [], per: "week", times: 2 };
  const log = (date) => ({ id: date, habit: "h", date, done: [0], count: 0 });
  const S = { logs: [log("2026-11-30")] }; // дүйсенбі
  assert.deepEqual(JO.periodOf(hb, "2026-12-02"), { from: "2026-11-30", to: "2026-12-06" });
  assert.deepEqual(JO.periodOf({ per: "month" }, "2026-02-10"), { from: "2026-02-01", to: "2026-02-28" });
  assert.equal(JO.periodProgress(S, hb, "2026-12-02").done, 1);
  assert.ok(JO.dueOn(S, hb, "2026-12-02")); // 1/2 — әлі тізімде
  S.logs.push(log("2026-12-01"));
  assert.ok(!JO.dueOn(S, hb, "2026-12-02")); // 2/2 — мақсатқа жетті, бүгін тізімнен кетті
  assert.ok(JO.dueOn(S, hb, "2026-12-01")); // орындалған күні көрінеді
  assert.deepEqual(JO.runs(S, hb, "2026-12-02"), { cur: 0, best: 0 });
  assert.deepEqual(JO.rate(S, hb, "2026-12-02", 30), { done: 2, total: 2 }); // өткізілген күн сәтсіздік емес
  assert.deepEqual(JO.periodHits(S, hb, "2026-12-02", 3), { hit: 1, total: 3 }); // өткен екі апта 0 рет — өткізілген кезең
  assert.equal(JO.fromRow({ id: "h", app: "jo_habit", data: { name: "Ж", kind: "good", created: "2026-11-01", per: "week", times: 3 } }).times, 3);
  assert.ok(!("per" in JO.fromRow({ id: "h", app: "jo_habit", data: { name: "Ж", kind: "good", created: "2026-11-01", per: "week", times: 9 } })));
});

test("әдет: N күн сайын", () => {
  const hb = { id: "h", name: "Шаш", kind: "good", steps: [], created: "2026-11-01", days: [], per: "days", times: 5 };
  const S = { logs: [{ id: "a", habit: "h", date: "2026-11-30", done: [0], count: 0 }] };
  assert.ok(!JO.dueOn(S, hb, "2026-12-02")); // 2 күн бұрын орындалды — әлі ертерек
  assert.ok(!JO.dueOn(S, hb, "2026-12-04")); // 30 қараша + 4 күн
  assert.ok(JO.dueOn(S, hb, "2026-12-05")); // 5 күн өтті — мерзімі келді
  assert.ok(JO.dueOn(S, hb, "2026-11-30")); // орындалған күні көрінеді
  assert.deepEqual(JO.periodProgress(S, hb, "2026-12-02"), { from: "2026-11-28", to: "2026-12-02", times: 1, done: 1 });
  assert.ok(JO.dueOn({ logs: [] }, hb, "2026-12-02")); // әлі орындалмаған — тізімде
  assert.equal(JO.fromRow({ id: "h", app: "jo_habit", data: { name: "Ш", kind: "good", created: "2026-11-01", per: "days", times: 5 } }).per, "days");
});

test("goalPace: артта / жоспар бойынша / алда, аптасына қанша керек", () => {
  const g = { id: "g", title: "К", deadline: "2026-12-31", start: "2026-01-01", target: 12, current: 9 };
  const p = JO.goalPace(g, "2026-12-09");
  assert.equal(p.expected, 11); assert.equal(p.diff, -2); assert.equal(p.state, "behind"); assert.equal(p.left, 22); assert.equal(p.perWeek, 1);
  assert.equal(JO.goalPace({ ...g, current: 11 }, "2026-12-09").state, "on");
  assert.equal(JO.goalPace({ ...g, current: 12 }, "2026-12-09").state, "done");
  assert.equal(JO.goalPace({ ...g, current: 0 }, "2026-01-01").expected, 0); // бастапқы күні күтілетін нәтиже 0
  assert.equal(JO.goalPace({ ...g, target: 0 }, "2026-12-09"), null); // меже жоқ — қарқын жоқ
  assert.equal(JO.goalPace({ ...g, start: undefined }, "2026-12-09"), null); // басы белгісіз — қарқын жоқ
  assert.equal(JO.goalPace({ ...g, start: undefined, history: [{ date: "2026-01-01", current: 0 }] }, "2026-12-09").expected, 11); // басы тарихтан
});
test("goalWeekGain және goalPercent", () => {
  const g = { id: "g", title: "К", deadline: "2026-12-31", target: 12, current: 9, history: [{ date: "2026-12-01", current: 7 }, { date: "2026-12-08", current: 9 }] };
  assert.equal(JO.goalWeekGain(g, "2026-12-09", 1), 2); // апта басы 7 желтоқсан: алдыңғы жазба 7
  assert.equal(JO.goalWeekGain({ ...g, history: [] }, "2026-12-09", 1), 0);
  const S = { habits: [], logs: [], tasks: [task({ id: "1", goal: "G", done: true }), task({ id: "2", goal: "G" })] };
  assert.equal(JO.goalPercent(S, g, "2026-12-09"), 75);
  assert.equal(JO.goalPercent(S, { id: "G", deadline: "2026-12-31" }, "2026-12-09"), 50); // меже жоқ — қадамдар бойынша
  assert.equal(JO.goalDone(S, { ...g, current: 12 }, "2026-12-09"), true);
  assert.equal(JO.goalDone(S, g, "2026-12-09"), false);
});
test("fromRow: мақсаттың start өрісі сақталады", () => {
  const g = { id: "x", title: "А", why: "", deadline: "2026-12-20", start: "2026-10-01" };
  assert.deepEqual(JO.fromRow(JO.toRow("goals", g)), g);
});

test("calendar: monthGrid starts on week start; dayAgenda counts; icsOf escapes and skips done", () => {
  const g = JO.monthGrid("2026-12", 1), s = JO.monthGrid("2026-12", 0);
  assert.equal(g.length, 42); assert.equal(g[0], "2026-11-30"); assert.equal(s[0], "2026-11-29");
  const S = { habits: [{ id: "h", name: "Оқу", kind: "good", created: "2026-12-01", w: 1, steps: [], measures: [] }], logs: [], goals: [{ id: "g", title: "Кітап", deadline: "2026-12-14" }],
    tasks: [{ id: "a", title: "Сабақ, 9", due: "2026-12-14", time: "23:45", dur: 30 }, { id: "b", title: "Х", due: "2026-12-14", done: true }, { id: "c", title: "Күнсіз", due: "" }] };
  const a = JO.dayAgenda(S, "2026-12-14", 1);
  assert.equal(a.tasks.length, 2); assert.equal(a.goals.length, 1); assert.equal(a.habits.length, 1); assert.equal(a.total, 3); assert.equal(a.done, 1);
  const ics = JO.icsOf(S, new Date("2026-12-13T10:00:00Z"));
  assert.match(ics, /SUMMARY:Сабақ\\, 9/); assert.match(ics, /DTEND:20261215T001500/); assert.match(ics, /SUMMARY:Мақсат мерзімі: Кітап/);
  assert.equal(ics.split("BEGIN:VEVENT").length - 1, 2);
});
