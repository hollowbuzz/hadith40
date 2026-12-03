// Term flashcards: the muṣṭalaḥ glossary (data/mustalah/common.json) on its own spaced-repetition schedule.
// Term → definition and definition → term, a few new terms a session; boxes are kept in state.terms
// and never touch hadith mastery or review dates.
import { state, save } from './store.js';
import { h, clear, svgIcon, shuffle } from './ui.js';
import { t, num, isAr } from './i18n.js';
import { newSession } from './quiz.js';
import { runSession } from './lesson.js';
import { loadCommon } from './mustalah.js';
import { INTERVALS } from './srs.js';

const DAY = 864e5;
const SESSION = 12; // questions at most
const NEW_PER_SESSION = 5;
let G = null;

const boxes = () => state.terms || (state.terms = {});
const learned = k => (boxes()[k]?.box || 0) > 0;
const isDue = k => learned(k) && boxes()[k].due <= Date.now();

export function termStats() {
  const b = boxes();
  const keys = Object.keys(b).filter(learned);
  return { learned: keys.length, due: keys.filter(isDue).length, mastered: keys.filter(k => b[k].box >= 5).length };
}

// ---------------------------------------------------------------- text helpers
const fold = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ ʿʾ'’-]/g, '');
const bareAr = s => s.replace(/[ً-ٰـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/^ال/, '').replace(/[^ء-ي]/g, '');
/** The definition in the interface language, cut to a sentence or two. */
function shortDef(k, max = 220) {
  const tm = G.terms[k];
  const s = (isAr() ? tm.def_ar : tm.en).replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const i = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('؛ '), cut.lastIndexOf('، '));
  return i > 60 ? s.slice(0, i + 1) : cut.replace(/\s+\S*$/, '') + ' …';
}
/** Would the definition give the term away (it names the term itself)? */
function namesItself(k) {
  const tm = G.terms[k];
  return isAr() ? bareAr(tm.def_ar).includes(bareAr(tm.ar)) : fold(tm.en).includes(fold(tm.tr));
}
/** Wrong answers from nearby in the glossary: it follows the Nukhbah's order, so neighbours are related terms. */
function neighbours(k, want, by) {
  const keys = Object.keys(G.terms);
  const i = keys.indexOf(k);
  const near = shuffle(keys.filter((x, j) => x !== k && Math.abs(j - i) <= 10));
  const far = shuffle(keys.filter(x => x !== k && !near.includes(x)));
  const out = [], seen = new Set([by(k)]);
  for (const x of [...near, ...far]) {
    const v = by(x);
    if (seen.has(v)) continue;
    seen.add(v); out.push(x);
    if (out.length === want) break;
  }
  return out;
}

// ---------------------------------------------------------------- questions
function question(k, fresh) {
  const tm = G.terms[k];
  const kind = !fresh && !namesItself(k) && Math.random() < 0.5 ? 'tterm' : 'tdef';
  const base = { type: 'mcq', kind, key: `term:${k}:${kind}`, facet: null, n: null, vocab: true, term: k, answer: 'ok' };
  if (kind === 'tdef') {
    const others = neighbours(k, 3, x => shortDef(x));
    return {
      ...base, title: ['tc.qdef'], prompt: { kind: 'term', tr: tm.tr, ar: tm.ar },
      options: shuffle([k, ...others].map((x, i) => ({ id: i ? 'x' + i : 'ok', text: shortDef(x), ar: isAr() }))),
    };
  }
  const others = neighbours(k, 3, x => G.terms[x].tr);
  return {
    ...base, title: ['tc.qterm'], prompt: { kind: 'meaning', text: shortDef(k, 260), ar: isAr() },
    options: shuffle([k, ...others].map((x, i) => ({ id: i ? 'x' + i : 'ok', term: { tr: G.terms[x].tr, ar: G.terms[x].ar } }))),
  };
}

