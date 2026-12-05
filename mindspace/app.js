"use strict";
/* MindSpace интерфейсі: Қойма (жылдам түсіру) және Блоктар (сатылы құрылым). Деректер осы құрылғыда, Hub-қа кірсең бұлтта. */
const KEY = "mindspace.v1";
let S = { notes: [], pending: [], synced: false, draft: "" };
let tab = "dump", tag = "";
const $ = (id) => document.getElementById(id);
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || "{}")); }
catch { try { localStorage.setItem(KEY + ".bad", localStorage.getItem(KEY)); } catch { /* жад жабық */ } } // бұзылған жазба жоғалмасын
if (!S.synced) S.pending = [];

const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { toast("Сақталмады: браузер жадына жазу мүмкін емес"); } };
let seq = Date.now();
function queue(id, op) { S.pending = S.pending.filter((p) => p.id !== id); S.pending.push({ id, op, n: ++seq }); }
function put(note) {
  const i = S.notes.findIndex((n) => n.id === note.id);
  if (i < 0) S.notes.push(note); else S.notes[i] = note;
  queue(note.id, "put"); persist(); render(); Sync.schedule();
}
function remove(id) { S.notes = S.notes.filter((n) => n.id !== id); queue(id, "del"); persist(); render(); Sync.schedule(); }
const blank = (data) => ({ id: crypto.randomUUID(), at: new Date().toISOString(), data });

function h(tagName, a = {}, ...kids) {
  const e = document.createElement(tagName);
  for (const [k, v] of Object.entries(a)) {
    if (k.startsWith("aria-")) { if (v != null) e.setAttribute(k, String(v)); continue; }
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class") e.className = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kids.flat().filter((x) => x != null && x !== false));
  return e;
}
const ICONS = {
  up: '<polyline points="18 15 12 9 6 15"/>',
  down: '<polyline points="6 9 12 15 18 9"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
};
const ic = (name) => { const s = h("span", { class: "ic", "aria-hidden": true }); s.innerHTML = `<svg viewBox="0 0 24 24">${ICONS[name]}</svg>`; return s; };

function toast(text) {
  const el = $("toast");
  el.textContent = text; el.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 3500);
}

const day = (at) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("ru-RU"); };
function card(n) {
  const block = MS.isBlock(n);
  return h("button", { type: "button", class: "card", onclick: () => openEditor(n) },
    h("span", { class: block ? "title" : "body" }, n.data.text),
    block && h("span", { class: "stack" }, MS.stepsOf(n).map((s, i) => h("span", { class: "step", "data-c": s.c }, h("i", {}, String(i + 1)), h("span", {}, s.t)))),
    h("small", {}, [day(n.at), ...MS.tagsOf(n).map((t) => "#" + t)].filter(Boolean).join(" · ")));
}

const STATE = { local: "Тек осы құрылғыда", ok: "Бұлтта сақталды", wait: "Жіберілуде", err: "Синхрон қатесі" };
// Тек тізім қайта салынады: жазу өрістері орнында тұрады, синхрон теріп жатқан мәтінді өшірмейді
function render() {
  const block = tab === "blocks";
  $("heading").textContent = block ? "Блоктар" : "Ақыл-ой қоймасы";
  $("dump").hidden = block;
  $("new-block").hidden = !block;
  const all = MS.find(S.notes, { block });
  const tags = [...new Set(all.flatMap(MS.tagsOf))];
  if (!tags.includes(tag)) tag = "";
  $("tags").replaceChildren(...tags.map((t) => h("button", { type: "button", "aria-pressed": t === tag, onclick: () => { tag = t === tag ? "" : t; render(); } }, "#" + t)));
  const q = $("search").value, list = MS.find(S.notes, { block, q, tag });
  $("list").replaceChildren(...(list.length ? list.map(card)
    : [h("p", { class: "empty" }, q || tag ? "Ештеңе табылмады" : block ? "Әзірге блок жоқ. «Жаңа блок» басып, сатыларыңды жаз." : "Әзірге бос. Ойыңды жоғарыға жаз.")]));
  $("cloud").textContent = STATE[S.pending.length && Sync.state === "ok" ? "wait" : Sync.state];
  for (const b of $("nav").children) b.setAttribute("aria-current", b.dataset.tab === tab ? "page" : "false");
}

