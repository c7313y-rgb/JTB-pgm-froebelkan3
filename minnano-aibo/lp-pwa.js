/*
 * アプリとして使う（PWA）— 案内ページ・無料体験用
 *  - Service Worker の登録（起動が速い・電波が弱くても開ける）
 *  - 「アプリにする」ボタン
 *      Android / Windows / Mac / Chromebook の Chrome・Edge … ワンタップでインストール
 *      iPhone・iPad（Safari ほか）・Mac の Safari … 追加の手順を表示
 *  - アプリ表示（standalone）のときは <html class="pwa"> をつけ、案内用の表示を隠す
 * GitHub Pages と Sites ホストのどちらでも、このファイルからの相対パスで動く。
 */
(() => {
  'use strict';
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const isMacSafari = !isIOS && /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg\/|Firefox/.test(ua);
  const inAppBrowser = /Line\/|FBAN|FBAV|Instagram|MicroMessenger/i.test(ua);
  const mq = q => window.matchMedia && window.matchMedia(q).matches;
  const standalone = () => mq('(display-mode: standalone)') || mq('(display-mode: fullscreen)') ||
    mq('(display-mode: minimal-ui)') || navigator.standalone === true;
  const DISMISS_KEY = 'aibo-lp-install-dismissed';
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* 使えない環境では覚えない */ } }
  };

  let deferred = null;   // Chrome / Edge のインストール用イベント
  let installed = false;

  const root = document.documentElement;
  const markMode = () => root.classList.toggle('pwa', standalone());
  markMode();
  window.matchMedia?.('(display-mode: standalone)').addEventListener?.('change', () => { markMode(); refresh(); });

  // --- Service Worker -------------------------------------------------------
  const secure = location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname);
  if ('serviceWorker' in navigator && secure) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(e => console.warn('Service Worker を登録できませんでした', e));
    });
  }

  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; refresh(); });
  window.addEventListener('appinstalled', () => {
    deferred = null; installed = true; refresh();
    toast('アプリとして追加しました。ホーム画面（またはアプリ一覧・デスクトップ）から開けます。');
  });

  const canOffer = () => !standalone() && !installed && (deferred || isIOS || isMacSafari || inAppBrowser);

  function toast(msg) {
    const el = document.querySelector('.toast'); if (!el) return;
    el.textContent = msg; el.hidden = false; setTimeout(() => { el.hidden = true; }, 5000);
  }

  function steps() {
    if (inAppBrowser) return `<p>LINEなどのアプリの中で開いているため、ここからは追加できません。</p>
      <ol class="pwa-steps">
        <li>画面の <b>「…」</b> や <b>共有</b> のメニューから <b>「ブラウザで開く」</b>（Safari / Chrome）を選ぶ</li>
        <li>開いたページで、もう一度 <b>「アプリにする」</b> を押す</li>
      </ol>`;
    if (isIOS) return `<ol class="pwa-steps">
        <li>画面の <b>共有ボタン</b>（四角から上向きの矢印 <span aria-hidden="true">⬆︎</span>）をタップ<br><small>iPhone は画面の下、iPad は右上にあります。Chrome など Safari 以外では「…」メニューの中にあります。</small></li>
        <li>メニューを下へスクロールして <b>「ホーム画面に追加」</b> をタップ</li>
        <li>「Webアプリとして開く」が表示されたら <b>オン</b> のまま、右上の <b>「追加」</b> をタップ</li>
      </ol><p class="pwa-note">ホーム画面の「相棒！生成AI」のアイコンから開くと、ブラウザのバーのないアプリ表示になります。</p>`;
    if (isMacSafari) return `<ol class="pwa-steps">
        <li>画面上のメニューバーで <b>「ファイル」</b> をクリック</li>
        <li><b>「Dockに追加…」</b> を選び、<b>「追加」</b> をクリック</li>
      </ol><p class="pwa-note">Dock・Launchpad のアイコンから開けます（macOS Sonoma 以降の Safari）。</p>`;
    return `<ol class="pwa-steps">
        <li>アドレスバーの右にある <b>インストールのアイコン</b>（画面と下向き矢印）をクリック<br><small>見つからないときは、右上の「︙」または「…」メニューから「アプリをインストール」「ホーム画面に追加」を選びます。</small></li>
        <li><b>「インストール」</b> をクリック</li>
      </ol>`;
  }

  let dialog = null;
  function guide() {
    if (!dialog) {
      dialog = document.createElement('dialog');
      dialog.className = 'pwa-dialog';
      dialog.setAttribute('aria-labelledby', 'pwa-dialog-title');
      document.body.append(dialog);
      dialog.addEventListener('click', e => { if (e.target === dialog || e.target.closest('[data-pwa-close]')) dialog.close(); });
    }
    dialog.innerHTML = `<button class="dialog-close" aria-label="閉じる" data-pwa-close>×</button>
      <p class="eyebrow">INSTALL</p><h2 id="pwa-dialog-title">アプリとして使う</h2>
      <p>このページを、スマホ・タブレットのホーム画面や、PCのデスクトップに追加して、<b>アプリのように</b>開けるようにします（無料・App Store などは不要）。</p>
      ${steps()}
      <div class="pwa-actions"><button class="btn" type="button" data-pwa-close>わかった</button></div>`;
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
  }

  async function install() {
    if (deferred) {
      const e = deferred; deferred = null;
      try { e.prompt(); await e.userChoice; } catch { /* 閉じられた */ }
      refresh();
      return;
    }
    guide();
  }

  // --- 画面に出すボタン ---------------------------------------------------------
  function mount() {
    // ヘッダー（PCは右上、スマホ・タブレットは ☰ メニューの中）
    const nav = document.querySelector('.header nav');
    if (nav && !nav.querySelector('[data-pwa-install]')) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'pwa-nav-btn'; b.dataset.pwaInstall = '';
      b.innerHTML = '<span aria-hidden="true">📲</span> アプリにする';
      nav.append(b);
    }
    // 画面下のお知らせ（閉じたら次からは出さない）
    if (!document.querySelector('.pwa-banner')) {
      const bar = document.createElement('div');
      bar.className = 'pwa-banner'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'アプリとして使う');
      bar.innerHTML = `<img src="media/icons/icon-192.png" alt="" width="44" height="44">
        <p><b>アプリとして使えます</b><span>ホーム画面・デスクトップから、ブラウザのバーなしで開けます。</span></p>
        <button class="btn small" type="button" data-pwa-install>追加する</button>
        <button class="pwa-banner-close" type="button" aria-label="このお知らせを閉じる" data-pwa-dismiss>×</button>`;
      document.body.append(bar);
    }
    document.addEventListener('click', e => {
      if (e.target.closest('[data-pwa-install]')) { e.preventDefault(); install(); }
      if (e.target.closest('[data-pwa-dismiss]')) { store.set(DISMISS_KEY, '1'); refresh(); }
    });
    refresh();
  }

  function refresh() {
    const offer = canOffer();
    document.querySelectorAll('.pwa-nav-btn').forEach(b => { b.hidden = !offer; });
    const bar = document.querySelector('.pwa-banner');
    if (bar) {
      bar.hidden = !offer || store.get(DISMISS_KEY) === '1';
      const b = bar.querySelector('[data-pwa-install]');
      if (b) b.textContent = deferred ? '追加する' : '追加のしかた';
    }
    root.classList.toggle('pwa-banner-on', !!bar && !bar.hidden);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  window.AIBO_PWA = { install, standalone };
})();
