'use strict';
/* Kitapp: кітапхананы K2Life.ai аккаунтының бұлтына сақтау (Supabase Storage, «kitapp» бакеті).
   Әр кітап: <user>/<bookId>/book.json (ақпарат, оқу орны, ескертпе, бетбелгі, статистика),
   <versionId>.pdf|.epub (файлдар) және cover.jpg. Құрылғыға тән деректер (мәтін индексі, mp3) жүктелмейді.
   Ереже: соңғы өзгеріс жеңеді; құрылғыда әлі жіберілмеген өзгеріс болса, сол жіберіледі. */

const CB = 'kitapp';
const SYNC_STORES = ['books', 'versions', 'notes', 'konspekt', 'marks', 'sessions', 'words'];
const PREP = ['indexed', 'chapters', 'words', 'prepV', 'locs']; // әр құрылғы мәтінді өзі дайындайды
const MAX_FILE = 52428800; // бакеттің бір файлға шегі (50 МБ)
const Cl = { busy: false, timer: 0, quiet: false, err: '', rev: {} };
// gone — осы құрылғыда өшірілген кітаптар, uid — кітапхана қай аккаунттікі
const clState = () => { const d = { at: {}, files: [], cov: {}, dirty: [], gone: [] }; try { return { ...d, ...JSON.parse(localStorage.kCloud || '{}') }; } catch { return d; } };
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

async function snapshot(id) {
  const b = await get('books', id); if (!b) return null;
  const { cover, ...book } = b;
  const strip = ({ blob, ...m }) => { for (const k of PREP) delete m[k]; return m; };
  const [vs, notes, marks, sessions, words] = await Promise.all(['versions', 'notes', 'marks', 'sessions', 'words'].map(n => byBook(n, id)));
  return { v: 1, at: Date.now(), book, versions: vs.map(strip), notes, marks, sessions, words, konspekt: (await get('konspekt', id)) || null };
}

async function pushBook(u, id) {
  const snap = await snapshot(id); if (!snap) return;
  const dir = `${u.id}/${id}`;
  for (const v of await byBook('versions', id)) {
    if (clState().files.includes(v.id) || !v.blob) continue;
    if (v.blob.size > MAX_FILE) throw new Error('file too large');
    ok(await store().upload(`${dir}/${v.id}.${v.type}`, v.blob, { upsert: true, contentType: v.type === 'pdf' ? 'application/pdf' : 'application/epub+zip' }));
    clUpdate(s => s.files.push(v.id));
  }
  const b = await get('books', id);
  if (b?.cover && clState().cov[id] !== (b.coverAt || 1)) { ok(await store().upload(`${dir}/cover.jpg`, b.cover, { upsert: true, contentType: b.cover.type || 'image/jpeg' })); clUpdate(s => { s.cov[id] = b.coverAt || 1; }); }
  // өшірілген нұсқалардың файлдары бұлттан да алынады
  const keep = new Set(['book.json', 'cover.jpg', ...snap.versions.map(v => `${v.id}.${v.type}`)]);
  const old = (ok(await store().list(dir, { limit: 1000 })) || []).filter(f => f.id && !keep.has(f.name)).map(f => `${dir}/${f.name}`);
  if (old.length) ok(await store().remove(old));
  if (clState().gone.includes(id)) return; // жүктеліп жатқанда өшірілді
  ok(await store().upload(`${dir}/book.json`, new Blob([JSON.stringify(snap)], { type: 'application/json' }), { upsert: true, contentType: 'application/json' }));
  clUpdate(s => { s.at[id] = snap.at; });
}

// Кітапхана бір аккаунтқа байланады: басқа аккаунтпен кірсе, оның бос бұлты жергілікті кітаптарды өшіріп жібермесін
function sameUser(u) {
  const { uid } = clState();
  if (!uid) clUpdate(s => { s.uid = u.id; });
  if (!uid || uid === u.id) return true;
  Cl.err = 'other account'; return false;
}

// Кезектегі өзгерістерді жіберу
async function cloudFlush() {
  if (Cl.busy || !cloudOn()) return;
  const u = await cloudUser(); if (!u) return;
  if (!sameUser(u)) return;
  Cl.busy = true; let bad = '';
  try {
    for (const id of clState().dirty) {
      const rev = Cl.rev[id];
      // бір кітаптың қатесі (мысалы, 50 МБ-тан үлкен файл) қалғандарын тоқтатпайды; ол кезекте қалады
      try { await pushBook(u, id); } catch (e) { bad ||= e.message; console.warn('cloud push', id, e); continue; }
      if (Cl.rev[id] === rev) clUpdate(s => { s.dirty = s.dirty.filter(x => x !== id); }); // жіберілгенше қайта өзгерсе, кезекте қалады
      else { clearTimeout(Cl.timer); Cl.timer = setTimeout(cloudFlush, 4000); }
    }
    if (!bad) clUpdate(s => { s.last = Date.now(); });
    Cl.err = bad;
  } finally { Cl.busy = false; }
}

