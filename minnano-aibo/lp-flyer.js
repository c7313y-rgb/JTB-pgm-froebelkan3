(() => {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const REGIONS = [['shotengai', '駅前の商店街', '商店街'], ['port', '海辺の港町', '港町'], ['satoyama', '山あいの里山', '里山']];
  const CHARMS = [['walk', 'まち歩き', '散歩道'], ['food', '食・特産品', 'おいしいもの'], ['craft', '伝統・ものづくり', '手しごと'], ['nature', '自然・景色', '景色'], ['festival', '行事・まつり', 'おまつり']];
  const AUDS = [
    ['family', '親子', '地域の小学生とその家族', '家族でまちの「いいね」を見つけに行こう！', 'みんなで行こう！'],
    ['friends', '友だち', '同じ学校の友だち', '見つけたものを一つずつ地図に描いて、みんなの探検マップを作ろう！', '友だちと探検！'],
    ['tourist', '観光客', '観光で訪れる人', 'ここでしか出会えない体験を、ぜひ味わいに来てください。', 'ようこそ！'],
    ['visitor', '海外の方', '外国から来た旅行者', '気になる場所を見つけたら、地元の人に声をかけてみてください。', 'WELCOME！'],
    ['newcomer', '新入生', '春に入学する新入生・下級生', '4月から、このまちの仲間です。いっしょに探検しよう！', '新しい仲間へ']
  ];
  // 地域と魅力に対応する架空の見出しと本文
  const COPY = {
    'shotengai-walk': ['焼きたての香りをたどって', '駅前の商店街を歩くと、パンの焼ける香りがしてきます。店先に並ぶのは、毎朝お店で生地から作るパンです。'],
    'satoyama-walk': ['川のほとりで、鳥を探そう', '里山を流れる小川に沿って、石橋まで歩ける道があります。浅瀬でじっと魚を待つ白いサギの姿も見られます。'],
    'port-walk': ['朝の港を歩いてみよう', '赤い灯台が見える港を歩くと、にぎやかな朝市に着きます。水揚げされた魚が並び、漁師さんの元気な声がひびきます。'],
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
    'shotengai-walk': '商店街のパン屋さんを訪ねる', 'satoyama-walk': '里山の川辺で白いサギを見つける', 'port-walk': '港の朝市で魚を見せてもらう',
    'shotengai-food': '商店街の店先にならぶ総菜のイメージ', 'shotengai-craft': '工房の作業台と藍染めの布のイメージ', 'shotengai-nature': '川ぞいの桜並木の商店街のイメージ', 'shotengai-festival': 'ちょうちんが灯る夏まつりの商店街のイメージ',
    'port-food': '港の市場で氷の上にならぶ魚のイメージ', 'port-craft': '港で漁網を直す手元のイメージ', 'port-nature': '朝日の海と島のイメージ', 'port-festival': '大漁旗をつけた船がならぶ港のイメージ',
    'satoyama-food': '里山の直売所にならぶ野菜のイメージ', 'satoyama-craft': '竹かごを編む手元のイメージ', 'satoyama-nature': '山あいの棚田と家なみのイメージ', 'satoyama-festival': '石段にちょうちんが灯る秋の神社のイメージ'
  };
  const QUESTIONS = {
    walk: ['この道でいちばん好きな場所はどこですか？', 'どの時間に歩くのがおすすめですか？', '昔と今で、この道のどこが変わりましたか？'],
    food: ['いちばんのおすすめは何ですか？', 'おいしく食べるコツを教えてください。', '材料はどこから来ていますか？'],
    craft: ['この仕事をはじめたきっかけは何ですか？', 'いちばんむずかしい作業はどこですか？', '長く続けるために大切にしていることは何ですか？'],
    nature: ['いちばんきれいに見える季節・時間はいつですか？', 'この景色を守るためにしていることは何ですか？', '昔とくらべて変わったことは何ですか？'],
    festival: ['このおまつりは、いつから続いていますか？', '準備でいちばん大変なことは何ですか？', 'はじめて来た人に楽しんでほしいところはどこですか？']
  };
  const EN = { walk: 'Take a walk with us!', food: 'Taste the local flavors!', craft: 'Meet local craftspeople!', nature: 'Enjoy the local scenery!', festival: 'Join the local festival!' };
  const SOURCES = ['地域の方への聞き取り（5月12日）', '市の観光案内ページ（5月15日確認）', '図書館の郷土資料『まちの記録』12頁（5月18日確認）'];

  const DEFAULT = { region: 'shotengai', audience: 'family', question: 0, fact: 'walk', title: 0, message: 0, source: 0 };
  const FIELDS = ['region', 'audience', 'question', 'fact', 'title', 'message', 'source'];
  const LABELS = { region: '地域・テーマ', audience: '届けたい相手', question: '地域の人に聞きたいこと', fact: '確かめた情報・伝えたい魅力', title: 'チラシの見出し', message: '読んだ人に伝えたいメッセージ', source: '出典・確認した相手と日付' };
  const LIMIT = { region: 60, audience: 100, question: 500, fact: 600, title: 80, message: 400, source: 180 };

  const reg = s => REGIONS.find(r => r[0] === s.region) || REGIONS[0];
  const chm = s => CHARMS.find(c => c[0] === s.fact) || CHARMS[0];
  const aud = s => AUDS.find(a => a[0] === s.audience) || AUDS[0];


  // 自由記入中は直前に選んだテーマ・魅力・相手に合う画像を使う。
  const choices = {region: REGIONS, fact: CHARMS, audience: AUDS};
  const questionLabels = {
    walk: ['好きな場所', '時間帯', '昔と今'], food: ['おすすめ', '食べ方', '材料'],
    craft: ['きっかけ', '難しさ', '続ける工夫'], nature: ['見ごろ', '保全活動', '昔と今'],
    festival: ['始まり', '準備', '楽しみ方']
  };
  function normalize(state = {}) {
    const sel = {}, custom = {}, last = {};
    for (const f of FIELDS) {
      const v = state.sel?.[f];
      const valid = x => choices[f] ? choices[f].some(row => row[0] === x) : [0, 1, 2].includes(x);
      sel[f] = v === 'custom' || valid(v) ? v : DEFAULT[f];
      if (typeof state.custom?.[f] === 'string') custom[f] = state.custom[f].slice(0, LIMIT[f]);
      if (choices[f]) {
        const previous = state.last?.[f] ?? (f === 'region' ? state._lastRegion : state._lastFact);
        last[f] = valid(v) ? v : valid(previous) ? previous : DEFAULT[f];
      }
    }
    return {sel, custom, last};
  }

  function migrate(data = {}) {
    if (data.sel) return normalize(data);
    const sel = {}, custom = {};
    if (data.tags) {
      sel.region = data.tags.stage;
      sel.fact = data.tags.charm;
      sel.audience = data.tags.audience;
    }
    // 旧版で保存した自由記入を引き継ぐ。初期例のままならタブで開始する。
    const examples = {
      region:'わたしたちのまち', title:'まちの「いいね」を、見つけよう。', audience:'地域の小学生とその家族',
      fact:'商店街には、地域の人に長く親しまれているお店があります。',
      message:'お店の人に、おすすめと大切にしていることを聞いてみよう。',
      source:'例：お店の方への聞き取り（実施日を記入）', question:'お店を続けるうえで、大切にしていることは何ですか？'
    };
    for (const f of FIELDS) {
      const v = f === 'fact' && data.body ? data.body : data[f];
      if (typeof v === 'string' && v.trim() && v !== examples[f]) {
        custom[f] = v;
        sel[f] = 'custom';
      }
    }
    return normalize({sel, custom, last: {region: data.tags?.stage, fact: data.tags?.charm, audience: data.tags?.audience}});
  }

  function options({last, sel, custom}) {
    const r = reg(last), c = chm(last), a = aud(last);
    const place = sel.region === 'custom' && custom.region?.trim() || r[2];
    const trio = (labels, texts) => labels.map((label, i) => [i, label, texts[i]]);
    return {
      region: REGIONS.map(([id, name]) => [id, name, name]),
      audience: AUDS.map(([id, label, name]) => [id, label, name]),
      question: trio(questionLabels[c[0]], QUESTIONS[c[0]]),
      fact: CHARMS.map(([id, label]) => [id, label, COPY[`${r[0]}-${id}`][1]]),
      title: trio(['おすすめ', '発見を伝える', '問いかける'], [
        COPY[`${r[0]}-${c[0]}`][0], `${place}の${c[2]}、見つけた！`, `${place}の${c[2]}、知ってる？`
      ]),
      message: trio(['相手に合わせる', '見に行こう', '聞いてみよう'], [
        a[3], '実際に訪れて、自分の目で確かめてみよう。', '気になったことを、地域の人に聞いてみよう。'
      ]),
      source: trio(['聞き取り', '公式サイト', '図書館の資料'], SOURCES)
    };
  }

  function output(state, base = '') {
    const st = normalize(state), opts = options(st), {sel, custom, last} = st;
    const text = f => sel[f] === 'custom' ? custom[f]?.trim() || '' : opts[f].find(x => x[0] === sel[f])[2];
    const key = `${last.region}-${last.fact}`, walk = last.fact === 'walk';
    const family = ['family','tourist'].includes(last.audience);
    const file = walk ? `${key}-${family ? 'family' : 'friends'}.webp` : `${key}.jpg`;
    const scene = ALT[key] + (walk ? family ? '親子' : '友だち' : '');
    const o = {
      key, region: last.region, image: `${base}media/flyer/${file}`, alt: `${scene}（AI生成）`,
      place: text('region'), charm: chm(last)[1], who: text('audience'),
      title: text('title'), body: text('fact'), cta: text('message'),
      question: text('question'), source: text('source'), en: sel.audience === 'visitor' ? EN[last.fact] : ''
    };
    o.prompt = `＃役割\nあなたは地域を取材する小学6年生の広報係です。\n＃目標\n${o.place}の魅力を${o.who}に伝える、A4チラシの構成とイメージ画像を考えてください。\n＃内容\n地域の人に聞きたいこと：${o.question}\n確認した情報：${o.body}\n見出し案：${o.title}\nメッセージ：${o.cta}\n出典：${o.source}\n＃出力条件\n読む人に合う言葉で書いてください。質問は事実と区別し、未確認の情報は作らないでください。`;
    return o;
  }

  function flyerHtml(o) {
    return `<article class="flyer2 reg-${o.region}" data-key="${o.key}">
      <figure class="flyer2-photo"><img src="${esc(o.image)}" alt="${esc(o.alt)}"><figcaption>AI生成イメージ</figcaption></figure>
      <div class="flyer2-body">
        <p class="flyer2-eyebrow">${esc(o.place)}　×　${esc(o.charm)}</p>
        <h3>${esc(o.title)}</h3>${o.en ? `<p class="flyer2-en">${esc(o.en)}</p>` : ''}
        <p>${esc(o.body)}</p>
        ${o.question ? `<p class="flyer2-q"><b>地域の人に聞いてみよう</b>${esc(o.question)}</p>` : ''}
        <p class="flyer2-cta">${esc(o.cta)}</p>
        <p class="flyer2-meta">届けたい相手　${esc(o.who)}<br>出典・確認　${esc(o.source)}</p>
        <p class="flyer2-note">体験用サンプル（架空の記入例）／みんなの相棒！生成AI</p>
      </div></article>`;
  }

  function formHtml(st, id) {
    const opts = options(st);
    return FIELDS.map(f => {
      const options = [...opts[f], ['custom', '自分で書く']];
      const prefix = `${id}-${f}`, current = st.sel[f];
      const tabs = options.map(([v, label]) => {
        const active = v === current;
        return `<button type="button" role="tab" id="${prefix}-${v}" aria-controls="${prefix}-panel"
          class="ftab${v === 'custom' ? ' ftab-custom' : ''}" data-f="${f}" data-v="${v}"
          aria-selected="${active}" tabindex="${active ? 0 : -1}">${esc(label)}</button>`;
      }).join('');
      const sample = options.find(([v]) => v === current)[2];
      const panel = current === 'custom'
        ? `<textarea class="fsel-input" data-custom="${f}" maxlength="${LIMIT[f]}" rows="2" aria-label="${LABELS[f]}（自分で書く）" placeholder="ここに自分の言葉で書きます">${esc(st.custom[f])}</textarea>`
        : `<p class="fsel-text">${esc(sample)}</p>`;
      return `<div class="fgroup" data-group="${f}">
        <p class="flabel" id="${prefix}-label">${LABELS[f]}</p>
        <div class="ftabs" role="tablist" aria-labelledby="${prefix}-label">${tabs}</div>
        <div class="fpanel" id="${prefix}-panel" role="tabpanel" aria-labelledby="${prefix}-${current}">${panel}</div>
      </div>`;
    }).join('');
  }

  // 下書きと反映済みデータを別々に保存する。
  function mountForm(root, {state, applied, onChange, onApply, id, preview, prompt}) {
    let draft = normalize(state), shown = normalize(applied || state);
    root.innerHTML = `<div class="fform"></div><div class="fd-action">
      <button class="btn full" type="button" data-apply aria-controls="${preview.id}">チラシを作成・更新する</button>
      <p class="fd-hint" role="status"></p></div>`;
    const fields = root.querySelector('.fform'), hint = root.querySelector('.fd-hint');
    const draw = () => { fields.innerHTML = formHtml(draft, id); };
    function display() {
      const o = output(shown);
      preview.innerHTML = flyerHtml(o);
      prompt.textContent = o.prompt;
      return o;
    }
    function changed() {
      const pending = JSON.stringify(output(draft)) !== JSON.stringify(output(shown));
      hint.textContent = pending ? '選んだ内容は、ボタンを押すとチラシに反映されます。' : '';
      onChange?.(draft);
    }
    draw();
    display();
    if (applied && JSON.stringify(output(draft)) !== JSON.stringify(output(shown))) changed();
    root.addEventListener('click', e => {
      const t = e.target.closest('.ftab');
      if (t) {
        const {f, v} = t.dataset;
        const value = v !== 'custom' && typeof DEFAULT[f] === 'number' ? Number(v) : v;
        draft = normalize({...draft, sel: {...draft.sel, [f]: value}});
        draw();
        changed();
        fields.querySelector(`#${id}-${f}-${v}`).focus({preventScroll:true});
        return;
      }
      if (!e.target.closest('[data-apply]')) return;
      for (const input of fields.querySelectorAll('[data-custom]')) {
        if (!input.value.trim()) {
          hint.textContent = `「${LABELS[input.dataset.custom]}」を入力するか、タブを選んでください。`;
          input.focus();
          return;
        }
      }
      const different = JSON.stringify(output(draft)) !== JSON.stringify(output(shown));
      shown = draft;
      const o = display();
      onApply?.(shown, different);
      hint.textContent = `「${o.title}」のチラシを更新しました。`;
      const rect = preview.getBoundingClientRect();
      if (rect.top < 90 || rect.top + 240 > window.innerHeight) preview.scrollIntoView({block:'start'});
    });
    root.addEventListener('keydown', e => {
      const t = e.target.closest('.ftab');
      if (!t || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const tabs = [...t.parentElement.querySelectorAll('.ftab')], n = tabs.length;
      const i = e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : (tabs.indexOf(t) + (e.key === 'ArrowRight' ? 1 : n - 1)) % n;
      tabs[i].click();
    });
    root.addEventListener('input', e => {
      const f = e.target.dataset.custom;
      if (!f) return;
      draft = {...draft, custom: {...draft.custom, [f]: e.target.value}};
      if (f === 'region' && draft.sel.title !== 'custom') {
        fields.querySelector('[data-group="title"] .fsel-text').textContent = output(draft).title;
      }
      changed();
    });
  }

  function mountDemo() {
    const root = document.getElementById('flyer-demo');
    if (!root) return;
    root.innerHTML = `<div class="fd-grid">
      <div class="fd-left"><h3 class="fd-h">伝えたいことを整理する</h3><div id="fd-form"></div></div>
      <div class="fd-out"><div id="fd-flyer"></div>
        <details class="fd-prompt"><summary>このチラシの「AIへのお願い」を見る</summary><pre id="fd-prompt"></pre></details>
        <p class="fd-note">画像は「地域・テーマ」と「伝えたい魅力」で決まります。「まち歩き」では届けたい相手に合わせて親子か友だちの絵になります。自分で書く場合は、直前に選んだ画像の条件を使います。</p>
      </div></div>`;
    mountForm(root.querySelector('#fd-form'), {
      id: 'demo', preview: root.querySelector('#fd-flyer'), prompt: root.querySelector('#fd-prompt')
    });
  }
  window.AIBO_FLYER = {REGIONS, CHARMS, AUDS, FIELDS, DEFAULT, normalize, migrate, output, mountForm, flyerHtml};
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountDemo);
  else mountDemo();
})();
