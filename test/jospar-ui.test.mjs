import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {webcrypto} from "node:crypto";

// DOM harness tests event/state integration; real layout is checked separately.
function app() {
  class Element {
    constructor(tag){this.tag=tag;this.attrs={};this.children=[];this.events={};this.value="";this.hidden=false;}
    setAttribute(k,v){this.attrs[k]=v;if(k==="value")this.value=v;}
    removeAttribute(k){delete this.attrs[k];}
    addEventListener(k,fn){this.events[k]=fn;}
    append(...children){this.children.push(...children);}
    replaceChildren(...children){this.children=children;}
    showModal(){this.open=true;}
    close(){this.open=false;this.events.close?.();}
    remove(){this.removed=true;}
    focus(){}
    click(){this.events.click?.({currentTarget:this,target:this});}
  }
  const body=new Element("body"),ids=Object.fromEntries(["view","nav","quick-add","toast"].map(id=>[id,new Element(id)]));body.append(...Object.values(ids));
  const walk=node=>[node,...(node.children || []).filter(x=>x instanceof Element).flatMap(walk)];
  const storage=new Map();let now=Date.parse("2026-11-05T04:00:00Z");
  class Clock extends Date {constructor(...args){super(...(args.length?args:[now]));}static now(){return now;}}
  const ctx=vm.createContext({Date:Clock,Intl,crypto:webcrypto,structuredClone,Blob,URL,
    document:{body,documentElement:new Element("html"),createElement:t=>new Element(t),getElementById:id=>ids[id] || walk(body).find(e=>e.attrs.id===id),querySelectorAll:()=>[],addEventListener(){}},
    localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    navigator:{},Sync:{state:"local",busy:false,start(){},schedule(){}},addEventListener(){},scrollTo(){},setInterval(){},setTimeout(){},clearTimeout(){},alert(){},confirm:()=>true,
    FormData:class{constructor(form){this.entries=walk(form).filter(e=>e.attrs.name).map(e=>[e.attrs.name,e.value]);}[Symbol.iterator](){return this.entries[Symbol.iterator]();}}
  });
  vm.runInContext(fs.readFileSync(new URL("../jospar/core.js",import.meta.url),"utf8"),ctx);
  vm.runInContext(fs.readFileSync(new URL("../jospar/challenge-min.js",import.meta.url),"utf8"),ctx);
  vm.runInContext(fs.readFileSync(new URL("../jospar/app.js",import.meta.url),"utf8"),ctx);
  const run=code=>vm.runInContext(code,ctx);
  return {run,storage,advance:ms=>{now+=ms;},ids,walk,body};
}
const seed=`S.habits=[{id:'h',name:'Еркін әдет',kind:'good',steps:[],created:today(),w:1,goal:'g',measures:[{id:'timer',name:'Уақыт',mode:'timer',target:60,unit:'сек',increment:1},{id:'count',name:'Санақ',mode:'counter',target:10,unit:'рет',increment:1},{id:'volume',name:'Көлем',mode:'counter',target:2,unit:'л',increment:0.25}]}];S.goals=[{id:'g',title:'Бағыт',why:'Даму',deadline:'2027-01-01'}];checkpoint=JSON.stringify(Object.fromEntries(LISTS.map(k=>[k,S[k]])));`;

test("all pages and measured habit detail render; counters allow exceeding target and undo",()=>{
  const a=app();a.run(seed);
  a.run(`for(const t of ['home','tasks','goals','profile'])go(t);openHabit(S.habits[0]);`);
  assert.equal(a.ids.nav.children.length,5);
  a.run(`writeMeasure(S.habits[0],S.habits[0].measures[2],today(),2.25);`);
  assert.equal(a.run(`S.logs[0].values.volume`),2.25);
  a.run(`undoLast()`);assert.equal(a.run(`S.logs.length`),0);
});

test("timer saves elapsed wall time to its original day and survives reload",()=>{
  const a=app();a.run(seed);
  a.run(`startTimer(S.habits[0],S.habits[0].measures[0],today());`);a.advance(75000);
  assert.ok(a.storage.get("jospar.timer"));
  a.run(`runningTimer=JSON.parse(localStorage.getItem('jospar.timer'));habitDate=JO.addDays(today(),-1);stopTimer();`);
  assert.equal(a.run(`S.logs[0].values.timer`),75);
  assert.equal(a.run(`S.logs[0].date`),"2026-11-05");assert.equal(a.storage.has("jospar.timer"),false);
});

