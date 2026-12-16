/*
 * みんなの生成AI 教材アプリ — Service Worker（アプリとして使うための仕組み）
 * ------------------------------------------------------------
 * 方針
 *  - アプリの画面・部品（同じサイトの HTML / JS / CSS / 画像）は「ネット優先」。
 *    つながるときは常に最新版を使い、そのコピーを端末に取っておく。
 *    つながらないときだけ、取っておいたコピーで動かす（体験モードはオフラインでも動く）。
 *  - Supabase（回答の保存）・Gemini（AI生成）など、ほかのサイトへの通信には手を出さない。
 *    回答やAPIキーを端末のキャッシュに残さないため。
 *  - Google Fonts だけは、表示を速くするためにコピーを取っておく。
 *
 * アプリのファイルを追加・名前変更したときは PRECACHE を直し、VERSION を上げる。
 */
const VERSION = '20261216b';
const CACHE = `minai-app-${VERSION}`;
const FONT_CACHE = 'minai-fonts-v1';

const PRECACHE = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'css/guide.css',
  'js/config.js',
  'js/ids.js',
  'js/content.js',
  'js/store.js',
  'js/ui.js',
  'js/gemini.js',
  'js/print.js',
  'js/teacher.js',
  'js/guide.js',
  'js/guide-view.js',
  'js/student.js',
  'js/studio.js',
  'js/app.js',
  'js/pwa.js',
  'vendor/qrcode.min.js',
  'vendor/pdf-lib.min.js',
  'vendor/supabase.min.js',
  'assets/robo.svg',
  'assets/icons/icon-192.png',
  'assets/icons/icon-512.png',
  'assets/icons/maskable-192.png',
  'assets/icons/maskable-512.png',
  'assets/icons/apple-touch-icon.png'
];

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
    await Promise.all(keys.filter(k => k.startsWith('minai-app-') && k !== CACHE).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

const SAME = self.location.origin;
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.headers.has('range')) return; // 動画などの部分読みこみはブラウザにまかせる
  const url = new URL(req.url);

  if (FONT_HOSTS.includes(url.hostname)) { event.respondWith(fontFirst(req)); return; }
  if (url.origin !== SAME) return; // Supabase・Gemini などには関わらない
  if (/\.(mp4|webm|mov)$/i.test(url.pathname)) return;

  if (req.mode === 'navigate') { event.respondWith(page(req)); return; }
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
    if (res.ok) cache.put('index.html', res.clone()).catch(() => {});
    return res;
  } catch {
    return (await cache.match('index.html')) || (await cache.match('./')) ||
      new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>オフライン</title><body style="font-family:sans-serif;padding:24px;line-height:1.8"><h1>インターネットにつながっていません</h1><p>つながってから、もう一度ひらいてください。</p></body>',
        { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}

async function fontFirst(req) {
  const cache = await caches.open(FONT_CACHE);
  const hit = await cache.match(req);
  const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') cache.put(req, res.clone()).catch(() => {}); return res; }).catch(() => null);
  return hit || (await net) || new Response('', { status: 504 });
}