// Бұлттағы өзгерістерді құрылғыға алу; өзгеріс болса true
async function applyBook(u, id, snap) {
  const dir = `${u.id}/${id}`, lb = await get('books', id);
  const book = { ...snap.book, cover: lb?.cover };
  if (snap.book.coverAt && snap.book.coverAt !== lb?.coverAt) { try { book.cover = ok(await store().download(`${dir}/cover.jpg`)); clUpdate(s => { s.cov[id] = snap.book.coverAt; }); } catch { /* мұқабасыз */ } }
  const files = {}, gone = new Set();
  for (const m of snap.versions) if (!(await get('versions', m.id))) { // алдымен бәрін жүктеп аламыз: үзілсе, жартылай кітап қалмайды
    try { files[m.id] = ok(await store().download(`${dir}/${m.id}.${m.type}`)); }
    catch (e) { if (!/not found/i.test(e.message)) throw e; gone.add(m.id); } // бұлтқа жүктелмей қалған файл: сол нұсқасыз аламыз
  }
  if (gone.size) { snap = { ...snap, versions: snap.versions.filter(m => !gone.has(m.id)) }; if (!snap.versions.length) return false; } // бір де файлы жоқ кітап құрылғыға түспейді
  { const s = clState(); if (s.dirty.includes(id) || s.gone.includes(id)) return false; } // жүктеліп жатқанда құрылғыда өзгерді не өшірілді
  Cl.quiet = true;
  try {
    await put('books', book);
    const remote = new Set(snap.versions.map(v => v.id));
    for (const lv of await byBook('versions', id)) if (!remote.has(lv.id)) await deleteVersion(lv);
    for (const m of snap.versions) {
      const lv = await get('versions', m.id);
      await put('versions', lv ? { ...lv, ...m, blob: lv.blob } : { ...m, blob: files[m.id] });
      clUpdate(s => { if (!s.files.includes(m.id)) s.files.push(m.id); });
    }
    for (const n of ['notes', 'marks', 'sessions', 'words']) {
      if (!snap[n]) continue; // ескі нұсқаның book.json-ында words жоқ: жергілікті сөздер қалады
      const rows = snap[n], ids = new Set(rows.map(r => r.id));
      for (const r of await byBook(n, id)) if (!ids.has(r.id)) await del(n, r.id);
      for (const r of rows) await put(n, r);
    }
    if (snap.konspekt) await put('konspekt', snap.konspekt); else await del('konspekt', id);
  } finally { Cl.quiet = false; }
  clUpdate(s => { s.at[id] = snap.at; });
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
      if (s.dirty.includes(id)) continue; // құрылғыдағы өзгеріс жеңеді
      let snap; try { snap = JSON.parse(await ok(await store().download(`${u.id}/${id}/book.json`)).text()); } catch { continue; }
      // бір кітаптың қатесі қалғандарын тоқтатпайды
      if (snap.at > (s.at[id] || 0)) { try { if (await applyBook(u, id, snap) !== false) changed = true; } catch (e) { bad.push(e.message); console.warn('cloud pull', id, e); } }
    }
    // бұлтта болған, бірақ енді жоқ кітап басқа құрылғыда өшірілген
    for (const b of await all('books')) {
      if (remote.has(b.id)) continue;
      const st = clState();
      if (st.at[b.id] && !st.dirty.includes(b.id)) { Cl.quiet = true; try { await wipeLocal(b.id); } finally { Cl.quiet = false; } clUpdate(s => { delete s.at[b.id]; }); changed = true; }
      else if (!st.dirty.includes(b.id)) clUpdate(s => s.dirty.push(b.id)); // әлі бұлтқа жүктелмеген кітап
    }
    Cl.err = bad[0] || '';
  } catch (e) { Cl.err = e.message; console.warn('cloud pull', e); if (manual) toast('Бұлт: ' + cloudErr(e.message)); }
  finally { Cl.busy = false; }
  await cloudFlush();
  // тек кітап көрсететін беттер жаңарады: чатта не жазып отырған өрісте мәтін жоғалмасын
  if (changed && ['home', 'library', 'list', 'groups', 'book'].includes(view.dataset.page) && !view.contains(document.activeElement?.closest('input,textarea'))) rerender();
  return changed;
}

const cloudErr = m => /bucket not found/i.test(m) ? 'бұлттық сақтау әлі бапталмаған (kitapp бакеті жоқ)' : /other account/.test(m) ? 'бұл құрылғыдағы кітапхана басқа аккаунтқа байланған' : /exceeded the maximum allowed size|too large/i.test(m) ? 'файл тым үлкен (бір файлға 50 МБ шегі)' : /row-level security|unauthorized|403/i.test(m) ? 'рұқсат жоқ: K2Life иесінің аккаунтымен кіру керек' : m;

async function wipeLocal(id) {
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
addEventListener('online', autoSync);
