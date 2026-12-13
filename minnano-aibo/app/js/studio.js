/* チラシ制作AIスタジオ
 *  ① 素材部（テキスト・写真）→ ② プロンプト部（＃役割 ＃目標 ＃内容 ＃出力条件）→ ③ Geminiへ → ④ 回答ストレージでチェック＆トライ → 「OK」で完成・PDF
 *  小学校：入力ガイドラインつき（ボタンでえらぶ）／中学校：事例紹介のみ（自由に書く）
 */
window.STUDIO = (() => {
  const { $, $$, esc, toast, modal, busy } = UI;
  const S = window.AIBO_STORE, C = window.AIBO_CONTENT, G = window.GEMINI;
  const main = () => $('#main');
  const statusPill = s => ({ draft: '<span class="pill">つくりかけ</span>', sent: '<span class="pill sent">生成待ち</span>', generated: '<span class="pill gen">回答あり</span>', ok: '<span class="pill done">完成</span>' }[s] || '');

  /* ---------- 一覧 ---------- */
  async function home() {
    const w = APP.who();
    if (w.role === 'teacher') return APP.go('t/studio');
    const works = await S.call('list_works');
    main().innerHTML = `<a href="#/s">← ホームへ</a>
      <div class="unit-hero" style="background:linear-gradient(120deg,#8b6cf0,#4fb3e8);margin-top:8px"><div><span class="badge">チラシ制作AIスタジオ</span><h1>発見を、だれかに届く一枚に。</h1></div></div>
      ${UI.robo('調べたこと（素材）と、AIへのお願い（プロンプト）を決めて、Geminiに送ってみよう。何度でもチェック＆トライできるよ！')}
      <div class="row" style="margin-bottom:16px"><button class="btn sun big" data-new>＋ 新しいチラシをつくる</button></div>
      ${works.length ? `<div class="student-units">${works.map(x => `<a class="s-unit" href="#/studio/${x.id}" style="border-color:var(--grape)"><span class="lbl" style="background:var(--grape)">チラシ</span><b>${esc(x.title || 'チラシ')}</b>
        <span class="row">${statusPill(x.status)}<span class="small muted">回答 ${x.results.length}こ・${UI.ago(x.updatedAt)}</span></span>${x.status === 'ok' ? '<span class="stamp">🏆</span>' : ''}</a>`).join('')}</div>`
        : UI.empty('まだ作品がないよ。「新しいチラシをつくる」からはじめよう！')}`;
    $('[data-new]').onclick = () => APP.go('studio/new');
  }

  /* ---------- 作品の編集（生徒・先生 共通） ---------- */
  async function edit(id) {
    const w = APP.who(), isT = w.role === 'teacher';
    const room = isT ? { level: w.level, settings: (TEACHER.current() || await TEACHER.me()).settings } : await S.call('student_room');
    const level = room.level;
    let work = id === 'new' ? { id: null, title: '', status: 'draft', form: { output: 'text', conds: [], images: [] }, results: [], log: [] } : await S.call('get_work', { id });
    const f = work.form; f.conds = f.conds || []; f.images = f.images || [];
    let step = work.results.length ? 4 : 1;
    const canDirect = !isT && !S.live;   // 体験モードの生徒：このPCのGeminiに直接送る
    let viaWeb = false, fresh = null;    // viaWeb：Gemini（Web）を開いた直後／fresh：いま届いた回答の時刻
    const back = isT ? '#/t/studio' : '#/studio';

    async function persist(action, extra = {}) {
      const p = { title: work.title || f.theme || 'チラシ', form: f, action, ...extra };
      const r = work.id ? await S.call('save_work', { id: work.id, ...p }) : await S.call('save_work', p);
      const first = !work.id; work = { ...work, ...r, form: f, results: work.results, log: r.log };
      if (first) history.replaceState(null, '', '#/studio/' + work.id);
      return work;
    }
    async function refresh() { const r = await S.call('get_work', { id: work.id }); work = r; Object.assign(f, r.form); return r; }

    // Geminiの答え（画像＋文章）を取りこむ画面
    //  Geminiの「回答をコピー」は文章だけしかコピーしないため、画像と文章を別々に受けとって1つの回答にまとめる
    let importing = false;
    function importAnswer() {
      if (importing) return; importing = true;
      const got = { image: null, text: '' };
      const m = modal('Geminiの答えを取り込む', `<div class="stack import-box">
        <div class="paste-zone" id="pz" tabindex="0" contenteditable="true" aria-label="ここに貼り付け">
          <b>ここをクリックして Ctrl+V（Macは ⌘+V）で貼り付け</b><br><span class="small">画像をドラッグしてここに落としてもOK</span></div>
        <div class="grid g2">
          <section class="slot" id="slotImg"><h3>🖼 画像（チラシ）</h3><div class="slot-body" id="imgBox"><p class="small muted">Geminiの画像を<b>右クリック →「画像をコピー」</b>して、上に貼り付け。<br>保存した画像なら下のボタンからえらべるよ。</p></div>
            <div class="row"><label class="btn ghost small">📁 画像ファイルをえらぶ<input type="file" accept="image/*" id="impFile" hidden></label></div></section>
          <section class="slot" id="slotTxt"><h3>📝 文章</h3><textarea id="impText" maxlength="8000" placeholder="Geminiの答えの下の「コピー」をおして、ここか上に貼り付け"></textarea></section>
        </div>
        <p class="err" id="impErr" role="alert"></p>
        <div class="row between"><button class="btn ghost" id="impClip">📋 クリップボードから読みこむ</button>
          <div class="row"><button class="btn ghost" data-close>やめる</button><button class="btn sun" id="impSave" disabled>④に保存する</button></div></div></div>`, { wide: true, onClose: () => { importing = false; document.removeEventListener('paste', onPaste); } });
      const el = m.el, err = el.querySelector('#impErr'), pz = el.querySelector('#pz');
      const show = () => {
        el.querySelector('#imgBox').innerHTML = got.image ? `<img src="${esc(got.image)}" alt="取りこんだ画像"><button class="btn ghost small" id="imgClear">画像をはずす</button>`
          : `<p class="small muted">Geminiの画像を<b>右クリック →「画像をコピー」</b>して、上に貼り付け。<br>保存した画像なら下のボタンからえらべるよ。</p>`;
        el.querySelector('#imgClear')?.addEventListener('click', () => { got.image = null; show(); });
        el.querySelector('#slotImg').classList.toggle('ok', !!got.image);
        el.querySelector('#slotTxt').classList.toggle('ok', !!el.querySelector('#impText').value.trim());
        el.querySelector('#impSave').disabled = !got.image && !el.querySelector('#impText').value.trim();
      };
      const take = r => {
        err.textContent = '';
        if (r.image) got.image = r.image;
        if (r.text) { const ta = el.querySelector('#impText'); if (!ta.value.trim()) ta.value = r.text; else if (!ta.value.includes(r.text)) ta.value += '\n\n' + r.text; }
        if (!r.image && r.imageUrl) err.textContent = 'この貼り付けからは画像を取りこめなかったよ。Geminiの画像を右クリック→「画像をコピー」してから、もう一度貼り付けてね（または画像を保存して「画像ファイルをえらぶ」）。';
        else if (!r.image && !r.text) err.textContent = '画像も文章も見つからなかったよ。もう一度コピーしてから貼り付けてね。';
        else toast(r.image && r.text ? '画像と文章を受けとったよ！' : r.image ? '画像を受けとったよ！文章もあれば貼り付けてね。' : '文章を受けとったよ！画像もあれば貼り付けてね。');
        show();
      };
      const busyWrap = async (fn) => { pz.classList.add('busy'); try { take(await fn()); } catch (er) { err.textContent = er.message; } finally { pz.classList.remove('busy'); pz.innerHTML = '<b>ここをクリックして Ctrl+V（Macは ⌘+V）で貼り付け</b><br><span class="small">画像をドラッグしてここに落としてもOK</span>'; } };
      // 貼り付け（画面のどこでも。文章の欄に直接貼るときは、そのまま入る）
      function onPaste(e) {
        if (!el.isConnected) return;
        const dt = e.clipboardData; const hasImg = dt && ([...dt.items || []].some(i => i.kind === 'file' && /^image\//.test(i.type)) || /<img/i.test(dt.getData('text/html') || ''));
        if (e.target.id === 'impText' && !hasImg) { setTimeout(show, 0); return; }
        e.preventDefault(); busyWrap(() => G.fromTransfer(dt));
      }
      document.addEventListener('paste', onPaste);
      pz.addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) && e.key.length === 1) e.preventDefault(); });
      pz.addEventListener('dragover', e => { e.preventDefault(); pz.classList.add('over'); });
      pz.addEventListener('dragleave', () => pz.classList.remove('over'));
      pz.addEventListener('drop', e => { e.preventDefault(); pz.classList.remove('over'); busyWrap(() => G.fromTransfer(e.dataTransfer)); });
      el.querySelector('#impText').addEventListener('input', show);
      el.querySelector('#impFile').onchange = e => busyWrap(async () => ({ image: await G.fileToImage(e.target.files[0]), text: '' }));
      el.querySelector('#impClip').onclick = () => busyWrap(() => G.fromClipboard());
      el.querySelector('#impSave').onclick = async e => {
        const text = el.querySelector('#impText').value.trim();
        busy(e.target, true, '保存中…');
        try {
          if (!work.id) await persist('作品をつくった');
          const image = got.image || await G.flyerFromText(text, f);
          const w2 = await S.call('add_result', { workId: work.id, text, image, by: 'Gemini（gemini.google.com から取り込み）' + (got.image ? '' : '｜チラシはアプリで組版') });
          await persist(got.image ? 'Geminiの画像と答えを取りこんだ' : 'Geminiの答え（文章）を取りこんだ');
          await refresh(); fresh = (w2?.results || work.results || []).slice(-1)[0]?.at || null; viaWeb = false;
          m.close(); UI.confetti(40); toast(got.image ? 'Geminiのチラシ画像を取りこんだよ！' : '文章からチラシ画像をつくったよ！Geminiの画像があれば、もう一度取りこんでね。'); step = 4; draw();
        } catch (er) { err.textContent = er.message; busy(e.target, false); }
      };
      setTimeout(() => pz.focus(), 60);
      show();
    }
    function stepsBar() {
      const names = ['① 素材', '② お願い', '③ Geminiへ', '④ チェック'];
      return `<div class="studio-steps" role="tablist">${names.map((n, i) => `<button role="tab" data-step="${i + 1}" ${step === i + 1 ? 'aria-current="step"' : ''} class="${i + 1 < step ? 'done' : ''}">${n}</button>`).join('')}</div>`;
    }
    function draw() {
      APP.resetTimers();
      main().innerHTML = `<div class="row between"><a href="${back}">← 作品の一覧へ</a>${statusPill(work.status)}</div>
        <h1 style="margin-top:8px">🎨 ${esc(work.title || f.theme || '新しいチラシ')}</h1>${stepsBar()}<div id="pane"></div>`;
      $$('[data-step]').forEach(b => b.onclick = () => { if (+b.dataset.step > 1 && !work.id && !f.theme) return toast('まずは①でテーマを決めよう。'); step = +b.dataset.step; draw(); });
      [s1, s2, s3, s4][step - 1]($('#pane'));
    }

    // ① 素材部
    function s1(p) {
      p.innerHTML = `<section class="card stack">
        <h2>① 素材部　—　チラシの材料を集めよう</h2>
        <label class="field"><span>チラシのテーマ</span><input type="text" id="theme" maxlength="60" value="${esc(f.theme || '')}" placeholder="例：わたしたちの町のりんご"></label>
        <label class="field"><span>調べたこと・伝えたいこと（テキスト素材）</span><textarea id="mat" maxlength="2000" placeholder="例：〇〇農園で聞いた話、収穫の時期、おすすめの食べ方 など">${esc(f.material || '')}</textarea></label>
        <div class="field"><span>写真・イラスト（3枚まで）</span>
          <div class="thumbs">${f.images.map((src, i) => `<figure><img src="${esc(src)}" alt="素材${i + 1}"><button data-rmimg="${i}" aria-label="消す">✕</button></figure>`).join('')}</div>
          ${f.images.length < 3 ? `<label class="btn ghost" style="width:max-content">📷 写真をえらぶ<input type="file" accept="image/*" id="img" hidden></label>` : ''}
          <small>⚠ 人の顔・住所がわかる看板・名前が写った写真や、マンガ・アニメのキャラクターは使わないでね。</small></div>
        <div class="row end"><button class="btn" id="next">つぎへ：② お願いをつくる →</button></div></section>`;
      const keep = () => { f.theme = $('#theme').value.trim(); f.material = $('#mat').value.trim(); if (f.theme) work.title = f.theme; };
      $('#img')?.addEventListener('change', async e => { const file = e.target.files[0]; if (!file) return; keep();
        try { f.images.push(await UI.resizeImage(file)); await persist('素材の写真を追加'); draw(); } catch (er) { APP.fail(er); } });
      $$('[data-rmimg]').forEach(b => b.onclick = async () => { keep(); f.images.splice(+b.dataset.rmimg, 1); await persist('素材の写真を削除'); draw(); });
      $('#next').onclick = async e => {
        f.theme = $('#theme').value.trim(); f.material = $('#mat').value.trim();
        if (!f.theme) return toast('テーマを入れてね。', true);
        busy(e.target, true); try { work.title = f.theme; await persist('素材を保存'); step = 2; draw(); } catch (er) { APP.fail(er); busy(e.target, false); }
      };
    }

    // ② プロンプト部
    function s2(p) {
      const st = C.studio;
      const chips = (arr, key, multi) => `<div class="choices">${arr.map(v => `<button type="button" class="choice" data-${key}="${esc(v)}" aria-pressed="${multi ? f.conds.includes(v) : f[key] === v}">${esc(v)}</button>`).join('')}</div>`;
      p.innerHTML = `<section class="card stack">
        <h2>② プロンプト部　—　AIへのお願いを「＃」で組み立てよう</h2>
        ${level === 'elementary' ? `<div class="note sun small"><b>入力ガイド</b>　ボタンをえらぶと、お願いの文ができるよ。自分の言葉で書きかえてもOK！</div>` : `<div class="note small"><b>事例を参考に、自分たちで考えて書こう。</b>　<button class="link-btn" data-ex>事例を見る</button></div>`}
        <label class="field"><span>＃役割（AIにさせたい役目）</span>${level === 'elementary' ? chips(st.roles, 'role') : ''}<input type="text" id="role" value="${esc(f.role || '')}" maxlength="120" placeholder="例：あなたは小学5年生です"></label>
        <label class="field"><span>＃目標（してほしいこと）</span>${level === 'elementary' ? chips(st.goals.map(g => g.replace('〇〇', f.theme || '〇〇')), 'goal') : ''}<input type="text" id="goal" value="${esc(f.goal || '')}" maxlength="160"></label>
        <label class="field"><span>＃内容　だれに伝えたい？</span>${level === 'elementary' ? chips(st.targets, 'target') : ''}<input type="text" id="target" value="${esc(f.target || '')}" maxlength="60" placeholder="例：観光客"></label>
        <label class="field"><span>＃内容　なにを伝えたい？</span><textarea id="content" maxlength="600" style="min-height:80px" placeholder="例：りんごのおいしさと、収穫体験の楽しさ">${esc(f.content || '')}</textarea></label>
        <div class="field"><span>＃出力条件（どんなふうに答えてほしい？）</span>${level === 'elementary' ? chips(st.conds, 'cond', true) : ''}<input type="text" id="condFree" value="${esc(f.condFree || '')}" maxlength="200" placeholder="${level === 'elementary' ? '自分で足したい条件があれば書こう' : '例：見出し・本文・よびかけに分けて、各40字以内'}"></div>
        <div class="field"><span>Geminiにつくってほしいもの</span><div class="choices">
          ${[['text', '📝 文章でアイデア'], ['image', '🖼 画像で完成イメージ'], ['both', '📝＋🖼 両方']].map(([v, l]) => `<button type="button" class="choice" data-output="${v}" aria-pressed="${f.output === v}">${l}</button>`).join('')}</div></div>
        <div class="row between"><button class="btn ghost" data-back>← ①へ</button><button class="btn" id="next">つぎへ：③ Geminiへ →</button></div></section>`;
      const sync = () => { f.role = $('#role').value.trim(); f.goal = $('#goal').value.trim(); f.target = $('#target').value.trim(); f.content = $('#content').value.trim(); f.condFree = $('#condFree').value.trim(); };
      $$('[data-role],[data-goal],[data-target]').forEach(b => b.onclick = () => { const k = b.dataset.role != null ? 'role' : b.dataset.goal != null ? 'goal' : 'target'; sync(); f[k] = b.dataset[k]; s2(p); });
      $$('[data-cond]').forEach(b => b.onclick = () => { sync(); const v = b.dataset.cond; f.conds = f.conds.includes(v) ? f.conds.filter(x => x !== v) : [...f.conds, v]; s2(p); });
      $$('[data-output]').forEach(b => b.onclick = () => { sync(); f.output = b.dataset.output; s2(p); });
      $('[data-ex]')?.addEventListener('click', () => modal('事例紹介（中学生向け）', C.studio.examples.map(e => `<div class="example" style="margin-bottom:10px"><b>${esc(e.title)}</b><pre>${esc(e.text)}</pre></div>`).join('') + '<p class="small muted">そのまま写さずに、自分たちのテーマに合わせて考えよう。</p>', { wide: true }));
      $('[data-back]').onclick = () => { sync(); step = 1; draw(); };
      $('#next').onclick = async e => { sync();
        const miss = [['role', '＃役割'], ['goal', '＃目標'], ['content', '＃内容']].filter(([k]) => !f[k]).map(([, l]) => l);
        if (miss.length) return toast(`${miss.join('・')} を入れよう。くわしく書くほど伝わるよ。`, true);
        busy(e.target, true); try { await persist('お願い（プロンプト）を保存'); step = 3; draw(); } catch (er) { APP.fail(er); busy(e.target, false); } };
    }

    // ③ Geminiへ送る
    function s3(p) {
      const text = G.frame(f, level);
      const canWeb = isT || room.settings?.geminiWeb;
      const canApi = isT && G.ready();
      p.innerHTML = `<section class="card stack">
        <h2>③ Geminiへ送ろう</h2>
        <p class="small muted">これが Gemini に読みこませる <b>定型フォーム</b> だよ。${f.images.length ? `写真 ${f.images.length}枚もいっしょに送ります（方法Bのとき）。` : ''}</p>
        <div class="frame" id="frame">${esc(text)}</div>
        <div class="grid ${canDirect ? 'g3' : 'g2'}">
          ${isT ? `<div class="method b stack"><h3>🤖 自動で生成（APIキー）</h3>
              ${canApi ? `<p class="small">この端末に設定した学校のGeminiで、すぐに生成します。</p><button class="btn mint" id="gen">Geminiで生成する</button>` : `<p class="small">先生の端末でAPIキーを設定すると使えます。</p><a class="btn ghost" href="#/t/studio">接続設定へ</a>`}</div>`
          : `<div class="method b stack"><h3>📨 先生に送る</h3><p class="small">先生の画面から学校のGeminiで生成してもらうよ。できたら、この画面に自動で表示されるよ。</p>
              <button class="btn mint" id="send">${work.status === 'sent' ? '✓ 送ったよ（待っています…）' : '先生に送る'}</button></div>`}
          ${canWeb ? `<div class="method a stack"><h3>✨ 自分でGeminiを開く</h3><p class="small">学校のアカウントでGeminiを開いて、フォームを貼り付けて送信。できた答えを④で保存しよう。</p>
              <button class="btn" id="web">フォームをコピーしてGeminiを開く</button></div>` : ''}
          ${canDirect ? `<div class="method c stack"><h3>🚀 Geminiに直接送る <span class="chip demo">体験モード</span></h3>
              <p class="small">あなたのGemini（gemini.google.com）が開いて、お願いの文がコピーされるよ。貼り付けて送信 → できたら<b>画像と文章をコピー</b> → このタブにもどると<b>取り込む画面</b>が出るよ。</p>
              <button class="btn coral" id="direct">Geminiに直接送る</button></div>` : ''}
        </div>
        <div class="row between"><button class="btn ghost" data-back>← ②へ</button><button class="btn ghost" id="to4">④ 回答を保存・チェックする →</button></div></section>`;
      $('[data-back]').onclick = () => { step = 2; draw(); };
      $('#to4').onclick = () => { step = 4; draw(); };
      $('#direct')?.addEventListener('click', async () => {
        // あなたのGemini（gemini.google.com）を開いて、お願いの文をコピー。もどってきたら取り込む画面を出す
        await UI.copy(text); G.openWeb(); viaWeb = true;
        try { await persist('Geminiに直接送る（Geminiを開いた）', { detail: 'gemini.google.com' }); } catch (er) { APP.fail(er); }
        step = 4; draw();
        modal('Geminiで送信しよう', `<ol class="stack"><li>開いたGeminiの入力欄に<b>貼り付け</b>（Ctrl+V）して送信</li>
          <li>チラシの画像ができたら、<b>画像を右クリック →「画像をコピー」</b></li>
          <li>このタブにもどって、出てきた画面で <b>Ctrl+V</b>（貼り付け）</li>
          <li>文章もほしいときは、答えの下の<b>「コピー」</b>→ もう一度 <b>Ctrl+V</b></li>
          <li>「④に保存する」をおすと、Geminiのチラシが④に表示されるよ</li></ol>
          <div class="row end"><button class="btn sun" data-close>わかった</button></div>`);
        const back = () => { if (document.visibilityState !== 'visible' || !viaWeb) return; window.removeEventListener('focus', back); document.removeEventListener('visibilitychange', back);
          document.querySelectorAll('.modal-bg').forEach(x => x.remove()); if (step === 4 && $('#clip')) importAnswer(); };
        setTimeout(() => { window.addEventListener('focus', back); document.addEventListener('visibilitychange', back); }, 800);
        APP.cleanup = [...(APP.cleanup || []), () => { window.removeEventListener('focus', back); document.removeEventListener('visibilitychange', back); }];
      });
      $('#web')?.addEventListener('click', async () => { await UI.copy(text); G.openWeb(); await persist('フォームをコピーしてGeminiを開いた', { detail: 'Gemini Web' });
        modal('Geminiで貼り付けよう', `<ol class="stack"><li>開いたGeminiの入力欄を長おし（またはCtrl+V）して<b>貼り付け</b></li><li>送信して、答えが出るのを待つ</li><li>答えの文章をコピー、画像は長おしして保存</li><li>このアプリにもどって<b>④</b>で保存しよう</li></ol><div class="row end"><button class="btn sun" data-close id="go4">④へすすむ</button></div>`);
        $('#go4').onclick = () => { step = 4; draw(); }; });
      $('#send')?.addEventListener('click', async e => {
        if (work.status === 'sent') return;
        busy(e.target, true); try { await persist('先生に送った', { status: 'sent' }); work.status = 'sent'; UI.confetti(30); toast('先生に送ったよ！できるまで少し待ってね。'); step = 4; draw(); } catch (er) { APP.fail(er); busy(e.target, false); } });
      $('#gen')?.addEventListener('click', async e => {
        busy(e.target, true, '生成中…（数十秒かかることがあります）');
        try { const r = await G.generate(f, level); const w2 = await S.call('add_result', { workId: (await persist('Geminiで生成（先生の端末）')).id, text: r.text, image: r.image, by: G.label(r, '先生の端末') });
          await refresh(); fresh = (w2?.results || work.results || []).slice(-1)[0]?.at || null; UI.confetti(40); if (r.note) toast(`${r.note}、Geminiの文章からチラシ画像をつくりました。`); step = 4; draw(); }
        catch (er) { APP.fail(er); busy(e.target, false); }
      });
    }

    // ④ 回答ストレージ・チェック＆トライ・完成
    function s4(p) {
      const res = [...work.results].reverse();
      const okIdx = f.finalAt;
      p.innerHTML = `<section class="card stack">
        <h2>④ 回答ストレージ　—　チェック＆トライ</h2>
        ${work.status === 'sent' ? `<div class="note mint"><span class="spinner dark"></span>　先生がGeminiで生成しているよ。できたら、ここに自動で表示されるよ。</div>` : ''}
        ${isT || room.settings?.geminiWeb || canDirect ? `<div class="row"><button class="btn ${viaWeb ? 'sun big' : 'ghost'}" id="clip">📋 Geminiの答えを取り込む</button>
            <span class="small muted">Geminiの画像（右クリック→「画像をコピー」）と文章を、貼り付けて取りこめるよ。</span></div>
          <details class="card flat" ${res.length || viaWeb ? '' : 'open'}><summary><b>Geminiの答えを自分で保存する</b>（貼り付け・画像をえらぶ）</summary>
          <div class="stack" style="margin-top:10px"><label class="field"><span>答えの文章（貼り付け）</span><textarea id="pasteText" maxlength="8000" placeholder="Geminiの答えをコピーして貼り付けよう"></textarea></label>
            <label class="btn ghost" style="width:max-content">🖼 できた画像をえらぶ<input type="file" accept="image/*" id="pasteImg" hidden></label><div class="thumbs" id="pasteThumb"></div>
            <button class="btn" id="savePaste">回答ストレージに保存</button></div></details>` : ''}
        ${res.length ? res.map((r, i) => `<div class="result-card ${okIdx === r.at ? 'bd-r' : ''} ${fresh === r.at ? 'fresh' : ''}" style="${okIdx === r.at ? 'border-width:3px' : ''}">
            <div class="row between"><b>回答 ${res.length - i}${fresh === r.at ? '　<span class="pill gen">NEW いまとどいた答え</span>' : ''}</b><span class="small muted">${esc(r.by || '')}　${UI.dt(r.at)}</span></div>
            ${r.image ? `<img src="${esc(r.image)}" alt="チラシの画像" data-zoom="${i}" title="クリックで大きく見る">` : `<div class="note sun small">この答えには画像がないよ。<button class="btn sun small" data-mkflyer="${i}">🖼 この答えでチラシ画像をつくる</button></div>`}${r.text ? `<div class="txt">${esc(r.text)}</div>` : ''}
            <div class="row end" style="margin-top:8px">${r.image ? `<a class="btn ghost small" href="${esc(r.image)}" download="chirashi-${res.length - i}.jpg">画像を保存</a>` : ''}
              ${r.text ? `<button class="btn ghost small" data-copytxt="${i}">文章をコピー</button>` : ''}
              <button class="btn sun small" data-pick="${esc(r.at)}">${okIdx === r.at ? '✓ これに決めた' : 'これをチェックする'}</button></div></div>`).join('') : UI.empty('まだ回答がないよ。③でGeminiに送ってみよう。')}
        ${res.length ? `<hr><h3>🔁 もっとよくしたい？（トライ）</h3>
          <label class="field"><span>どこをどう直してほしい？（つぎのお願いに足されるよ）</span><textarea id="fb" maxlength="600" placeholder="例：文字をもっと大きく／りんごの写真を中心に／よびかけの言葉を入れて">${esc(f.feedback || '')}</textarea></label>
          <div class="row end"><button class="btn ghost" id="retry">お願いを直して、もう一度 ③へ</button></div>` : ''}
        <hr><h3>✅ 完成チェック</h3>
        <div class="checklist">${C.studio.checks.map(([k, t], i) => `<label><input type="checkbox" data-chk="${i}" ${(f.checks || [])[i] ? 'checked' : ''}><span><b>${esc(k)}</b>　${esc(t)}</span></label>`).join('')}</div>
        <div class="row end"><button class="btn coral big" id="ok" ${work.status === 'ok' ? '' : ''}>${work.status === 'ok' ? '🏆 完成！PDFにする' : 'OK！これで完成'}</button></div>
        <details><summary class="small">操作ログ（${work.log.length}件）</summary><div class="log">${[...work.log].reverse().map(l => `<div>${UI.dt(l.at)}　${l.who === 'teacher' ? '先生' : '生徒'}：${esc(l.action)}${l.detail ? '（' + esc(l.detail) + '）' : ''}</div>`).join('')}</div></details>
      </section>`;
      let pasteImg = null;
      if ($('#pasteImg')) $('#pasteImg').onchange = async e => { try { pasteImg = await UI.resizeImage(e.target.files[0], 1280, .86); $('#pasteThumb').innerHTML = `<figure><img src="${pasteImg}" alt=""></figure>`; } catch (er) { APP.fail(er); } };
      if ($('#savePaste')) $('#savePaste').onclick = async e => {
        const text = $('#pasteText').value.trim(); if (!text && !pasteImg) return toast('文章か画像を入れてね。', true);
        busy(e.target, true);
        try { if (!work.id) await persist('作品をつくった'); const image = pasteImg || (text ? await G.flyerFromText(text, f) : null);
          const w2 = await S.call('add_result', { workId: work.id, text, image, by: 'Gemini（自分で貼り付け）' + (pasteImg ? '' : '｜チラシはアプリで組版') });
          await refresh(); fresh = (w2?.results || work.results || []).slice(-1)[0]?.at || null; toast('回答ストレージに保存したよ！'); draw(); }
        catch (er) { APP.fail(er); busy(e.target, false); }
      };
      $('#clip')?.addEventListener('click', () => importAnswer());
      if (fresh) setTimeout(() => $('.result-card.fresh')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
      $$('[data-copytxt]').forEach(b => b.onclick = () => UI.copy(res[+b.dataset.copytxt].text));
      $$('[data-zoom]').forEach(im => im.onclick = () => modal('チラシ', `<img src="${esc(im.src)}" alt="チラシの画像" style="width:100%;max-height:none">`, { wide: true }));
      $$('[data-mkflyer]').forEach(b => b.onclick = async () => {
        busy(b, true, 'つくっています…');
        try { const r0 = res[+b.dataset.mkflyer]; const image = await G.flyerFromText(r0.text, f);
          const w2 = await S.call('add_result', { workId: work.id, text: r0.text, image, by: (r0.by || 'Gemini') + '｜チラシはアプリで組版' });
          await refresh(); fresh = (w2?.results || work.results || []).slice(-1)[0]?.at || null; toast('チラシ画像をつくったよ！'); draw(); }
        catch (er) { APP.fail(er); busy(b, false); }
      });
      $$('[data-pick]').forEach(b => b.onclick = async () => { f.finalAt = b.dataset.pick; await persist('チェックする回答をえらんだ'); draw(); });
      $$('[data-chk]').forEach(cb => cb.onchange = async () => { f.checks = C.studio.checks.map((_, i) => $(`[data-chk="${i}"]`).checked); await persist('完成チェックを更新'); });
      $('#retry')?.addEventListener('click', async () => { f.feedback = $('#fb').value.trim(); await persist('お願いを直してトライ', { status: 'draft', detail: f.feedback }); work.status = 'draft'; step = 2; draw(); toast('お願いを直そう。直したら③でもう一度送ってね。'); });
      $('#ok').onclick = async () => {
        const final = work.results.find(r => r.at === f.finalAt) || work.results[work.results.length - 1];
        if (!final) return toast('まだ回答がないよ。', true);
        if (work.status !== 'ok') {
          const n = (f.checks || []).filter(Boolean).length;
          if (n < C.studio.checks.length) return toast(`完成チェックがあと${C.studio.checks.length - n}こ残っているよ。`, true);
          f.finalAt = final.at; await persist('「OK」で完成', { status: 'ok' }); work.status = 'ok'; UI.confetti(140); toast('完成！おめでとう 🏆'); draw();
        }
        const out = final.image ? final : { ...final, image: await G.flyerFromText(final.text, f) };
        PRINT.flyer(work, out, isT ? '' : `${UI.seatLabel(w)} ${w.kana}`);
      };
      // 先生の生成を待っている間は自動で確認
      if (work.status === 'sent' && work.id) APP.every(4000, async () => { try { const r = await S.call('get_work', { id: work.id }); if (r.results.length !== work.results.length || r.status !== work.status) { work = r; Object.assign(f, r.form); UI.confetti(40); toast('Geminiの答えがとどいたよ！'); draw(); } } catch { } });
    }
    draw();
  }

  /* ---------- 先生：スタジオ管理・Gemini接続 ---------- */
  let processing = false;
  async function teacher() {
    const t = await TEACHER.me();
    const g = G.get();
    main().innerHTML = `${TEACHER.tabs('t/studio')}
      <div class="grid g2">
        <section class="card stack">
          <div class="row between"><h2 style="margin:0">Geminiとの接続</h2><span><span class="status-dot ${g.key && g.models.length ? 'on' : ''}"></span>${g.key && g.models.length ? '接続OK（この端末）' : '未設定'}</span></div>
          <p class="small muted">方法A（キー不要）だけでも授業はできます。生徒の作品を先生の画面からまとめて生成したいときは、方法B（APIキー）を設定します。</p>
          <button class="btn ghost" data-guide>📘 Gemini接続ガイド（かんたん手順）</button>
          <label class="field"><span>学校のGemini APIキー（方法B）</span><input type="password" id="key" value="${esc(g.key)}" placeholder="AIza…" autocomplete="off"><small>この端末のブラウザにだけ保存されます。</small></label>
          <div class="row"><button class="btn mint" data-test>接続テスト</button>${g.key ? '<button class="btn ghost small" data-clear>キーを消す</button>' : ''}</div>
          ${g.models.length ? `<div class="grid g2" style="gap:10px"><label class="field"><span class="small">文章用モデル</span><select id="tm">${g.models.map(m => `<option ${m === g.textModel ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>
            <label class="field"><span class="small">画像用モデル</span><select id="im"><option value="">（使わない）</option>${g.models.filter(m => /image/.test(m)).map(m => `<option ${m === g.imageModel ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label></div>
            <label class="toggle"><input type="checkbox" id="auto" ${g.auto ? 'checked' : ''}><span class="sw"></span>生徒から届いたら自動で生成する（この画面を開いている間）</label>` : ''}
        </section>
        <section class="card stack"><h2 style="margin:0">生徒の端末でのGemini</h2>
          <label class="toggle"><input type="checkbox" id="gw" ${t.settings.geminiWeb ? 'checked' : ''}><span class="sw"></span>生徒に「自分でGeminiを開く」ボタンを出す</label>
          <p class="small muted">学校のGoogleアカウントで生徒がGeminiを使える場合だけONに。OFFなら、生徒は「先生に送る」だけになります。</p>
          <div class="note sun small">紙で授業する場合：印刷の画面で「AIスタジオのQRコード」ページを付けると、生徒はQRからこの画面に来られます。</div>
          <button class="btn sun" data-mine>＋ 先生も作品をつくってみる</button></section>
      </div>
      <section class="card" style="margin-top:20px"><div class="row between"><h2 style="margin:0">生成待ち <span id="qn"></span></h2><span class="small muted" id="qs"></span></div><div id="queue"></div></section>
      <section class="card" style="margin-top:20px"><div class="row between"><h2 style="margin:0">みんなの作品</h2><button class="btn ghost small" data-csv>一覧をCSVで保存</button></div><div id="gallery"></div></section>`;
    $('[data-guide]').onclick = () => modal('Gemini接続ガイド', G.guide(), { wide: true });
    $('[data-test]').onclick = async e => { const key = $('#key').value.trim(); if (!key) return toast('APIキーを貼り付けてください。', true);
      busy(e.target, true, 'テスト中…'); try { const r = await G.test(key); toast(`接続できました（使えるモデル ${r.models.length}件）。`); teacher(); } catch (er) { APP.fail(er); busy(e.target, false); } };
    $('[data-clear]')?.addEventListener('click', () => { G.clear(); toast('この端末からキーを消しました。'); teacher(); });
    $('#tm')?.addEventListener('change', e => G.set({ textModel: e.target.value }));
    $('#im')?.addEventListener('change', e => G.set({ imageModel: e.target.value }));
    $('#auto')?.addEventListener('change', e => { G.set({ auto: e.target.checked }); toast(e.target.checked ? '自動生成をONにしました。' : 'OFFにしました。'); });
    $('#gw').onchange = async e => { try { TEACHER.remember(await S.call('teacher_update', { settings: { geminiWeb: e.target.checked } })); toast('保存しました。'); } catch (er) { APP.fail(er); } };
    $('[data-mine]').onclick = () => APP.go('studio/new');

    let works = [], students = [];
    $('[data-csv]').onclick = () => { const sm = Object.fromEntries(students.map(s => [s.id, s]));
      UI.downloadCsv('チラシ作品一覧.csv', [['学年', '組', '番号', 'なまえ', 'テーマ', '状態', '回答数', '更新'], ...works.map(x => { const s = sm[x.studentId]; return [s?.grade ?? '先生', s?.klass ?? '', s?.seat ?? '', s?.kana ?? '', x.title, x.status, x.results.length, UI.dt(x.updatedAt)]; })]); };
    const name = x => { const s = students.find(y => y.id === x.studentId); return s ? `${UI.seatLabel(s)} ${s.kana}` : '先生'; };
    async function gen(id, btn) {
      if (processing) return; processing = true; busy(btn, true, '生成中…');
      try { const full = await S.call('get_work', { id }); const r = await G.generate(full.form, t.level);
        await S.call('add_result', { workId: id, text: r.text, image: r.image, by: G.label(r, '先生の端末') }); toast(`${name(full)} さんのチラシを生成しました。`); }
      catch (er) { APP.fail(er); } finally { processing = false; await load(); }
    }
    async function load() {
      [works, students] = await Promise.all([S.call('list_works'), S.call('list_students')]);
      if (!$('#queue')) return;
      const q = works.filter(x => x.status === 'sent').reverse();
      $('#qn').textContent = q.length ? `（${q.length}件）` : '';
      $('#queue').innerHTML = q.length ? `<div class="table-wrap"><table><thead><tr><th>生徒</th><th>テーマ</th><th>送った時刻</th><th></th></tr></thead><tbody>${q.map(x => `<tr><td><b>${esc(name(x))}</b></td><td>${esc(x.title)}</td><td>${UI.ago(x.updatedAt)}</td>
        <td><div class="row"><a class="btn ghost small" href="#/studio/${x.id}">ひらく</a>${G.ready() ? `<button class="btn mint small" data-gen="${x.id}">生成する</button>` : ''}</div></td></tr>`).join('')}</tbody></table></div>`
        : `<p class="muted small">生徒が「先生に送る」をおすと、ここに表示されます。</p>`;
      $$('[data-gen]').forEach(b => b.onclick = () => gen(b.dataset.gen, b));
      $('#gallery').innerHTML = works.length ? `<div class="student-units">${works.map(x => `<a class="s-unit" href="#/studio/${x.id}" style="border-color:var(--grape)"><span class="lbl" style="background:var(--grape)">${esc(name(x))}</span><b>${esc(x.title)}</b><span class="row">${statusPill(x.status)}<span class="small muted">回答 ${x.results.length}・${UI.ago(x.updatedAt)}</span></span></a>`).join('')}</div>` : UI.empty('まだ作品がありません。');
      const gg = G.get();
      if (gg.auto && G.ready() && q.length && !processing) { $('#qs').textContent = '自動生成中…'; gen(q[0].id, $(`[data-gen="${q[0].id}"]`)); } else $('#qs').textContent = `${UI.dt(new Date())} 更新`;
    }
    await load(); APP.every(5000, () => load().catch(() => {}));
  }

  return { home, edit, teacher };
})();
