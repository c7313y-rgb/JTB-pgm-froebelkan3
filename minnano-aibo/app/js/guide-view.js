/* 先生の画面：授業進行書（JTB要望②）— 一覧・セクション別進行書・授業モード（タイマーつき）・印刷 */
window.GUIDEVIEW = (() => {
  const { $, $$, esc, rich, plain, toast } = UI;
  const C = window.AIBO_CONTENT, G = window.AIBO_GUIDE;
  const main = () => $('#main');
  const lv = () => (TEACHER.current() || {}).level || 'elementary';
  const levelLabel = l => l === 'junior' ? '中学校（50分）' : '小学校（45分）';
  let levelOverride = null;
  const level = () => levelOverride || lv();

  const ul = (a, cls = '') => `<ul class="${cls}">${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;
  const says = a => (a || []).map(x => `<p class="g-say"><span aria-hidden="true">🗣</span>${esc(x)}</p>`).join('');
  const levelSwitch = () => `<div class="seg" role="group" aria-label="授業時間">${['elementary', 'junior'].map(l => `<button class="btn small ${level() === l ? '' : 'ghost'}" data-level="${l}">${levelLabel(l)}</button>`).join('')}</div>`;

  function safetyHtml() {
    return `<div class="grid g3 g-safety">
      <div class="g-box ok"><h4>○ 入力してよい</h4>${ul(G.SAFETY.ok)}</div>
      <div class="g-box ask"><h4>△ 許可を取ればよい</h4>${ul(G.SAFETY.ask)}</div>
      <div class="g-box ng"><h4>× 入力してはだめ</h4>${ul(G.SAFETY.ng)}</div></div>
      <p class="small muted">指導のポイント：入力する前に「個人情報が入っていないか／写真に住所がわかる看板や許可のない人が写っていないか／作品をつくった人の権利をきずつけないか／人をきずつける内容でないか」を声に出して確かめさせます。</p>`;
  }
  function geminiHtml() {
    return `<h3>授業の前に</h3>${ul(G.GEMINI.before)}
      <div class="grid g2">${G.GEMINI.methods.map(m => `<div class="g-box"><h4>${esc(m.name)}</h4><ol>${m.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></div>`).join('')}</div>
      <h3>生成したあと</h3>${ul(G.GEMINI.after)}
      <h3>こまったとき</h3><div class="table-wrap"><table><thead><tr><th>こんなとき</th><th>対応</th></tr></thead><tbody>${G.GEMINI.trouble.map(([a, b]) => `<tr><td>${esc(a)}</td><td>${esc(b)}</td></tr>`).join('')}</tbody></table></div>
      <p class="row"><a class="btn ghost small" href="#/t/studio">チラシ制作AIスタジオ（Gemini接続ガイド）へ</a></p>`;
  }
  const unitTitle = id => {
    if (id === 'flyer-1') return 'チラシ制作 1コマ目（素材・お願い）';
    if (id === 'flyer-2') return 'チラシ制作 2コマ目（生成・チェック・発表）';
    const u = C.unit(id); return u ? `${u.ws.no}${u.label}　${plain(u.title)}` : id;
  };
  const unitHref = id => id.startsWith('flyer') ? '#/t/guide/flyer' : `#/t/guide/${id}`;

  /* ---------- 一覧 ---------- */
  async function index() {
    await TEACHER.me();
    main().innerHTML = `${TEACHER.tabs('t/guide')}
      <section class="g-hero"><div><span class="badge">先生用　授業進行書</span><h1>アプリを見ながら、そのまま授業。</h1>
        <p>1セクション＝1コマ。どのセクションからでも始められます。時間配分・発問と声かけの例・まとめ方（板書例）・つまずきへの手だてを、セクションごとにまとめました。<b>「授業モード」</b>にすると、タイマーつきで次の声かけを表示します。</p></div>
        <div class="g-hero-side">${levelSwitch()}</div></section>
      <h2>コマ数から選ぶ（1〜4コマ）</h2>
      <div class="grid g2 g-plans">${G.PLANS.map(p => `<div class="card flat"><h3><span class="pill">${p.n}コマ</span> ${esc(p.title)}</h3><ol>${p.units.map(u => `<li><a href="${unitHref(u)}">${esc(unitTitle(u))}</a></li>`).join('')}</ol><p class="small muted">${esc(p.note)}</p></div>`).join('')}</div>
      <h2 style="margin-top:28px">セクションを選ぶ</h2>
      <div class="grid g2">${C.worksheets.map(w => `<section class="ws-card"><div class="ws-head ${w.color}"><span class="no">${w.no}</span><div><h2>${esc(w.title)}</h2><p>${esc(w.sub)}</p></div></div>
        <ul class="unit-list">${C.units.filter(u => u.ws === w).map(u => { const k = u.sec ? u.sec.no : 'r'; const g = G.get(u.id);
          return `<li class="unit"><span class="dot c-${k}">${u.sec ? u.sec.no : '★'}</span><span class="t">${rich(u.title)}<small>${esc(g ? g.aim : '')}</small></span>
          <span class="acts"><a class="btn small" href="#/t/guide/${u.id}">📖 進行書</a></span></li>`; }).join('')}</ul></section>`).join('')}</div>
      <section class="card" style="margin-top:22px"><div class="row between"><div><h2 style="margin:0">最終課題　チラシ制作（2コマ）</h2><p class="muted small" style="margin:0">チラシ制作AIスタジオで、学んだことを使って仕上げる。</p></div><a class="btn sun" href="#/t/guide/flyer">📖 進行書を開く</a></div></section>
      <section class="card" style="margin-top:22px" id="g-gemini"><h2>Gemini連携による生成の手順</h2>${geminiHtml()}</section>
      <section class="card" style="margin-top:22px" id="g-safety"><h2>入力してよい情報・いけない情報（指導ポイント）</h2>${safetyHtml()}</section>
      <p class="small muted" style="margin-top:14px">ワークシート「生成ＡＩってなんだ？」「生成ＡＩをかしこく使おう！」の指導者用ページ（解答例・指導のポイント）を、授業の進め方に編集したものです。出典：『みんなの相棒！生成ＡＩ』①②（フレーベル館）。</p>`;
    bindLevel(index);
  }
  function bindLevel(again) { $$('[data-level]').forEach(b => b.onclick = () => { levelOverride = b.dataset.level; again(); }); }

  /* ---------- セクション別 ---------- */
  function stepsFor(id) {
    const g = G.get(id); const ph = G.phases(level());
    return ph.map(p => ({ ...p, ...(g[p.key] || {}) }));
  }
  function qGuide(u) {
    const ans = q => {
      if (q.t === 'sort' && q.items && q.key) return q.cats.map(c => `${c}：${q.items.filter((it, j) => q.key[j] === c).map(it => it[0]).join('・') || '—'}`).join('　');
      return q.example || (q.key || []).join('／');
    };
    return u.questions.map((q, i) => `<li><b>問${i + 1}</b>　${rich(q.q)}${q.t === 'sort' && q.items ? `<div class="small muted">${q.items.map(([a, b]) => `${esc(a)} ${esc(b)}`).join('　')}</div>` : ''}${ans(q) ? `<div class="small g-ex">解答例：${esc(ans(q))}</div>` : ''}</li>`).join('');
  }
  function sectionBody(id, forPrint = false) {
    const u = C.unit(id), g = G.get(id); const st = stepsFor(id);
    let t = 0;
    const rows = st.map(s => { const from = t; t += s.min; return `<div class="g-step bd-${s.color}"><div class="g-time"><b>${from}〜${t}分</b><span>${esc(s.label)}</span><small>${s.min}分</small></div>
      <div class="g-what">${s.do ? ul(s.do, 'g-do') : ''}${says(s.say)}${s.point ? `<p class="small note mint">ポイント：${esc(s.point)}</p>` : ''}</div></div>`; }).join('');
    return `<div class="grid g2 g-top"><div class="card flat"><h3>ねらい</h3><p>${esc(g.aim)}</p></div><div class="card flat"><h3>準備</h3>${ul(g.prep)}</div></div>
      <h2>授業の流れ（${esc(levelLabel(level()))}）</h2><div class="g-timeline">${rows}</div>
      <h2>問題ごとの見とり（解答例）</h2><ol class="g-qs">${qGuide(u)}</ol>
      <div class="grid g2"><div class="card flat"><h3>まとめ方（板書例）</h3><div class="g-board">${g.board.map(b => `<p>${esc(b)}</p>`).join('')}</div></div>
      <div class="card flat"><h3>つまずきと手だて</h3>${g.pitfalls.length ? `<dl class="g-pit">${g.pitfalls.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('')}</dl>` : '<p class="muted small">—</p>'}</div></div>
      ${g.safety ? `<h2>入力してよい情報・いけない情報</h2>${safetyHtml()}` : ''}
      <p class="small note sun">${esc(u.ws.teacherNote)}</p>
      ${forPrint ? '' : `<details class="card flat"><summary><b>この時間に（任意で）先生がGeminiでデモするとき</b></summary>${geminiHtml()}</details>`}`;
  }

  async function unit(id) {
    if (id === 'flyer') return flyer();
    const u = C.unit(id), g = G.get(id); if (!u || !g) throw new Error('進行書が見つかりません。');
    const t = await TEACHER.me();
    const k = u.sec ? u.sec.no : 'r';
    const idx = C.units.findIndex(x => x.id === id), prev = C.units[idx - 1], next = C.units[idx + 1];
    main().innerHTML = `${TEACHER.tabs('t/guide')}
      <div class="row between" style="margin-bottom:10px"><a href="#/t/guide">← 授業進行書の一覧へ</a>${levelSwitch()}</div>
      <div class="unit-hero c-${k}"><div style="flex:1"><span class="badge">授業進行書｜${esc(u.ws.no)} ${esc(u.ws.title)}｜${esc(u.label)}</span><h1>${rich(u.title)}</h1></div>
        <label class="toggle" style="color:#fff"><input type="checkbox" id="opensw" ${t.open.includes(u.id) ? 'checked' : ''}><span class="sw"></span>タブレットで配る</label></div>
      <div class="row" style="margin-bottom:14px"><button class="btn sun" data-present>▶ 授業モードで進める</button><a class="btn ghost" href="#/t/unit/${u.id}">生徒の回答を見る</a><button class="btn ghost" data-print-guide>🖨 進行書を印刷</button></div>
      ${sectionBody(id)}
      <div class="row between" style="margin-top:18px">${prev ? `<a class="btn ghost small" href="#/t/guide/${prev.id}">← ${esc(prev.ws.no + prev.label)}</a>` : '<span></span>'}${next ? `<a class="btn ghost small" href="#/t/guide/${next.id}">${esc(next.ws.no + next.label)} →</a>` : '<a class="btn ghost small" href="#/t/guide/flyer">チラシ制作 →</a>'}</div>`;
    bindLevel(() => unit(id));
    $('#opensw').onchange = async e => {
      const set = new Set(TEACHER.current().open); e.target.checked ? set.add(u.id) : set.delete(u.id);
      try { TEACHER.remember(await window.AIBO_STORE.call('teacher_update', { open: C.units.map(x => x.id).filter(x => set.has(x)) })); toast(e.target.checked ? 'タブレットに表示しました。' : '閉じました。'); } catch (er) { APP.fail(er); }
    };
    $('[data-present]').onclick = () => present(`${u.ws.no}${u.label}　${plain(u.title)}`, stepsFor(id), u.id);
    $('[data-print-guide]').onclick = () => printGuide(`授業進行書　${u.ws.no}${u.label}　${plain(u.title)}`, sectionBody(id, true));
  }

  /* ---------- チラシ制作（2コマ） ---------- */
  function flyerBody() {
    const F = G.FLYER;
    return `<div class="grid g2 g-top"><div class="card flat"><h3>ねらい</h3><p>${esc(F.aim)}</p></div><div class="card flat"><h3>準備</h3>${ul(F.prep)}</div></div>
      ${F.lessons.map((l, li) => { let t = 0; return `<h2>${esc(l.name)}</h2><div class="g-timeline">${l.steps.map((s, i) => { const from = t; t += s.min;
        return `<div class="g-step bd-${['s1', 's2', 's3', 's4', 'sr'][i % 5]}"><div class="g-time"><b>${from}〜${t}分</b><span>${esc(s.label)}</span><small>${s.min}分</small></div><div class="g-what">${ul(s.do, 'g-do')}${says(s.say)}</div></div>`; }).join('')}</div>
        <p class="row"><button class="btn sun small" data-present-flyer="${li}">▶ ${li + 1}コマ目を授業モードで</button></p>`; }).join('')}
      <div class="card flat"><h3>完成前の5つのチェック（生徒が自分で確認）</h3><ol>${F.checks.map(c => `<li>${esc(c)}</li>`).join('')}</ol></div>
      <h2>Gemini連携による生成の手順</h2>${geminiHtml()}
      <h2>入力してよい情報・いけない情報</h2>${safetyHtml()}`;
  }
  async function flyer() {
    await TEACHER.me();
    main().innerHTML = `${TEACHER.tabs('t/guide')}
      <div class="row between" style="margin-bottom:10px"><a href="#/t/guide">← 授業進行書の一覧へ</a></div>
      <div class="unit-hero c-r"><div style="flex:1"><span class="badge">授業進行書｜最終課題（2コマ）</span><h1>${esc(G.FLYER.title)}</h1></div></div>
      <div class="row" style="margin-bottom:14px"><a class="btn" href="#/t/studio">🎨 チラシ制作AIスタジオを開く</a><a class="btn ghost" href="#/t/class">📱 生徒の入口（QR）</a><button class="btn ghost" data-print-guide>🖨 進行書を印刷</button></div>
      ${flyerBody()}`;
    $$('[data-present-flyer]').forEach(b => b.onclick = () => { const l = G.FLYER.lessons[+b.dataset.presentFlyer]; present(l.name, l.steps.map((s, i) => ({ ...s, color: ['s1', 's2', 's3', 's4', 'sr'][i % 5] })), null); });
    $('[data-print-guide]').onclick = () => printGuide(`授業進行書　${G.FLYER.title}`, flyerBody());
  }

  /* ---------- 授業モード（タイマーつき） ---------- */
  function present(title, steps, unitId) {
    let i = 0, left = steps[0].min * 60, run = false, total = steps.reduce((a, s) => a + s.min, 0);
    const bg = document.createElement('div'); bg.className = 'g-present'; bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-label', '授業モード');
    document.body.appendChild(bg);
    const fmt = s => `${Math.floor(Math.abs(s) / 60)}:${String(Math.abs(s) % 60).padStart(2, '0')}`;
    const draw = () => {
      const s = steps[i]; const done = steps.slice(0, i).reduce((a, x) => a + x.min, 0);
      bg.innerHTML = `<div class="g-p-top"><b>${esc(title)}</b><span class="spacer"></span>${unitId ? `<a class="btn ghost small" href="#/t/unit/${unitId}" data-exit-to>生徒の回答を見る</a>` : ''}<button class="btn ghost small" data-x>✕ とじる</button></div>
        <div class="g-p-bar">${steps.map((x, j) => `<span class="${j < i ? 'past' : j === i ? 'now' : ''} bg-${x.color}" style="flex:${x.min}">${esc(x.label)}</span>`).join('')}</div>
        <div class="g-p-main"><div class="g-p-left"><p class="g-p-phase">${esc(s.label)}　<small>${done}〜${done + s.min}分 / ${total}分</small></p>
          <div class="g-p-timer ${left < 0 ? 'over' : left <= 60 ? 'soon' : ''}" aria-live="off">${left < 0 ? '+' : ''}${fmt(left)}</div>
          <div class="row"><button class="btn ${run ? 'ghost' : 'sun'}" data-run>${run ? '⏸ 一時停止' : '▶ スタート'}</button><button class="btn ghost small" data-reset>↺ この場面をやり直す</button></div></div>
          <div class="g-p-right">${(s.say || []).map(x => `<p class="g-p-say">${esc(x)}</p>`).join('')}${s.do ? `<ul class="g-p-do">${s.do.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${s.point ? `<p class="g-p-point">ポイント：${esc(s.point)}</p>` : ''}</div></div>
        <div class="g-p-nav"><button class="btn ghost" data-prev ${i ? '' : 'disabled'}>← 前の場面</button><button class="btn" data-next>${i < steps.length - 1 ? `次へ：${esc(steps[i + 1].label)} →` : 'おわる'}</button></div>`;
      bg.querySelector('[data-x]').onclick = close;
      bg.querySelector('[data-exit-to]')?.addEventListener('click', close);
      bg.querySelector('[data-run]').onclick = () => { run = !run; draw(); };
      bg.querySelector('[data-reset]').onclick = () => { left = steps[i].min * 60; draw(); };
      bg.querySelector('[data-prev]').onclick = () => { if (i) { i--; left = steps[i].min * 60; draw(); } };
      bg.querySelector('[data-next]').onclick = () => { if (i < steps.length - 1) { i++; left = steps[i].min * 60; draw(); } else close(); };
    };
    const tick = setInterval(() => { if (!run) return; left--; const el = bg.querySelector('.g-p-timer'); if (el) { el.textContent = `${left < 0 ? '+' : ''}${fmt(left)}`; el.className = `g-p-timer ${left < 0 ? 'over' : left <= 60 ? 'soon' : ''}`; } }, 1000);
    const key = e => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') bg.querySelector('[data-next]').click(); if (e.key === 'ArrowLeft') bg.querySelector('[data-prev]').click(); };
    document.addEventListener('keydown', key);
    function close() { clearInterval(tick); document.removeEventListener('keydown', key); bg.remove(); }
    (APP.cleanup = APP.cleanup || []).push(close);
    draw();
  }

  function printGuide(title, html) {
    $('#print-area').innerHTML = `<section class="pg p-guide"><div class="p-head"><b>${esc(title)}</b><span>みんなの生成AI 教材アプリ｜先生用</span></div>${html}<p class="p-src">出典：『みんなの相棒！生成ＡＩ』①②（フレーベル館）より要約。ワークシート指導者用ページを授業の進め方に編集。</p></section>`;
    setTimeout(() => window.print(), 150);
  }

  return { index, unit };
})();
