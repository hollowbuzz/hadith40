// "Download for offline": saves every file the app can use — the app itself, all library books (with each
// chapter of the split Jāmiʿ), the fonts and, optionally, the recitations — so all of it opens with no
// connection. The service worker already caches the app and the single-file books on install; this fills
// in the rest and keeps it in caches that survive app updates (refreshed after each new version).
import { BOOKS } from './sharh.js';

const PACK_CACHE = 'arbaeen-offline'; // data files (kept across versions; sw.js leaves it alone)
const AUDIO_CACHE = 'arbaeen-audio'; // same names as in sw.js
const FONT_CACHE = 'arbaeen-fonts';
const META = 'arbaeen-offline-pack'; // localStorage: { v, audio, at }

const abs = u => new URL(u, location.href).href;
// Our own fetches must not also be stored in the service worker's per-version cache (it would keep two copies).
const get = (u, init = {}) => fetch(u, { cache: 'no-cache', ...init, headers: { 'x-offline-pack': '1' } });

export const supported = () => 'caches' in window && location.protocol !== 'file:';
export const packInfo = () => { try { return JSON.parse(localStorage.getItem(META)) || null; } catch { return null; } };

/** The files the service worker installs with (its SHELL and BOOKS lists), asked from it so there is one list. */
function swFiles() {
  const sw = navigator.serviceWorker?.controller;
  if (!sw) return Promise.resolve([]);
  return new Promise(resolve => {
    const ch = new MessageChannel();
    const timer = setTimeout(() => resolve([]), 2000);
    ch.port1.onmessage = e => { clearTimeout(timer); resolve(e.data?.files || []); };
    sw.postMessage({ type: 'FILES' }, [ch.port2]);
  });
}

/** Every file of the pack, by kind: { data: [url], audio: [url], fonts: [css url] }. */
async function fileList(withAudio) {
  const data = new Set((await swFiles()).map(abs));
  for (const b of BOOKS) {
    if (!b.split) { data.add(abs(`data/commentaries/${b.file}.json`)); continue; }
    const idx = abs(`data/commentaries/${b.file}/index.json`);
    data.add(idx);
    const book = await (await get(idx)).json();
    for (const x of book.hadiths) data.add(abs(`data/commentaries/${b.file}/${x.id}.json`));
  }
  data.add(abs('data/iraab/iraab-al-arbain-al-nawawiyyah.json'));
  for (const f of ['common', 'nukhbah', 'bayquniyyah']) data.add(abs(`data/mustalah/${f}.json`));
  data.add(abs('data/audio/index.json'));
  let audio = [];
  if (withAudio) {
    const idx = await (await get(abs('data/audio/index.json'))).json().catch(() => null);
    audio = Object.values(idx?.hadith || {}).map(a => abs(`data/audio/${a.file}${a.hash ? '?v=' + a.hash : ''}`));
  }
  const fonts = [document.querySelector('link[rel="stylesheet"][href*="fonts.googleapis.com"]')?.href, ...FONT_CSS].filter(Boolean);
  return { data: [...data], audio, fonts };
}

// Google Fonts CSS has one block per script, each after a comment naming it (/* arabic */ @font-face {…});
// only the scripts this app shows are kept.
const WANT = new Set(['arabic', 'latin', 'latin-ext']);
async function fontFiles(cssUrl, cache) {
  const res = await fetch(cssUrl, { mode: 'cors' });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  await cache.put(cssUrl, res.clone());
  const css = await res.text();
  return [...css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*\{[^}]*?url\((https:[^)]+)\)/g)]
    .filter(m => WANT.has(m[1])).map(m => m[2]);
}

/** Which of the pack's files are saved already: { done, total, bytes } (bytes only counts the saved ones). */
export async function packStatus(withAudio = true) {
  const { data, audio } = await fileList(withAudio);
  let done = 0;
  for (const u of data) if (await caches.match(u, { ignoreSearch: true })) done++;
  const ac = await caches.open(AUDIO_CACHE);
  for (const u of audio) if (await ac.match(new URL(u).pathname + new URL(u).search)) done++;
  return { done, total: data.length + audio.length };
}

let running = null;
/**
 * Save the whole pack. onProgress(done, total, bytes) after each file. Files already saved for this version are
 * skipped (recitations by their ?v= hash), so a second run after a break only fetches what is missing.
 * Resolves to { ok, failed } — failed is the number of files that could not be fetched.
 */
export function downloadPack({ withAudio = true, onProgress = () => {}, quiet = false } = {}) {
  if (running) return running;
  running = (async () => {
    navigator.storage?.persist?.().catch(() => {}); // ask the browser not to clear it when space runs low
    const info = packInfo();
    const sameVersion = info?.v === APP_VERSION;
    const { data, audio, fonts } = await fileList(withAudio);
    const [pc, ac, fc] = await Promise.all([PACK_CACHE, AUDIO_CACHE, FONT_CACHE].map(n => caches.open(n)));
    const jobs = [];
    for (const u of data) jobs.push(async () => {
      if (sameVersion && await pc.match(u)) return 0;
      const res = await get(u);
      if (!res.ok) throw new Error(u);
      const n = +res.headers.get('content-length') || 0;
      await pc.put(u, res);
      return n;
    });
    for (const u of audio) jobs.push(async () => {
      const key = new URL(u).pathname + new URL(u).search;
      if (await ac.match(key)) return 0;
      const res = await fetch(u);
      if (!res.ok) throw new Error(u);
      const path = new URL(u).pathname; // drop an older recording of the same hadith
      for (const old of await ac.keys()) if (new URL(old.url).pathname === path && new URL(old.url).search !== new URL(u).search) await ac.delete(old);
      const n = +res.headers.get('content-length') || 0;
      await ac.put(key, res);
      return n;
    });
    for (const css of fonts) jobs.push(async () => {
      let n = 0;
      for (const f of await fontFiles(css, fc)) {
        if (await fc.match(f)) continue;
        const res = await fetch(f, { mode: 'cors' });
        if (res.ok) { n += +res.headers.get('content-length') || 0; await fc.put(f, res); }
      }
      return n;
    });
    let done = 0, bytes = 0, failed = 0;
    const total = jobs.length;
    onProgress(0, total, 0);
    // a few at a time: quick on a good connection without flooding a slow one
    const queue = jobs.slice();
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (queue.length) {
        const job = queue.shift();
        try { bytes += await job(); } catch { failed++; }
        onProgress(++done, total, bytes);
      }
    }));
    if (!failed || !quiet) localStorage.setItem(META, JSON.stringify({ v: APP_VERSION, audio: withAudio, at: Date.now(), failed }));
    return { ok: !failed, failed };
  })().finally(() => { running = null; });
  return running;
}

/** Remove the downloaded pack (the app shell the service worker keeps for itself stays). */
export async function removePack() {
  await Promise.all([PACK_CACHE, AUDIO_CACHE].map(n => caches.delete(n)));
  localStorage.removeItem(META);
}

/** After an app update, quietly refresh a pack the user saved earlier, so it does not go stale. */
export function refreshPackIfNeeded() {
  const info = packInfo();
  if (!supported() || !info || info.v === APP_VERSION || !navigator.onLine) return;
  setTimeout(() => downloadPack({ withAudio: info.audio, quiet: true }).catch(() => {}), 4000);
}

let APP_VERSION = '';
let FONT_CSS = [];
/** app.js passes its version and the stylesheets of the optional reading fonts. */
export const configurePack = ({ version, fonts }) => { APP_VERSION = version; FONT_CSS = fonts; };