test("habit editor preserves measured step identities and saves edited fields",()=>{
  const a=app();a.run(seed);a.run(`habitForm(S.habits[0]);`);
  const forms=a.walk(a.body).filter(e=>e.tag==="form"),form=forms.at(-1),fields=a.walk(form);
  fields.find(e=>e.attrs.name==="name").value="Жаңарған атау";
  form.events.submit({preventDefault(){}});
  assert.equal(a.run(`S.habits[0].name`),"Жаңарған атау");
  assert.equal(a.run(`S.habits[0].measures[0].id`),"timer");
});

test("measured-step form adds generic volume with custom increment; archived habits leave planner",()=>{
  const a=app();a.run(seed);a.run(`measureForm(S.habits[0]);`);
  const form=a.walk(a.body).filter(e=>e.tag==="form").at(-1),fields=a.walk(form);
  for(const [k,v] of Object.entries({name:"Жаңа көлем",mode:"counter",target:"3",unit:"л",increment:"0.3"}))fields.find(e=>e.attrs.name===k).value=v;
  form.events.submit({preventDefault(){}});
  assert.equal(a.run(`S.habits[0].measures.at(-1).increment`),0.3);
  a.run(`changeHabitState(S.habits[0],'archived')`);
  assert.equal(a.run(`JO.scheduled(S.habits[0],today())`),false);
  a.run(`changeHabitState(S.habits[0],'active')`);assert.equal(a.run(`JO.scheduled(S.habits[0],today())`),true);
});


test("direct timer and counter are mutually exclusive with steps; primary timer records seconds",()=>{
  const a=app();a.run(seed);a.run(`S.habits[0].tracking='timer';S.habits[0].target=60;openHabit(S.habits[0]);`);
  const text=node=>typeof node==='string' ? node : (node.children || []).map(text).join(' ');
  assert.ok(!text(a.ids.view).includes('Қадам қосу'));
  a.run(`startTimer(S.habits[0],habitMeasure(S.habits[0]),today());`);a.advance(75000);a.run(`stopTimer()`);
  assert.equal(a.run(`S.logs[0].count`),75);assert.equal(a.run(`JO.dayStatus(S.habits[0],S.logs[0])`),'done');
  a.run(`S.habits[0].tracking='counter';S.habits[0].target=2;S.habits[0].increment=0.25;writeMeasure(S.habits[0],habitMeasure(S.habits[0]),today(),2.25);`);
  assert.equal(a.run(`S.logs[0].count`),2.25);
  a.run(`S.habits[0].tracking='steps';render()`);assert.ok(text(a.ids.view).includes('Қадам қосу'));
});

test("habit form shows fields for selected mode and permits empty steps before adding measured ones",()=>{
  const a=app();a.run(seed);a.run(`habitForm(S.habits[0])`);
  const form=a.walk(a.body).filter(e=>e.tag==='form').at(-1),fields=a.walk(form);
  const mode=fields.find(e=>e.attrs.name==='tracking');
  const labelOf=name=>fields.find(e=>e.children?.some(c=>c.attrs?.name===name));
  assert.equal(labelOf('target').hidden,true);assert.equal(labelOf('steps').hidden,false);
  assert.ok(!fields.find(e=>e.attrs.name==='steps').attrs.required);
  mode.value='timer';mode.events.change();
  assert.equal(labelOf('target').hidden,false);assert.equal(labelOf('steps').hidden,true);assert.equal(labelOf('unit').hidden,true);
  mode.value='counter';mode.events.change();assert.equal(labelOf('increment').hidden,false);
});

