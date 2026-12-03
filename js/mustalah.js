// Muṣṭalaḥ al-ḥadīth: Ibn Ḥajar's Nukhbat al-Fikar and the Bayqūniyyah, Arabic (with its vowels) and English.
// Technical terms stay transliterated in the English and open a definition when tapped (a popover on
// desktop, a bottom sheet on phones); their Arabic counterparts in the text are linked too.
// Notes from a classical commentary and diagrams sit after the passages they explain.
// Data: data/mustalah/{common,nukhbah,bayquniyyah}.json (schema "arbaeen.matn" 1.x), built by tools/mustalah/build.py.
import { h, clear, svgIcon, modal } from './ui.js';
import { t, L, num, isAr } from './i18n.js';
import { readerBar, currentMode } from './sharh.js';

export const MATN = [
  {
    key: 'nukhbah', tone: 'orange', shamela: 616,
    name: { ar: 'نخبة الفكر', en: 'Nukhbat al-Fikar' },
    author: { ar: 'ابن حجر العسقلاني', en: 'Ibn Ḥajar al-ʿAsqalānī' },
  },
  {
    key: 'bayquniyyah', tone: 'purple', shamela: 573,
    name: { ar: 'المنظومة البيقونية', en: 'al-Manẓūmah al-Bayqūniyyah' },
    author: { ar: 'عمر البيقوني', en: 'ʿUmar al-Bayqūnī' },
  },
];
export const isMatn = key => MATN.some(m => m.key === key);
const info = key => MATN.find(m => m.key === key);

// ---------------------------------------------------------------- loading
const cache = new Map();
function getJSON(name) {
  let p = cache.get(name);
  if (!p) {
    p = fetch(`data/mustalah/${name}.json`).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
    p.catch(() => cache.delete(name));
    cache.set(name, p);
  }
  return p;
}
const loadAll = key => Promise.all([getJSON('common'), getJSON(key)]);
/** The glossary, examples and per-hadith notes (common.json); sets G. */
export const loadCommon = () => getJSON('common').then(c => (G = c));

// ---------------------------------------------------------------- terms
const AR = { dir: 'rtl', lang: 'ar' };
const EN = { dir: 'ltr', lang: 'en' };
let G = null; // common.json once loaded

/** Arabic word → bare letters: no vowels, tatweel or punctuation; alif/hamza and yāʾ forms folded. */
const bare = s => s.replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/[^ء-ي]/g, '');
/** Stems a text word could stand for: with or without a leading و/ف/ب/ل/ك and the article, and a tanwīn alif. */
function stems(word) {
  const w = bare(word);
  const out = new Set([w]);
  for (const x of [...out]) if (/^[وفبلك]/.test(x) && x.length > 3) out.add(x.slice(1));
  for (const x of [...out]) {
    if (x.startsWith('ال') && x.length > 3) out.add(x.slice(2));
    if (x.startsWith('لل') && x.length > 3) out.add(x.slice(2));
  }
  for (const x of [...out]) if (x.endsWith('ا') && x.length > 3) out.add(x.slice(0, -1));
  return out;
}
const termWords = key => G.terms[key].ar.split(/\s+/).map(w => [...stems(w)].sort((a, b) => a.length - b.length)[0]).filter(Boolean);
const GENERIC = new Set(['روايه', 'روايت', 'حديث', 'عن', 'في']);

/**
 * Arabic text → nodes, with the words for this unit's terms linked.
 * A multi-word term is matched whole; failing that, by its most distinctive word.
 */
