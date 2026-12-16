/*
 * 地域共創・チラシ制作 体験（JTB要望① 2026/12/16 改訂2）
 * 「伝えたいことを整理する」の7項目を、それぞれタブの選択肢から選ぶ形式にする。
 * 「チラシを作成・更新する」を押すと、選んだタグの組み合わせ（地域・テーマ × 伝えたい魅力）で
 * あらかじめ生成したイメージ画像（media/flyer/<地域>-<魅力>.jpg、3×4＝12枚）と、
 * 見出し・本文・メッセージ・AIへのお願いが右側のチラシに反映される。
 * どの項目にも「✏️ 自分で書く」タブがあり、自由入力もできる（画像は選択中のタグで決まる）。
 * LP本体（app.js の体験モード）と、LP上の公開デモ（#flyer-demo）の両方から使う。
 */
(() => {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const REGIONS = [['shotengai', '駅前の商店街', '商店街'], ['port', '海辺の港町', '港町'], ['satoyama', '山あいの里山', '里山']];
  const CHARMS = [['food', '食・特産品', 'おいしいもの'], ['craft', '伝統・ものづくり', '手しごと'], ['nature', '自然・景色', '景色'], ['festival', '行事・まつり', 'おまつり']];
  const AUDS = [
    ['family', '地域の家族', '地域の小学生とその家族', '週末は家族といっしょに、まちの「いいね」を見つけに行こう！', 'みんなで行こう！'],
    ['tourist', '観光客', '観光で訪れる人', 'ここでしか出会えない体験を、ぜひ味わいに来てください。', 'ようこそ！'],
    ['visitor', '外国から来た人', '外国から来た旅行者', 'やさしい日本語と英語で案内します。気軽に声をかけてください。', 'WELCOME！'],
    ['newcomer', '新入生', '春に入学する新入生・下級生', '4月から、このまちの仲間です。いっしょに探検しよう！', '新しい仲間へ']
  ];
  // 地域×魅力ごとの出力例（架空の記入例）：見出し・確かめた情報・伝えたい点
  const COPY = {
    'shotengai-food': ['商店街の「できたて」を食べ歩こう', '手づくりコロッケのお肉屋さん、朝どれ野菜の八百屋さん。お店の人に聞いた「いちばんのおすすめ」を紹介します。', 'お店の人の手づくりの味'],
    'shotengai-craft': ['職人の手から生まれる、まちの宝もの', '商店街の小さな工房では、藍染めの布を一枚ずつ手で染めています。色がかわる瞬間を、見せてもらいました。', '一枚ずつ手で染める技'],
    'shotengai-nature': ['桜並木の商店街を、のんびりおさんぽ', '川ぞいの桜並木と、花いっぱいのプランター。地域の人が毎年手入れをしている、まちのお気に入りの景色です。', '地域の人が守る季節の景色'],
    'shotengai-festival': ['ちょうちんが灯る、夏の商店街まつり', '年にいちどの夏まつり。屋台とちょうちんの光で、商店街がいつもとちがう顔になります。準備をしている商店会の人に、思いを聞きました。', 'まつりを支える人の思い'],
    'port-food': ['港の朝市で、海の「いま」を味わおう', '朝とれたばかりの魚がならぶ港の朝市。漁師さんに、旬の魚とおいしい食べ方を教えてもらいました。', '旬の魚とおいしい食べ方'],
    'port-craft': ['漁師の技を、見て・聞いて・体験', '漁に使う網は、漁師さんが自分の手で直しています。ほどけない結び方のひみつを、港の作業場で教えてもらいました。', '網を直す漁師さんの技'],
    'port-nature': ['朝日がのぼる、しずかな港の景色', '島が見える港は、朝がいちばんきれい。海の色や風のにおいを感じに、早起きして出かけてみませんか。', '朝の港の海の色'],
    'port-festival': ['大漁旗がはためく、港のおまつり', '色あざやかな大漁旗をつけた船が港をめぐる、海の安全と大漁をねがうおまつりです。', '海の安全をねがう伝統'],
    'satoyama-food': ['里山の実りを、まるごといただきます', '棚田のお米、柿、さつまいも。直売所には、農家さんが朝とった野菜がならびます。おすすめの食べ方も聞きました。', '農家さんがとった旬の味'],
    'satoyama-craft': ['竹から生まれる、里山の手しごと', '山の竹を割って、細いひごにして、ていねいに編む。長く続く竹かごづくりを、職人さんに見せてもらいました。', '竹かごを編む手しごと'],
    'satoyama-nature': ['朝もやの棚田に、会いにいこう', '山の斜面にかさなる棚田と、古い家なみ。季節ごとに表情がかわる、里山の景色です。', '季節でかわる棚田の景色'],
    'satoyama-festival': ['ちょうちんが照らす、秋の村まつり', '実りに感謝する秋のおまつり。神社への石段にちょうちんが灯り、紅葉の中を人びとが行き来します。', '実りに感謝するおまつり']
  };
  const ALT = {
    'shotengai-food': '商店街の店先にならぶ総菜のイメージ', 'shotengai-craft': '工房の作業台と藍染めの布のイメージ', 'shotengai-nature': '川ぞいの桜並木の商店街のイメージ', 'shotengai-festival': 'ちょうちんが灯る夏まつりの商店街のイメージ',
    'port-food': '港の市場で氷の上にならぶ魚のイメージ', 'port-craft': '港で漁網を直す手元のイメージ', 'port-nature': '朝日の海と島のイメージ', 'port-festival': '大漁旗をつけた船がならぶ港のイメージ',
    'satoyama-food': '里山の直売所にならぶ野菜のイメージ', 'satoyama-craft': '竹かごを編む手元のイメージ', 'satoyama-nature': '山あいの棚田と家なみのイメージ', 'satoyama-festival': '石段にちょうちんが灯る秋の神社のイメージ'
  };
  const QUESTIONS = {
    food: ['いちばんのおすすめは何ですか？', 'おいしく食べるコツを教えてください。', '材料はどこから来ていますか？'],
    craft: ['この仕事をはじめたきっかけは何ですか？', 'いちばんむずかしい作業はどこですか？', '長く続けるために大切にしていることは何ですか？'],
    nature: ['いちばんきれいに見える季節・時間はいつですか？', 'この景色を守るためにしていることは何ですか？', '昔とくらべて変わったことは何ですか？'],
    festival: ['このおまつりは、いつから続いていますか？', '準備でいちばん大変なことは何ですか？', 'はじめて来た人に楽しんでほしいところはどこですか？']
  };
  const EN = { food: 'Taste the local flavors!', craft: 'Meet local craftspeople!', nature: 'Enjoy the local scenery!', festival: 'Join the local festival!' };
  const SOURCES = ['お店・地域の方への聞き取り（〇月〇日）', '市町村の公式観光ページ（〇月〇日に確認）', '地域の資料館・図書館の資料（書名・ページ）'];

  const DEFAULT = { region: 'shotengai', audience: 'family', question: 0, fact: 'food', title: 0, message: 0, source: 0 };
  const FIELDS = ['region', 'audience', 'question', 'fact', 'title', 'message', 'source'];
  const LABELS = { region: '地域・テーマ', audience: '届けたい相手', question: '地域の人に聞きたいこと', fact: '確かめた情報・伝えたい魅力', title: 'チラシの見出し', message: '読んだ人に伝えたいメッセージ', source: '出典・確認した相手と日付' };
  const LIMIT = { region: 60, audience: 100, question: 300, fact: 600, title: 80, message: 300, source: 180 };

  const reg = s => REGIONS.find(r => r[0] === s.region) || REGIONS[0];
  const chm = s => CHARMS.find(c => c[0] === s.fact) || CHARMS[0];
  const aud = s => AUDS.find(a => a[0] === s.audience) || AUDS[0];
  const key = s => `${reg(s)[0]}-${chm(s)[0]}`;

  // 各項目のタブ（[値, タブの名前, 入る文章]）。地域・魅力・相手に合わせて中身が変わる
  function options(field, s) {
    const r = reg(s), c = chm(s), a = aud(s), k = key(s);
    switch (field) {
      case 'region': return REGIONS.map(x => [x[0], x[1], `${x[1]}（${x[2]}）`]);
      case 'audience': return AUDS.map(x => [x[0], x[1], x[2]]);
      case 'question': return QUESTIONS[c[0]].map((q, i) => [i, `質問${i + 1}`, q]);
      case 'fact': return CHARMS.map(x => [x[0], x[1], COPY[`${r[0]}-${x[0]}`][1]]);
      case 'title': return [COPY[k][0], `${r[2]}の${c[2]}、見つけた！`, `まだ知らない、${r[2]}の${c[2]}へ`].map((t, i) => [i, `案${i + 1}`, t]);
      case 'message': return [a[3], '実際に行って、自分の目で確かめてみてください。', 'お店や地域の人に、ぜひ声をかけてみてください。'].map((t, i) => [i, `案${i + 1}`, t]);
      case 'source': return SOURCES.map((t, i) => [i, ['聞き取り', '公式ページ', '資料館・図書館'][i], t]);
    }
    return [];
  }
  function norm(st) {
    const s = { ...DEFAULT, ...((st && st.sel) || {}) }, custom = { ...((st && st.custom) || {}) };
    for (const f of FIELDS) { if (s[f] === 'custom') continue; if (!options(f, s).some(o => String(o[0]) === String(s[f]))) s[f] = DEFAULT[f]; if (typeof DEFAULT[f] === 'number') s[f] = Number(s[f]); }
    return { sel: s, custom };
  }
  // 選んだ（または自分で書いた）文章
  function text(st, f) {
    const { sel, custom } = norm(st);
    if (sel[f] === 'custom') return custom[f] || '';
    const o = options(f, sel).find(x => String(x[0]) === String(sel[f])); return o ? o[2] : '';
  }
  // 自分で書くを選んでも、画像は直前のタグで決まる（地域・魅力の「自分で書く」は直前の選択を残す）
  const imgSel = st => { const s = { ...norm(st).sel }; if (s.region === 'custom') s.region = st._lastRegion || DEFAULT.region; if (s.fact === 'custom') s.fact = st._lastFact || DEFAULT.fact; return s; };

  function output(st, base = '') {
    const s = imgSel(st), k = key(s), r = reg(s), c = chm(s), a = aud(norm(st).sel.audience === 'custom' ? { audience: 'family' } : norm(st).sel);
    const place = norm(st).sel.region === 'custom' ? (text(st, 'region') || r[2]) : r[2];
    const who = text(st, 'audience') || a[2];
    const o = {
      key: k, region: r[0], image: `${base}media/flyer/${k}.jpg`, alt: ALT[k] + '（AI生成の体験用イメージ）',
      eyebrow: a[4], place, charm: c[1], who, title: text(st, 'title'), body: text(st, 'fact'), cta: text(st, 'message'),
      question: text(st, 'question'), source: text(st, 'source'), en: norm(st).sel.audience === 'visitor' ? EN[c[0]] : ''
    };
    o.prompt = `＃役割\nあなたは${place}の魅力を取材した小学6年生の広報係です\n＃目標\n${place}の「${c[1]}」を紹介するA4チラシの見出し・本文・よびかけを考えて。チラシの完成イメージ図もかいて\n＃内容\n${who}に伝えたい。見出しの案：「${o.title}」／確かめた情報：${o.body}／地域の人に聞いたこと：${o.question}／伝えたいメッセージ：${o.cta}／出典：${o.source}\n＃出力条件\n明るく楽しい言葉で、読む人へのよびかけを入れて／自分たちで確かめた情報だけを使い、わからないことは作らないで`;
    return o;
  }

  function flyerHtml(o, { sample = true } = {}) {
    return `<article class="flyer2 reg-${o.region}" data-key="${o.key}">
      <figure class="flyer2-photo"><img src="${esc(o.image)}" alt="${esc(o.alt)}" width="1024" height="768"><figcaption>AI生成イメージ（体験用の出力例）</figcaption></figure>
      <div class="flyer2-body">
        <p class="flyer2-eyebrow">${esc(o.eyebrow)}　<span>${esc(o.place)} × ${esc(o.charm)}</span></p>
        <h3>${esc(o.title)}</h3>${o.en ? `<p class="flyer2-en">${esc(o.en)}</p>` : ''}
        <p>${esc(o.body)}</p>
        ${o.question ? `<p class="flyer2-q"><b>Q.</b> ${esc(o.question)}<br><span>（地域の人に聞いてみよう）</span></p>` : ''}
        <p class="flyer2-cta">${esc(o.cta)}</p>
        <p class="flyer2-meta">届けたい相手：${esc(o.who)}<br>出典・確認：${esc(o.source)}</p>
        ${sample ? '<p class="flyer2-note">体験用サンプル（架空の記入例）／みんなの相棒！生成AI</p>' : ''}
      </div></article>`;
  }

  // 左側：7項目をタブで選ぶフォーム
  function formHtml(st, id) {
    const { sel, custom } = norm(st);
    return FIELDS.map(f => {
      const opts = options(f, sel), cur = String(sel[f]);
      const tabs = opts.map(([v, l]) => `<button type="button" role="tab" class="ftab" data-f="${f}" data-v="${esc(v)}" aria-selected="${cur === String(v)}">${esc(l)}</button>`).join('') +
        `<button type="button" role="tab" class="ftab ftab-custom" data-f="${f}" data-v="custom" aria-selected="${cur === 'custom'}">✏️ 自分で書く</button>`;
      const body = cur === 'custom'
        ? `<textarea class="fsel-input" data-custom="${f}" maxlength="${LIMIT[f]}" rows="${f === 'fact' ? 3 : 2}" aria-label="${esc(LABELS[f])}（自分で書く）" placeholder="ここに自由に書けます">${esc(custom[f] || '')}</textarea>`
        : `<p class="fsel-text">${esc((opts.find(o => String(o[0]) === cur) || opts[0])[2])}</p>`;
      return `<div class="fgroup" data-group="${f}"><p class="flabel" id="${id}-l-${f}">${esc(LABELS[f])}</p><div class="ftabs" role="tablist" aria-labelledby="${id}-l-${f}">${tabs}</div>${body}</div>`;
    }).join('') + `<p class="fd-hint" hidden>選びなおしたら「チラシを作成・更新する」を押してね。</p>`;
  }

  /**
   * フォームを組み込む。
   * opts.state … {sel, custom}（保存済みの状態）／ opts.onChange(state) … 選択のたび ／ opts.onApply(state) … 作成・更新ボタン
   */
  function mountForm(root, { state, onChange, onApply, id = 'ff' } = {}) {
    let st = norm(state);
    const draw = () => { root.querySelector('.fform').innerHTML = formHtml(st, id); };
    root.innerHTML = `<div class="fform"></div><button class="btn full" type="button" data-apply>チラシを作成・更新する</button>`;
    draw();
    const dirty = on => { root.querySelector('[data-apply]').classList.toggle('pulse', on); const h = root.querySelector('.fd-hint'); if (h) h.hidden = !on; };
    root.addEventListener('click', e => {
      const t = e.target.closest('.ftab');
      if (t) {
        const f = t.dataset.f, v = t.dataset.v;
        if (f === 'region' && v === 'custom' && st.sel.region !== 'custom') st._lastRegion = st.sel.region;
        if (f === 'fact' && v === 'custom' && st.sel.fact !== 'custom') st._lastFact = st.sel.fact;
        st = { ...st, sel: { ...st.sel, [f]: v === 'custom' ? 'custom' : (typeof DEFAULT[f] === 'number' ? Number(v) : v) } };
        st = { ...norm(st), _lastRegion: st._lastRegion, _lastFact: st._lastFact };
        draw(); dirty(true); onChange && onChange(st);
        const again = root.querySelector(`.ftab[data-f="${f}"][data-v="${v}"]`); again && again.focus();
        root.querySelector(`[data-custom="${f}"]`)?.focus();
        return;
      }
      if (e.target.closest('[data-apply]')) { dirty(false); onApply && onApply(st); }
    });
    root.addEventListener('keydown', e => {
      const t = e.target.closest('.ftab'); if (!t || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      const tabs = [...t.parentElement.querySelectorAll('.ftab')], i = tabs.indexOf(t), n = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
      n.click(); e.preventDefault();
    });
    root.addEventListener('input', e => {
      const f = e.target.dataset.custom; if (!f) return;
      st = { ...st, custom: { ...st.custom, [f]: e.target.value } }; dirty(true); onChange && onChange(st);
    });
    return { get: () => st };
  }

  // 画像の先読み（作成・更新ですぐ表示）
  function preload(base = '') { for (const r of REGIONS) for (const c of CHARMS) { const i = new Image(); i.src = `${base}media/flyer/${r[0]}-${c[0]}.jpg`; } }

  // 旧データ（自由入力のみ／タグ版）からの移行
  function migrate(d) {
    if (d && d.sel) return { sel: d.sel, custom: d.custom || {} };
    const sel = { ...DEFAULT };
    if (d && d.tags) { sel.region = d.tags.stage || sel.region; sel.fact = d.tags.charm || sel.fact; if (AUDS.some(a => a[0] === d.tags.audience)) sel.audience = d.tags.audience; }
    return { sel, custom: {} };
  }

  window.AIBO_FLYER = { REGIONS, CHARMS, AUDS, FIELDS, LABELS, DEFAULT, norm, options, text, output, flyerHtml, formHtml, mountForm, preload, migrate, esc };

  // ---- LP上の公開デモ（登録前でも試せる） ----
  function mountDemo() {
    const root = document.getElementById('flyer-demo'); if (!root) return;
    root.innerHTML = `<div class="fd-grid"><div class="fd-left"><h3 class="fd-h">伝えたいことを整理する</h3><p class="fd-sub">各項目のタブから選んで、「チラシを作成・更新する」を押してください。</p><div id="fd-form"></div>
        <p class="fd-note">※体験版は、タグの組み合わせ（<b>地域・テーマ × 伝えたい魅力</b>の12通り）ごとにあらかじめ用意した画像と文章で、チラシの出力例を表示します。<b>実際の授業では、生徒が調べたことを自由に入力し、学校のGeminiで生成します。</b></p></div>
      <div class="fd-out"><div id="fd-flyer"></div><details class="fd-prompt"><summary>このチラシをつくる「AIへのお願い」（＃見出し）を見る</summary><pre id="fd-prompt"></pre></details></div></div>`;
    const show = st => { const o = output(st); root.querySelector('#fd-flyer').innerHTML = flyerHtml(o); root.querySelector('#fd-prompt').textContent = o.prompt; };
    const f = mountForm(root.querySelector('#fd-form'), { state: { sel: DEFAULT }, onApply: show, id: 'demo' });
    show(f.get());
    if ('IntersectionObserver' in window) { const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { preload(); io.disconnect(); } }); io.observe(root); } else preload();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountDemo); else mountDemo();
})();