test("task detail adds, edits and completes subtasks; undo restores parent and children",()=>{
  const a=app();a.run(`S.tasks=[{id:'task',title:'Негізгі тапсырма',due:today(),time:'',dur:0,w:1,goal:'',done:false,doneAt:''}];checkpoint=JSON.stringify(Object.fromEntries(LISTS.map(k=>[k,S[k]])));openTask(S.tasks[0]);subtaskForm(S.tasks[0]);`);
  const form=a.walk(a.body).filter(e=>e.tag==='form').at(-1);
  a.walk(form).find(e=>e.attrs.name==='title').value='Бірінші қадам';
  form.events.submit({preventDefault(){}});
  assert.equal(a.run(`S.tasks[0].subtasks[0].title`),'Бірінші қадам');
  a.run(`updateSubtasks('task',list=>list.map(s=>({...s,done:true})));`);
  assert.equal(a.run(`S.tasks[0].done`),true);
  a.run(`undoLast()`);assert.equal(a.run(`S.tasks[0].done`),false);assert.equal(a.run(`S.tasks[0].subtasks[0].done`),false);
  a.run(`toggleTask(S.tasks[0])`);assert.equal(a.run(`S.tasks[0].subtasks[0].done`),true);
  a.run(`go('home');openTask(S.tasks[0]);go('goals')`);assert.equal(a.run(`selectedTask`),'');
});


test("streak flame reflects current streak and resets on a slip",()=>{
  const a=app();a.run(`S.habits=[{id:'bad',name:'Таңдау',kind:'bad',steps:[],created:JO.addDays(today(),-9),w:1}];`);
  assert.equal(a.run(`streakBadge(S.habits[0]).attrs['aria-label']`),'9 күн қатарынан');
  a.run(`openHabit(S.habits[0]);slip(S.habits[0]);`);
  assert.equal(a.run(`streakBadge(S.habits[0]).attrs['aria-label']`),'0 күн қатарынан');
});

test("reading size is persistent and tabs expose correct selected states",()=>{
  const a=app();a.run(seed);a.run(`go('profile');`);
  const controls=a.walk(a.ids.view).find(e=>e.attrs['aria-label']==='Мәтін өлшемі');
  assert.equal(controls.children[1].attrs['aria-pressed'],'true');
  assert.equal(controls.children[0].attrs['aria-pressed'],'false');
  controls.children[2].click();
  assert.equal(JSON.parse(a.storage.get('jospar.preferences')).textSize,'extra');
  assert.equal(a.run(`document.documentElement.attrs['data-text-size']`),'extra');
  a.run(`go('goals');goalTab='stats';render();`);
  const tabs=a.walk(a.ids.view).find(e=>e.attrs['aria-label']==='Мақсат бөлімі');
  assert.equal(tabs.children[3].attrs['aria-pressed'],'true');
  assert.equal(tabs.children[0].attrs['aria-pressed'],'false');
});

test("task rows leave full width for title; rescheduling is available inside detail",()=>{
  const a=app();a.run(`S.tasks=[{id:'late',title:'Ұзын атауы бар тапсырма',due:JO.addDays(today(),-1),done:false,doneAt:'',time:'',goal:'',w:1}];go('tasks');`);
  const text=n=>typeof n==='string' ? n:(n.children || []).map(text).join(' ');
  assert.ok(!text(a.ids.view).includes('Күнін ауыстыру'));
  a.run(`openTask(S.tasks[0])`);assert.ok(text(a.ids.view).includes('Күнін ауыстыру'));
});

test("goals: pace chip, +1 updates result once, done tab and weekly review",()=>{
  const a=app();
  a.run(`S.goals=[{id:'g',title:'Кітап',why:'',deadline:JO.addDays(today(),20),start:JO.addDays(today(),-80),target:10,current:3,unit:'кітап',history:[{date:JO.addDays(today(),-80),current:0}]},{id:'d',title:'Аяқталған іс',why:'',deadline:JO.addDays(today(),20),target:2,current:2,unit:'рет'}];go('goals');render();`);
  const tx=n=>typeof n==='string' ? n:(n.children || []).map(tx).join(' '),text=()=>tx(a.ids.view);
  assert.match(text(),/Артта · 5 кітап/); // 80/100 күн өтті → 8 болу керек, 3 бар
  assert.doesNotMatch(text(),/Аяқталған іс/); // орындалған мақсат белсенді тізімде жоқ
  a.run(`selectedGoal='g';render();`);
  a.run(`setCurrent(S.goals[0],4);setCurrent(S.goals[0],4);`);
  assert.equal(a.run(`S.goals[0].current`),4);
  assert.equal(a.run(`S.goals[0].history.length`),2); // өзгермеген мән тарихқа қайта жазылмайды
  a.run(`selectedGoal='';goalTab='done';render();`);
  assert.match(text(),/Аяқталған іс/);
  a.run(`goalTab='review';render();`);
  assert.match(text(),/Меже/);
});

