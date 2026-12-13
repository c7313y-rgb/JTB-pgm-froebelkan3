/*
 * Gemini 連携
 *  方法A（かんたん・キー不要）：定型フォームをコピー → 学校のGoogleアカウントで gemini.google.com を開いて貼り付け
 *                              → できた文章・画像をアプリに保存
 *  方法B（自動）：学校が用意した Gemini API キーを「先生の端末だけ」に保存し、
 *                生徒が送ったフォームを先生の画面から自動で生成 → 結果は生徒の端末にも表示
 * APIキーはサーバーにも生徒の端末にも送りません（このブラウザの localStorage のみ）。
 */
window.GEMINI = (() => {
  const KEY = 'aibo.gemini.v1';
  const API = 'https://generativelanguage.googleapis.com/v1beta';
  const defaults = () => ({ key: '', textModel: window.AIBO_APP_CONFIG.gemini.textModel, imageModel: window.AIBO_APP_CONFIG.gemini.imageModel, auto: false, models: [] });
  const get = () => { try { return { ...defaults(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return defaults(); } };
  const set = v => localStorage.setItem(KEY, JSON.stringify({ ...get(), ...v }));
  const clear = () => localStorage.removeItem(KEY);
  const ready = () => !!get().key;

  // 定型フォーム（Geminiにそのまま貼れる文章）
  function frame(form, level) {
    const L = [];
    L.push('【みんなの生成AI｜チラシ制作フォーム】');
    L.push(`＃役割\n${form.role || '（未記入）'}`);
    L.push(`＃目標\n${form.goal || '（未記入）'}`);
    L.push(`＃内容（だれに・なにを伝えたいか）\n${[form.target && `伝えたい相手：${form.target}`, form.content].filter(Boolean).join('\n') || '（未記入）'}`);
    const conds = [...(form.conds || []), form.condFree].filter(Boolean);
    if (form.output === 'image') conds.push('A4たてのチラシの完成イメージ図を1枚、画像で出して。文字は大きく、少なめに');
    else if (form.output === 'both') conds.push('まず文章で構成案を出し、そのあとA4たてのチラシの完成イメージ図を1枚、画像で出して');
    L.push(`＃出力条件\n${conds.length ? conds.map(c => '・' + c).join('\n') : '（未記入）'}`);
    if (form.material || (form.images || []).length) {
      L.push(`＃素材（わたしたちが調べたこと）\n${form.material || ''}${(form.images || []).length ? `\n（写真・イラストを${form.images.length}枚つけています）` : ''}`);
    }
    if (form.feedback) L.push(`＃前の回答への注文（もっとよくしたいところ）\n${form.feedback}`);
    L.push(level === 'elementary' ? '※小学生の学習です。むずかしい言葉は使わず、まちがっているかもしれないところには「要確認」と書いてください。' : '※中学生の学習です。事実が不確かなところには「要確認」と書いてください。');
    return L.join('\n\n');
  }

  const SYSTEM = 'あなたは日本の小中学校の授業で、児童生徒のチラシづくりを手伝うアシスタントです。安全で年齢にふさわしい内容だけを出力し、実在する個人の名前・住所・連絡先を作ったり求めたりしないでください。事実に自信がないところは「要確認」と明記してください。日本語で答えてください。';

  async function req(path, body, key) {
    let r;
    try {
      r = await fetch(`${API}/${path}`, { method: body ? 'POST' : 'GET', headers: { 'x-goog-api-key': key, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    } catch { throw new Error('Geminiに接続できません。ネットワークや学校のフィルタ設定を確認してください。'); }
    let v; try { v = await r.json(); } catch { v = {}; }
    if (!r.ok) {
      const m = v.error?.message || '';
      if (r.status === 400 && /API key/i.test(m)) throw new Error('APIキーが正しくないようです。もう一度コピーして貼り付けてください。');
      if (r.status === 403) throw new Error('このAPIキーではGemini APIを使えません（権限や地域の制限）。学校の管理者に確認してください。');
      if (r.status === 404) throw new Error('指定したモデルが見つかりません。「接続テスト」でモデルを選び直してください。');
      if (r.status === 429) throw new Error('使用量の上限に達しました。少し待ってから、もう一度ためしてください。');
      throw new Error('Geminiからエラーが返りました：' + (m || r.status));
    }
    return v;
  }

  // 接続テスト：このキーで使えるモデルを取得
  async function test(key) {
    const v = await req('models?pageSize=1000', null, key);
    const models = (v.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent')).map(m => m.name.replace(/^models\//, ''));
    if (!models.length) throw new Error('このキーで使えるモデルが見つかりませんでした。');
    const s = get();
    // いちばん新しい版を選ぶ（例：gemini-2.5-flash より gemini-3.5-flash）
    const ver = m => { const v = /(\d+(?:\.\d+)?)/.exec(m); return v ? parseFloat(v[1]) : 0; };
    const newest = list => list.sort((a, b) => ver(b) - ver(a))[0];
    const pick = (want, re) => models.includes(want) ? want : (newest(models.filter(m => re.test(m) && !/preview|exp|tts|live|embedding|audio|lite/.test(m))) || newest(models.filter(m => re.test(m))) || '');
    const textModel = pick(s.textModel, /^gemini-[\d.]+-flash$/) || pick(s.textModel, /flash/);
    const imageModel = pick(s.imageModel, /image/);
    set({ key, models, textModel, imageModel });
    return { models, textModel, imageModel };
  }

  const dataToPart = d => { const m = /^data:([^;]+);base64,(.*)$/.exec(d || ''); return m ? { inlineData: { mimeType: m[1], data: m[2] } } : null; };

  // 生成：文章・画像（imageモデルは文章も返せる）
  async function generate(form, level) {
    const s = get(); if (!s.key) throw new Error('先生の端末で Gemini API の接続設定をしてください。');
    const wantImage = form.output === 'image' || form.output === 'both';
    const model = wantImage ? s.imageModel : s.textModel;
    if (!model) throw new Error(wantImage ? '画像をつくれるモデルが見つかりません。接続テストをしてください。' : 'モデルが選ばれていません。接続テストをしてください。');
    const parts = [{ text: frame(form, level) }, ...(form.images || []).map(dataToPart).filter(Boolean)];
    const body = { systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: 'user', parts }] };
    if (wantImage) body.generationConfig = { responseModalities: ['TEXT', 'IMAGE'] };
    const v = await req(`models/${encodeURIComponent(model)}:generateContent`, body, s.key);
    const cand = v.candidates?.[0];
    if (!cand) throw new Error(v.promptFeedback?.blockReason ? '安全のため、この内容では生成できませんでした。フォームの内容を見直してください。' : '回答が空でした。もう一度ためしてください。');
    let text = '', image = null;
    for (const p of cand.content?.parts || []) {
      if (p.text && !p.thought) text += p.text;
      if (p.inlineData?.data && !image) image = `data:${p.inlineData.mimeType || 'image/png'};base64,${p.inlineData.data}`;
    }
    if (!text && !image) throw new Error(cand.finishReason === 'SAFETY' ? '安全のため、この内容では生成できませんでした。' : '回答を取り出せませんでした。もう一度ためしてください。');
    if (image) image = await shrink(image);
    return { text: text.trim(), image, model };
  }
  // 保存用に画像を縮小（JPEG 1280px）
  function shrink(dataUrl) {
    return new Promise(res => { const img = new Image(); img.onload = () => { const k = Math.min(1, 1280 / Math.max(img.width, img.height)); const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); res(c.toDataURL('image/jpeg', .86)); };
      img.onerror = () => res(dataUrl); img.src = dataUrl; });
  }

  // 接続ガイド（先生向け）
  function guide() {
    const { esc } = UI;
    return `<div class="stack">
      <p>チラシ制作AIスタジオは、学校が登録した <b>Gemini</b> とつないで使います。つなぎ方は2つ。<b>まずは方法Aだけで授業ができます。</b></p>
      <div class="method a"><h3>方法A　かんたん接続（設定いらず）</h3>
        <p class="small muted">学校の Google アカウント（Google Workspace for Education）で Gemini を使える場合</p>
        <ol><li>アプリで「定型フォーム」をつくる（生徒・先生どちらでも）</li>
          <li>「フォームをコピーしてGeminiを開く」をおす → <b>学校のアカウント</b>でログインした Gemini が開く</li>
          <li>Gemini の入力欄に<b>貼り付け</b>（長おし→ペースト／Ctrl+V）して送信</li>
          <li>できた文章をコピー、画像は保存して、アプリの「回答を保存」に入れる</li></ol>
        <p class="small">※ 18歳未満の利用者は Gemini 側で内容の制限が強くなり、画像づくりでアップロード画像は使えません。素材の写真は文章で説明しましょう。</p></div>
      <div class="method b"><h3>方法B　自動でつなぐ（APIキー）</h3>
        <p class="small muted">生徒の端末にGeminiを入れずに、先生の端末からまとめて生成したい場合</p>
        <ol><li>学校の管理者が <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Google AI Studio（APIキーの作成ページ）</a> で、<b>学校用のAPIキー</b>を発行</li>
          <li>先生の端末で、このページの「APIキー」に貼り付けて<b>接続テスト</b> → ●接続OK になれば完了</li>
          <li>生徒が「先生に送る」をおすと、先生の画面の「生成待ち」に入る。<b>「自動で生成」</b>をONにすると、この画面を開いている間は届いた順に自動で生成</li>
          <li>結果は生徒のタブレットにも表示され、何度でもチェック＆トライできる</li></ol>
        <p class="small">⚠ APIキーはこの端末のブラウザにだけ保存し、サーバーや生徒の端末には送りません。共用PCでは使い終わったら「キーを消す」をおしてください。利用料金や上限は学校のGoogleアカウントの設定にしたがいます。</p></div>
      <p class="small muted">参考：Gemini は Google Workspace for Education のすべての年齢の利用者が使える中核サービスとして提供されています（管理者がONにしている場合）。</p>
    </div>`;
  }
  const WEB = 'https://gemini.google.com/app';
  // クリップボードから Gemini の答え（文章・画像）を取り出す
  async function fromClipboard() {
    let text = '', image = null;
    try {
      if (navigator.clipboard?.read) {
        for (const item of await navigator.clipboard.read()) {
          const imgType = item.types.find(t => /^image\//.test(t));
          if (imgType && !image) { const b = await item.getType(imgType); image = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); }); image = await shrink(image); }
          if (item.types.includes('text/plain') && !text) text = await (await item.getType('text/plain')).text();
        }
      } else if (navigator.clipboard?.readText) text = await navigator.clipboard.readText();
    } catch (e) {
      try { text = await navigator.clipboard.readText(); } catch { throw new Error('クリップボードを読みとれませんでした。ブラウザの「クリップボードへのアクセス」を許可するか、下の欄に貼り付けてください。'); }
    }
    text = (text || '').trim();
    if (!text && !image) throw new Error('クリップボードが空です。Geminiの答えの下にある「コピー」をおしてから、もう一度ためしてください。');
    return { text, image };
  }
  return { get, set, clear, ready, frame, test, generate, guide, fromClipboard, webUrl: WEB, openWeb: () => window.open(WEB, '_blank', 'noopener') };
})();