function openEditor(note, startBlock = false) {
  let steps = note ? MS.stepsOf(note) : startBlock ? [{ t: "", c: "" }] : [];
  const text = h("textarea", { id: "ed-text", rows: 4 }, note?.data.text ?? "");
  const tags = h("input", { id: "ed-tags", value: note ? MS.tagsOf(note).join(" ") : "", placeholder: "рухани уақыт" });
  const label = h("span", {}), box = h("div", {}), more = h("button", { type: "button" });
  const snapshot = () => JSON.stringify([text.value, tags.value, steps]);
  function drawSteps() {
    label.textContent = steps.length ? "Атауы" : "Жазба";
    text.rows = steps.length ? 2 : 7;
    more.textContent = steps.length ? "Саты қосу" : "Блокқа айналдыру";
    const move = (i, d) => { [steps[i], steps[i + d]] = [steps[i + d], steps[i]]; drawSteps(); };
    box.replaceChildren(...steps.map((s, i) => {
      const color = h("select", { "aria-label": `${i + 1}-саты түсі`, onchange: (e) => { s.c = e.target.value; row.dataset.c = s.c; } }, Object.entries(MS.COLORS).map(([v, t]) => h("option", { value: v }, t)));
      color.value = s.c;
      const row = h("fieldset", { class: "edit-step", "data-c": s.c }, h("legend", {}, `${i + 1}-саты`),
        h("textarea", { rows: 2, "aria-label": `${i + 1}-саты мәтіні`, oninput: (e) => { s.t = e.target.value; } }, s.t),
        h("div", { class: "tools" }, color,
          h("button", { type: "button", "aria-label": "Жоғары жылжыту", disabled: i === 0, onclick: () => move(i, -1) }, ic("up")),
          h("button", { type: "button", "aria-label": "Төмен жылжыту", disabled: i === steps.length - 1, onclick: () => move(i, 1) }, ic("down")),
          h("button", { type: "button", "aria-label": "Сатыны алып тастау", onclick: () => { steps.splice(i, 1); drawSteps(); } }, ic("x"))));
      return row;
    }));
  }
  more.addEventListener("click", () => {
    if (steps.length) steps.push({ t: "", c: "" });
    else { const b = MS.toBlock(text.value); text.value = b.text; steps = b.steps; }
    drawSteps();
  });
  drawSteps();
  const initial = snapshot();
  const close = () => { if (snapshot() === initial || confirm("Өзгерістер сақталмайды. Жабасың ба?")) { dlg.close(); dlg.remove(); } };
  const form = h("form", { onsubmit: (e) => {
    e.preventDefault();
    if (!text.value.trim()) return toast(steps.length ? "Атауын жаз" : "Мәтінін жаз");
    const old = note && (S.notes.find((n) => n.id === note.id) ?? note); // синхрон жаңартқан өрістер сақталсын
    const base = old ?? blank({});
    dlg.close(); dlg.remove();
    tab = steps.some((s) => s.t.trim()) ? "blocks" : "dump";
    put({ ...base, data: MS.applyEdit(base.data, { text: text.value, tags: MS.parseTags(tags.value), steps }) });
  } },
    h("label", {}, label, text), box, more, h("label", {}, "Тегтер", tags),
    h("div", { class: "end" },
      note && h("button", { type: "button", class: "danger", onclick: () => { if (confirm("Жазбаны біржола өшіресің бе?")) { dlg.close(); dlg.remove(); remove(note.id); } } }, "Өшіру"),
      h("button", { type: "button", onclick: close }, "Бас тарту"),
      h("button", { class: "primary" }, "Сақтау")));
  const dlg = h("dialog", { "aria-label": "Жазбаны өңдеу", oncancel: (e) => { e.preventDefault(); close(); } }, form);
  document.body.append(dlg);
  dlg.showModal();
}

$("dump-text").value = S.draft;
$("dump-text").addEventListener("input", (e) => { S.draft = e.target.value; persist(); });
$("dump").addEventListener("submit", (e) => {
  e.preventDefault();
  const value = $("dump-text").value.trim();
  if (!value) return $("dump-text").focus();
  S.draft = $("dump-text").value = "";
  tag = ""; $("search").value = "";
  put(blank({ text: value, tags: MS.hashTags(value) }));
  toast("Қоймаға түсті");
});
$("new-block").addEventListener("click", () => openEditor(null, true));
$("search").addEventListener("input", render);
$("cloud").addEventListener("click", () => {
  if (Sync.state === "local") location.href = "../";
  else { if (Sync.error) toast(Sync.error); Sync.now(); }
});
for (const b of $("nav").children) b.addEventListener("click", () => { tab = b.dataset.tab; tag = ""; $("view").scrollTop = 0; render(); });
render();
Sync.start();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