test("profile: stats strip, signed-out explanation and Life Hub link",()=>{
  const a=app(),tx=n=>typeof n==='string' ? n:(n.children || []).map(tx).join(' ');
  a.run(`S.goals=[{id:'g',title:'А',why:'',deadline:JO.addDays(today(),9)}];go('profile');`);
  const t=tx(a.ids.view);
  assert.match(t,/күн қатарынан/);assert.match(t,/белсенді мақсат/);
  assert.match(t,/Кіргенше деректер осы құрылғыда/);
  assert.match(t,/K2Life-қа өту/);
  assert.equal(a.walk(a.ids.view).find(e=>e.tag==='a'||e.tagName==='A')?.attrs.href,'../');
});

const chSeed=`S.habits=[{id:'book',name:'Кітап оқу',kind:'good',steps:[],created:JO.addDays(today(),-3),w:1},{id:'squat',name:'Приседание',kind:'good',tracking:'counter',target:20,unit:'рет',increment:5,steps:[],created:JO.addDays(today(),-3),w:1},{id:'push',name:'Отжимание',kind:'good',steps:[],created:JO.addDays(today(),-3),w:1}];checkpoint=JSON.stringify(Object.fromEntries(LISTS.map(k=>[k,S[k]])));`;
const textOf=node=>typeof node==='string' ? node : (node.children || []).map(textOf).join(' ');
const press=(a,label,inForm=false)=>{const root=inForm ? a.walk(a.body).filter(e=>e.tag==='form').at(-1) : a.ids.view;const b=a.walk(root).find(e=>e.tag==='button' && textOf(e).includes(label));assert.ok(b,`батырма жоқ: ${label}`);b.click();};
const submit=(a,values)=>{const form=a.walk(a.body).filter(e=>e.tag==='form').at(-1),fields=a.walk(form);for(const [k,v] of Object.entries(values))fields.find(e=>e.attrs.name===k).value=v;form.events.submit({preventDefault(){}});};

test("challenge: form keeps tap order, one habit sits in two challenges and counts once in both",()=>{
  const a=app();a.run(chSeed);a.run(`challengeForm()`);
  press(a,'Приседание',true);press(a,'Кітап оқу',true);submit(a,{name:'Таңғы челлендж'});
  assert.deepEqual(JSON.parse(a.run(`JSON.stringify(S.challenges[0].habits)`)),['squat','book']);
  assert.equal(a.run(`selectedChallenge`),a.run(`S.challenges[0].id`));
  a.run(`challengeForm()`);press(a,'Отжимание',true);press(a,'Кітап оқу',true);submit(a,{name:'Жаттығу'});
  a.run(`toggleStep(S.habits[0],0)`); // кітап — бөлек орындалды
  assert.equal(a.run(`S.challenges.map(c=>JO.challengeDay(S,c,today()).done).join()`),'1,1');
  a.run(`go('home')`);const t=textOf(a.ids.view);
  assert.match(t,/Челлендждер · 2/);assert.match(t,/Бүгін 1\/2/);
  a.run(`openHabit(S.habits[0])`);assert.match(textOf(a.ids.view),/Таңғы челлендж.*Жаттығу/);
});

test("challenge: together mode walks habits in order; check-only habits finish in one tap",()=>{
  const a=app();a.run(chSeed+`S.challenges=[{id:'c',name:'Таңғы',habits:['book','squat','push'],created:today(),time:''}];openChallenge(S.challenges[0]);`);
  assert.match(textOf(a.ids.view),/Белгілейтіндерін бітіру · 2/);
  press(a,'Белгілейтіндерін бітіру');
  assert.equal(a.run(`JO.challengeDay(S,S.challenges[0],today()).done`),2);
  press(a,'Бірге орындау');assert.equal(a.run(`challengeRun`),1); // алғашқы бітпеген — приседание
  assert.match(textOf(a.ids.view),/Таңғы · 2\/3/);
  a.run(`writeMeasure(S.habits[1],habitMeasure(S.habits[1]),today(),20)`);
  assert.equal(a.run(`JO.challengeDay(S,S.challenges[0],today()).complete`),true);
  press(a,'Келесі');assert.equal(a.run(`challengeRun`),2);press(a,'Аяқтау');assert.equal(a.run(`challengeRun`),-1);
  assert.match(textOf(a.ids.view),/толық орындалды/);
});