function arabicWithTerms(text, keys) {
  const tokens = text.split(/(\s+)/);
  const words = tokens.map((tk, i) => (i % 2 ? null : stems(tk)));
  const owner = tokens.map(() => null);
  const tryAt = (i, ws) => {
    let j = i;
    for (let k = 0; k < ws.length; k++, j += 2) {
      if (j >= tokens.length || !words[j] || !words[j].has(ws[k])) return 0;
    }
    return ws.length;
  };
  for (const key of keys) {
    const full = termWords(key);
    const alt = full.length > 1 ? full.filter(w => !GENERIC.has(w) && w.length > 2).slice(0, 1) : [];
    for (const ws of [full, alt]) {
      if (!ws.length) continue;
      let hit = false;
      for (let i = 0; i < tokens.length; i += 2) {
        if (owner[i]) continue;
        const n = tryAt(i, ws);
        if (n) { hit = true; for (let k = 0; k < n * 2 - 1; k++) owner[i + k] = { key, first: k === 0, len: n * 2 - 1 }; }
      }
      if (hit) break;
    }
  }
  const out = [];
  for (let i = 0; i < tokens.length; i++) {
    const o = owner[i];
    if (o && o.first) {
      out.push(termBtn(o.key, tokens.slice(i, i + o.len).join(''), 'ar'));
      i += o.len - 1;
    } else if (!o) out.push(tokens[i]);
  }
  return out;
}

/** English with {{key}} / {{key|shown}} markup → nodes. */
function englishWithTerms(s) {
  return s.split(/(\{\{[a-z_]+(?:\|[^}]*)?\}\})/).filter(Boolean).map(part => {
    const m = part.match(/^\{\{([a-z_]+)(?:\|([^}]*))?\}\}$/);
    if (!m || !G.terms[m[1]]) return part;
    return termBtn(m[1], m[2] || G.terms[m[1]].tr, 'en');
  });
}

export function termBtn(key, label, lng, cls = '') {
  return h('button.mt-term' + (lng === 'en' ? '.tr' : '') + cls, {
    type: 'button', 'data-term': key, 'aria-haspopup': 'dialog',
    onclick: e => { e.stopPropagation(); openTerm(key, e.currentTarget, true); },
    onmouseenter: e => hoverTerm(key, e.currentTarget),
    onmouseleave: () => hoverOut(),
  }, label);
}

// ---------------------------------------------------------------- definition popover / sheet
const canHover = () => matchMedia('(hover: hover) and (pointer: fine)').matches && innerWidth >= 640;
let pop = null; // { el, anchor, pinned }
let hoverTimer = 0, leaveTimer = 0;

function termCard(key, onClose) {
  const tm = G.terms[key];
  const mode = currentMode();
  const showEn = mode !== 'ar' || !isAr();
  const showAr = mode !== 'en' || isAr();
  return [
    h('div.mt-card-top',
      h('div.mt-card-name',
        h('strong.mt-card-tr', EN, tm.tr),
        h('span.mt-card-ar', AR, tm.ar)),
      onClose ? h('button.icon-btn.small', { type: 'button', 'aria-label': t('btn.close'), onclick: onClose }, svgIcon('x', 18)) : null),
    showEn ? h('p.mt-card-def', EN, tm.en.replace(/\s+/g, ' ')) : null,
    showAr ? h('p.mt-card-def.ar', AR, tm.def_ar) : null,
    examplesEl(key, showEn),
  ];
}

// ---------------------------------------------------------------- examples and sources
/** A cited source: author, book and printed page, linked to that page on Shamela. */
function srcLink(src) {
  const b = G.sources[src.b];
  const url = `https://shamela.ws/book/${b.book}` + (src.id ? '/' + src.id : '');
  return h('a.mt-src', { href: url, target: '_blank', rel: 'noopener' },
    `${L(b.author)} — ${L(b.name)}` + (src.p ? (isAr() ? '، ' : ', ') + t('mt.page', { n: num(src.p) }) : '') + ' ↗');
}
/** One real example: what it shows, the source's own words, the citation (and the hadith of the Forty it is about). */
function exampleEl(x, showEn = !isAr()) {
  return h('div.mt-ex',
    showEn ? h('p.mt-ex-en', EN, x.en) : null,
    h('blockquote.mt-ex-ar', AR, x.ar),
    h('div.mt-ex-foot', srcLink(x.src),
      x.n ? h('a.mt-ex-h', { href: '#/h/' + x.n, onclick: () => closeAll() }, t('mt.hadithN', { n: num(x.n) }) + ' →') : null));
}
function examplesEl(key, showEn) {
  const xs = G.examples?.[key];
  if (!xs?.length) return null;
  return h('div.mt-exs', h('div.mt-exs-h', t('mt.examples')), xs.map(x => exampleEl(x, showEn)));
}
/** Leaving for a hadith page from inside a popover or sheet: close it first. */
function closeAll() {
  closePop();
  const host = document.getElementById('modal');
  if (host?.classList.contains('open')) host.querySelector('.modal-backdrop')?.click();
}

