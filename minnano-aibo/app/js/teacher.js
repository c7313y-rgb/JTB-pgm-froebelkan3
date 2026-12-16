/* 先生の画面：教師ID発行・ログイン・教材・クラス・テスト・設定 */
window.TEACHER = (() => {
  const { $, $$, esc, rich, plain, toast, modal, confirmBox, busy } = UI;
  const S = window.AIBO_STORE, C = window.AIBO_CONTENT;
  const main = () => $('#main');
  let T = null; // 先生の最新情報

  const PREFS = '北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県'.split(' ');
  const levelName = l => l === 'junior' ? '中学校' : '小学校';
  const appUrl = () => location.href.split('#')[0].split('?')[0];
  const joinUrl = (code, next) => `${appUrl()}#/join/${code}${next ? '/' + next : ''}`;

  const LAST_ID = 'aibo.lastTeacherId';
  const lastId = () => { try { return localStorage.getItem(LAST_ID) || ''; } catch { return ''; } };
  const guideLink = (label = 'IDとパスワードの早見表') => `<button type="button" class="link-btn small" data-guide>🔑 ${label}</button>`;
  const bindGuide = () => $$('[data-guide]').forEach(b => b.onclick = () => UI.idGuide('teacher'));
  function remember(t) {
    T = t;
    try { localStorage.setItem(LAST_ID, t.id); } catch { /* 保存できなくても動く */ }
    S.who.set({ ...(S.who.get() || {}), role: 'teacher', teacherId: t.id, schoolId: t.schoolId, schoolName: t.schoolName, name: t.name, level: t.level });
    APP.topbar();
  }
  async function me() { const t = await S.call('teacher_me'); remember(t); return t; }

  function tabs(cur) {
    const items = [['t', '📚', '教材をえらぶ・配る'], ['t/guide', '📖', '授業進行書'], ['t/class', '🧑‍🤝‍🧑', 'クラス（生徒の入口）'], ['t/tests', '✅', 'テスト'], ['t/studio', '🎨', 'チラシ制作AIスタジオ'], ['t/settings', '⚙️', '設定']];
    return `<nav class="tabs" aria-label="先生のメニュー">${items.map(([h, i, l]) => `<a class="tab" href="#/${h}" ${cur === h ? 'aria-current="page"' : ''}><span aria-hidden="true">${i}</span>${l}</a>`).join('')}</nav>`;
  }

  /* ---------- 教師IDの発行 ---------- */
  function register() {
    main().innerHTML = `
      <div class="grid g2">
        <section class="card">
          <h1>教師IDを発行する</h1>
          <p class="muted">学校の情報と、先生ご自身のパスワードを決めてください。発行された<b>教師ID</b>とパスワードで、教材アプリにログインできます。</p>
          <form class="form" id="reg" novalidate>
            <div class="note small">同じ学校の先生がすでに登録している場合は、その<b>学校ID</b>（S-ではじまる）を入れると、学校の情報の入力をはぶけます。<b>はじめての学校なら空のまま</b>でOKです。　${guideLink()}</div>
            <label class="field"><span>学校ID（お持ちの場合だけ）</span><input type="text" name="schoolId" placeholder="例：S-AB23CD" inputmode="email"></label>
            <div id="school-fields" class="form">
              <label class="field"><span>学校名<em class="req">必須</em></span><input type="text" name="schoolName" maxlength="60" placeholder="例：みらい市立みらい小学校"></label>
              <div class="grid g2" style="gap:12px">
                <label class="field"><span>校種<em class="req">必須</em></span><select name="level"><option value="">えらぶ</option><option value="elementary">小学校（高学年）</option><option value="junior">中学校</option></select></label>
                <label class="field"><span>都道府県</span><select name="pref"><option value="">えらぶ</option>${PREFS.map(p => `<option>${p}</option>`).join('')}</select></label>
              </div>
            </div>
            <label class="field"><span>先生のお名前（画面の表示用）</span><input type="text" name="teacherName" maxlength="40" placeholder="例：山田 先生"></label>
            <label class="field"><span>連絡用メールアドレス</span><input type="email" name="email" maxlength="120" autocomplete="email" placeholder="学校のメールアドレス"><small>IDを忘れたときの確認に使います。</small></label>
            <label class="field"><span>教材アプリのパスワード（8文字以上）<em class="req">必須</em></span><input type="password" name="password" minlength="8" autocomplete="new-password"><small>LPの「無料体験」のパスワードとは別です。生徒には伝えません。</small></label>
            <label class="field"><span>パスワード（確認）<em class="req">必須</em></span><input type="password" name="password2" autocomplete="new-password"></label>
            <label class="row small"><input type="checkbox" name="agree" style="width:24px;height:24px"> 教職員として利用し、児童生徒の個人情報（氏名など）を必要な範囲だけ入力することに同意します。</label>
            <p class="err" id="reg-err" role="alert"></p>
            <button class="btn big block" type="submit">教師IDを発行する</button>
          </form>
        </section>
        <aside class="stack">
          ${UI.robo('IDを発行したら、<b>3ステップ</b>で授業ができます！')}
          <div class="steps" style="flex-direction:column">
            <div class="step"><span class="n">1</span><div><b>教材をえらぶ</b><p>ワークシートのセクションを選んで「タブレットで配る」か「紙で印刷」。</p></div></div>
            <div class="step"><span class="n">2</span><div><b>生徒が参加</b><p>画面のQRコードを生徒が読みとり、学年・組・番号・なまえを入れるだけ。</p></div></div>
            <div class="step"><span class="n">3</span><div><b>回答が集まる</b><p>生徒の書いた内容とテストの結果が、先生の画面に自動で集まります。</p></div></div>
          </div>
          <p class="small muted">すでに教師IDをお持ちの方は <a href="#/login">ログイン</a> へ。</p>
        </aside>
      </div>`;
    const f = $('#reg'), ID = window.AIBO_IDS;
    ID.attachIdHint(f.schoolId, 'school'); ID.attachPw(f.password); ID.attachPw(f.password2); bindGuide();
    const syncSchool = () => { $('#school-fields').hidden = ID.kind(f.schoolId.value).kind === 'school'; };
    f.schoolId.addEventListener('input', syncSchool); f.schoolId.addEventListener('blur', syncSchool);
    f.onsubmit = async e => {
      e.preventDefault(); const err = $('#reg-err'); err.textContent = '';
      const v = Object.fromEntries(new FormData(f));
      v.schoolId = ID.normId(v.schoolId); f.schoolId.value = v.schoolId;
      if (v.schoolId && ID.kind(v.schoolId).kind !== 'school') { const m = ID.message('school', ID.kind(v.schoolId)); err.innerHTML = m ? m[1] : '学校IDは「S-」ではじまる8文字です。'; return f.schoolId.focus(); }
      if (!v.schoolId && !v.schoolName.trim()) return err.textContent = '学校名を入力してください。';
      if (!v.schoolId && !v.level) return err.textContent = '校種を選んでください。';
      if (v.password.length < 8) return err.textContent = 'パスワードは8文字以上にしてください。';
      if (v.password !== v.password2) return err.textContent = '確認用のパスワードが一致しません。';
      if (!f.agree.checked) return err.textContent = '同意のチェックをお願いします。';
      const btn = f.querySelector('[type=submit]'); busy(btn, true, '発行中…');
      try {
        const r = await S.call('register_teacher', { schoolId: v.schoolId, schoolName: v.schoolName, level: v.level, pref: v.pref, teacherName: v.teacherName, email: v.email, password: v.password });
        remember(r.teacher); UI.confetti();
        main().innerHTML = `<section class="card center stack" style="max-width:720px;margin:auto">
          <h1>教師IDを発行しました 🎉</h1>
          <p>次の控えを<b>メモしておいてください</b>。次からは<b>教師ID</b>とパスワードでログインします。</p>
          <div class="id-card">
            <div class="id-row main"><span class="lbl">教師ID</span><span class="idbox">${esc(r.teacherId)}</span><span class="use">先生のログインに使う／生徒には「クラスコード」として伝える</span></div>
            <div class="id-row"><span class="lbl">学校ID</span><span class="idbox" style="font-size:24px">${esc(r.schoolId)}</span><span class="use">同じ学校の先生が教師IDを発行するときだけ使う（ログインには使わない）</span></div>
            <div class="id-row"><span class="lbl">パスワード</span><span class="idbox" style="font-size:20px">（表示しません）</span><span class="use">いま決めた8文字以上。生徒には伝えない</span></div>
          </div>
          <div class="row" style="justify-content:center"><button class="btn ghost" data-copy>控えをコピー</button>${guideLink()}<a class="btn big" href="#/t">教材アプリをはじめる →</a></div>
          <p class="small muted">パスワードを忘れた場合は ${esc(window.AIBO_APP_CONFIG.contactName)} へご連絡ください。</p></section>`;
        bindGuide();
        $('[data-copy]').onclick = () => UI.copy(`【みんなの生成AI 教材アプリ】\n教師ID（ログイン用・生徒のクラスコード）: ${r.teacherId}\n学校ID（同じ学校の先生の登録用・ログインには使わない）: ${r.schoolId}\nパスワード: 発行時に決めたもの（生徒には伝えない）\nアプリ: ${appUrl()}`);
      } catch (e2) { err.textContent = e2.message; busy(btn, false); }
    };
  }

  /* ---------- ログイン ---------- */
  function login() {
    main().innerHTML = `
      <section class="card" style="max-width:520px;margin:auto">
        ${UI.robo('先生、おかえりなさい！')}
        <h1>先生のログイン</h1>
        <form class="form" id="login" novalidate>
          <label class="field"><span>教師ID（T-ではじまる8文字）</span><input type="text" name="teacherId" placeholder="例：T-AB23CD" autocomplete="username" inputmode="email" value="${esc(lastId())}">
            ${lastId() ? '<small>この端末で前回ログインした教師IDを入れてあります。</small>' : ''}</label>
          <label class="field"><span>教材アプリのパスワード</span><input type="password" name="password" autocomplete="current-password"></label>
          <p class="small muted" style="margin:0">学校ID（S-）・LPの無料体験のメールアドレスとは別です。　${guideLink('どのIDを入れる？')}</p>
          <p class="err" role="alert"></p>
          <button class="btn big block" type="submit">ログイン</button>
        </form>
        <hr><p class="center small">教師IDをお持ちでない方は<br><a class="btn sun" href="#/register" style="margin-top:8px">教師IDを発行する</a></p>
      </section>`;
    const f = $('#login'), ID = window.AIBO_IDS;
    ID.attachIdHint(f.teacherId, 'teacher'); ID.attachPw(f.password); bindGuide();
    setTimeout(() => (f.teacherId.value ? f.password : f.teacherId).focus(), 50);
    f.onsubmit = async e => {
      e.preventDefault(); const err = f.querySelector('.err'); err.textContent = '';
      const id = ID.normId(f.teacherId.value); f.teacherId.value = id;
      const k = ID.kind(id);
      if (k.kind === 'empty') { err.textContent = '教師IDを入れてください。'; return f.teacherId.focus(); }
      if (k.kind !== 'teacher') { const m = ID.message('teacher', k); err.innerHTML = m ? m[1] : '教師IDは「T-」ではじまる8文字です。'; return f.teacherId.focus(); }
      if (!f.password.value) { err.textContent = 'パスワードを入れてください。'; return f.password.focus(); }
      const btn = f.querySelector('[type=submit]'); busy(btn, true, 'ログイン中…');
      try { remember(await S.call('teacher_login', { teacherId: id, password: f.password.value })); toast('ログインしました。'); APP.go('t'); }
      catch (e2) {
        err.innerHTML = esc(e2.message) + (/ちがいます/.test(e2.message) ? '<br><span class="small">パスワードは「教師IDを発行したときに決めたもの」です（LPの無料体験のパスワードとは別）。' + (S.live ? '' : '体験モードでは、教師IDを発行した端末・ブラウザでだけログインできます。') + '</span>' : '');
        busy(btn, false);
      }
    };
  }

  /* ---------- 教材をえらぶ・配る ---------- */
  async function materials() {
    const t = await me();
    const open = new Set(t.open || []);
    const students = await S.call('list_students');
    const doneCount = id => students.filter(s => s.units[id]).length;
    const startCount = id => students.filter(s => id in s.units).length;
    main().innerHTML = `${tabs('t')}
      <div class="steps">
        <div class="step"><span class="n">1</span><div><b>セクションをえらぶ</b><p>下の一覧から、今日の授業で使うセクションを決めます。</p></div></div>
        <div class="step"><span class="n">2</span><div><b>配り方をえらぶ</b><p><b>タブレット</b>：スイッチをON　／　<b>紙</b>：「印刷」</p></div></div>
        <div class="step"><span class="n">3</span><div><b>回答を見る</b><p>「回答を見る」で、生徒の記入がリアルタイムで集まります。</p></div></div>
      </div>
      <div class="note sun" style="margin-bottom:14px"><b>📖 授業進行書</b>　各セクションの時間配分・発問と声かけの例・まとめ方を用意しました。「授業モード」ならタイマーつきで次の声かけを表示します。　<a class="btn small" href="#/t/guide">進行書を開く</a></div>
      <div class="row between" style="margin-bottom:14px">
        <div class="muted small">参加中の生徒：<b>${t.studentCount}</b> / ${t.studentLimit}人　｜　印刷：${t.printsUsed} / ${t.printQuota}回</div>
        <a class="btn sun" href="#/t/class">📱 生徒の入口（QRコード）を表示</a>
      </div>
      <div class="grid g2">${C.worksheets.map(w => `
        <section class="ws-card">
          <div class="ws-head ${w.color}"><span class="no">${w.no}</span><div><h2>${esc(w.title)}</h2><p>${esc(w.sub)}</p></div></div>
          <ul class="unit-list">${C.units.filter(u => u.ws === w).map(u => {
            const k = u.sec ? u.sec.no : 'r';
            return `<li class="unit">
              <span class="dot c-${k}">${u.sec ? u.sec.no : '★'}</span>
              <span class="t">${rich(u.title)}<small>${esc(u.label)}・問題${u.questions.length}問　${startCount(u.id) ? `｜ 記入中 ${startCount(u.id)}人・できた ${doneCount(u.id)}人` : ''}</small></span>
              <span class="acts">
                <label class="toggle" title="生徒のタブレットにこのセクションを表示"><input type="checkbox" data-open="${u.id}" ${open.has(u.id) ? 'checked' : ''}><span class="sw"></span><span>タブレットで配る</span></label>
                <button class="btn ghost small" data-print="${u.id}">🖨 印刷</button>
                <a class="btn ghost small" href="#/t/guide/${u.id}" title="時間配分・発問・声かけ・まとめ方">📖 進行書</a>
                <a class="btn small" href="#/t/unit/${u.id}">回答を見る</a>
              </span></li>`; }).join('')}
          </ul>
        </section>`).join('')}
      </div>
      <p class="small muted" style="margin-top:14px">出典：『みんなの相棒！生成ＡＩ』①②（フレーベル館）より要約・画像引用。</p>`;
    $$('[data-open]').forEach(cb => cb.onchange = async () => {
      const set = new Set(T.open); cb.checked ? set.add(cb.dataset.open) : set.delete(cb.dataset.open);
      const order = C.units.map(u => u.id).filter(id => set.has(id));
      try { remember(await S.call('teacher_update', { open: order })); toast(cb.checked ? '生徒のタブレットに表示しました。' : '生徒のタブレットから閉じました。'); }
      catch (e) { cb.checked = !cb.checked; APP.fail(e); }
    });
    $$('[data-print]').forEach(b => b.onclick = () => PRINT.dialog(C.unit(b.dataset.print), T, t2 => remember(t2)));
  }

  /* ---------- セクションの回答一覧（リアルタイム） ---------- */
  async function unit(id) {
    const u = C.unit(id); if (!u) throw new Error('セクションが見つかりません。');
    const t = await me();
    const k = u.sec ? u.sec.no : 'r';
    let view = sessionStorage.getItem('aibo.ansview') || 'q';
    main().innerHTML = `${tabs('t')}
      <div class="unit-hero c-${k}">
        <div style="flex:1"><span class="badge">${esc(u.ws.no)} ${esc(u.ws.title)}｜${esc(u.label)}</span><h1>${rich(u.title)}</h1></div>
        <label class="toggle" style="color:#fff"><input type="checkbox" id="opensw" ${t.open.includes(u.id) ? 'checked' : ''}><span class="sw"></span>タブレットで配る</label>
      </div>
      <div class="row between" style="margin-bottom:12px">
        <div class="row">
          <button class="btn ${view === 'q' ? '' : 'ghost'} small" data-view="q">問題ごとに見る</button>
          <button class="btn ${view === 't' ? '' : 'ghost'} small" data-view="t">一覧表で見る</button>
          <button class="btn ghost small" data-preview>📄 内容を確認（解答例つき）</button>
          <a class="btn sun small" href="#/t/guide/${u.id}">📖 授業進行書</a>
        </div>
        <div class="row"><span class="small muted" id="live">● 4秒ごとに自動更新</span><button class="btn ghost small" data-csv>CSVで保存</button><button class="btn ghost small" data-print>🖨 印刷</button></div>
      </div>
      <div id="ans"></div>`;
    $('#opensw').onchange = async e => {
      const set = new Set(T.open); e.target.checked ? set.add(u.id) : set.delete(u.id);
      try { remember(await S.call('teacher_update', { open: C.units.map(x => x.id).filter(x => set.has(x)) })); toast(e.target.checked ? 'タブレットに表示しました。' : '閉じました。'); } catch (er) { APP.fail(er); }
    };
    $$('[data-view]').forEach(b => b.onclick = () => { view = b.dataset.view; sessionStorage.setItem('aibo.ansview', view); $$('[data-view]').forEach(x => x.classList.toggle('ghost', x !== b)); draw(); });
    $('[data-preview]').onclick = () => preview(u);
    $('[data-print]').onclick = () => PRINT.dialog(u, T, t2 => remember(t2));
    let students = [], answers = [];
    const byId = () => Object.fromEntries(answers.map(a => [a.studentId, a]));
    $('[data-csv]').onclick = () => {
      const map = byId();
      const head = ['学校ID', '教師ID', '学年', '組', '番号', '生徒識別番号', 'なまえ', '状態', ...u.questions.map((q, i) => `問${i + 1}`)];
      const rows = students.map(s => { const a = map[s.id]; return [T.schoolId, T.id, s.grade, s.klass, s.seat, `${T.schoolId}${T.id}${UI.seatCode(s)}${s.kana}`, s.kana,
        a ? (a.done ? 'できた' : '記入中') : '未記入', ...u.questions.map(q => a ? QA.text(q, a.data[q.id]) : '')]; });
      UI.downloadCsv(`${u.id}_回答一覧.csv`, [head, ...rows]);
    };
    async function load() {
      try { [students, answers] = await Promise.all([S.call('list_students'), S.call('list_answers', { unit: u.id })]); draw(); const lv = $('#live'); if (lv) lv.textContent = `● ${UI.dt(new Date())} 更新`; }
      catch (e) { const lv = $('#live'); if (lv) lv.textContent = '⚠ 更新できませんでした'; }
    }
    function draw() {
      const box = $('#ans'); if (!box) return;
      const map = byId();
      if (!students.length) { box.innerHTML = UI.empty('まだ生徒が参加していません。<br>「クラス（生徒の入口）」のQRコードを生徒に見せてください。'); return; }
      const done = answers.filter(a => a.done).length;
      const head = `<div class="row" style="margin-bottom:12px"><span class="pill done">できた ${done}人</span><span class="pill wip">記入中 ${answers.length - done}人</span><span class="pill">まだ ${students.length - answers.length}人</span></div>`;
      if (view === 't') {
        box.innerHTML = head + `<div class="table-wrap"><table><thead><tr><th>番号</th><th>なまえ</th><th>状態</th>${u.questions.map((q, i) => `<th>問${i + 1}</th>`).join('')}</tr></thead><tbody>
          ${students.map(s => { const a = map[s.id]; return `<tr><td class="num">${esc(UI.seatLabel(s))}</td><td><b>${esc(s.kana)}</b></td>
            <td>${a ? (a.done ? '<span class="pill done">できた</span>' : '<span class="pill wip">記入中</span>') : '<span class="pill">まだ</span>'}</td>
            ${u.questions.map(q => { const v = a?.data[q.id]; const sc = QA.score(q, v); return `<td style="min-width:160px">${sc != null ? `<span class="${sc === 1 ? 'ok' : 'ng'}">${sc === 1 ? '◎' : Math.round(sc * 100) + '%'}</span> ` : ''}${esc(QA.text(q, v))}</td>`; }).join('')}</tr>`; }).join('')}
        </tbody></table></div>`;
        return;
      }
      box.innerHTML = head + u.questions.map((q, i) => {
        const got = students.map(s => ({ s, v: map[s.id]?.data[q.id] })).filter(x => QA.filled(q, x.v));
        const scores = got.map(x => QA.score(q, x.v)).filter(x => x != null);
        const rate = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length * 100) : null;
        return `<section class="card q bd-${k}" style="margin:28px 0 0">
          <span class="qn c-${k}">${i + 1}</span>
          <div class="row between"><h3 style="margin:0;flex:1">${rich(q.q)}</h3>
            <span class="small muted">回答 ${got.length}/${students.length}人${rate != null ? `　｜　正答率 <b class="${rate >= 70 ? 'ok' : 'ng'}">${rate}%</b>` : ''}</span></div>
          ${rate != null ? `<div class="bar" style="margin:8px 0"><i style="width:${rate}%"></i></div>${QA.breakdown(q, got.map(x => x.v))}` : ''}
          ${q.example || q.key ? `<details class="small" style="margin:6px 0"><summary>解答例を見る（先生だけ）</summary><p>${esc(q.example || (q.key || []).join('／'))}</p></details>` : ''}
          <div class="ans-grid" style="margin-top:10px">${got.length ? got.map(({ s, v }) => { const sc = QA.score(q, v);
            return `<div class="ans"><div class="nm"><span>${esc(UI.seatLabel(s))} ${esc(s.kana)}</span>${sc != null ? `<span class="${sc === 1 ? 'ok' : 'ng'}">${sc === 1 ? '◎' : Math.round(sc * 100) + '%'}</span>` : ''}</div><div class="v">${esc(QA.text(q, v))}</div></div>`; }).join('') : '<p class="muted small">まだ回答がありません。</p>'}</div>
        </section>`; }).join('');
    }
    await load(); APP.every(4000, load);
  }

  function preview(u) {
    const k = u.sec ? u.sec.no : 'r';
    const body = (u.sec ? u.sec.summary.map(p => `<p>${rich(p)}</p>`).join('') : `<ol>${u.ws.review.points.map(p => `<li>${esc(p)}</li>`).join('')}</ol>`) +
      u.questions.map((q, i) => `<div class="card flat q bd-${k}" style="margin-top:26px"><span class="qn c-${k}">${i + 1}</span><b>${rich(q.q)}</b>
        ${q.items && q.t === 'sort' ? `<ul class="small">${q.items.map(([a, b]) => `<li>${esc(a)}　${esc(b)}</li>`).join('')}</ul>` : ''}
        ${q.t === 'fill' ? `<p class="small">${esc(q.text)}</p>` : ''}${q.t === 'multi' ? `<ul class="small">${q.options.map(([a, b]) => `<li>${esc(a)}　${esc(b)}</li>`).join('')}</ul>` : ''}
        ${q.example || q.key ? `<p class="small note mint" style="margin-top:6px">解答例：${esc(q.example || q.key.join('／'))}</p>` : ''}</div>`).join('') +
      `<p class="small note sun" style="margin-top:14px">${esc(u.ws.teacherNote)}</p>`;
    modal(`${u.ws.no} ${u.label}　${plain(u.title)}`, body, { wide: true });
  }

  /* ---------- クラス（生徒の入口・名簿） ---------- */
  async function classroom() {
    const t = await me();
    const url = joinUrl(t.id);
    main().innerHTML = `${tabs('t/class')}
      <section class="card room">
        <div class="qr" aria-label="生徒の入口QRコード">${UI.qrSvg(url)}</div>
        <div class="stack">
          <h1 style="margin:0">生徒の入口</h1>
          <p>生徒はタブレットのカメラで<b>このQRコードを読みとる</b>か、アプリの「生徒」から<b>クラスコード</b>を入れます。<br>そのあと「学年・組・番号」と「なまえ（カタカナ）」を入れるだけで参加できます。</p>
          <div><span class="muted small">クラスコード（＝あなたの教師ID）</span><br><span class="idbox">${esc(t.id)}</span></div>
          <p class="small muted" style="margin:0">生徒に伝えるのはこのコードだけです。<b>先生のパスワード・学校IDは伝えないでください。</b>日本語入力のまま「ー」や全角で入れても、自動で正しい形にそろえます。　${guideLink()}</p>
          ${S.live ? '' : '<p class="note sun small" style="margin:0"><b>体験モード</b>：生徒の参加はこのブラウザの中だけです（同じブラウザの別タブで試せます）。ほかのタブレットから参加するには本番モードの設定が必要です。</p>'}
          <div class="row"><button class="btn sun" data-big>📺 大きく映す</button><button class="btn ghost" data-copy>リンクをコピー</button></div>
        </div>
      </section>
      <section class="card" style="margin-top:20px">
        <div class="row between"><h2 style="margin:0">参加している生徒 <span id="cnt"></span></h2>
          <div class="row"><label class="field" style="grid-template-columns:auto auto;align-items:center;display:grid"><span class="small">使用する生徒数</span>
            <input type="number" id="limit" min="1" max="200" value="${t.studentLimit}" style="width:110px;min-height:44px"></label><button class="btn small" data-limit>変更</button>
            <button class="btn ghost small" data-csv>名簿をCSVで保存</button></div></div>
        <p class="small muted">使用する生徒数は、タブレットで参加できる人数の上限です（ワークシートの配布数・アクセス数と連動）。同じ生徒がもう一度入っても人数はふえません。</p>
        <div id="roster"></div>
      </section>`;
    bindGuide();
    $('[data-big]').onclick = () => modal('生徒の入口', `<div class="center"><div class="qr">${UI.qrSvg(url, 10).replace('<svg', '<svg style="width:min(70vh,90vw);height:auto"')}</div><p style="margin:12px 0 0;font-weight:700">クラスコード</p><p class="idbox" style="margin-top:4px">${esc(t.id)}</p><p class="small muted">パスワードはいりません</p></div>`, { wide: true });
    $('[data-copy]').onclick = () => UI.copy(url);
    $('[data-limit]').onclick = async () => { try { remember(await S.call('teacher_update', { studentLimit: +$('#limit').value })); toast('人数を変更しました。'); } catch (e) { APP.fail(e); } };
    let list = [];
    $('[data-csv]').onclick = () => UI.downloadCsv('名簿.csv', [['学校ID', '教師ID', '学年', '組', '番号', 'なまえ', '生徒識別番号', '最後に見た時刻'],
      ...list.map(s => [T.schoolId, T.id, s.grade, s.klass, s.seat, s.kana, `${T.schoolId}${T.id}${UI.seatCode(s)}${s.kana}`, UI.dt(s.lastSeen)])]);
    async function load() {
      list = await S.call('list_students');
      if (!$('#cnt')) return;
      $('#cnt').textContent = `${list.length} / ${T.studentLimit}人`;
      $('#roster').innerHTML = list.length ? `<div class="table-wrap"><table><thead><tr><th>学年・組・番号</th><th>なまえ</th><th>生徒識別番号</th><th>できたセクション</th><th>最後に見た</th><th></th></tr></thead><tbody>
        ${list.map(s => `<tr><td>${esc(UI.seatLabel(s))}</td><td><b>${esc(s.kana)}</b></td><td class="small muted">${esc(T.schoolId)}＋${esc(T.id)}＋${UI.seatCode(s)}＋${esc(s.kana)}</td>
          <td>${Object.entries(s.units).filter(([, d]) => d).map(([k]) => `<span class="pill done">${esc(k)}</span>`).join(' ') || '—'}</td><td class="small">${UI.ago(s.lastSeen)}</td>
          <td><button class="btn ghost small" data-rm="${s.id}" title="まちがえて登録した生徒を消す">消す</button></td></tr>`).join('')}</tbody></table></div>`
        : UI.empty('まだだれも参加していません。QRコードを見せてみましょう。');
      $$('[data-rm]').forEach(b => b.onclick = async () => {
        const s = list.find(x => x.id === b.dataset.rm);
        if (await confirmBox('生徒を消す', `${UI.seatLabel(s)} ${s.kana} さんと、その回答・テスト結果を消します。元にもどせません。`, '消す')) { await S.call('remove_student', { id: s.id }); toast('消しました。'); load(); }
      });
    }
    await load(); APP.every(5000, load);
  }

  /* ---------- テスト ---------- */
  async function tests() {
    await me();
    const list = await S.call('list_tests');
    main().innerHTML = `${tabs('t/tests')}
      <div class="row between"><div><h1 style="margin:0">テスト</h1><p class="muted">ひな形をえらぶだけで、すぐに出題できます。問題は自由に直せます。結果は自動で採点・集計されます。</p></div></div>
      <section class="card"><h2>新しいテストをつくる</h2>
        <div class="grid g3">
          ${C.worksheets.map(w => `<button class="btn ghost block" data-tpl="quiz:${w.id}">⭕❌ ${esc(w.quiz.title)}（8問）</button>`).join('')}
          ${C.units.filter(u => u.sec && u.questions.some(q => ['sort', 'fill', 'multi'].includes(q.t))).map(u => `<button class="btn ghost block" data-tpl="sec:${u.id}">${esc(u.ws.no)} セクション${u.sec.no} たしかめ</button>`).join('')}
          <button class="btn sun block" data-tpl="blank">＋ 白紙からつくる</button>
        </div></section>
      <section style="margin-top:20px" class="stack">${list.length ? list.map(x => `
        <div class="card row between">
          <div><h3 style="margin:0">${esc(x.title)}</h3><span class="small muted">${x.questions.length}問　｜　回答 ${x.count}人　｜　${UI.dt(x.createdAt)} 作成</span></div>
          <div class="row"><label class="toggle"><input type="checkbox" data-open="${x.id}" ${x.open ? 'checked' : ''}><span class="sw"></span>出題中</label>
            <a class="btn" href="#/t/test/${x.id}">結果を見る・編集</a></div></div>`).join('') : UI.empty('まだテストがありません。上のひな形からつくってみましょう。')}</section>`;
    $$('[data-tpl]').forEach(b => b.onclick = async () => {
      const [kind, id] = b.dataset.tpl.split(':');
      const tpl = kind === 'quiz' ? C.quizTemplate(C.worksheets.find(w => w.id === id)) : kind === 'sec' ? C.sectionTemplate(C.unit(id))
        : { title: '小テスト', questions: [{ q: '問題文を入力してください', type: 'ox', options: ['○', '×'], answer: '○' }] };
      try { const x = await S.call('save_test', { ...tpl, open: false }); toast('つくりました。内容を確かめて「出題する」をONにしてください。'); APP.go('t/test/' + x.id); } catch (e) { APP.fail(e); }
    });
    $$('[data-open]').forEach(cb => cb.onchange = async () => { try { await S.call('save_test', { id: cb.dataset.open, open: cb.checked }); toast(cb.checked ? '生徒に出題しました。' : '出題を止めました。'); } catch (e) { cb.checked = !cb.checked; APP.fail(e); } });
  }

  async function test(id) {
    await me();
    let x = (await S.call('list_tests')).find(t => t.id === id); if (!x) throw new Error('テストが見つかりません。');
    main().innerHTML = `${tabs('t/tests')}
      <div class="row between"><a href="#/t/tests">← テストの一覧へ</a><label class="toggle"><input type="checkbox" id="open" ${x.open ? 'checked' : ''}><span class="sw"></span><b>出題する</b></label></div>
      <div class="row" style="margin:12px 0"><button class="btn small" data-tab="res">📊 結果（自動集計）</button><button class="btn ghost small" data-tab="edit">✏️ 問題を編集</button></div>
      <div id="tbody"></div>`;
    $('#open').onchange = async e => { try { x = { ...x, ...(await S.call('save_test', { id, open: e.target.checked })) }; toast(e.target.checked ? '生徒に出題しました。' : '出題を止めました。'); } catch (er) { APP.fail(er); } };
    let tab = 'res';
    $$('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; $$('[data-tab]').forEach(y => y.classList.toggle('ghost', y !== b)); APP.leave(); show(); });
    const show = () => tab === 'res' ? results() : editor();

    async function results() {
      const box = $('#tbody');
      async function load() {
        const [students, res] = await Promise.all([S.call('list_students'), S.call('list_results', { testId: id })]);
        if (!box.isConnected) return;
        const sm = Object.fromEntries(students.map(s => [s.id, s]));
        const rows = res.filter(r => sm[r.studentId]).sort((a, b) => { const A = sm[a.studentId], B = sm[b.studentId]; return A.grade - B.grade || A.klass - B.klass || A.seat - B.seat; });
        const avg = rows.length ? (rows.reduce((a, r) => a + r.score / r.total, 0) / rows.length * 100).toFixed(1) : '—';
        const qRate = x.questions.map((q, i) => rows.length ? Math.round(rows.filter(r => r.answers[i] === q.answer).length / rows.length * 100) : 0);
        box.innerHTML = `<h1>${esc(x.title)}</h1>
          <div class="grid g3"><div class="card center"><div class="muted small">受けた人</div><div class="result-big" style="color:var(--navy)">${rows.length}<span style="font-size:20px">/${students.length}人</span></div></div>
            <div class="card center"><div class="muted small">平均正答率</div><div class="result-big">${avg}<span style="font-size:20px">%</span></div></div>
            <div class="card center"><div class="muted small">満点</div><div class="result-big" style="color:var(--mint)">${rows.filter(r => r.score === r.total).length}<span style="font-size:20px">人</span></div></div></div>
          <h2 style="margin-top:20px">問題ごとの正答率</h2>
          <div class="table-wrap"><table><thead><tr><th>#</th><th>問題</th><th>正解</th><th style="width:30%">正答率</th></tr></thead><tbody>
            ${x.questions.map((q, i) => `<tr><td class="num">${i + 1}</td><td>${esc(q.q)}</td><td class="num"><b>${esc(q.answer)}</b></td><td><div class="row"><div class="bar" style="flex:1"><i style="width:${qRate[i]}%"></i></div><b>${qRate[i]}%</b></div></td></tr>`).join('')}</tbody></table></div>
          <div class="row between" style="margin-top:20px"><h2 style="margin:0">一人ひとりの結果</h2><button class="btn ghost small" data-csv>CSVで保存</button></div>
          <div class="table-wrap" style="margin-top:8px"><table><thead><tr><th>番号</th><th>なまえ</th><th class="num">点数</th>${x.questions.map((q, i) => `<th class="num">${i + 1}</th>`).join('')}<th>時刻</th></tr></thead><tbody>
            ${rows.map(r => { const s = sm[r.studentId]; return `<tr><td>${esc(UI.seatLabel(s))}</td><td><b>${esc(s.kana)}</b></td><td class="num"><b>${r.score}/${r.total}</b></td>
              ${x.questions.map((q, i) => `<td class="num ${r.answers[i] === q.answer ? 'ok' : 'ng'}">${r.answers[i] === q.answer ? '○' : esc(r.answers[i] ?? '—')}</td>`).join('')}<td class="small">${UI.dt(r.submittedAt)}</td></tr>`; }).join('') || `<tr><td colspan="${4 + x.questions.length}" class="muted">まだ回答がありません。${x.open ? '' : '「出題する」をONにすると、生徒の画面にテストが出ます。'}</td></tr>`}
          </tbody></table></div>`;
        box.querySelector('[data-csv]').onclick = () => UI.downloadCsv(`${x.title}_結果.csv`, [['学年', '組', '番号', 'なまえ', '点数', '満点', ...x.questions.map((q, i) => `問${i + 1}`), '提出時刻'],
          ...rows.map(r => { const s = sm[r.studentId]; return [s.grade, s.klass, s.seat, s.kana, r.score, r.total, ...x.questions.map((q, i) => r.answers[i] ?? ''), UI.dt(r.submittedAt)]; })]);
      }
      await load(); APP.every(4000, () => load().catch(() => {}));
    }

    function editor() {
      const box = $('#tbody');
      const qs = JSON.parse(JSON.stringify(x.questions));
      const draw = () => {
        box.innerHTML = `<div class="card stack"><label class="field"><span>テストの名前</span><input type="text" id="ttl" value="${esc(x.title)}"></label>
          ${qs.map((q, i) => `<div class="card flat stack" data-i="${i}"><div class="row between"><b>問${i + 1}</b><div class="row">
              <select data-type style="width:auto;min-height:44px"><option value="ox" ${q.type === 'ox' ? 'selected' : ''}>○×</option><option value="choice" ${q.type === 'choice' ? 'selected' : ''}>選択式</option></select>
              <button class="btn ghost small" data-up ${i ? '' : 'disabled'}>↑</button><button class="btn ghost small" data-del>削除</button></div></div>
            <textarea data-q style="min-height:70px">${esc(q.q)}</textarea>
            ${q.type === 'choice' ? `<label class="field"><span class="small">選択肢（1行に1つ）</span><textarea data-opts style="min-height:90px">${esc(q.options.join('\n'))}</textarea></label>` : ''}
            <div class="row"><span class="small"><b>正解：</b></span>${(q.type === 'ox' ? ['○', '×'] : q.options).map(o => `<button class="choice" data-ans="${esc(o)}" aria-pressed="${q.answer === o}">${esc(o)}</button>`).join('')}</div>
            <label class="field"><span class="small">解説（答え合わせで表示・任意）</span><input type="text" data-ex value="${esc(q.explain || '')}"></label></div>`).join('')}
          <div class="row between"><button class="btn ghost" data-add>＋ 問題を追加</button><div class="row"><button class="btn coral ghost" data-remove>このテストを消す</button><button class="btn mint" data-save>保存する</button></div></div></div>`;
        $$('[data-i]', box).forEach(el => { const i = +el.dataset.i, q = qs[i];
          el.querySelector('[data-q]').oninput = e => q.q = e.target.value;
          el.querySelector('[data-ex]').oninput = e => q.explain = e.target.value;
          el.querySelector('[data-type]').onchange = e => { q.type = e.target.value; q.options = q.type === 'ox' ? ['○', '×'] : (q.options?.length > 2 ? q.options : ['ア', 'イ', 'ウ']); q.answer = q.options[0]; draw(); };
          el.querySelector('[data-opts]')?.addEventListener('change', e => { q.options = e.target.value.split('\n').map(s => s.trim()).filter(Boolean); if (!q.options.includes(q.answer)) q.answer = q.options[0]; draw(); });
          el.querySelectorAll('[data-ans]').forEach(b => b.onclick = () => { q.answer = b.dataset.ans; draw(); });
          el.querySelector('[data-del]').onclick = () => { qs.splice(i, 1); draw(); };
          el.querySelector('[data-up]').onclick = () => { [qs[i - 1], qs[i]] = [qs[i], qs[i - 1]]; draw(); };
        });
        box.querySelector('[data-add]').onclick = () => { qs.push({ q: '', type: 'ox', options: ['○', '×'], answer: '○' }); draw(); };
        box.querySelector('[data-save]').onclick = async e => {
          if (qs.some(q => !q.q.trim())) return toast('問題文が空の問題があります。', true);
          busy(e.target, true);
          try { x = { ...x, ...(await S.call('save_test', { id, title: $('#ttl').value.trim() || 'テスト', questions: qs })) }; toast('保存しました。'); }
          catch (er) { APP.fail(er); } finally { busy(e.target, false); }
        };
        box.querySelector('[data-remove]').onclick = async () => { if (await confirmBox('テストを消す', 'このテストと、生徒の結果をすべて消します。', '消す')) { await S.call('delete_test', { id }); APP.go('t/tests'); } };
      };
      draw();
    }
    show();
  }

  /* ---------- 設定 ---------- */
  async function settings() {
    const t = await me();
    main().innerHTML = `${tabs('t/settings')}
      <div class="grid g2">
        <section class="card stack"><h2>アカウント</h2>
          <table><tbody><tr><th>学校</th><td>${esc(t.schoolName)}（${levelName(t.level)}${t.pref ? '・' + esc(t.pref) : ''}）</td></tr><tr><th>学校ID</th><td><b>${esc(t.schoolId)}</b><br><span class="small muted">同じ学校の先生の登録用（ログインには使わない）</span></td></tr>
          <tr><th>教師ID</th><td><b>${esc(t.id)}</b><br><span class="small muted">ログイン用・生徒のクラスコード</span></td></tr><tr><th>印刷</th><td>${t.printsUsed} / ${t.printQuota} 回</td></tr></tbody></table>
          <label class="field"><span>表示名</span><input type="text" id="nm" value="${esc(t.name)}" maxlength="40"></label><button class="btn ghost" data-name>表示名を保存</button>${guideLink()}</section>
        <section class="card stack"><h2>パスワードの変更</h2>
          <label class="field"><span>今のパスワード</span><input type="password" id="pw0" autocomplete="current-password"></label>
          <label class="field"><span>新しいパスワード（8文字以上）</span><input type="password" id="pw1" autocomplete="new-password"></label>
          <label class="field"><span>新しいパスワード（確認）</span><input type="password" id="pw2" autocomplete="new-password"></label>
          <button class="btn" data-pw>変更する</button></section>
        <section class="card stack"><h2>チラシ制作AIスタジオ</h2>
          <label class="toggle"><input type="checkbox" id="gw" ${t.settings.geminiWeb ? 'checked' : ''}><span class="sw"></span>生徒が自分の端末で Gemini を開くボタンを出す</label>
          <p class="small muted">学校のGoogleアカウント（Google Workspace for Education）で生徒がGeminiを使える場合だけONにしてください。OFFのときは、生徒は「先生に送る」だけになり、生成は先生が行います（小学校はOFFがおすすめ）。</p>
          <a class="btn ghost" href="#/t/studio">Geminiの接続設定へ</a></section>
      </div>`;
    $('[data-name]').onclick = async () => { try { remember(await S.call('teacher_update', { name: $('#nm').value.trim() })); toast('保存しました。'); } catch (e) { APP.fail(e); } };
    ['#pw0', '#pw1', '#pw2'].forEach(s2 => window.AIBO_IDS.attachPw($(s2))); bindGuide();
    $('[data-pw]').onclick = async () => {
      if ($('#pw1').value.length < 8) return toast('新しいパスワードは8文字以上にしてください。', true);
      if ($('#pw1').value !== $('#pw2').value) return toast('確認用のパスワードが一致しません。', true);
      try { await S.call('change_password', { current: $('#pw0').value, next: $('#pw1').value }); toast('パスワードを変更しました。'); $('#pw0').value = $('#pw1').value = $('#pw2').value = ''; } catch (e) { APP.fail(e); }
    };
    $('#gw').onchange = async e => { try { remember(await S.call('teacher_update', { settings: { geminiWeb: e.target.checked } })); toast('保存しました。'); } catch (er) { APP.fail(er); } };
  }

  return { register, login, materials, unit, classroom, tests, test, settings, me, remember, tabs, joinUrl, current: () => T };
})();