/** Due terms first (most overdue first), then up to five new ones; with neither, the weakest learned terms. */
export function buildTermSession() {
  newSession();
  const keys = Object.keys(G.terms);
  const b = boxes();
  const picks = keys.filter(isDue).sort((x, y) => b[x].due - b[y].due).slice(0, SESSION);
  let added = 0;
  for (const k of keys) {
    if (picks.length >= SESSION || added >= NEW_PER_SESSION) break;
    if (!learned(k)) { picks.push(k); added++; }
  }
  if (!picks.length) picks.push(...keys.filter(learned).sort((x, y) => b[x].box - b[y].box || b[x].due - b[y].due).slice(0, SESSION));
  return shuffle(picks).map(k => question(k, !learned(k)));
}

/** First answer per term in a session moves its box: right → up a box (1, 2, 4, 7… days), wrong → back to box 1, due now. */
function grade(seen) {
  return (q, ok) => {
    if (!q.term || seen.has(q.term)) return;
    seen.add(q.term);
    const b = boxes();
    const prev = b[q.term]?.box || 0;
    const box = ok ? Math.min(INTERVALS.length - 1, prev + 1) : 1;
    b[q.term] = { box, due: Date.now() + (ok ? INTERVALS[box] * DAY : 0) };
    save();
  };
}

export async function startTermCards(back = '#/termcards') {
  G = await loadCommon();
  const seen = new Set();
  const make = () => { seen.clear(); return buildTermSession(); };
  runSession({ kind: 'terms', back, questions: make(), rebuild: make, onAnswer: grade(seen) });
}

// ---------------------------------------------------------------- #/termcards
export function termcardsView(el) {
  el.append(h('h1.page-title', '🃏 ' + t('tc.title')), h('p.muted.mf-lead', t('tc.lead')));
  const body = h('div');
  el.append(body);
  const paint = async () => {
    clear(body).append(h('p.cm-loading.muted', t('mt.loading')));
    try { G = await loadCommon(); } catch {
      clear(body).append(h('div.cm-loading', h('p.muted', t('mt.error')),
        h('button.btn.small.ghost', { type: 'button', onclick: paint }, t('btn.retry'))));
      return;
    }
    if (!body.isConnected) return;
    const total = Object.keys(G.terms).length;
    const st = termStats();
    const tile = (cls, label, value) => h('div.stile.' + cls, h('div.stile-label', label), h('div.stile-value', value));
    // how many terms sit in each box (0 = not seen yet)
    const counts = Array(INTERVALS.length).fill(0);
    Object.keys(G.terms).forEach(k => { counts[boxes()[k]?.box || 0]++; });
    clear(body).append(
      h('div.stiles.tc-stiles',
        tile('green', t('tc.learned'), `${num(st.learned)}/${num(total)}`),
        tile('blue', t('tc.due'), num(st.due)),
        tile('gold', t('tc.mastered'), num(st.mastered))),
      h('div.tc-boxes', { 'aria-label': t('tc.boxes') }, counts.map((c, i) => h('div.tc-box' + (i ? '' : '.new'),
        { style: `flex-grow:${Math.max(c, 0.0001)}`, title: i ? t('tc.box', { n: num(i) }) + ` · ${num(c)}` : t('tc.unseen') + ` · ${num(c)}` },
        c ? num(c) : ''))),
      h('p.small.muted', t('tc.boxesNote')),
      h('div.intro-cta.mf-cta', h('button.btn.green.big', { type: 'button', onclick: () => startTermCards() },
        st.due ? t('tc.review', { n: num(st.due) }) : st.learned < total ? t('tc.start') : t('tc.again'))),
      h('a.mf-entry', { href: '#/terms' }, h('span.mf-entry-ico', '🔗'),
        h('span', h('strong', t('mt.termsTitle')), h('small', t('mt.termsEntry'))), svgIcon('chev', 20)));
  };
  paint();
}

/** Small entry card for the practice page. */
export const termcardsCard = () => h('a.mf-entry', { href: '#/termcards' },
  h('span.mf-entry-ico', '🃏'), h('span', h('strong', t('tc.title')), h('small', t('tc.entry'))), svgIcon('chev', 20));
