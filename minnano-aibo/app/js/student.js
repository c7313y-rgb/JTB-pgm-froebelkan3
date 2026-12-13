/* 生徒の画面：参加・ホーム・ワークシート・テスト ／ 回答の表示・採点（先生と共通） */
window.QA = (() => {
  const norm = s => String(s ?? '').replace(/\s|　/g, '').replace(/[＃#]/g, '＃').replace(/年$/, '');
  const filled = (q, v) => {
    if (v == null) return false;
    if (Array.isArray(v)) return v.some(x => x != null && String(x).trim() !== '');
    return String(v).trim() !== '';
  };
  function text(q, v) {
    if (!filled(q, v)) return '';
    switch (q.t) {
      case 'fields': return q.fields.map((f, i) => v[i] ? (q.fields.length > 1 ? `${f}：` : '') + v[i] : '').filter(Boolean).join(' ／ ');
      case 'sort': return q.items.map(([k], i) => `${k}→${v[i] ?? '？'}`).join('　');
      case 'fill': return (v || []).map((x, i) => `(${i + 1})${x ?? '？'}`).join(' ');
      case 'multi': return (v || []).join('・');
      case 'scale': return q.items.map((it, i) => `${i + 1}:${v[i] ?? '—'}`).join(' ');
      default: return String(v);
    }
  }
  // 正答がある問題は 0〜1 の点数、ない問題は null
  function score(q, v) {
    if (!filled(q, v)) return null;
    if (q.t === 'sort' || q.t === 'fill') return q.key.filter((k, i) => v[i] === k).length / q.key.length;
    if (q.t === 'multi') { const a = new Set(v), b = new Set(q.key); return [...b].filter(x => a.has(x)).length === b.size && a.size === b.size ? 1 : [...b].filter(x => a.has(x)).length / Math.max(a.size, b.size); }
    if (q.t === 'fields' && q.key) return q.key.filter((k, i) => norm(v[i]).includes(norm(k))).length / q.key.length;
    return null;
  }
  function breakdown(q, vals) {
    if (q.t !== 'sort' && q.t !== 'fill') return '';
    const labels = q.t === 'sort' ? q.items.map(([k]) => k) : q.key.map((_, i) => `(${i + 1})`);
    return `<div class="row small">${labels.map((l, i) => { const n = vals.filter(v => v && v[i] != null).length; const ok = vals.filter(v => v && v[i] === q.key[i]).length;
      return `<span class="pill ${n && ok / n >= .7 ? 'done' : 'sent'}">${UI.esc(l)} 正解「${UI.esc(q.key[i])}」 ${n ? Math.round(ok / n * 100) : 0}%</span>`; }).join('')}</div>`;
  }
  // 入力欄をつくる（生徒用）
  function render(q, v, k) {
    const { esc, rich } = UI;
    const name = `${q.id}`;
    switch (q.t) {
      case 'fields': return `<div class="fields ${q.short ? '' : 'long'}">${q.fields.map((f, i) => q.short || q.fields.length > 3
        ? `<label><span>${esc(f)}</span><input type="text" data-k="${name}" data-i="${i}" value="${esc(v?.[i] ?? '')}" maxlength="200"></label>`
        : `<label><span>${esc(f)}</span><textarea data-k="${name}" data-i="${i}" maxlength="600" style="min-height:70px">${esc(v?.[i] ?? '')}</textarea></label>`).join('')}</div>`;
      case 'free': return `<textarea data-k="${name}" maxlength="1500" placeholder="ここに書こう">${esc(v ?? '')}</textarea>`;
      case 'sort': return q.items.map(([key, txt], i) => `<div class="sort-item"><span><span class="k">${esc(key)}</span>　${esc(txt)}</span>
        <div class="choices" role="group" aria-label="${esc(key)}">${q.cats.map(c => `<button type="button" class="choice" data-k="${name}" data-i="${i}" data-v="${esc(c)}" aria-pressed="${v?.[i] === c}">${esc(c)}</button>`).join('')}</div></div>`).join('');
      case 'fill': { let n = 0;
        return `<p class="fill-text">${esc(q.text).replace(/［(\d)］/g, () => { const i = n++; return `<select data-k="${name}" data-i="${i}" aria-label="（${i + 1}）"><option value="">（${i + 1}）えらぶ</option>${q.bank.map(b => `<option ${v?.[i] === b ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>`; })}</p>`; }
      case 'multi': return `<p class="small muted">${q.pick}つ選ぼう</p><div class="stack">${q.options.map(([key, txt]) => `<button type="button" class="choice" style="text-align:left;width:100%;border-radius:16px" data-k="${name}" data-m="${esc(key)}" aria-pressed="${(v || []).includes(key)}"><b>${esc(key)}</b>　${esc(txt)}</button>`).join('')}</div>`;
      case 'scale': return `<div class="table-wrap"><table class="scale"><thead><tr><th></th>${q.levels.map(l => `<th>${esc(l)}</th>`).join('')}</tr></thead><tbody>
        ${q.items.map((it, i) => `<tr><td>${esc(it)}</td>${q.levels.map(l => `<td><input type="radio" name="${name}-${i}" data-k="${name}" data-i="${i}" value="${esc(l)}" ${v?.[i] === l ? 'checked' : ''} aria-label="${esc(it)}：${esc(l)}"></td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    }
    return '';
  }
  // 画面の入力から値を集める
  function read(q, box, prev) {
    const els = [...box.querySelectorAll(`[data-k="${q.id}"]`)];
    switch (q.t) {
      case 'free': return els[0].value;
      case 'fields': return els.map(e => e.value);
      case 'fill': return els.map(e => e.value || null);
      case 'sort': { const out = q.items.map(() => null); els.forEach(e => { if (e.getAttribute('aria-pressed') === 'true') out[+e.dataset.i] = e.dataset.v; }); return out; }
      case 'multi': return els.filter(e => e.getAttribute('aria-pressed') === 'true').map(e => e.dataset.m);
      case 'scale': { const out = q.items.map(() => null); els.forEach(e => { if (e.checked) out[+e.dataset.i] = e.value; }); return out; }
    }
    return prev;
  }
  return { text, score, filled, breakdown, render, read };
})();

window.STUDENT = (() => {
  const { $, $$, esc, rich, plain, toast, busy } = UI;
  const S = window.AIBO_STORE, C = window.AIBO_CONTENT;
  const main = () => $('#main');
  const stampFor = n => ['🌟', '🚀', '🎖️', '🏆', '💎'][n % 5];

  /* ---------- 参加（ログイン） ---------- */
  async function join(code, next) {
    const w = APP.who();
    const ID = window.AIBO_IDS;
    if (code) code = ID.normId(code);
    if (w?.role === 'student' && (!code || code === w.teacherId)) return APP.go(next === 'studio' ? 'studio' : 's');
    let codeErr = '';
    let room = null;
    const opts = (from, to, sel) => Array.from({ length: to - from + 1 }, (_, i) => from + i).map(n => `<option ${n === sel ? 'selected' : ''}>${n}</option>`).join('');
    const draw = () => {
      main().innerHTML = `<section class="card" style="max-width:620px;margin:auto">
        ${UI.robo(room ? `<b>${esc(room.schoolName)}</b>のクラスに参加するよ！` : 'こんにちは！先生のQRコードを読みとるか、クラスコードを入れてね。')}
        <form class="form" id="join" novalidate>
          ${room ? `<input type="hidden" name="code" value="${esc(room.code)}">` : `
          <label class="field"><span>① クラスコード <button type="button" class="link-btn small" data-guide>クラスコードって？</button></span><input type="text" name="code" placeholder="例：T-AB23CD" inputmode="email" value="${esc(code || '')}">
            <small>先生の画面や紙にある「T-」ではじまる8文字。<b>パスワードはいらないよ。</b></small></label>`}
          <div class="field"><span>${room ? '①' : '②'} 学年・組・番号</span>
            <div class="seat">
              <label>学年<select name="grade">${opts(1, room?.level === 'junior' ? 3 : 6, room?.level === 'junior' ? 1 : 5)}</select></label>
              <label>組<select name="klass">${opts(1, 12, 1)}</select></label>
              <label>番号<select name="seat">${opts(1, 45, 1)}</select></label>
            </div></div>
          <label class="field"><span>${room ? '②' : '③'} なまえ（カタカナ）</span><input type="text" name="kana" placeholder="例：ミライ　タロウ" autocomplete="off" maxlength="30">
            <small>ひらがなで入れても、カタカナに直るよ。</small></label>
          <p class="err" role="alert">${esc(codeErr)}</p>
          <button class="btn sun big block" type="submit">はじめる！</button>
        </form>
        ${S.live ? '' : `<p class="note sun small" style="margin-top:14px"><b>体験モード</b>：このブラウザで先生が発行したクラスにだけ参加できます。ほかのタブレットから参加するには「本番モード」の設定が必要です。</p>`}</section>`;
      const f = $('#join');
      f.kana.addEventListener('blur', () => { f.kana.value = UI.toKana(f.kana.value); });
      if (f.code.type !== 'hidden') window.AIBO_IDS.attachIdHint(f.code, 'class');
      $('[data-guide]')?.addEventListener('click', () => UI.idGuide('student'));
      f.onsubmit = async e => {
        e.preventDefault(); f.kana.value = UI.toKana(f.kana.value);
        const err = f.querySelector('.err'); err.textContent = '';
        const v = Object.fromEntries(new FormData(f));
        v.code = ID.normId(v.code); if (f.code.type !== 'hidden') f.code.value = v.code;
        if (!v.code) return err.textContent = 'クラスコードを入れてね。';
        const k = ID.kind(v.code);
        if (k.kind !== 'teacher') { const m = ID.message('class', k); err.innerHTML = m ? m[1] : 'クラスコードは「T-」ではじまる8文字だよ。'; return f.code.focus?.(); }
        if (!v.kana) return err.textContent = 'なまえを入れてね（カタカナ）。';
        if (!ID.isKana(v.kana)) return err.textContent = 'なまえはカタカナで入れてね（漢字・ローマ字は使えないよ）。';
        const btn = f.querySelector('[type=submit]'); busy(btn, true, 'さんかしています…');
        try {
          const r = await S.call('student_join', { code: v.code, grade: +v.grade, klass: +v.klass, seat: +v.seat, kana: v.kana });
          S.who.set({ ...(S.who.get() || {}), role: 'student', teacherId: r.student.teacherId, studentId: r.student.id, schoolId: r.student.schoolId,
            grade: r.student.grade, klass: r.student.klass, seat: r.student.seat, kana: r.student.kana, schoolName: r.room.schoolName, level: r.room.level });
          UI.confetti(40); toast(`${r.student.kana} さん、ようこそ！`);
          APP.go(next === 'studio' ? 'studio' : 's');
        } catch (e2) { err.textContent = e2.message; busy(btn, false); }
      };
    };
    if (code) { try { room = await S.call('room_info', { code }); } catch (e) { codeErr = e.message; } }
    draw();
  }

  /* ---------- 生徒のホーム ---------- */
  async function home() {
    const [room, answers] = await Promise.all([S.call('student_room'), S.call('my_answers')]);
    const w = APP.who();
    const amap = Object.fromEntries(answers.map(a => [a.unit, a]));
    const open = room.open.map(id => C.unit(id)).filter(Boolean);
    const doneN = answers.filter(a => a.done).length;
    const tests = room.tests.filter(t => !t.done);
    main().innerHTML = `
      ${UI.robo(`<b>${esc(w.kana)}</b> さん、今日もいっしょにがんばろう！ ${doneN ? `これまでに <b>${doneN}こ</b> のセクションをクリアしたよ。` : ''}`)}
      ${doneN ? `<div class="stickers" style="margin:-4px 0 16px">${answers.filter(a => a.done).map((a, i) => `<span class="sticker">${stampFor(i)} ${esc(C.unit(a.unit)?.ws.no || '')}${esc(C.unit(a.unit)?.label || '')}</span>`).join('')}</div>` : ''}
      <div class="grid g2" style="margin-bottom:22px">
        ${tests.length ? `<a class="big-link test" href="#/s/test/${tests[0].id}"><span class="em">✅</span><span>テストがあるよ！<br><small>${esc(tests[0].title)}</small></span></a>` : ''}
        <a class="big-link studio" href="#/studio"><span class="em">🎨</span><span>チラシ制作AIスタジオ<br><small>生成AIといっしょにチラシをつくろう</small></span></a>
      </div>
      <h2>先生が出したワークシート</h2>
      ${open.length ? `<div class="student-units">${open.map(u => { const k = u.sec ? u.sec.no : 'r'; const a = amap[u.id];
        return `<a class="s-unit bd-${k}" href="#/s/unit/${u.id}"><span class="lbl c-${k}">${esc(u.ws.no)} ${esc(u.label)}</span><b>${rich(u.title)}</b>
          <span class="small muted">${a ? (a.done ? 'クリア！見直しもできるよ' : 'つづきから書けるよ') : 'まだはじめていないよ'}</span>${a?.done ? `<span class="stamp">${stampFor(1)}</span>` : ''}</a>`; }).join('')}</div>`
        : UI.empty('先生がワークシートを出すまで、ちょっと待ってね。<br>（このページは自動で新しくなります）')}
      ${room.tests.some(t => t.done) ? `<h2 style="margin-top:24px">おわったテスト</h2><div class="row">${room.tests.filter(t => t.done).map(t => `<span class="sticker">✅ ${esc(t.title)}</span>`).join('')}</div>` : ''}`;
    // 先生が配ったら自動で表示が増える
    APP.resetTimers();
    const sig = JSON.stringify([room.open, room.tests.map(t => t.id + t.done)]);
    APP.every(6000, async () => { try { const r = await S.call('student_room'); if (JSON.stringify([r.open, r.tests.map(t => t.id + t.done)]) !== sig) home(); } catch { } });
  }

  /* ---------- ワークシート ---------- */
  async function unit(id) {
    const u = C.unit(id); if (!u) throw new Error('ワークシートが見つかりません。');
    const [room, answers] = await Promise.all([S.call('student_room'), S.call('my_answers')]);
    if (!room.open.includes(id)) { toast('このワークシートは今は閉じています。'); return APP.go('s'); }
    const prev = answers.find(a => a.unit === id);
    const data = prev ? { ...prev.data } : {};
    let done = prev?.done || false;
    const k = u.sec ? u.sec.no : 'r';
    main().innerHTML = `
      <a href="#/s">← もどる</a>
      <div class="unit-hero c-${k}" style="margin-top:8px"><div><span class="badge">${esc(u.ws.no)} ${esc(u.ws.title)}｜${esc(u.label)}</span><h1>${rich(u.title)}</h1></div></div>
      <section class="card read stack bd-${k}" style="border-left-width:8px">
        <h2>📖 まとめ（読もう）</h2>
        ${u.sec ? u.sec.summary.map(p => `<p>${rich(p)}</p>`).join('') : `<ol>${u.ws.review.points.map(p => `<li style="margin:.4em 0">${esc(p)}</li>`).join('')}</ol>`}
        ${u.sec ? `<div class="illust" id="illust"></div>` : ''}
        ${u.sec && u.sec.no === 1 ? `<div class="note warn small"><b>生成ＡＩを使う前に確認しよう</b><ol style="margin:.3em 0 0">${u.ws.rules.map(r => `<li>${rich(r)}</li>`).join('')}</ol></div>` : ''}
      </section>
      ${UI.robo('読めたら、下の問題に答えよう。答えは<b>自動で先生にとどく</b>よ。答えがひとつじゃない問題もあるから、自分の言葉で書いてね！')}
      <form id="ws" onsubmit="return false">
        ${u.questions.map((q, i) => `<section class="card q bd-${k}" style="margin-top:30px" data-q="${q.id}"><span class="qn c-${k}">${i + 1}</span>
          <h3>${rich(q.q)}</h3>${q.note ? `<p class="noteline">※${esc(q.note)}</p>` : ''}${QA.render(q, data[q.id], k)}</section>`).join('')}
      </form>
      <div class="savebar"><span class="st" id="st">${prev ? '✓ 保存ずみ' : '書いたら自動で保存されるよ'}</span>
        <span class="progress-dots" aria-hidden="true">${u.questions.map(q => `<i data-dot="${q.id}"></i>`).join('')}</span>
        <button class="btn sun" id="done">${done ? '✓ クリアずみ（もう一度送る）' : 'できた！先生に出す'}</button></div>`;
    if (u.sec) UI.fillIllust($('#illust'), u.ws.id, u.sec.illust);
    const box = $('#ws');
    const dots = () => u.questions.forEach(q => $(`[data-dot="${q.id}"]`)?.classList.toggle('on', QA.filled(q, data[q.id])));
    dots();
    let timer = null, saving = Promise.resolve();
    const stx = v => { const el = $('#st'); if (el) el.textContent = v; };
    const save = (final = false) => {
      clearTimeout(timer);
      stx('ほぞん中…');
      saving = saving.catch(() => {}).then(() => S.call('save_answer', { unit: id, data, done: final || done }))
        .then(() => { stx(`✓ 先生にとどいたよ（${UI.dt(new Date())}）`); })
        .catch(e => { stx('⚠ 保存できなかったよ。もう一度ためしてね'); toast(e.message, true); throw e; });
      return saving;
    };
    const changed = q => { data[q.id] = QA.read(q, box, data[q.id]); dots(); clearTimeout(timer); stx('…'); timer = setTimeout(save, 900); };
    u.questions.forEach(q => {
      const sec = box.querySelector(`[data-q="${q.id}"]`);
      sec.addEventListener('input', () => changed(q));
      sec.addEventListener('change', () => changed(q));
      sec.addEventListener('click', e => {
        const b = e.target.closest('button.choice'); if (!b) return;
        if (q.t === 'sort') sec.querySelectorAll(`[data-i="${b.dataset.i}"]`).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        if (q.t === 'multi') { const on = b.getAttribute('aria-pressed') === 'true'; const cnt = sec.querySelectorAll('[aria-pressed=true]').length;
          if (!on && cnt >= q.pick) return toast(`${q.pick}つまで選べるよ。ほかのボタンをもう一度おすと外せるよ。`);
          b.setAttribute('aria-pressed', String(!on)); }
        b.classList.add('pop'); setTimeout(() => b.classList.remove('pop'), 500);
        changed(q);
      });
    });
    $('#done').onclick = async e => {
      const empty = u.questions.filter(q => !QA.filled(q, data[q.id])).length;
      if (empty && !(await UI.confirmBox('まだ書いていない問題があるよ', `${empty}問がまだ空いています。このまま先生に出しますか？（あとから書きたすこともできるよ）`, '出す'))) return;
      busy(e.target, true);
      try { done = true; await save(true); UI.confetti(); toast('クリア！先生に出したよ 🎉');
        e.target.innerHTML = '✓ クリアずみ（もう一度送る）';
        const correct = u.questions.map(q => QA.score(q, data[q.id])).filter(x => x != null);
        if (correct.length) { const r = Math.round(correct.reduce((a, b) => a + b, 0) / correct.length * 100);
          UI.modal('クリア！', `<div class="center"><div class="result-big">${stampFor(2)}</div><p>答えが決まっている問題の正答率は <b>${r}%</b> だったよ。</p>${UI.robo(r >= 80 ? 'すごい！よく読めているね。' : 'まとめをもう一度読んで、見直してみよう！')}<a class="btn sun" href="#/s" data-close>ホームにもどる</a></div>`); }
      } catch { done = false; } finally { busy(e.target, false); }
    };
    APP.cleanup = [() => { if (timer) { clearTimeout(timer); save(); } }];
  }

  /* ---------- テスト ---------- */
  async function test(id) {
    const room = await S.call('student_room');
    const x = room.tests.find(t => t.id === id);
    if (!x) { toast('このテストは今は受けられないよ。'); return APP.go('s'); }
    if (x.done) { toast('このテストはもう出したよ。'); return APP.go('s'); }
    const ans = x.questions.map(() => null); let i = 0;
    const draw = () => {
      const q = x.questions[i];
      main().innerHTML = `<a href="#/s">← もどる</a>
        <section class="card stack" style="max-width:760px;margin:10px auto">
          <div class="row between"><h2 style="margin:0">${esc(x.title)}</h2><span class="pill">${i + 1} / ${x.questions.length}</span></div>
          <div class="bar"><i style="width:${(i + 1) / x.questions.length * 100}%"></i></div>
          <div class="quiz-q"><h3 style="font-size:22px">${esc(q.q)}</h3>
            <div class="quiz-opts ${q.type === 'ox' ? 'ox' : ''}">${q.options.map(o => `<button class="choice" data-o="${esc(o)}" aria-pressed="${ans[i] === o}">${esc(o)}</button>`).join('')}</div></div>
          <div class="row between"><button class="btn ghost" data-prev ${i ? '' : 'disabled'}>← まえ</button>
            ${i < x.questions.length - 1 ? `<button class="btn" data-next ${ans[i] ? '' : 'disabled'}>つぎ →</button>` : `<button class="btn coral" data-submit ${ans.every(Boolean) ? '' : 'disabled'}>こたえを出す</button>`}</div>
        </section>`;
      $$('[data-o]').forEach(b => b.onclick = () => { ans[i] = b.dataset.o; if (i < x.questions.length - 1) { i++; } draw(); });
      $('[data-prev]').onclick = () => { i--; draw(); };
      $('[data-next]')?.addEventListener('click', () => { i++; draw(); });
      $('[data-submit]')?.addEventListener('click', async e => {
        busy(e.target, true);
        try {
          const r = await S.call('submit_test', { testId: id, answers: ans });
          if (r.score === r.total) UI.confetti(120); else UI.confetti(30);
          main().innerHTML = `<section class="card center stack" style="max-width:760px;margin:auto"><h1>けっか</h1><div class="result-big">${r.score}<span style="font-size:28px"> / ${r.total}</span></div>
            ${UI.robo(r.score === r.total ? 'ぜんぶ正解！すばらしい！' : r.score / r.total >= .7 ? 'よくできました！まちがえたところを見直そう。' : 'まとめをもう一度読んでみよう。きっとわかるよ！')}
            <div class="table-wrap" style="text-align:left"><table><tbody>${x.questions.map((q, j) => `<tr><td class="${r.detail[j].ok ? 'ok' : 'ng'}">${r.detail[j].ok ? '○' : '×'}</td><td>${esc(q.q)}${r.detail[j].ok ? '' : `<br><span class="small">正解：<b>${esc(r.detail[j].answer)}</b>${r.detail[j].explain ? '　' + esc(r.detail[j].explain) : ''}</span>`}</td></tr>`).join('')}</tbody></table></div>
            <a class="btn sun big" href="#/s">ホームにもどる</a></section>`;
        } catch (er) { APP.fail(er); busy(e.target, false); }
      });
    };
    draw();
  }
  return { join, home, unit, test };
})();
