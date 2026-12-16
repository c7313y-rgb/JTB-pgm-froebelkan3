/*
 * アプリとして使う（PWA）
 *  - Service Worker の登録（オフラインでも開ける・起動が速い）
 *  - 「アプリにする」ボタン（Android / Windows / Mac の Chrome・Edge はワンタップ、
 *     iPhone・iPad・Mac の Safari は手順を表示）
 *  - アプリ表示のときは、ブラウザの「戻る」がないので上部バーに「もどる」を出す
 */
window.PWA = (() => {
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const isMacSafari = !isIOS && /Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg\/|Firefox/.test(ua);
  const isAndroid = /Android/.test(ua);
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches || navigator.standalone === true;

  let deferred = null;      // Chrome / Edge のインストール用イベント
  let installed = false;
  let depth = 0;            // アプリ内で進んだ画面の数（「もどる」ボタン用）

  document.documentElement.classList.toggle('pwa', standalone());
  window.matchMedia('(display-mode: standalone)').addEventListener?.('change', () => {
    document.documentElement.classList.toggle('pwa', standalone()); window.APP?.topbar?.();
  });

  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; window.APP?.topbar?.(); refreshCard(); });
  window.addEventListener('appinstalled', () => {
    deferred = null; installed = true; window.APP?.topbar?.(); refreshCard();
    window.UI?.toast('アプリとして追加しました。ホーム画面（またはアプリ一覧）から開けます。');
  });
  window.addEventListener('hashchange', () => { depth++; });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(e => console.warn('Service Worker を登録できませんでした', e)); });
  }

  const canOffer = () => !standalone() && !installed && (deferred || isIOS || isMacSafari);

  function steps() {
    if (isIOS) return `<ol class="pwa-steps">
        <li>画面の <b>共有ボタン</b>（四角から上向きの矢印 <span aria-hidden="true">⬆︎</span>）をタップ<br><span class="small muted">iPhone は画面の下、iPad は右上にあります。Safari 以外のブラウザでは「…」メニューの中にあることもあります。</span></li>
        <li>メニューを下へスクロールして <b>「ホーム画面に追加」</b> をタップ</li>
        <li>「Webアプリとして開く」が表示されたら <b>オン</b> のまま、右上の <b>「追加」</b> をタップ</li>
      </ol><p class="small muted">ホーム画面のロボのアイコンから開くと、ブラウザのバーのない「アプリ表示」になります。</p>`;
    if (isMacSafari) return `<ol class="pwa-steps">
        <li>画面上のメニューバーで <b>「ファイル」</b> をクリック</li>
        <li><b>「Dockに追加…」</b> を選び、<b>「追加」</b> をクリック</li>
      </ol><p class="small muted">Dock・Launchpad のロボのアイコンから開けます（macOS Sonoma 以降の Safari）。</p>`;
    return `<ol class="pwa-steps">
        <li>アドレスバーの右にある <b>インストールのアイコン</b>（画面と下向き矢印）をクリック<br><span class="small muted">見つからないときは、右上の「︙」または「…」メニューから「アプリをインストール」「ホーム画面に追加」を選びます。</span></li>
        <li><b>「インストール」</b> をクリック</li>
      </ol>`;
  }

  async function install() {
    if (deferred) {
      const e = deferred; deferred = null;
      e.prompt();
      try { const r = await e.userChoice; if (r.outcome !== 'accepted') deferred = null; } catch { /* 閉じられた */ }
      window.APP?.topbar?.(); refreshCard();
      return;
    }
    window.UI.modal('アプリとして使う', `<p>この教材アプリを、ホーム画面やデスクトップから<b>アプリのように</b>開けるようにします（無料・App Store などは不要）。</p>${steps()}
      <div class="row end"><button class="btn" data-close>わかった</button></div>`);
  }

  // 上部バーに「アプリにする」「もどる」を差しこむ（APP.topbar から呼ばれる）
  function mount(bar) {
    if (!bar) return;
    const brand = bar.querySelector('.brand');
    const atRoot = /^#?\/?$/.test(location.hash) || /^#\/(t|s)$/.test(location.hash);
    if (standalone() && depth > 0 && !atRoot && brand) {
      const b = document.createElement('button');
      b.className = 'btn ghost small pwa-back'; b.type = 'button'; b.setAttribute('aria-label', 'まえの画面にもどる');
      b.innerHTML = '←<span class="pwa-lbl"> もどる</span>';
      b.onclick = () => { depth = Math.max(0, depth - 2); history.back(); };
      brand.before(b);
    }
    if (canOffer()) {
      const spacer = bar.querySelector('.spacer');
      const b = document.createElement('button');
      b.className = 'btn ghost small pwa-install'; b.type = 'button';
      b.title = 'ホーム画面・デスクトップに追加して、アプリとして使う'; b.setAttribute('aria-label', 'アプリとして追加');
      b.innerHTML = '📲<span class="pwa-lbl"> アプリにする</span>';
      b.onclick = install;
      (spacer ? spacer.after(b) : bar.append(b));
    }
  }

  // はじめの画面のカード
  function card() {
    return `<div class="card flat pwa-card" data-pwa-card ${canOffer() ? '' : 'hidden'} style="margin-top:22px">
      <div class="row between">
        <div><h3>📲 アプリとして使う</h3><p class="muted" style="margin:0">タブレット・スマホのホーム画面や、PCのデスクトップに追加すると、ブラウザのバーのない画面で、アプリのように開けます。</p></div>
        <button class="btn" data-pwa-install>${deferred ? 'アプリを追加する' : '追加のしかた'}</button>
      </div></div>`;
  }
  function refreshCard() {
    const c = document.querySelector('[data-pwa-card]'); if (!c) return;
    c.hidden = !canOffer();
    const b = c.querySelector('[data-pwa-install]'); if (b) b.textContent = deferred ? 'アプリを追加する' : '追加のしかた';
  }
  function bindCard() { document.querySelector('[data-pwa-install]')?.addEventListener('click', install); }

  return { mount, card, bindCard, install, standalone, isIOS, isAndroid };
})();
