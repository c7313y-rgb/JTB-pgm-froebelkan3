/* ルーター・上部バー・はじめの画面 */
(() => {
  const { $, esc, toast } = UI;
  const S = window.AIBO_STORE;
  const APP = window.APP = {
    timers: [],
    every(ms, fn) { const id = setInterval(() => { if (!document.hidden) fn(); }, ms); this.timers.push(id); return id; },
    resetTimers() { this.timers.forEach(clearInterval); this.timers = []; },
    leave() { document.querySelectorAll('.modal-bg').forEach(m => m.remove()); this.timers.forEach(clearInterval); this.timers = []; (this.cleanup || []).forEach(f => f()); this.cleanup = []; },
    go(path) { location.hash = '#/' + path; },
    who: () => S.who.get(),
    async logout() {
      try { await S.call('logout'); } catch { /* 通信できなくても端末側は消す */ }
      S.who.set(null); APP.go(''); toast('ログアウトしました。');
    },
    fail(e) { console.error(e); toast(e.message || 'うまくいきませんでした。', true); }
  };

  function topbar() {
    const w = APP.who();
    const mode = S.live ? '<span class="chip live" title="回答はサーバーに保存され、先生の画面に集まります">● 本番モード</span>'
      : '<span class="chip demo" title="データはこのブラウザの中だけに保存されます">体験モード</span>';
    let right = '';
    if (w?.role === 'teacher') right = `<div class="who">${esc(w.schoolName || '')}<br><b>${esc(w.name || '先生')}</b>　<span class="small">教師ID ${esc(w.teacherId)}</span></div><button class="btn ghost small" data-logout>ログアウト</button>`;
    if (w?.role === 'student') right = `<div class="who">${esc(UI.seatLabel(w))}<br><b>${esc(w.kana)}</b> さん</div><button class="btn ghost small" data-logout>おわる</button>`;
    $('#topbar').innerHTML = `<a class="brand" href="#/${w?.role === 'teacher' ? 't' : w?.role === 'student' ? 's' : ''}"><img src="assets/robo.svg" alt=""><span>みんなの生成AI<small>みんなの相棒！生成AI 教材アプリ</small></span></a>
      ${mode}<span class="spacer"></span>
      <button class="btn ghost small" data-ruby title="ふりがなの表示をきりかえ">${document.body.classList.contains('no-ruby') ? 'ふりがな なし' : 'ふりがな あり'}</button>${right}`;
    $('#topbar [data-logout]')?.addEventListener('click', async () => { if (await UI.confirmBox('ログアウト', 'この端末からログアウトしますか？（書いた内容は保存されています）', 'ログアウト')) APP.logout(); });
    window.PWA?.mount($('#topbar'));
    $('#topbar [data-ruby]').onclick = () => { document.body.classList.toggle('no-ruby'); localStorage.setItem('aibo.noruby', document.body.classList.contains('no-ruby') ? '1' : ''); topbar(); };
  }
  APP.topbar = topbar;

  function home() {
    const w = APP.who();
    if (w?.role === 'teacher') return APP.go('t');
    if (w?.role === 'student') return APP.go('s');
    $('#main').innerHTML = `
      <section class="hero">
        <div>
          <span class="chip">小学校高学年・中学校向け</span>
          <h1 style="margin-top:10px">知る。考える。<br><em>相棒と、つくる。</em></h1>
          <p>『みんなの相棒！生成AI』のワークシートで学び、テストでたしかめ、チラシ制作AIスタジオでつくる。<br>タブレットでも、紙でも使える授業用アプリです。</p>
        </div>
        <img class="robo" src="assets/robo.svg" alt="ロボ先生">
      </section>
      <h2 class="center">だれが使いますか？</h2>
      <div class="doors">
        <a class="door t" href="#/login"><span class="em">🧑‍🏫</span><b>先生</b><span>教師IDとパスワードで入る</span></a>
        <a class="door s" href="#/join"><span class="em">🧒</span><b>生徒</b><span>先生のQRコードか、クラスコードで入る</span></a>
      </div>
      <div class="card flat" style="margin-top:22px">
        <div class="row between">
          <div><h3>はじめての先生へ</h3><p class="muted" style="margin:0">教師IDをまだ持っていない場合は、ここで発行できます（無料・約1分）。</p></div>
          <a class="btn sun" href="#/register">教師IDを発行する</a>
        </div>
      </div>
      ${S.live ? '' : `<div class="note sun" style="margin-top:18px"><b>体験モードで動いています。</b>　データはこのブラウザの中だけに保存されます。
        同じブラウザで<b>先生のタブ</b>と<b>生徒のタブ</b>を別々に開くと、「生徒の回答が先生の画面に集まる」流れをそのまま試せます。
        ${window.PWA?.standalone() ? '<br><span class="small">※ スマホ・タブレットのアプリ表示は画面が1つなので、先生と生徒を同時に試すときは、PCのブラウザ（またはPCのアプリ表示で新しいウィンドウ）を使ってください。</span>' : ''}
        <button class="link-btn" data-reset>体験データを消す</button></div>`}
      ${window.PWA ? PWA.card() : ''}
      <p class="small muted center" style="margin-top:22px"><a href="${esc(window.AIBO_APP_CONFIG.lpUrl)}">← 学校向けプログラムの案内ページ（LP）へ</a></p>`;
    window.PWA?.bindCard();
    $('[data-reset]')?.addEventListener('click', async () => { if (await UI.confirmBox('体験データを消す', 'このブラウザに保存された体験用のデータ（ID・回答・作品）をすべて消します。', '消す')) { S.resetDemo(); toast('消しました。'); route(); } });
  }

  const routes = [
    [/^$/, home],
    [/^register$/, () => TEACHER.register()],
    [/^login$/, () => TEACHER.login()],
    [/^t$/, () => TEACHER.materials(), 'teacher'],
    [/^t\/unit\/([\w-]+)$/, m => TEACHER.unit(m[1]), 'teacher'],
    [/^t\/guide$/, () => GUIDEVIEW.index(), 'teacher'],
    [/^t\/guide\/([\w-]+)$/, m => GUIDEVIEW.unit(m[1]), 'teacher'],
    [/^t\/class$/, () => TEACHER.classroom(), 'teacher'],
    [/^t\/tests$/, () => TEACHER.tests(), 'teacher'],
    [/^t\/test\/([\w-]+)$/, m => TEACHER.test(m[1]), 'teacher'],
    [/^t\/studio$/, () => STUDIO.teacher(), 'teacher'],
    [/^t\/settings$/, () => TEACHER.settings(), 'teacher'],
    [/^join(?:\/([\w-]+))?(?:\/(studio))?$/, m => STUDENT.join(m[1], m[2])],
    [/^s$/, () => STUDENT.home(), 'student'],
    [/^s\/unit\/([\w-]+)$/, m => STUDENT.unit(m[1]), 'student'],
    [/^s\/test\/([\w-]+)$/, m => STUDENT.test(m[1]), 'student'],
    [/^studio$/, () => STUDIO.home(), 'any'],
    [/^studio\/([\w-]+)$/, m => STUDIO.edit(m[1]), 'any']
  ];

  // 画面の切りかえは1つずつ順に行う（前の画面の読みこみが後から終わって、新しい画面を上書きしないように）
  let routing = false, again = false;
  async function route() {
    if (routing) { again = true; return; }
    routing = true;
    try { await routeOnce(); } finally {
      routing = false;
      if (again) { again = false; route(); }
    }
  }
  async function routeOnce() {
    APP.leave();
    const path = decodeURIComponent(location.hash.replace(/^#\/?/, '')).replace(/\?.*$/, '');
    const w = APP.who();
    topbar();
    for (const [re, fn, need] of routes) {
      const m = path.match(re); if (!m) continue;
      if (need === 'teacher' && w?.role !== 'teacher') { toast('先生のログインが必要です。'); return APP.go('login'); }
      if (need === 'student' && w?.role !== 'student') { toast('まずはクラスに参加しよう。'); return APP.go('join'); }
      if (need === 'any' && !w) { return APP.go('join'); }
      $('#main').innerHTML = '<p class="center muted" style="padding:40px"><span class="spinner dark"></span> よみこみ中…</p>';
      try { await fn(m); } catch (e) {
        if (/ログインが必要/.test(e.message)) { S.who.set(null); toast('もう一度ログインしてください。', true); return APP.go(''); }
        $('#main').innerHTML = `<div class="card center"><h2>うまく表示できませんでした</h2><p>${esc(e.message)}</p><a class="btn" href="#/">はじめの画面へ</a></div>`;
        console.error(e);
      }
      window.scrollTo(0, 0); $('#main').focus({ preventScroll: true });
      return;
    }
    APP.go('');
  }
  APP.route = route;

  if (localStorage.getItem('aibo.noruby')) document.body.classList.add('no-ruby');
  window.addEventListener('hashchange', route);
  // 印刷用QRなどから ?join=CODE で来た場合
  const qs = new URLSearchParams(location.search);
  if (qs.get('join') && !location.hash) location.hash = '#/join/' + qs.get('join');
  if (qs.get('to') === 'register' && !location.hash) location.hash = '#/register';
  if (qs.get('to') === 'login' && !location.hash) location.hash = '#/login';
  route();
})();
