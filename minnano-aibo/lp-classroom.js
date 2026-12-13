/* LP：教師IDの発行（教材アプリと同じ保存先に登録）と、教材アプリへの導線 */
(() => {
  'use strict';
  const S = window.AIBO_STORE, ID = window.AIBO_IDS;
  if (!S || !ID) return;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const prefs = '北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県'.split(' ');

  const dlg = document.createElement('dialog');
  dlg.id = 'tid-dialog'; dlg.className = 'tid-dialog'; dlg.setAttribute('aria-labelledby', 'tid-title');
  dlg.innerHTML = `<button class="tid-close" type="button" aria-label="閉じる">×</button><div id="tid-body"></div>`;
  document.body.appendChild(dlg);

  function form() {
    $('#tid-body').innerHTML = `
      <p class="eyebrow">TEACHER ID</p><h2 id="tid-title">教師IDを発行する</h2>
      <p class="tid-lead">授業で使う<b>教材アプリ</b>のログインIDです。発行した教師IDと、ここで決めるパスワードでログインします。<br><span class="tid-note">※ このページの「無料体験」のアカウント（メールアドレスでログイン）とは別のIDです。</span>${S.live ? '' : '<br><span class="tid-demo">※ 現在は体験モードです（データはこのブラウザ内だけに保存されます）。</span>'}</p>
      <form id="tid-form" novalidate>
        <label>学校ID（同じ学校の先生が登録済みの場合だけ。はじめての学校は空のまま）<input name="schoolId" placeholder="例：S-AB23CD" inputmode="email"></label>
        <div id="tid-school">
          <label>学校名 <em>必須</em><input name="schoolName" maxlength="60" placeholder="例：みらい市立みらい小学校"></label>
          <div class="tid-2"><label>校種 <em>必須</em><select name="level"><option value="">選択してください</option><option value="elementary">小学校（高学年）</option><option value="junior">中学校</option></select></label>
          <label>都道府県<select name="pref"><option value="">選択してください</option>${prefs.map(p => `<option>${p}</option>`).join('')}</select></label></div>
        </div>
        <div class="tid-2"><label>先生のお名前（表示用）<input name="teacherName" maxlength="40" placeholder="例：山田 先生"></label>
        <label>メールアドレス<input name="email" type="email" maxlength="120" autocomplete="email"></label></div>
        <div class="tid-2"><label>教材アプリのパスワード（8文字以上） <em>必須</em><input name="password" type="password" autocomplete="new-password"></label>
        <label>パスワード（確認） <em>必須</em><input name="password2" type="password" autocomplete="new-password"></label></div>
        <label class="tid-check"><input type="checkbox" name="agree"> 教職員として利用し、児童生徒の個人情報（氏名など）を必要な範囲だけ入力することに同意します。</label>
        <p class="tid-err" role="alert"></p>
        <button class="btn large" type="submit">教師IDを発行する</button>
      </form>
      <p class="tid-foot">すでにお持ちの方は <a href="app/#/login">教材アプリにログイン</a></p>`;
    const f = $('#tid-form');
    ID.attachIdHint(f.schoolId, 'school'); ID.attachPw(f.password); ID.attachPw(f.password2);
    const syncSchool = () => { $('#tid-school').hidden = ID.kind(f.schoolId.value).kind === 'school'; };
    f.schoolId.addEventListener('input', syncSchool); f.schoolId.addEventListener('blur', syncSchool);
    f.onsubmit = async e => {
      e.preventDefault(); const err = $('.tid-err'); err.textContent = '';
      const v = Object.fromEntries(new FormData(f));
      v.schoolId = ID.normId(v.schoolId); f.schoolId.value = v.schoolId;
      if (v.schoolId && ID.kind(v.schoolId).kind !== 'school') { const m = ID.message('school', ID.kind(v.schoolId)); err.innerHTML = m ? m[1] : '学校IDは「S-」ではじまる8文字です。'; return; }
      if (!v.schoolId && !v.schoolName.trim()) return err.textContent = '学校名を入力してください。';
      if (!v.schoolId && !v.level) return err.textContent = '校種を選択してください。';
      if (v.password.length < 8) return err.textContent = 'パスワードは8文字以上にしてください。';
      if (v.password !== v.password2) return err.textContent = '確認用のパスワードが一致しません。';
      if (!f.agree.checked) return err.textContent = '同意のチェックをお願いします。';
      const btn = f.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = '発行中…';
      try {
        const r = await S.call('register_teacher', { schoolId: v.schoolId, schoolName: v.schoolName, level: v.level, pref: v.pref, teacherName: v.teacherName, email: v.email, password: v.password });
        const t = r.teacher;
        S.who.set({ ...(S.who.get() || {}), role: 'teacher', teacherId: t.id, schoolId: t.schoolId, schoolName: t.schoolName, name: t.name, level: t.level });
        done(r);
      } catch (x) { err.textContent = x.message; btn.disabled = false; btn.textContent = '教師IDを発行する'; }
    };
  }
  function done(r) {
    $('#tid-body').innerHTML = `<p class="eyebrow">COMPLETE</p><h2 id="tid-title">教師IDを発行しました</h2>
      <p class="tid-lead">次からは<b>教師ID</b>とパスワードで教材アプリにログインします。メモしておいてください。</p>
      <div class="tid-ids"><div><small>教師ID（ログイン用・生徒には「クラスコード」として伝える）</small><strong>${esc(r.teacherId)}</strong></div><div><small>学校ID（同じ学校の先生の登録用・ログインには使わない）</small><strong>${esc(r.schoolId)}</strong></div></div>
      <p class="tid-note">パスワードは表示しません。生徒に伝えるのはクラスコード（＝教師ID）だけです。このページの「無料体験」のアカウントとは別です。</p>
      <div class="tid-actions"><button class="btn outline" type="button" id="tid-copy">IDをコピー</button><a class="btn large" href="app/#/t">教材アプリをはじめる →</a></div>`;
    $('#tid-copy').onclick = () => navigator.clipboard?.writeText(`【みんなの生成AI 教材アプリ】\n教師ID（ログイン用・生徒のクラスコード）: ${r.teacherId}\n学校ID（同じ学校の先生の登録用・ログインには使わない）: ${r.schoolId}\nパスワード: 発行時に決めたもの（生徒には伝えない）\nアプリ: ${new URL('app/', location.href).href}`).then(() => { $('#tid-copy').textContent = 'コピーしました'; });
  }
  const open = () => { form(); dlg.showModal(); setTimeout(() => dlg.querySelector('input')?.focus(), 50); };
  dlg.querySelector('.tid-close').onclick = () => dlg.close();
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  document.addEventListener('click', e => { const b = e.target.closest('[data-teacher-id]'); if (b) { e.preventDefault(); open(); } });
  if (/[?&]teacher-id=1/.test(location.search)) open();
})();