function closePop() {
  if (!pop) return;
  pop.anchor?.classList.remove('on');
  pop.el.remove();
  pop = null;
  document.removeEventListener('pointerdown', outside, true);
  document.removeEventListener('keydown', escKey);
}
const outside = e => { if (pop && !pop.el.contains(e.target) && e.target !== pop.anchor) closePop(); };
const escKey = e => { if (e.key === 'Escape') { const a = pop?.anchor; closePop(); a?.focus(); } };

function placePop(el, anchor) {
  const r = anchor.getBoundingClientRect();
  const w = Math.min(340, innerWidth - 24);
  el.style.width = w + 'px';
  let left = r.left + r.width / 2 - w / 2;
  left = Math.max(12, Math.min(left, innerWidth - w - 12));
  el.style.left = left + scrollX + 'px';
  const below = r.bottom + 8;
  const ht = el.offsetHeight;
  const top = below + ht > innerHeight - 8 && r.top - ht - 8 > 60 ? r.top - ht - 8 : below;
  el.style.top = top + scrollY + 'px';
}

function openTerm(key, anchor, pinned) {
  clearTimeout(hoverTimer); clearTimeout(leaveTimer);
  if (!canHover()) {
    // phones and tablets: a bottom sheet
    closePop();
    anchor.classList.add('on');
    const close = modal(h('div.mt-sheet-in', termCard(key, () => { close(); anchor.classList.remove('on'); })), { cls: 'sheet mt-sheet' });
    const host = document.getElementById('modal');
    const off = () => { if (!host.classList.contains('open')) { anchor.classList.remove('on'); obs.disconnect(); } };
    const obs = new MutationObserver(off);
    obs.observe(host, { attributes: true, attributeFilter: ['class'] });
    return;
  }
  if (pop && pop.anchor === anchor) { pop.pinned = pop.pinned || pinned; return; }
  closePop();
  const el = h('div.mt-pop', { role: 'dialog', 'aria-label': G.terms[key].tr,
    onmouseenter: () => clearTimeout(leaveTimer), onmouseleave: () => hoverOut() },
  termCard(key, pinned ? () => closePop() : null));
  document.body.append(el);
  placePop(el, anchor);
  anchor.classList.add('on');
  pop = { el, anchor, pinned };
  document.addEventListener('pointerdown', outside, true);
  document.addEventListener('keydown', escKey);
  if (pinned) el.querySelector('button')?.focus({ preventScroll: true });
}
function hoverTerm(key, anchor) {
  if (!canHover()) return;
  clearTimeout(leaveTimer);
  if (pop?.pinned) return;
  clearTimeout(hoverTimer);
  hoverTimer = setTimeout(() => openTerm(key, anchor, false), pop ? 0 : 280);
}
function hoverOut() {
  clearTimeout(hoverTimer);
  if (pop && !pop.pinned) leaveTimer = setTimeout(closePop, 220);
}
addEventListener('hashchange', closePop);
addEventListener('resize', () => { if (pop) placePop(pop.el, pop.anchor); });

