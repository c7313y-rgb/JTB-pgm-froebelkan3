/*
 * 地域共創・チラシ制作 体験（JTB要望① 2026/12/16）
 * タグ（まちの舞台 × 伝えたい魅力 × 届けたい相手 × 伝え方）を選ぶと、
 * 事前に生成した実写風イメージ画像と、チラシの出力例・AIへのお願い（＃見出し）が切り替わる。
 * 画像：media/flyer/<舞台>-<魅力>.jpg（3×4＝12枚、AI生成の体験用イメージ）
 * LP本体（app.js の体験モード）と、LP上の公開デモ（#flyer-demo）の両方から使う。
 */
(() => {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const TAGS = {
    stage: { label: 'まちの舞台', items: [['shotengai', '商店街のまち', '商店街'], ['port', '海・港のまち', '港町'], ['satoyama', '山・里のまち', '里山']] },
    charm: { label: '伝えたい魅力', items: [['food', '食・特産品'], ['craft', '伝統・ものづくり'], ['nature', '自然・景色'], ['festival', '行事・まつり']] },
    audience: { label: '届けたい相手', items: [['tourist', '観光客'], ['family', '地域の家族・子ども'], ['visitor', '外国から来た人'], ['newcomer', '新入生・下級生']] },
    tone: { label: '伝え方', items: [['excite', 'わくわく'], ['gentle', 'やさしく'], ['info', 'しっかり情報']] }
  };
  const DEFAULT = { stage: 'shotengai', charm: 'food', audience: 'family', tone: 'excite' };

  // 舞台×魅力ごとの出力例（架空の記入例）
  const COPY = {
    'shotengai-food': ['商店街の「できたて」を食べ歩こう', '手づくりコロッケのお肉屋さん、朝どれ野菜の八百屋さん。お店の人に聞いた「いちばんのおすすめ」を紹介します。', 'お店の人の手づくりの味'],
    'shotengai-craft': ['職人の手から生まれる、まちの宝もの', '商店街の小さな工房では、藍染めの布を一枚ずつ手で染めています。色がかわる瞬間を、見せてもらいました。', '一枚ずつ手で染める技'],
    'shotengai-nature': ['桜並木の商店街を、のんびりおさんぽ', '川ぞいの桜並木と、花いっぱいのプランター。地域の人が毎年手入れをしている、まちのお気に入りの景色です。', '地域の人が守る季節の景色'],
    'shotengai-festival': ['ちょうちんが灯る、夏の商店街まつり', '年にいちどの夏まつり。屋台、盆おどり、ちょうちんの光。準備をしている商店会の人に、まつりへの思いを聞きました。', 'まつりを支える人の思い'],
    'port-food': ['港の朝市で、海の「いま」を味わおう', '朝とれたばかりの魚や貝がならぶ港の朝市。漁師さんに、旬の魚とおいしい食べ方を教えてもらいました。', '旬の魚とおいしい食べ方'],
    'port-craft': ['漁師の技を、見て・聞いて・体験', '漁に使う網は、漁師さんが自分の手で直しています。ほどけない結び方のひみつを、港の作業場で教えてもらえます。', '網を直す漁師さんの技'],
    'port-nature': ['朝日がのぼる、しずかな港の景色', '島が見える港は、朝がいちばんきれい。海の色や風のにおいを感じに、早起きして出かけてみませんか。', '朝の港の海の色'],
    'port-festival': ['大漁旗がはためく、港のおまつり', '色あざやかな大漁旗をつけた船が港をめぐる、海の安全と大漁をねがうおまつりです。', '海の安全をねがう伝統'],
    'satoyama-food': ['里山の実りを、まるごといただきます', '棚田のお米、柿、さつまいも。直売所には、農家さんが朝とった野菜がならびます。おすすめの食べ方も聞きました。', '農家さんがとった旬の味'],
    'satoyama-craft': ['竹から生まれる、里山の手しごと', '山の竹を割って、細いひごにして、ていねいに編む。長く続く竹かごづくりを、職人さんに見せてもらいました。', '竹かごを編む手しごと'],
    'satoyama-nature': ['朝もやの棚田に、会いにいこう', '山の斜面にかさなる棚田と、かやぶき屋根の家。季節ごとに表情がかわる、里山の景色です。', '季節でかわる棚田の景色'],
    'satoyama-festival': ['ちょうちんが照らす、秋の村まつり', '実りに感謝する秋のおまつり。神社への石段にちょうちんが灯り、おみこしが村をめぐります。', '実りに感謝するおまつり']
  };
  const ALT = {
    'shotengai-food': '商店街のお店の店先にならぶ総菜や野菜のイメージ', 'shotengai-craft': '工房の作業台と藍染めの布のイメージ', 'shotengai-nature': '川ぞいの桜並木の商店街のイメージ', 'shotengai-festival': 'ちょうちんが灯る夏まつりの商店街のイメージ',
    'port-food': '港の朝市にならぶ魚介のイメージ', 'port-craft': '港で漁網を直す手元のイメージ', 'port-nature': '朝日の漁港と島のイメージ', 'port-festival': '大漁旗をつけた船がならぶ港のイメージ',
    'satoyama-food': '里山の直売所にならぶ米や野菜のイメージ', 'satoyama-craft': '竹かごを編む手元のイメージ', 'satoyama-nature': '朝もやの棚田とかやぶき屋根のイメージ', 'satoyama-festival': '石段にちょうちんが灯る秋の村まつりのイメージ'
  };
  const EN = { food: 'Taste the local flavors!', craft: 'Meet local craftspeople!', nature: 'Enjoy the local scenery!', festival: 'Join the local festival!' };
  const AUD = {
    tourist: { eyebrow: 'ようこそ！', cta: 'ここでしか出会えない体験を、ぜひ味わいに来てください。', who: '観光で訪れる人', want: 'この町に来てみたくなる理由' },
    family: { eyebrow: 'みんなで行こう！', cta: '週末は家族といっしょに、まちの「いいね」を見つけに行こう！', who: '地域の小学生とその家族', want: '身近な町の、まだ知らない魅力' },
    visitor: { eyebrow: 'WELCOME！', cta: 'やさしい日本語と英語で案内します。気軽に声をかけてください。', who: '外国から来た旅行者', want: '日本の地域のくらしと文化の魅力' },
    newcomer: { eyebrow: '新しい仲間へ', cta: '4月から、このまちの仲間です。いっしょに探検しよう！', who: '春に入学する新入生・下級生', want: '学校のある町の楽しみ方' }
  };
  const TONE = {
    excite: { cls: 'tone-excite', cond: '明るく楽しい言葉で、読む人へのよびかけを入れて／見出しは15字以内で', mark: '！' },
    gentle: { cls: 'tone-gentle', cond: 'むずかしい言葉を使わないで、やさしい言葉で／ふりがなが必要な漢字は少なく', mark: '' },
    info: { cls: 'tone-info', cond: '見出し・本文・「いつ／どこで／どうやって」に分けて、かじょう書きで／A4サイズにおさまるように', mark: '' }
  };

  const pick = (group, key) => (TAGS[group].items.find(x => x[0] === key) || TAGS[group].items[0]);
  function norm(s) { const o = { ...DEFAULT, ...(s || {}) }; for (const g of Object.keys(TAGS)) if (!TAGS[g].items.some(x => x[0] === o[g])) o[g] = DEFAULT[g]; return o; }
  const imageKey = s => `${s.stage}-${s.charm}`;

  function output(s0, base = '') {
    const s = norm(s0), key = imageKey(s), [title, body, point] = COPY[key], a = AUD[s.audience], t = TONE[s.tone];
    const place = pick('stage', s.stage)[2], charm = pick('charm', s.charm)[1];
    return {
      key, s, image: `${base}media/flyer/${key}.jpg`, alt: ALT[key] + '（AI生成の体験用イメージ）',
      eyebrow: a.eyebrow, title: (s0 && s0.title) || title, body: (s0 && s0.body) || body,
      cta: a.cta, en: s.audience === 'visitor' ? EN[s.charm] : '', tone: t, place, charm, point,
      info: s.tone === 'info' ? [['いつ', '（例）〇月〇日（土）10:00〜15:00 ※実際の日時を確認して記入'], ['どこで', `（例）${place}の〇〇（地図を入れる）`], ['確かめた相手', '（例）お店・地域の方への聞き取り（実施日）']] : null,
      prompt: `＃役割\nあなたは${place}の魅力を取材した小学6年生の広報係です\n＃目標\n${place}の「${charm}」を紹介するA4チラシの見出し・本文・よびかけを考えて。チラシの完成イメージ図もかいて\n＃内容\n${a.who}に、${point}を伝えたい。${a.want}が伝わるようにしたい\n＃出力条件\n${t.cond}／自分たちで確かめた情報だけを使い、わからないことは作らないで`
    };
  }

  function flyerHtml(o, { sample = true } = {}) {
    return `<article class="flyer2 ${o.tone.cls}" data-key="${o.key}">
      <figure class="flyer2-photo"><img src="${esc(o.image)}" alt="${esc(o.alt)}" loading="lazy" width="1024" height="768"><figcaption>AI生成イメージ（体験用の出力例）</figcaption></figure>
      <div class="flyer2-body">
        <p class="flyer2-eyebrow">${esc(o.eyebrow)}　<span>${esc(o.place)} × ${esc(o.charm)}</span></p>
        <h3>${esc(o.title)}</h3>${o.en ? `<p class="flyer2-en">${esc(o.en)}</p>` : ''}
        <p>${esc(o.body)}</p>
        ${o.info ? `<dl class="flyer2-info">${o.info.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
        <p class="flyer2-cta">${esc(o.cta)}</p>
        ${sample ? '<p class="flyer2-note">体験用サンプル（架空の記入例）／みんなの相棒！生成AI</p>' : ''}
      </div></article>`;
  }

  function tagsHtml(s0, name = 'f') {
    const s = norm(s0);
    return Object.entries(TAGS).map(([g, def]) => `<fieldset class="tagset"><legend>${esc(def.label)}</legend><div class="tag-row">${def.items.map(([v, l]) =>
      `<label class="tag-chip"><input type="radio" name="${name}-${g}" value="${v}" data-tag="${g}" ${s[g] === v ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div></fieldset>`).join('');
  }

  // 画像の先読み（タグを切り替えたときにすぐ表示）
  function preload(base = '') { for (const st of TAGS.stage.items) for (const ch of TAGS.charm.items) { const i = new Image(); i.src = `${base}media/flyer/${st[0]}-${ch[0]}.jpg`; } }

  window.AIBO_FLYER = { TAGS, DEFAULT, norm, output, flyerHtml, tagsHtml, preload, esc };

  // ---- LP上の公開デモ（登録前でも試せる） ----
  function mountDemo() {
    const root = document.getElementById('flyer-demo'); if (!root) return;
    let state = { ...DEFAULT };
    root.innerHTML = `<div class="fd-grid"><div class="fd-tags">${tagsHtml(state, 'demo')}
        <p class="fd-note">※体験版は、タグの組み合わせごとに用意した出力例（AI生成のイメージ画像と文章）を表示します。<b>実際の授業では、生徒が調べたことを自由に入力し、学校のGeminiで生成します。</b></p></div>
      <div class="fd-out"><div id="fd-flyer"></div><details class="fd-prompt"><summary>このチラシをつくる「AIへのお願い」（＃見出し）を見る</summary><pre id="fd-prompt"></pre></details></div></div>`;
    const draw = () => { const o = output(state); root.querySelector('#fd-flyer').innerHTML = flyerHtml(o); root.querySelector('#fd-prompt').textContent = o.prompt; };
    root.addEventListener('change', e => { const g = e.target.dataset.tag; if (!g) return; state = { ...state, [g]: e.target.value }; draw(); });
    draw();
    if ('IntersectionObserver' in window) { const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { preload(); io.disconnect(); } }); io.observe(root); } else preload();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountDemo); else mountDemo();
})();
