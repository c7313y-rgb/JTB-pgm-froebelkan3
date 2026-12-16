/*
 * みんなの相棒！生成AI 学校向けプログラム（案内ページ・無料体験）— Service Worker
 * ------------------------------------------------------------
 * GitHub Pages（…/minnano-aibo/）と Sites ホスト（…chatgpt.site/）のどちらに置いても動くよう、
 * パスはすべてこのファイルからの相対で書いている。
 *
 * 方針
 *  - 同じサイトのページ・CSS・JS・画像は「ネット優先」。つながるときは常に最新版を使い、
 *    そのコピーを端末に取っておく。つながらないときだけコピーで表示する。
 *  - /api/（登録・ログイン・体験記録）には一切手を出さない。認証情報や記録を端末のキャッシュに残さないため。
 *  - 教材アプリ（app/）の画面は、教材アプリ自身の Service Worker にまかせる。
 *  - 動画・部分読みこみはブラウザにまかせる。Google Fonts だけは表示を速くするためにコピーを取る。
 *
 * ファイルを追加・名前変更したときは PRECACHE を直し、VERSION を上げる。
 */
const VERSION = '20261216a';
const CACHE = `aibo-lp-${VERSION}`;
const FONT_CACHE = 'aibo-lp-fonts-v1';
const PAGE_KEY = 'landing.html';

const PRECACHE = [
  'landing.html',
  'manifest.webmanifest',
  'style.css',
  'lp-flyer.css',
  'lp-classroom.css',
  'lp-pwa.css',
  'config.js',
  'flyer-images.js',
  'lp-flyer.js',
  'app.js',
  'lp-classroom.js',
  'lp-pwa.js',
  'media/aibo.jpg',
  'media/classroom.jpg',
  'media/kyoto-poster.jpg',
  'media/community.jpg',
  'media/studio-poster.png',
  'media/icons/icon-192.png',
  'media/icons/icon-512.png',
  'media/icons/maskable-192.png',
  'media/icons/maskable-512.png',
  'media/icons/apple-touch-icon.png'
];

const BASE = new URL('./', self.location).pathname;          // 例: /JTB-pgm-froebelkan3/minnano-aibo/ または /
const rel = url => url.pathname.startsWith(BASE) ? url.pathname.slice(BASE.length) : null;
const LP_PAGES = new Set(['landing', 'landing.html']);   // 案内ページ本体（ほかの画面は手を出さない）

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // 1つ失敗しても全体を止めない（足りない分は使ったときに取っておく）
    await Promise.all(PRECACHE.map(u => cache.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('aibo-lp-') && k !== CACHE && k !== FONT_CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.headers.has('range')) return;
  const url = new URL(req.url);

  if (FONT_HOSTS.includes(url.hostname)) { event.respondWith(fontFirst(req)); return; }
  if (url.origin !== self.location.origin) return;           // 外部サイトには関わらない
  const path = rel(url);
  if (path === null) return;                                  // このアプリの範囲外
  if (/^(api|cdn-cgi)(\/|$)/.test(path)) return;              // 登録・ログイン・記録、ホストの仕組み
  if (/\.(mp4|webm|mov|vtt)$/i.test(url.pathname)) return;

  if (req.mode === 'navigate') {
    if (LP_PAGES.has(path)) event.respondWith(page(req));
    return;                                                   // app/ などの画面はそれぞれにまかせる
  }
  event.respondWith(networkFirst(req));
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(() => {});
    return res;
  } catch (e) {
    const hit = await cache.match(req) || await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    throw e;
  }
}

async function page(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res.ok && res.type === 'basic' && !res.redirected) cache.put(PAGE_KEY, res.clone()).catch(() => {});
    return res;
  } catch {
    return (await cache.match(PAGE_KEY)) ||
      new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>オフライン</title><body style="font-family:sans-serif;padding:24px;line-height:1.8;color:#173d59;background:#fffdf5"><h1>インターネットにつながっていません</h1><p>つながってから、もう一度ひらいてください。</p></body>',
        { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}

async function fontFirst(req) {
  const cache = await caches.open(FONT_CACHE);
  const hit = await cache.match(req);
  const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') cache.put(req, res.clone()).catch(() => {}); return res; }).catch(() => null);
  return hit || (await net) || new Response('', { status: 504 });
}