// ---------------------------------------------------------------- diagrams
/** A label {en, ar} in the reading language (both: English, with the Arabic beneath for headings). */
const lbl = (o, mode) => (o ? (mode === 'ar' ? o.ar : o.en) : '');
function termChip(key, mode, sub) {
  const tm = G.terms[key];
  return h('button.dg-term', { type: 'button', onclick: e => { e.stopPropagation(); openTerm(key, e.currentTarget, true); },
    onmouseenter: e => hoverTerm(key, e.currentTarget), onmouseleave: () => hoverOut() },
  mode === 'ar' ? h('span.dg-ar', AR, tm.ar) : [h('span.dg-tr', EN, tm.tr), h('span.dg-ar.small', AR, tm.ar)],
  sub ? h('small.dg-sub', lbl(sub, mode)) : null);
}
function cell(c, mode) {
  if (c == null) return null;
  if (c === 'y') return h('span.dg-yes', { 'aria-label': 'yes' }, '✓');
  if (c === 'n') return h('span.dg-no', { 'aria-label': 'no' }, '✗');
  if (typeof c === 'string' && c.startsWith('t:')) return termChip(c.slice(2), mode);
  if (c.t) return termChip(c.t, mode, c.sub);
  return h('span', lbl(c, mode));
}

function treeNode(n, mode) {
  const head = n.t ? termChip(n.t, mode, n.sub)
    : h('span.dg-label', h('span', lbl(n.label, mode)), n.sub ? h('small.dg-sub', lbl(n.sub, mode)) : null);
  return h('li', head, n.kids?.length ? h('ul', n.kids.map(k => treeNode(k, mode))) : null);
}

const DRAW = {
  tree: (d, mode) => h('ul.dg-tree', treeNode(d.root, mode)),
  table: (d, mode) => h('div.dg-scroll', h('table.dg-table',
    h('thead', h('tr', d.cols.map(c => h('th', lbl(c, mode))))),
    h('tbody', d.rows.map(r => h('tr', r.map((c, i) => {
      if (c === null) return null;
      let span = 1;
      while (r[i + span] === null) span++;
      return h(i === 0 ? 'th' : 'td', { colspan: span > 1 ? span : null, scope: i === 0 ? 'row' : null }, cell(c, mode));
    })))))),
  chain: (d, mode) => h('div.dg-chain',
    h('div.dg-chain-row.dg-chain-head', h('span'), h('div.dg-links', d.nodes.map(nd => h('span.dg-node.head', lbl(nd, mode))))),
    d.rows.map(r => h('div.dg-chain-row',
      h('div.dg-chain-name', termChip(r.t, mode), h('small.dg-sub', lbl(r.sub, mode))),
      h('div.dg-links', d.nodes.map((nd, i) => h('span.dg-node' + (r.drop?.includes(i) ? '.drop' : '') + (r.hidden === i ? '.hidden' : ''),
        { title: lbl(nd, mode) }, h('i'))))))),
  steps: (d, mode) => h('ol.dg-steps',
    h('li.dg-start', cell(d.start, mode)),
    d.items.map((it, i) => h('li.dg-step',
      h('span.dg-q', lbl(it.q, mode)),
      h('span.dg-arrow', { 'aria-hidden': 'true' }, i === d.items.length - 1 ? '→' : (mode === 'ar' ? '←' : '→')),
      h('span.dg-out', cell(it.yes, mode), it.also ? [h('span.dg-plus', '+'), cell(it.also, mode)] : null)))),
  scale: (d, mode) => h('div.dg-scale',
    h('span.dg-end.top', lbl(d.top, mode)),
    h('ol', d.items.map((it, i) => h('li' + (d.split && i === d.split ? '.split' : ''), lbl(it, mode)))),
    h('span.dg-end.bottom', lbl(d.bottom, mode))),
};

function diagramEl(name, mode) {
  const d = G.diagrams[name];
  if (!d) return null;
  const lang = mode === 'ar' ? AR : EN;
  const fig = h('figure.dg.dg-' + d.kind, lang,
    h('figcaption', svgIcon('diagram', 16), h('span', lbl(d.title, mode)),
      mode === 'both' ? h('span.dg-cap-ar', AR, d.title.ar) : null),
    DRAW[d.kind](d, mode),
    d.foot ? h('p.dg-foot', lbl(d.foot, mode)) : null);
  return fig;
}

