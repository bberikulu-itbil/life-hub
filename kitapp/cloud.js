'use strict';
/* Kitapp: кітапхананы K2Life.ai аккаунтының бұлтына сақтау (Supabase Storage, «kitapp» бакеті).
   Әр кітап: <user>/<bookId>/book.json (ақпарат, оқу орны, ескертпе, бетбелгі, статистика),
   <versionId>.pdf|.epub (файлдар) және cover.jpg. Құрылғыға тән деректер (мәтін индексі, mp3) жүктелмейді.
   Ереже: екі құрылғының өзгерісі біріктіріледі (mergeSnap): соңғы синхрондалған күймен салыстырып, әр жақтың өзгерткенін аламыз. */

const CB = 'kitapp';
const SYNC_STORES = ['books', 'versions', 'notes', 'konspekt', 'marks', 'sessions', 'words'];
const PREP = ['indexed', 'chapters', 'words', 'prepV', 'locs']; // әр құрылғы мәтінді өзі дайындайды
const MAX_FILE = 52428800; // бакеттің бір файлға шегі (50 МБ)
const Cl = { busy: false, timer: 0, quiet: false, err: '', rev: {} };
// gone — осы құрылғыда өшірілген кітаптар, uid — кітапхана қай аккаунттікі
const clState = () => { const d = { at: {}, cov: {}, dirty: [], gone: [] }; try { return { ...d, ...JSON.parse(localStorage.kCloud || '{}') }; } catch { return d; } };
const clSave = s => { try { localStorage.kCloud = JSON.stringify(s); } catch { /* сақтау өшік */ } };
// Күйді әрқашан жаңадан оқып өзгертеміз: жүктеу кезінде (await) түскен белгілер ескі көшірмемен өшіп қалмасын
const clUpdate = fn => { const s = clState(); fn(s); clSave(s); };
const cloudOn = () => localStorage.kCloudOff !== '1';
async function cloudUser() { try { return (await sb.auth.getSession()).data.session?.user || null; } catch { return null; } }

// put/del шақырады: кітап өзгерді, біраздан кейін бұлтқа жіберіледі
function cloudDirty(bookId) {
  if (Cl.quiet || !bookId || !cloudOn()) return;
  Cl.rev[bookId] = (Cl.rev[bookId] || 0) + 1;
  clUpdate(s => { if (!s.dirty.includes(bookId)) s.dirty.push(bookId); });
  clearTimeout(Cl.timer); Cl.timer = setTimeout(cloudFlush, 4000);
}

const ok = ({ data, error }) => { if (error) throw new Error(error.message || String(error)); return data; };
const store = () => sb.storage.from(CB);

// Соңғы синхрондалған күй: екі жақтың нені өзгерткенін (қосқан ба, өшірген бе) осыдан білеміз.
// shortcut: localStorage (шегі ~5 МБ, қазір бір кітап бірнеше КБ); сыймаса, өшірілген жазба қайтып келуі мүмкін, сонда IndexedDB-ге көшіру керек
const baseGet = id => { try { return JSON.parse(localStorage['kSync:' + id] || 'null'); } catch { return null; } };
const baseSet = (id, snap) => { try { localStorage['kSync:' + id] = JSON.stringify(snap); } catch { delete localStorage['kSync:' + id]; } };