test("challenge: habit form edits membership; deleting a habit or challenge keeps the rest; minimum per challenge",()=>{
  const a=app();a.run(chSeed+`S.challenges=[{id:'c1',name:'Таңғы',habits:['book'],created:today(),time:''},{id:'c2',name:'Кеш',habits:['push'],created:today(),time:''}];`);
  a.run(`habitForm(S.habits[0])`);press(a,'Кеш',true);submit(a,{});
  assert.equal(a.run(`S.challenges.map(c=>c.habits.join('+')).join()`),'book,push+book');
  a.run(`openChallenge(S.challenges[1]);minForm(S.challenges[1],S.habits[0])`);submit(a,{per:'week',times:'4'});
  assert.equal(a.run(`JSON.stringify(S.challenges[1].mins)`),'{"book":{"times":4,"per":"week"}}');
  assert.match(textOf(a.ids.view),/Аптасына кемінде 4 рет · 0\/4/);
  a.run(`minForm(S.challenges[1],S.habits[0])`);submit(a,{per:'week',times:'9'});
  assert.equal(a.run(`S.challenges[1].mins.book.times`),4); // аптада 7-ден көп болмайды
  a.run(`habitForm(S.habits[0])`);const form=a.walk(a.body).filter(e=>e.tag==='form').at(-1);a.walk(form).find(e=>e.tag==='button' && textOf(e)==='Өшіру').click();
  assert.equal(a.run(`S.challenges.map(c=>c.habits.join('+')).join()`),',push');
  assert.equal(a.run(`JSON.stringify(S.challenges[1].mins || {})`),'{}');
  a.run(`challengeForm(S.challenges[1])`);const f2=a.walk(a.body).filter(e=>e.tag==='form').at(-1);a.walk(f2).find(e=>e.tag==='button' && textOf(e)==='Өшіру').click();
  assert.equal(a.run(`S.challenges.length`),1);assert.equal(a.run(`S.habits.length`),2);
  a.run(`undoLast()`);assert.equal(a.run(`S.challenges.length`),2);
});

test("calendar: switch from Жоспаргер, select a day, add task for it, month navigation, nav stays on Жоспаргер",()=>{
  const a=app();a.run(`S.tasks=[{id:'t1',title:'Ертеңгі іс',goal:'',due:JO.addDays(today(),1),time:'',dur:0,w:1,done:false,doneAt:''}];render()`);
  press(a,'Күнтізбе');assert.equal(a.run(`tab`),'calendar');
  assert.equal(a.run(`document.getElementById('view').attrs['data-page']`),'calendar');
  assert.match(textOf(a.ids.view),/Ертеңгі іс/); // ұяшық ішіндегі чип
  const cells=a.walk(a.ids.view).filter(e=>(e.className||'').startsWith('cal-cell'));assert.equal(cells.length,42);
  a.run(`calDate=JO.addDays(today(),1);render()`);assert.match(textOf(a.walk(a.ids.view).find(e=>(e.className||'')==='cal-side')),/Ертеңгі іс/);
  a.run(`taskForm({due:calDate})`);submit(a,{title:'Жаңасы',due:a.run(`calDate`),time:'',dur:'',goal:'',w:'1'});
  assert.equal(a.run(`S.tasks.filter(x=>x.due===calDate).length`),2);
  a.walk(a.ids.view).find(e=>e.attrs['aria-label']==='Келесі ай').click();assert.equal(a.run(`calMonth`),'2026-12');
  press(a,'Бүгін');assert.equal(a.run(`calMonth`),'');
  assert.equal(a.walk(a.ids.nav).find(e=>e.attrs['aria-current']==='page').children.length>0,true);
  assert.match(textOf(a.walk(a.ids.nav).find(e=>e.attrs['aria-current']==='page')),/Жоспаргер/);
  press(a,'Күн');assert.equal(a.run(`tab`),'home');
});