// ---------------------------------------------------------------- notes
function noteEl(n, mode) {
  const s = n.src && G.sharh[n.src.sharh];
  const head = s ? t('mt.from', { b: L(s.name), p: num(n.src.page) }) : t('mt.note');
  const showEn = mode !== 'ar' || !n.ar;
  const showAr = mode !== 'en' && n.ar;
  return h('details.mt-note', { dir: isAr() ? 'rtl' : 'ltr' },
    h('summary', svgIcon('book', 16), h('span', head)),
    h('div.mt-note-body',
      showEn ? h('p', EN, englishWithTerms(n.en)) : null,
      showAr ? h('p.ar', AR, '«', n.ar, '»') : null,
      s ? h('a.mt-src', { href: `${s.url}/${n.src.page_id}`, target: '_blank', rel: 'noopener' },
        `${L(s.name)} — ${L(s.author)}, ${t('sh.page', { a: num(n.src.page) })} ↗`) : null));
}

// ---------------------------------------------------------------- the text
function headingEl(head, mode, id) {
  if (mode === 'both') {
    return h('h3.cm-h.both', { id }, h('span.cm-h-ar', AR, head.ar), h('span.cm-h-en', EN, head.en));
  }
  return h('h3.cm-h', { id, ...(mode === 'ar' ? AR : EN) }, h('span.cm-h-' + mode, head[mode]));
}

function proseUnit(un, mode) {
  const arP = () => h('p.cm-ar.mt-ar', AR, arabicWithTerms(un.ar, un.terms));
  const enP = cls => h('p.' + cls, EN, englishWithTerms(un.en));
  if (mode === 'ar') return h('p.cm-p.mt-ar', { ...AR, 'data-k': un.id }, arabicWithTerms(un.ar, un.terms));
  if (mode === 'en') return h('p.cm-p', { ...EN, 'data-k': un.id }, englishWithTerms(un.en));
  return h('div.cm-pair', { 'data-k': un.id }, arP(), enP('cm-en'));
}

function verseUnit(un, mode) {
  const ar = h('div.bayt', AR, un.ar.map((x, i) => h('span.hemi', arabicWithTerms(x, un.terms))));
  const en = h('div.bayt.mt-bayt-en', EN, un.en.map(x => h('span.hemi', englishWithTerms(x))));
  return h('div.mt-verse', { 'data-k': un.id },
    h('span.cm-num.mt-vnum', num(un.n)),
    h('div.mt-verse-body', mode !== 'en' ? ar : null, mode !== 'ar' ? (mode === 'both' ? h('div.cm-en', EN, en) : en) : null));
}

function renderBook(data, mode) {
  const verse = data.book.form === 'verse';
  const art = h('article.cm.mt.cm-mode-' + mode, { dir: mode === 'en' ? 'ltr' : 'rtl' });
  for (const sec of data.sections) {
    art.append(headingEl(sec.heading, mode, 'mt-' + sec.id));
    for (const un of sec.units) {
      art.append(verse ? verseUnit(un, mode) : proseUnit(un, mode));
      if (un.note) art.append(noteEl(un.note, mode));
      if (un.diagram) art.append(diagramEl(un.diagram, mode));
    }
  }
  return art;
}

function glossary(data) {
  const keys = [...new Set(data.sections.flatMap(s => s.units.flatMap(u => u.terms)))];
  keys.sort((a, b) => G.terms[a].tr.replace(/^al-|[ʿʾ]/g, '').localeCompare(G.terms[b].tr.replace(/^al-|[ʿʾ]/g, '')));
  return h('dl.mt-gloss', keys.map(k => [
    h('dt', h('strong', EN, G.terms[k].tr), ' ', h('span.ar', AR, G.terms[k].ar)),
    h('dd', isAr() ? h('span', AR, G.terms[k].def_ar) : h('span', EN, G.terms[k].en), glossExamples(k)),
  ]));
}
function glossExamples(k) {
  const xs = G.examples?.[k];
  if (!xs?.length) return null;
  return h('details.mt-gloss-ex', h('summary', t('mt.examplesN', { n: num(xs.length) })), xs.map(x => exampleEl(x)));
}

