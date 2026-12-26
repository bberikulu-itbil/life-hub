'use strict';
/* Kitapp: түрікше (осман сөздері аралас) мәтінді қазақшаға аудару және кітап сөздігі.
   PDF бетінің аудармасы 'trans' қоймасында сақталады (бір бет ЖИ-ден бір рет қана сұралады),
   сақталған сөздер — 'words' қоймасында (бұлтқа да кетеді). Аудару: book-chat, action 'translate'. */

// pdf.js мәтін бөліктерінен бет мәтіні: жол соңы сақталады, абзацты ЖИ өзі қалпына келтіреді.
const pageText = items => fixTr(items.map(i => (i.str || '') + (i.hasEOL ? '\n' : '')).join('').replace(/[ \t]+/g, ' ').trim());
// Ескі түрік қаріптері бар PDF (мысалы Yeni Asya «Sözler»): ı, İ, ş, Ş, ğ орнына ›, ‹, ﬂ, ﬁ, ¤ шығады.
// shortcut: тек осы кестені біледі; басқа кодтаудағы кітап шықса, кестені толықтыру керек.
const TR_FIX = { '›': 'ı', '‹': 'İ', 'ﬂ': 'ş', 'ﬁ': 'Ş', '¤': 'ğ', '€': 'ğ' };
// pdf.js мәтінін normalization-сыз алу керек: әйтпесе ﬂ/ﬁ «fl»/«fi» болып кетеді; ескі кодтау болмаса, NFKC — pdf.js-тің әдепкісі сияқты
const oldTr = t => (t.match(/›/g) || []).length >= 3 || /\S›\S/.test(t);
const trMap = t => t.replace(/[›‹ﬂﬁ¤€]/g, c => TR_FIX[c]);
const fixTr = t => oldTr(t) ? trMap(t) : t.normalize('NFKC');

if (typeof module !== 'undefined') module.exports = { pageText, fixTr, oldTr, trMap };

  const TRQ = new Map(); // бір бетке қатар екі сұрау жібермеу үшін

  async function translateText(text) {
    if (!(await sb.auth.getSession()).data.session) throw new Error('Аудару үшін K2Life-қа кіру керек');
    const { data, error } = await sb.functions.invoke('book-chat', { body: { action: 'translate', text, models: JSON.parse(localStorage.getItem('hub.models') || '[]') } });
    if (error) throw new Error(await errText(error));
    if (!data?.kk) throw new Error('Аударма бос келді');
    return data; // { kk, words: [{ w, tr, osm }], model }
  }

  function pageTranslation(pdf, ver, n) {
    const id = `${ver.id}:${n}`;
    if (!TRQ.has(id)) TRQ.set(id, (async () => {
      const hit = await get('trans', id); if (hit) return hit;
      const text = pageText((await (await pdf.getPage(n)).getTextContent({ disableNormalization: true })).items);
      const t = text.length < 3 ? { kk: '', words: [] } : await translateText(text);
      const rec = { id, bookId: ver.bookId, page: n, kk: t.kk, words: t.words || [], at: Date.now() };
      await put('trans', rec);
      return rec;
    })().finally(() => TRQ.delete(id)));
    return TRQ.get(id);
  }

  // Аударма мен сөздер тізімі; «Сақтау» сөзді кітап сөздігіне қосады.
  async function trHTML(t) {
    const have = new Set((await byBook('words', R.book.id)).map(w => w.word.toLowerCase()));
    const paras = t.kk ? t.kk.split(/\n\s*\n/).map(p => `<p>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`).join('') : '<p class="muted">Бұл бетте мәтін жоқ (сурет не скан).</p>';
    return `<div class="tr-kk" lang="kk">${paras}</div>${t.words?.length ? `<h4>Сөздер</h4><div class="tr-words">${t.words.map((w, i) => `
      <div class="tr-w"><div><b lang="tr">${esc(w.w)}</b>${w.osm ? ' <span class="badge">осман</span>' : ''}<br><span>${esc(w.tr)}</span></div>
      <button class="ghost" data-w="${i}" ${have.has(w.w.toLowerCase()) ? 'disabled>Сақталған' : '>Сақтау'}</button></div>`).join('')}</div>` : ''}`;
  }
  function bindWords(box, t, ref) {
    box.onclick = async e => {
      const b = e.target.closest('[data-w]'); if (!b || b.disabled) return;
      const w = t.words[+b.dataset.w]; b.disabled = true;
      await put('words', { id: uid(), bookId: R.book.id, word: w.w, tr: w.tr, osm: !!w.osm, ref, created: Date.now() });
      b.textContent = 'Сақталған'; toast(`«${w.w}» кітап сөздігіне қосылды`);
    };
  }

  // Оқығыштағы «Қазақша аударма» режимі: PDF бетінің астында аударма, келесі бет алдын ала аударылады.
  async function showPageTr() {
    let box = $('#rTr');
    if (!R.book?.trOn || R.kind !== 'pdf') return box?.remove();
    if (!box) { box = document.createElement('section'); box.id = 'rTr'; box.className = 'tr-page'; box.setAttribute('aria-live', 'polite'); stage.append(box); }
    const n = R.page, pdf = R.pdf, ver = R.ver;
    box.innerHTML = `<h3>Қазақша · ${n}-бет</h3><p class="muted">Аударылып жатыр…</p>`;
    try {
      const t = await pageTranslation(pdf, ver, n);
      if (R.page !== n || R.pdf !== pdf) return;
      box.innerHTML = `<h3>Қазақша · ${n}-бет</h3>` + await trHTML(t);
      bindWords(box, t, `бет ${n}`);
      if (n < R.total) pageTranslation(pdf, ver, n + 1).catch(() => {});
    } catch (err) {
      if (R.page !== n) return;
      box.innerHTML = `<h3>Қазақша · ${n}-бет</h3><p class="muted">${esc(err.message)}</p><button id="trRetry">Қайта аудару</button>`;
      $('#trRetry').onclick = showPageTr;
    }
  }
  async function toggleTr() {
    R.book.trOn = !R.book.trOn; await put('books', R.book);
    toast(R.book.trOn ? 'Аударма беттің астында көрінеді' : 'Аударма өшірілді');
    showPageTr();
  }

  // Белгіленген үзіндіні аудару (PDF де, EPUB те).
  function trSelection(text) {
    rSheet('<h3>Аударма</h3><div id="trSel"><p class="muted">Аударылып жатыр…</p></div>', async D => {
      const box = D.querySelector('#trSel');
      try { const t = await translateText(fixTr(text)); box.innerHTML = await trHTML(t); bindWords(box, t, R.kind === 'pdf' ? `бет ${R.page}` : (R.cur?.label || '')); }
      catch (err) { box.innerHTML = `<p class="muted">${esc(err.message)}</p>`; }
    });
  }
