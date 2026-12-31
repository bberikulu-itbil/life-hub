'use strict';
/* K2Life: PDF, Word, Excel және PowerPoint файлынан ЖИ-ге жіберетін мәтін (Markdown). Бәрі браузерде, файл ешқайда жүктелмейді.
   Қолдану: await FileText.read(file) → { text, cut } — cut: мәтін MAX-тан ұзын, соңы алынбады. */
const FileText = (() => {
  const MAX = 20000, LIB = 'kitapp/vendor/lib/', BROKEN = 'файл бүлінген, құпиясөзбен жабылған не форматы басқа';
  const kids = n => [...n.children];
  const load = src => new Promise((ok, fail) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { s.remove(); fail(new Error('кітапхана жүктелмеді, интернетті тексер')); }; document.head.append(s); });

  function mdTable(rows) {
    rows = rows.map(r => Array.from(r, c => String(c ?? '').replace(/\s+/g, ' ').trim().replace(/\|/g, '\\|'))).filter(r => r.some(Boolean));
    const w = rows.reduce((m, r) => Math.max(m, r.findLastIndex(Boolean) + 1), 0);
    const line = r => `| ${Array.from({ length: w }, (_, i) => r[i] || '').join(' | ')} |`;
    return rows.length ? [line(rows[0]), `|${'---|'.repeat(w)}`, ...rows.slice(1).map(line)].join('\n') : '';
  }
  // Excel күнді сан етіп сақтайды: 1899-12-30-дан бергі күн саны, бөлшегі — сағат.
  function excelDate(n) {
    const iso = new Date(Math.round((n - 25569) * 86400) * 1000).toISOString(), time = iso.slice(11, 16);
    return n < 1 ? time : iso.slice(0, 10) + (n % 1 ? ' ' + time : '');
  }
  const isDateFormat = (id, code) => code ? /[dmyh]/i.test(code.replace(/"[^"]*"|\\.|\[(?!h+\]|m+\])[^\]]*\]/gi, '')) : (id >= 14 && id <= 22) || (id >= 45 && id <= 47);
  const colIndex = ref => [...ref.replace(/\d/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

  // Word пен PowerPoint бір атауларды қолданады: p — абзац, tbl/tr/tc — кесте, t — мәтін.
  const SKIP = new Set(['Fallback', 'pPr', 'rPr', 'rPh', 'del']); // Fallback — мәтін қорабының екінші көшірмесі
  const inline = n => kids(n).map(c => c.localName === 't' ? c.textContent : c.localName === 'tab' ? ' ' : c.localName === 'br' || c.localName === 'cr' ? '\n' : SKIP.has(c.localName) ? '' : inline(c)).join('');
  function para(p) {
    const text = inline(p).trim(), pr = kids(p).find(c => c.localName === 'pPr'), prop = name => pr && kids(pr).find(c => c.localName === name);
    // shortcut: тақырып стиль id-інен танылады (Heading1, орысша Word-та «1»); өз стилі бар құжатта жай абзац болады.
    const style = prop('pStyle')?.getAttribute('w:val') || '', h = style.match(/^(?:heading)?([1-6])$/i);
    return !text ? '' : h ? '#'.repeat(h[1]) + ' ' + text : prop('numPr') || /^List(Bullet|Number)/.test(style) ? '- ' + text : text;
  }
  const tableOf = t => mdTable(kids(t).filter(r => r.localName === 'tr').map(r => kids(r).filter(c => c.localName === 'tc').map(c => blocks(c).join(' '))));
  const blocks = n => kids(n).flatMap(c => c.localName === 'p' ? para(c) : c.localName === 'tbl' ? tableOf(c) : SKIP.has(c.localName) ? [] : blocks(c)).filter(Boolean);

  async function zipOf(file) {
    if (!window.JSZip) await load(LIB + 'jszip.min.js');
    const z = await JSZip.loadAsync(await file.arrayBuffer()).catch(() => { throw new Error(BROKEN); });
    const xml = async path => { const f = z.file(path); return f && new DOMParser().parseFromString(await f.async('string'), 'application/xml'); };
    const all = (doc, name) => doc ? [...doc.getElementsByTagNameNS('*', name)] : [];
    // Парақтар мен слайдтар файл аты бойынша емес, құжаттағы ретімен келеді.
    const parts = async (dir, main, tag) => {
      const rel = Object.fromEntries(all(await xml(`${dir}/_rels/${main}.rels`), 'Relationship').map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
      const doc = await xml(`${dir}/${main}`);
      if (!doc) throw new Error(BROKEN);
      return { doc, list: all(doc, tag).map(s => { const t = rel[s.getAttribute('r:id')] || ''; return { name: s.getAttribute('name'), path: t[0] === '/' ? t.slice(1) : `${dir}/${t}` }; }) };
    };
    return { xml, all, parts };
  }

  async function* docx(file) {
    const { xml } = await zipOf(file), doc = await xml('word/document.xml');
    if (!doc) throw new Error(BROKEN);
    yield* blocks(doc.documentElement);
  }
  async function* pptx(file) {
    const { xml, parts } = await zipOf(file), { list } = await parts('ppt', 'presentation.xml', 'sldId');
    for (const [i, s] of list.entries()) {
      const doc = await xml(s.path), text = doc ? blocks(doc.documentElement).join('\n') : '';
      if (text) yield `## Слайд ${i + 1}\n${text}`;
    }
  }
  async function* xlsx(file) {
    const { xml, all, parts } = await zipOf(file), { doc, list } = await parts('xl', 'workbook.xml', 'sheet');
    const shared = all(await xml('xl/sharedStrings.xml'), 'si').map(inline), styles = await xml('xl/styles.xml');
    const codes = Object.fromEntries(all(styles, 'numFmt').map(f => [f.getAttribute('numFmtId'), f.getAttribute('formatCode')]));
    const dates = all(all(styles, 'cellXfs')[0], 'xf').map(x => isDateFormat(+x.getAttribute('numFmtId'), codes[x.getAttribute('numFmtId')]));
    const shift = /^(1|true)$/.test(all(doc, 'workbookPr')[0]?.getAttribute('date1904')) ? 1462 : 0;
    const value = c => {
      const type = c.getAttribute('t'), v = all(c, 'v')[0]?.textContent ?? '';
      if (type === 'inlineStr') return inline(c);
      if (type === 's') return shared[v];
      if (type === 'b') return v === '1' ? 'TRUE' : 'FALSE';
      if ((type && type !== 'n') || v === '') return v;
      return dates[c.getAttribute('s') || 0] ? excelDate(+v + shift) : String(+(+v).toPrecision(15));
    };
    for (const s of list) {
      const rows = all(await xml(s.path), 'row').map(r => { const out = []; for (const c of kids(r)) out[c.hasAttribute('r') ? colIndex(c.getAttribute('r')) : out.length] = value(c); return out; });
      const table = mdTable(rows);
      if (table) yield `## ${s.name}\n${table}`;
    }
  }
  async function* pdf(file) {
    if (!window.pdfjsLib) await load(LIB + 'pdf.min.js');
    pdfjsLib.GlobalWorkerOptions.workerSrc = LIB + 'pdf.worker.min.js';
    const doc = await pdfjsLib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise.catch(() => { throw new Error(BROKEN); }); // eval жоқ: бөтен PDF осы бетте код іске қоса алмасын
    try {
      for (let n = 1; n <= doc.numPages; n++) yield (await (await doc.getPage(n)).getTextContent()).items.map(i => (i.str || '') + (i.hasEOL ? '\n' : '')).join('').replace(/[ \t]+/g, ' ').trim();
    } finally { doc.destroy(); }
  }

  const KINDS = { docx, pptx, xlsx, pdf };
  async function read(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (['doc', 'xls', 'ppt'].includes(ext)) throw new Error(`ескі .${ext} форматы оқылмайды, .${ext}x етіп сақтап жүкте`);
    let text = '';
    if (KINDS[ext]) { for await (const part of KINDS[ext](file)) { if (part) text += (text && '\n\n') + part; if (text.length > MAX) break; } }
    else text = await file.text();
    if (!text.trim()) throw new Error(ext === 'pdf' ? 'мәтін табылмады, сканерленген сурет болуы мүмкін' : 'файлда мәтін жоқ');
    return { text: text.slice(0, MAX), cut: text.length > MAX };
  }
  return { read, mdTable, excelDate, isDateFormat, colIndex };
})();
if (typeof module !== 'undefined') module.exports = FileText;