// ---------------------------------------------------------------- the hadith page: terminology panel
/** What the sources say about hadith n's chain and grading, each with the terms it illustrates. */
export function terminologyPanel(n) {
  const box = h('section.hd-mt', h('h3.hd-mt-title', '🔗 ' + t('hd.terms')));
  loadCommon().then(() => {
    const items = [G.marfu, ...(G.hadith[n] || [])];
    box.append(h('p.small.muted', t('hd.termsLead')), h('ul.hd-mt-list', items.map(x => h('li.hd-mt-item',
      h('div.hd-mt-terms', (x.t || []).map(k => termBtn(k, isAr() ? G.terms[k].ar : G.terms[k].tr, isAr() ? 'ar' : 'en', '.mt-chip'))),
      isAr() ? null : h('p.hd-mt-en', EN, x.en),
      h('blockquote.mt-ex-ar', AR, x.ar),
      h('div.mt-ex-foot', srcLink(x.src))))),
    h('p.small.muted', h('a', { href: '#/terms' }, t('mt.allTerms') + ' →')));
  }).catch(() => box.append(h('p.small.muted', t('mt.error'))));
  return box;
}

// ---------------------------------------------------------------- #/terms: every term, with its real examples
const termsUi = { q: '', onlyEx: false };
export function termsView(el) {
  el.append(h('h1.page-title', '🔗 ' + t('mt.termsTitle')), h('p.muted.mf-lead', t('mt.termsLead')));
  const body = h('div');
  el.append(body);
  const paint = async () => {
    clear(body).append(h('p.cm-loading.muted', t('mt.loading')));
    try { await loadCommon(); } catch {
      clear(body).append(h('div.cm-loading', h('p.muted', t('mt.error')),
        h('button.btn.small.ghost', { type: 'button', onclick: paint }, t('btn.retry'))));
      return;
    }
    if (!body.isConnected) return;
    const list = h('div.mt-terms');
    const fold = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f ʿʾ'’-]/g, '');
    const fill = () => {
      const q = fold(termsUi.q.trim());
      const keys = Object.keys(G.terms).filter(k => {
        const tm = G.terms[k];
        if (termsUi.onlyEx && !G.examples[k]) return false;
        return !q || fold(tm.tr + ' ' + tm.en).includes(q) || bare(tm.ar).includes(bare(termsUi.q));
      });
      clear(list).append(...keys.map(k => {
        const tm = G.terms[k], xs = G.examples[k] || [];
        return h('details.mt-entry', { id: 'term-' + k },
          h('summary', h('strong.mt-entry-tr', EN, tm.tr), h('span.mt-entry-ar', AR, tm.ar),
            xs.length ? h('span.mt-entry-n', '✦ ' + num(xs.length)) : null),
          h('div.mt-entry-body',
            isAr() ? null : h('p.mt-card-def', EN, tm.en),
            h('p.mt-card-def.ar', AR, tm.def_ar),
            xs.length ? h('div.mt-exs', h('div.mt-exs-h', t('mt.examples')), xs.map(x => exampleEl(x))) : null));
      }), keys.length ? '' : h('p.empty', t('lib.none')));
    };
    const exOnly = h('button.fchip' + (termsUi.onlyEx ? '.on' : ''), { type: 'button', 'aria-pressed': String(termsUi.onlyEx),
      onclick: e => { termsUi.onlyEx = !termsUi.onlyEx; e.currentTarget.classList.toggle('on'); e.currentTarget.setAttribute('aria-pressed', termsUi.onlyEx); fill(); } },
    '✦ ' + t('mt.withExamples'));
    clear(body).append(
      h('a.mf-entry', { href: '#/termcards' }, h('span.mf-entry-ico', '🃏'),
        h('span', h('strong', t('tc.title')), h('small', t('tc.entry'))), svgIcon('chev', 20)),
      h('div.row.gap.mt-terms-bar',
        h('input.search', { type: 'search', placeholder: t('mt.searchTerms'), value: termsUi.q, 'aria-label': t('mt.searchTerms'),
          oninput: e => { termsUi.q = e.target.value; fill(); } }),
        exOnly),
      list,
      h('p.small.muted', t('mt.examplesNote')));
    fill();
    const hash = location.hash.split('/')[2];
    if (hash && G.terms[hash]) { const d = document.getElementById('term-' + hash); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } }
  };
  paint();
}