const ROWS = ['notes', 'marks', 'sessions', 'words'];
const canon = v => JSON.stringify(v ?? null, (_, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x);
const same = (a, b) => canon(a) === canon(b);

// Өріс бойынша: тек бір жақ өзгертсе — сонікі, екеуі де өзгертсе — осы құрылғынікі
function mergeObj(b, l, r) {
  const o = {};
  for (const k of new Set([...Object.keys(l), ...Object.keys(r)])) { const v = (b ? same(l[k], b[k]) : l[k] === undefined) ? r[k] : l[k]; if (v !== undefined) o[k] = v; }
  return o;
}
function mergeVersion(b, l, r) {
  const o = mergeObj(b, l, r);
  // оқу орны: екі құрылғы да жылжытса, алысырақ оқылғаны алынады
  const lm = !same(l.pos, b?.pos), rm = !same(r.pos, b?.pos), from = rm && (!lm || (r.pct || 0) > (l.pct || 0)) ? r : l;
  o.pos = from.pos; o.pct = from.pct;
  return o;
}
// delWins: бір жақта өшірілсе, екінші жақ өзгертсе де өшеді (нұсқаның файлы бұлттан жойылған)
function mergeRows(b = [], l = [], r = [], merge = mergeObj, delWins = false) {
  const by = a => new Map(a.map(x => [x.id, x])), B = by(b), L = by(l), R = by(r), out = [];
  for (const id of new Set([...L.keys(), ...R.keys()])) {
    const x = L.get(id), y = R.get(id), z = B.get(id);
    if (x && y) out.push(merge(z, x, y));
    else if (!z || (!delWins && !same(z, x || y))) out.push(x || y);
  }
  return out;
}
function mergeKonspekt(b, l, r) {
  if (same(l, r) || same(l, b)) return r;
  if (same(r, b) || !r?.text) return l;
  if (!l?.text || r.text.includes(l.text)) return r;
  return l.text.includes(r.text) ? l : { ...l, text: `${r.text}\n\n———\n\n${l.text}` }; // екі мәтін де сақталады
}
function mergeSnap(b, l, r) {
  const o = { ...r, book: mergeObj(b?.book, l.book, r.book), versions: mergeRows(b?.versions, l.versions, r.versions, mergeVersion, true), konspekt: mergeKonspekt(b?.konspekt, l.konspekt, r.konspekt) };
  for (const n of ROWS) o[n] = r[n] ? mergeRows(b?.[n], l[n], r[n]) : l[n]; // ескі нұсқаның book.json-ында words жоқ: жергілікті сөздер қалады
  return o;
}

async function snapshot(id) {
  const b = await get('books', id); if (!b) return null;
  const { cover, ...book } = b;
  const strip = ({ blob, ...m }) => { for (const k of PREP) delete m[k]; return m; };
  const [vs, ...rows] = await Promise.all(['versions', ...ROWS].map(n => byBook(n, id)));
  // lost — файлы бұлтта табылмаған нұсқалар: бұл құрылғыда жоқ, бірақ тізімнен түсіп қалса, файлы бар құрылғыда өшіп кетер еді
  const lost = (baseGet(id)?.lost || []).filter(m => !vs.some(v => v.id === m.id));
  return { v: 1, at: Date.now() + Math.random(), /* бөлшегі — екі құрылғы бір сәтте жіберсе де нөмірлері бірдей шықпасын */ book, versions: [...vs.map(strip), ...lost], ...Object.fromEntries(ROWS.map((n, i) => [n, rows[i]])), konspekt: (await get('konspekt', id)) || null };
}

async function pushBook(u, id) {
  if (!(await get('books', id))) return;
  const dir = `${u.id}/${id}`, names = new Set((ok(await store().list(dir, { limit: 1000 })) || []).map(f => f.name));
  let rem = null;
  if (names.has('book.json')) {
    rem = JSON.parse(await ok(await store().download(`${dir}/book.json`)).text());
    if (rem.at !== clState().at[id]) await applyBook(u, id, rem); // басқа құрылғы өзгерткен: алдымен біріктіреміз
  }
  const snap = await snapshot(id); if (!snap) return;
  for (const v of await byBook('versions', id)) {
    if (names.has(`${v.id}.${v.type}`) || !v.blob) continue;
    if (v.blob.size > MAX_FILE) throw new Error('file too large');
    ok(await store().upload(`${dir}/${v.id}.${v.type}`, v.blob, { upsert: true, contentType: v.type === 'pdf' ? 'application/pdf' : 'application/epub+zip' }));
  }
  const b = await get('books', id);
  if (b?.cover && clState().cov[id] !== (b.coverAt || 1)) { ok(await store().upload(`${dir}/cover.jpg`, b.cover, { upsert: true, contentType: b.cover.type || 'image/jpeg' })); clUpdate(s => { s.cov[id] = b.coverAt || 1; }); }
  if (clState().gone.includes(id)) return; // жүктеліп жатқанда өшірілді
  ok(await store().upload(`${dir}/book.json`, new Blob([JSON.stringify(snap)], { type: 'application/json' }), { upsert: true, contentType: 'application/json' }));
  baseSet(id, { ...snap, lost: baseGet(id)?.lost });
  clUpdate(s => { s.at[id] = snap.at; });
  // өшірілген нұсқалардың файлдары бұлттан да алынады; тізімде болмаған файлға тимейміз: оны басқа құрылғы қазір жүктеп жатқан болуы мүмкін
  const old = (rem?.versions || []).filter(m => !snap.versions.some(v => v.id === m.id) && names.has(`${m.id}.${m.type}`)).map(m => `${dir}/${m.id}.${m.type}`);
  if (old.length) ok(await store().remove(old));
}

// Кітапхана бір аккаунтқа байланады: басқа аккаунтпен кірсе, оның бос бұлты жергілікті кітаптарды өшіріп жібермесін
function sameUser(u) {
  const { uid } = clState();
  if (!uid) clUpdate(s => { s.uid = u.id; });
  if (!uid || uid === u.id) return true;
  Cl.err = 'other account'; return false;
}

// Жіберілмегенін көрсету: бір рет хабар, Профиль белгішесінде нүкте; өзі қайта жібереді (30 секундтан 5 минутқа дейін)
function cloudState(err) {
  if (err && !Cl.warned) toast(`Бұлтқа жіберілмеді: ${cloudErr(err)}. Өзгеріс құрылғыда сақтаулы.`);
  Cl.err = err; Cl.warned = !!err;
  document.querySelector('#nav [data-v=profile]')?.classList.toggle('warn', !!err);
  Cl.wait = err ? Math.min((Cl.wait || 15000) * 2, 300000) : 0;
  if (err) { clearTimeout(Cl.timer); Cl.timer = setTimeout(cloudFlush, Cl.wait); }
}

// Кезектегі өзгерістерді жіберу
async function cloudFlush() {
  if (!cloudOn()) return;
  if (Cl.busy) { clearTimeout(Cl.timer); Cl.timer = setTimeout(cloudFlush, 4000); return; } // жүріп жатқан синхрондау бұл өзгерісті көрмеуі мүмкін
  const u = await cloudUser(); if (!u || Cl.busy) return;
  if (!sameUser(u)) return;
  Cl.busy = true; let bad = '', again = false;
  try {
    for (const id of clState().dirty) {
      const rev = Cl.rev[id];
      // бір кітаптың қатесі (мысалы, 50 МБ-тан үлкен файл) қалғандарын тоқтатпайды; ол кезекте қалады
      try { await pushBook(u, id); } catch (e) { bad ||= e.message || 'белгісіз қате'; console.warn('cloud push', id, e); continue; }
      if (Cl.rev[id] === rev) clUpdate(s => { s.dirty = s.dirty.filter(x => x !== id); }); // жіберілгенше қайта өзгерсе, кезекте қалады
      else again = true;
    }
    if (!bad) clUpdate(s => { s.last = Date.now(); });
    cloudState(bad);
    if (again) { clearTimeout(Cl.timer); Cl.timer = setTimeout(cloudFlush, 4000); }
  } finally { Cl.busy = false; }
  cloudRefresh();
}

// Біріктірілген күйді құрылғыға жазу; өзгеріс болса true
async function applyBook(u, id, rem) {
  const dir = `${u.id}/${id}`, base = baseGet(id), files = {}, had = new Set((base?.versions || []).map(m => m.id)), lostIds = new Set((base?.lost || []).map(m => m.id));
  for (const m of rem.versions) { // алдымен бәрін жүктеп аламыз: үзілсе, жартылай кітап қалмайды
    if (await get('versions', m.id) || (had.has(m.id) && !lostIds.has(m.id))) continue; // бар не осы құрылғыда өшірілген
    try { files[m.id] = ok(await store().download(`${dir}/${m.id}.${m.type}`)); } catch (e) { if (!/not found/i.test(e.message)) throw e; } // бұлтқа жүктелмей қалған файл: сол нұсқасыз аламыз
  }
  const lb = await get('books', id);
  if (!lb && rem.versions.length && !Object.keys(files).length) return false; // бір де файлы жоқ кітап құрылғыға түспейді
  let cover = lb?.cover;
  if (rem.book.coverAt && rem.book.coverAt !== lb?.coverAt && same(lb?.coverAt, base?.book.coverAt)) { try { cover = ok(await store().download(`${dir}/cover.jpg`)); clUpdate(s => { s.cov[id] = rem.book.coverAt; }); } catch { /* мұқабасыз */ } }
  let rev, local, out, vs;
  do { // біріктіріп жатқанда өзгерсе, қайта есептейміз; жазу бір транзакцияда
    rev = Cl.rev[id]; local = await snapshot(id); vs = await byBook('versions', id);
    out = local ? mergeSnap(base || (clState().dirty.includes(id) ? null : local), local, rem) : rem;
  } while (Cl.rev[id] !== rev);
  if (clState().gone.includes(id)) return false; // жүктеліп жатқанда өшірілді
  const fresh = !local || !same({ ...local, at: 0 }, { ...out, at: 0 }), lost = [], tx = db.transaction(SYNC_STORES, 'readwrite'), S = n => tx.objectStore(n), moved = [];
  // put/del емес: олар кітапты «жіберілуі керек» деп белгілер еді
  S('books').put({ ...out.book, cover });
  for (const m of out.versions) {
    const lv = vs.find(v => v.id === m.id);
    if (!lv && !files[m.id]) { lost.push(m); continue; }
    S('versions').put({ ...lv, ...m, blob: lv?.blob || files[m.id] });
    if (lv && !same(lv.pos, m.pos)) moved.push(m);
  }
  for (const n of ROWS) {
    const keep = new Set((out[n] || []).map(r => r.id));
    for (const r of local?.[n] || []) if (!keep.has(r.id)) S(n).delete(r.id);
    for (const r of out[n] || []) S(n).put(r);
  }
  if (out.konspekt) S('konspekt').put(out.konspekt); else S('konspekt').delete(id);
  await done(tx);
  baseSet(id, { ...rem, lost }); clUpdate(s => { s.at[id] = rem.at; });
  const drop = vs.filter(v => !out.versions.some(m => m.id === v.id));
  if (drop.length) { Cl.quiet = true; try { for (const v of drop) await deleteVersion(v); } finally { Cl.quiet = false; } }
  // ашық тұрған беттегі ескі көшірмелер жаңа күйді қайта басып жазбасын
  if (R.book?.id === id) Object.assign(R.book, out.book);
  const open = out.versions.find(m => m.id === R.ver?.id);
  if (open) { Object.assign(R.ver, open); if (moved.includes(open)) readerJump(open.pos); }
  const ks = view.dataset.page === 'book' && showBook.openId === id && $('#ks');
  if (ks && ks.value === (local?.konspekt?.text || '')) ks.value = out.konspekt?.text || '';
  if (fresh) Cl.pulled = true;
  return fresh;
}

// Бұлттан өзгеріс келсе, тек кітап көрсететін беттер жаңарады: чатта не жазып отырған өрісте мәтін жоғалмасын
function cloudRefresh() {
  if (!Cl.pulled || !['home', 'library', 'list', 'groups', 'book'].includes(view.dataset.page) || view.contains(document.activeElement?.closest('input,textarea'))) return;
  Cl.pulled = false; rerender();
}

async function cloudSync({ manual } = {}) {
  if (Cl.busy || !cloudOn() || !db) return false;
  const u = await cloudUser(); if (!u) { if (manual) toast('Бұлтқа сақтау үшін K2Life-қа кіру керек'); return false; }
  if (!sameUser(u)) { if (manual) toast('Бұлт: ' + cloudErr(Cl.err)); return false; }
  Cl.busy = true; let changed = false;
  try {
    const list = ok(await store().list(u.id, { limit: 1000 })) || [];
    const remote = new Set(list.filter(f => !f.id).map(f => f.name));
    const bad = [];
    for (const id of remote) {
      const s = clState();
      if (s.gone.includes(id)) { await dropRemote(u, id).catch(e => console.warn('cloud remove', e)); continue; } // интернетсіз өшірілген кітап қайта түспесін
      if (s.dirty.includes(id)) continue; // төмендегі cloudFlush біріктіріп жібереді
      let snap; try { snap = JSON.parse(await ok(await store().download(`${u.id}/${id}/book.json`)).text()); } catch { continue; }
      // бір кітаптың қатесі қалғандарын тоқтатпайды
      if (snap.at !== s.at[id]) { try { if (await applyBook(u, id, snap)) changed = true; } catch (e) { bad.push(e.message); console.warn('cloud pull', id, e); } }
    }
    // бұлтта болған, бірақ енді жоқ кітап басқа құрылғыда өшірілген
    for (const b of await all('books')) {
      if (remote.has(b.id)) continue;
      const st = clState();
      if (st.at[b.id] && !st.dirty.includes(b.id)) { Cl.quiet = true; try { await wipeLocal(b.id); } finally { Cl.quiet = false; } clUpdate(s => { delete s.at[b.id]; }); changed = Cl.pulled = true; }
      else if (!st.dirty.includes(b.id)) clUpdate(s => s.dirty.push(b.id)); // әлі бұлтқа жүктелмеген кітап
    }
    Cl.err = bad[0] || '';
  } catch (e) { Cl.err = e.message; console.warn('cloud pull', e); if (manual) toast('Бұлт: ' + cloudErr(e.message)); }
  finally { Cl.busy = false; }
  await cloudFlush();
  return changed;
}

const cloudErr = m => /failed to fetch|load failed|networkerror/i.test(m) ? 'интернет байланысы жоқ' : /bucket not found/i.test(m) ? 'бұлттық сақтау әлі бапталмаған (kitapp бакеті жоқ)' : /other account/.test(m) ? 'бұл құрылғыдағы кітапхана басқа аккаунтқа байланған' : /exceeded the maximum allowed size|too large/i.test(m) ? 'файл тым үлкен (бір файлға 50 МБ шегі)' : /row-level security|unauthorized|403/i.test(m) ? 'рұқсат жоқ: K2Life иесінің аккаунтымен кіру керек' : m;

async function wipeLocal(id) {
  delete localStorage['kSync:' + id];
  for (const n of ['versions', 'notes', 'sessions', 'drills', 'marks', 'words', 'trans']) for (const r of await byBook(n, id)) await del(n, r.id);
  if (P.b?.id === id) pStop();
  await dropChunks(id); await del('chats', id); await del('konspekt', id); await del('books', id);
}

// Кітап өшірілгенде бұлттағы көшірмесі де өшеді
async function cloudRemove(id) {
  clUpdate(s => { s.dirty = s.dirty.filter(x => x !== id); delete s.at[id]; delete s.cov[id]; if (!s.gone.includes(id)) s.gone.push(id); });
  const u = await cloudUser(); if (!u || !sameUser(u)) return;
  try { await dropRemote(u, id); } catch (e) { console.warn('cloud remove', e); } // келесі синхрондауда қайталанады
}
async function dropRemote(u, id) {
  const dir = `${u.id}/${id}`, fs = ok(await store().list(dir, { limit: 1000 })) || [];
  if (fs.length) ok(await store().remove(fs.map(f => `${dir}/${f.name}`)));
}

// Іске қосылғанда және қосымшаға қайта оралғанда (ең жиі минутына бір рет)
let lastPull = 0;
const autoSync = () => { if (Date.now() - lastPull < 60000) return; lastPull = Date.now(); cloudSync(); };
document.addEventListener('visibilitychange', () => document.hidden ? cloudFlush() : autoSync());
addEventListener('online', () => { cloudFlush(); autoSync(); });
