"use strict";
/* MindSpace логикасы. Жазба — Supabase `items`, app = "ideas" (Hub ассистентінің add_note жазбаларымен бір кесте).
   data: { text, tags?, steps?: [{ t, c }] }. steps бар жазба — сатылы блок, text — оның атауы. Бейтаныс өрістер сақталады. */
const APP = "ideas";
const COLORS = { "": "Әдепкі", blue: "Көк", green: "Жасыл", amber: "Сары", red: "Қызыл", teal: "Көгілдір" };

const parseTags = (s) => [...new Set(String(s).split(/[\s,]+/).map((t) => t.replace(/^#+/, "").slice(0, 40)).filter(Boolean))].slice(0, 10);
const hashTags = (text) => parseTags((String(text).match(/(?<!\S)#[\p{L}\p{N}_-]+/gu) || []).join(" "));
const tagsOf = (n) => (Array.isArray(n.data.tags) ? n.data.tags.filter((t) => typeof t === "string") : []);
const stepsOf = (n) => (Array.isArray(n.data.steps) ? n.data.steps : []).filter((s) => s && typeof s.t === "string").map((s) => ({ ...s, c: Object.hasOwn(COLORS, s.c) ? s.c : "" }));
const isBlock = (n) => stepsOf(n).length > 0;

// Бірінші жол — атауы, қалған жолдар — сатылар
function toBlock(text) {
  const [title = "", ...rest] = String(text).split("\n").map((l) => l.trim()).filter(Boolean);
  return { text: title, steps: (rest.length ? rest : [""]).map((t) => ({ t, c: "" })) };
}

// Бос сатылар алынады; саты қалмаса, блок қайтадан қарапайым жазба болады
function applyEdit(data, { text, tags, steps }) {
  const next = { ...data, text: text.trim(), tags };
  const kept = steps.map((s) => ({ ...s, t: s.t.trim() })).filter((s) => s.t);
  if (kept.length) next.steps = kept; else delete next.steps;
  return next;
}

function find(notes, { block, q = "", tag = "" }) {
  const needle = q.trim().toLocaleLowerCase("kk");
  return notes.filter((n) => isBlock(n) === block && (!tag || tagsOf(n).includes(tag))
    && (!needle || [n.data.text, ...stepsOf(n).map((s) => s.t), ...tagsOf(n)].join("\n").toLocaleLowerCase("kk").includes(needle)))
    .sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
}

const fromRow = (r) => (r.app === APP && typeof r.data?.text === "string" ? { id: r.id, at: r.created_at, data: r.data } : null);
const toRow = (n) => ({ id: n.id, app: APP, data: n.data, created_at: n.at });

// Сервер негіз; әлі жіберілмеген жергілікті өзгерістер оның үстінен жазылады
function mergePull(S, rows) {
  const next = new Map(rows.map(fromRow).filter(Boolean).map((n) => [n.id, n]));
  for (const p of S.pending) {
    if (p.op === "del") next.delete(p.id);
    else { const local = S.notes.find((n) => n.id === p.id); if (local) next.set(p.id, local); }
  }
  return [...next.values()];
}

const MS = { APP, COLORS, parseTags, hashTags, tagsOf, stepsOf, isBlock, toBlock, applyEdit, find, fromRow, toRow, mergePull };
if (typeof module !== "undefined") module.exports = MS;