// ---------------------------------------------------------------- book page (#/book/nukhbah, #/book/bayquniyyah)
export function mustalahView(el, key) {
  const m = info(key);
  el.append(h('div.hd-top', h('a.icon-btn', { href: '#/library', 'aria-label': t('btn.back') }, svgIcon('back', 24))));
  el.append(h('header.bk-head.' + m.tone,
    h('div.bk-ico', svgIcon('book', 32)),
    h('div', h('h1', L(m.name)), h('div.muted', L(m.author)))));
  const body = h('div');
  el.append(body);
  const paint = async () => {
    clear(body).append(h('p.cm-loading.muted', t('mt.loading')));
    let data;
    try { [G, data] = await loadAll(key); } catch {
      clear(body).append(h('div.cm-loading', h('p.muted', t('mt.error')),
        h('button.btn.small.ghost', { type: 'button', onclick: paint }, t('btn.retry'))));
      return;
    }
    if (!body.isConnected) return;
    const b = data.book;
    const s = G.sharh[b.sharh];
    const fact = (label, value) => [h('dt', label), h('dd', value)];
    const text = h('div.cm-content');
    const repaint = () => { closePop(); clear(text).append(renderBook(data, currentMode())); };
    const toc = h('nav.mt-toc', { 'aria-label': t('sh.contents') }, data.sections.map(sec => h('a.fchip', {
      href: '#', onclick: e => { e.preventDefault(); document.getElementById('mt-' + sec.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    }, b.form === 'verse' ? `${num(sec.units[0].n)} · ${L(sec.heading)}` : L(sec.heading))));
    const more = (title, content) => h('details.cm-more', h('summary', title), h('div.cm-more-body', content));
    clear(body).append(
      h('p.bk-title.mt-title', h('span', AR, b.title.ar), isAr() ? null : h('span', EN, b.title.en)),
      h('dl.bk-facts',
        fact(t('sh.author'), L(b.author)),
        fact(t('mt.editor'), `${L(b.editor)} · ${L(b.edition)}`),
        b.meter ? fact(t('mt.form'), L(b.meter)) : null,
        fact(t('mt.notesFrom'), h('a', { href: s.url, target: '_blank', rel: 'noopener' }, `${L(s.name)} — ${L(s.author)} ↗`)),
        fact(t('ir.source'), h('a', { href: `https://shamela.ws/book/${b.source.shamela}`, target: '_blank', rel: 'noopener' }, t('sh.onShamela') + ' ↗'))),
      more(t('mt.how'), h('ul', [t('mt.how1'), t('mt.how2'), t('mt.how3'), b.form === 'prose' ? t('mt.how4') : null]
        .filter(Boolean).map(x => h('li', x)))),
      more(t('mt.glossary'), glossary(data)),
      h('h2.toc-title', t('sh.contents')), toc,
      readerBar(text, repaint),
      h('p.mt-hint.muted', t('mt.tap')),
      text,
      h('footer.cm-foot',
        h('p', L(b.title), ' — ', L(b.author), '. ', L(b.editor), ', ', L(b.edition), '. ',
          h('a', { href: `https://shamela.ws/book/${b.source.shamela}`, target: '_blank', rel: 'noopener' }, t('sh.onShamela')), '.'),
        h('p', t('mt.aiNote'))));
    repaint();
  };
  paint();
}

export const matnCards = () => h('div.books', MATN.map(m => h('a.bookcard.' + m.tone, { href: '#/book/' + m.key },
  h('span.bookcard-ico', svgIcon('book', 22)),
  h('span.bookcard-body', h('strong', L(m.name)), h('small', L(m.author))))));

