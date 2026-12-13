/*
 * ID・パスワードの入力をやさしくする部品（教材アプリと LP の両方で使います）
 *  ・日本語入力のままでも通るように、ID を正しい形にそろえる
 *    （全角→半角、「ー」「－」→「-」、小文字→大文字、空白の除去、ハイフンなし → ハイフンあり）
 *  ・入力中に「これは何のIDか」をその場で知らせる（教師ID／学校ID／クラスコード／メールアドレスの取りちがい）
 *  ・パスワードの表示切りかえと Caps Lock の注意
 *  ・ID とパスワードの早見表
 */
window.AIBO_IDS = (() => {
  'use strict';
  // ハイフンに見える文字（日本語入力の長音「ー」、全角「－」、半角カナの「ｰ」、各種ダッシュなど）
  const DASH = /[‐-―−ー－ｰ˗⁃⁻₋﹘﹣_]/g;
  const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // IDに使う文字（0・O・1・I は使わない）
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** ID を正しい形にそろえる（例：「ｔー ab23cd」→「T-AB23CD」）。形にならないときも、そろえた文字列を返す */
  function normId(raw) {
    let v = String(raw ?? '').normalize('NFKC').toUpperCase().replace(DASH, '-').replace(/[\s　]+/g, '');
    const m = v.match(/^([TS])-*([A-Z0-9]{6})$/);
    if (m) v = `${m[1]}-${m[2]}`;
    return v;
  }

  /** なまえをカタカナにそろえる（半角カナ→全角、ひらがな→カタカナ、区切りは全角スペース1つ） */
  function normKana(raw) {
    return String(raw ?? '').normalize('NFKC')
      .replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60))
      .replace(/[-－‐−―]/g, 'ー')
      .replace(/[\s・･,，、.．]+/g, '　').replace(/^　+|　+$/g, '');
  }
  const isKana = s => /^[ァ-ヶー]+(　[ァ-ヶー]+)*$/.test(s);

  /** 入力された文字が何か（teacher / school / email / japanese / ambiguous / partial / other / empty） */
  function kind(raw) {
    const s = String(raw ?? '').trim();
    if (!s) return { kind: 'empty', value: '' };
    if (/@/.test(s)) return { kind: 'email', value: s };
    const v = normId(s);
    if (/[ぁ-ゖァ-ヶ一-龠々]/.test(v.replace(/ー/g, ''))) return { kind: 'japanese', value: v };
    const m = v.match(/^([TS])-([A-Z0-9]{6})$/);
    if (m) {
      const bad = [...m[2]].filter(c => !ALPHA.includes(c));
      if (bad.length) return { kind: 'ambiguous', value: v, prefix: m[1], bad };
      return { kind: m[1] === 'T' ? 'teacher' : 'school', value: v };
    }
    if (/^[TS]/.test(v) && v.length <= 9) return { kind: 'partial', value: v, prefix: v[0] };
    return { kind: 'other', value: v };
  }

  // expect：'teacher'（先生のログイン）／'school'（学校IDの欄）／'class'（生徒のクラスコード）
  const MSG = {
    teacher: {
      teacher: ['ok', '✓ 教師IDの形です。'],
      school: ['warn', 'これは<b>学校ID</b>（S-ではじまる）です。ログインには<b>教師ID</b>（T-ではじまる）を入れてください。'],
      email: ['warn', 'メールアドレスではログインできません。LPの「無料体験」のアカウントとは別の、<b>教師ID</b>（T-ではじまる）を入れてください。'],
      japanese: ['warn', 'かな・漢字が入っています。<b>英数字の入力</b>に切りかえてください。'],
      partial: ['info', '教師IDは「T-」＋英数字6文字です（例：T-AB23CD）。'],
      other: ['warn', '教師IDは「T-」ではじまる8文字です（例：T-AB23CD）。']
    },
    school: {
      school: ['ok', '✓ 学校IDの形です。学校名などの入力ははぶけます。'],
      teacher: ['warn', 'これは<b>教師ID</b>（T-ではじまる）です。この欄には、同じ学校の先生の<b>学校ID</b>（S-ではじまる）を入れます。はじめての学校なら空のままでOKです。'],
      email: ['warn', 'メールアドレスは下の「メールアドレス」の欄に入れてください。この欄は<b>学校ID</b>（S-ではじまる）です。'],
      japanese: ['warn', 'かな・漢字が入っています。<b>英数字の入力</b>に切りかえてください。学校名は下の欄に入れます。'],
      partial: ['info', '学校IDは「S-」＋英数字6文字です（例：S-AB23CD）。'],
      other: ['warn', '学校IDは「S-」ではじまる8文字です。はじめての学校なら空のままでOKです。']
    },
    class: {
      teacher: ['ok', '✓ クラスコードの形だよ。'],
      school: ['warn', 'それは<b>学校ID</b>（S-ではじまる）だよ。先生の<b>クラスコード</b>（T-ではじまる）を入れてね。'],
      email: ['warn', 'メールアドレスはいらないよ。先生の<b>クラスコード</b>（T-ではじまる）を入れてね。'],
      japanese: ['warn', 'かなや漢字になっているよ。キーボードを<b>えいすうじ（ABC）</b>に切りかえてね。'],
      partial: ['info', 'クラスコードは「T-」と英数字6文字だよ（例：T-AB23CD）。'],
      other: ['warn', 'クラスコードは「T-」ではじまる8文字だよ。先生の画面や紙をもう一度見てね。']
    }
  };
  function message(expect, k) {
    if (k.kind === 'empty') return null;
    if (k.kind === 'ambiguous') {
      const pick = { '0': '0（ゼロ）', 'O': 'O（オー）', '1': '1（いち）', 'I': 'I（アイ）' };
      const list = k.bad.map(c => pick[c] || c).join('・');
      return ['warn', expect === 'class'
        ? `${esc(list)} は、コードに使われていないよ。見まちがえやすい文字だから、先生の画面や紙をもう一度よく見てね。`
        : `${esc(list)} は、IDに使われていない文字です。見まちがえやすい文字をご確認ください（0・O・1・I は使いません）。`];
    }
    return (MSG[expect] || MSG.teacher)[k.kind] || null;
  }

  /** 入力欄に「その場のヒント」をつける。かな入力中（変換中）は値を書きかえない */
  function attachIdHint(input, expect) {
    if (!input || input.type === 'hidden' || input.dataset.idHint) return;
    input.dataset.idHint = '1';
    input.classList.add('id-input');
    input.setAttribute('autocomplete', input.getAttribute('autocomplete') || 'off');
    input.setAttribute('autocorrect', 'off'); input.setAttribute('autocapitalize', 'characters'); input.setAttribute('spellcheck', 'false');
    const hint = document.createElement('small'); hint.className = 'id-hint'; hint.setAttribute('aria-live', 'polite');
    input.insertAdjacentElement('afterend', hint);
    let composing = false;
    const show = () => {
      const m = message(expect, kind(input.value));
      hint.className = 'id-hint' + (m ? ' ' + m[0] : '');
      hint.innerHTML = m ? m[1] : '';
      input.setAttribute('aria-invalid', m && m[0] === 'warn' ? 'true' : 'false');
    };
    const tidy = () => { const k = kind(input.value); if (['teacher', 'school', 'partial', 'ambiguous'].includes(k.kind) && k.value !== input.value) input.value = k.value; show(); };
    input.addEventListener('compositionstart', () => { composing = true; });
    input.addEventListener('compositionend', () => { composing = false; show(); });
    input.addEventListener('input', e => { if (!composing && !e.isComposing) show(); });
    input.addEventListener('blur', tidy);
    if (input.value) tidy();
    return { refresh: show, tidy };
  }

  /** パスワード欄：表示／非表示の切りかえと Caps Lock の注意 */
  function attachPw(input) {
    if (!input || input.dataset.pwHelp) return;
    input.dataset.pwHelp = '1';
    const wrap = document.createElement('span'); wrap.className = 'pw-wrap';
    input.parentNode.insertBefore(wrap, input); wrap.appendChild(input);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pw-eye'; b.textContent = '表示'; b.setAttribute('aria-label', 'パスワードを表示');
    wrap.appendChild(b);
    const caps = document.createElement('small'); caps.className = 'id-hint warn'; caps.hidden = true; caps.textContent = '⚠ Caps Lock（大文字固定）がオンになっています。';
    wrap.insertAdjacentElement('afterend', caps);
    b.onclick = () => { const show = input.type === 'password'; input.type = show ? 'text' : 'password'; b.textContent = show ? '隠す' : '表示'; b.setAttribute('aria-label', show ? 'パスワードを隠す' : 'パスワードを表示'); input.focus(); };
    const capsCheck = e => { if (e.getModifierState) caps.hidden = !e.getModifierState('CapsLock'); };
    input.addEventListener('keydown', capsCheck); input.addEventListener('keyup', capsCheck);
    input.addEventListener('blur', () => { caps.hidden = true; });
  }

  /** ID・パスワードの早見表（HTML） */
  function guideHtml(audience, opts = {}) {
    const contact = esc(opts.contact || (window.AIBO_APP_CONFIG && window.AIBO_APP_CONFIG.contactName) || 'JTB教育事業部');
    if (audience === 'student') {
      return `<div class="id-guide">
        <p>きみが使うのは <b>「クラスコード」だけ</b>。<b>パスワードはいらない</b>よ。</p>
        <table><tbody>
          <tr><th>クラスコード</th><td><code>T-AB23CD</code> のように <b>T-</b> ではじまる8文字。先生の画面や紙にあるよ。QRコードで入ったときは入れなくてOK。</td></tr>
          <tr><th>学校ID</th><td><code>S-</code> ではじまるのは先生用。生徒は使わないよ。</td></tr>
          <tr><th>入れるもの</th><td>学年・組・番号と、なまえ（カタカナ）。</td></tr>
        </tbody></table>
        <p class="small">うまく入れないときは：キーボードを<b>えいすうじ（ABC）</b>にする／「ー」でなく「-」でも、ハイフンなしでもだいじょうぶ。それでもだめなら先生に伝えよう。</p></div>`;
    }
    return `<div class="id-guide">
      <p>教材アプリで使うIDとパスワードは、次のとおりです。<b>生徒に伝えるのは「クラスコード」だけ</b>です。</p>
      <div class="table-wrap"><table><thead><tr><th>名前</th><th>形</th><th>だれが・いつ使う</th><th>生徒に伝える</th></tr></thead><tbody>
        <tr><th>教師ID</th><td><code>T-AB23CD</code></td><td>先生が教材アプリにログインするとき（パスワードとセット）。</td><td>○（クラスコードとして）</td></tr>
        <tr><th>クラスコード</th><td>教師IDと同じ</td><td>生徒が参加するとき。QRコードから入れば入力不要。</td><td>○</td></tr>
        <tr><th>学校ID</th><td><code>S-AB23CD</code></td><td>同じ学校の2人目からの先生が、教師IDを発行するときだけ。<b>ログインには使いません。</b></td><td>×</td></tr>
        <tr><th>先生のパスワード</th><td>8文字以上</td><td>教師IDを発行するときに決めたもの。教師IDと組でログイン。</td><td><b>×（伝えない）</b></td></tr>
        <tr><th>LPの無料体験アカウント</th><td>メールアドレス＋パスワード（10文字以上）</td><td>LPの「体験ノート」用。<b>教材アプリとは別</b>です。</td><td>×</td></tr>
        <tr><th>生徒</th><td>—</td><td>パスワードなし。学年・組・番号＋なまえ（カタカナ）で参加。</td><td>—</td></tr>
      </tbody></table></div>
      <ul class="small">
        <li>IDは英数字だけでできています。<b>0（ゼロ）・O・1・I は使っていません。</b>日本語入力のまま「ー」や全角で入れても、自動で正しい形にそろえます。</li>
        <li>教師ID・学校IDは、ログイン後の「設定」タブでいつでも確かめられます。</li>
        <li>パスワードを忘れたときは ${contact} へご相談ください。</li>
      </ul></div>`;
  }

  return { normId, normKana, isKana, kind, message, attachIdHint, attachPw, guideHtml, ALPHA };
})();
