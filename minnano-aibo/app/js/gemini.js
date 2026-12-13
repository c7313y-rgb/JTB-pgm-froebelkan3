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

  // エラーの意味をやさしい言葉に（元のメッセージは e.raw、状態は e.status に残す）
  function friendly(status, m) {
    if (status === 400 && /API key/i.test(m)) return 'APIキーが正しくないようです。もう一度コピーして貼り付けてください。';
    if (status === 429 && /limit: ?0\b|free_tier/i.test(m)) return 'このAPIキー（無料枠）では、このモデルを使えません（有料プランの設定が必要です）。';
    if (status === 403) return 'このAPIキーではGemini APIを使えません（権限や地域の制限）。学校の管理者に確認してください。';
    if (status === 404) return '指定したモデルが見つかりません。「接続テスト」でモデルを選び直してください。';
    if (status === 429) return '使用量の上限に達しました。少し待ってから、もう一度ためしてください。';
    if (status >= 500) return 'Geminiが混みあっているようです。少し待ってから、もう一度ためしてください。';
    return 'Geminiからエラーが返りました：' + (m || status);
  }
  async function req(path, body, key) {
    let r;
    try {
      r = await fetch(`${API}/${path}`, { method: body ? 'POST' : 'GET', headers: { 'x-goog-api-key': key, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    } catch { const e = new Error('Geminiに接続できません。ネットワークや学校のフィルタ設定を確認してください。'); e.status = 0; e.raw = 'network'; throw e; }
    let v; try { v = await r.json(); } catch { v = {}; }
    if (!r.ok) { const m = v.error?.message || ''; const e = new Error(friendly(r.status, m)); e.status = r.status; e.raw = m; throw e; }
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
  const partsOf = v => v.candidates?.[0]?.content?.parts || [];
  const textOf = v => partsOf(v).filter(p => p.text && !p.thought).map(p => p.text).join('').trim();
  const imageOf = v => { const p = partsOf(v).find(x => x.inlineData?.data); return p ? `data:${p.inlineData.mimeType || 'image/png'};base64,${p.inlineData.data}` : null; };
  const blocked = v => !!v.promptFeedback?.blockReason || /SAFETY|PROHIBITED|BLOCK/.test(v.candidates?.[0]?.finishReason || '');

  const IMG_ASK = '\n\n【画像のお願い】上の内容で、A4たて（縦長）のチラシの完成デザインを「画像で1枚」つくってください。大きな見出し、短いキャッチコピー、よびかけを入れ、日本語の文字は少なめに大きくはっきりと。実在の人の顔・名前・連絡先は入れないでください。';

  // ① 画像モデルで、チラシの画像そのものをつくる
  async function imageCall(model, prompt, imgs, key) {
    const make = (extra, cfg) => ({ contents: [{ role: 'user', parts: [{ text: SYSTEM + '\n\n' + prompt + IMG_ASK + extra }, ...imgs] }], generationConfig: cfg });
    const path = `models/${encodeURIComponent(model)}:generateContent`;
    let v;
    try { v = await req(path, make('', { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '3:4' } }), key); }
    catch (e) { if (e.status !== 400 || /API key/i.test(e.raw)) throw e; v = await req(path, make('', { responseModalities: ['TEXT', 'IMAGE'] }), key); } // 画像の比率の指定に対応しないモデル
    if (!imageOf(v) && !blocked(v)) v = await req(path, make('\n説明の文章は1〜2行にして、必ずチラシの画像を1枚出力してください。', { responseModalities: ['TEXT', 'IMAGE'] }), key).catch(() => v);
    return { text: textOf(v), image: imageOf(v), blocked: blocked(v) };
  }

  // ② 文章モデルで、チラシの中身（見出し・キャッチ・本文・よびかけ）をつくる
  const PLAN = { type: 'OBJECT', properties: {
    answer: { type: 'STRING', description: 'お願い（＃目標・＃出力条件）へのこたえ。アイデアや構成案を文章で' },
    title: { type: 'STRING', description: 'チラシの大見出し。16字以内' },
    catch: { type: 'STRING', description: 'キャッチコピー。28字以内' },
    points: { type: 'ARRAY', items: { type: 'STRING' }, description: '本文のポイント。3〜4こ、各36字以内' },
    call: { type: 'STRING', description: 'よびかけ・しめの言葉。24字以内' },
    check: { type: 'ARRAY', items: { type: 'STRING' }, description: '事実を確かめる必要があるところ（なければ空）' },
    color: { type: 'STRING', enum: ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink'], description: 'テーマに合うチラシの色' },
    icon: { type: 'STRING', description: 'テーマに合う絵文字を1つ' }
  }, required: ['answer', 'title', 'catch', 'points', 'call', 'color'] };
  const PLAN_ASK = '\n\n上のお願いにこたえてください。あわせて、A4たてのチラシ1枚分の中身（大見出し・キャッチコピー・本文のポイント・よびかけ・色・絵文字）を、指定のJSONの形で出してください。';
  function parsePlan(t) {
    let o = null;
    try { o = JSON.parse(t); } catch { const m = /\{[\s\S]*\}/.exec(t || ''); if (m) { try { o = JSON.parse(m[0]); } catch { /* 下でつくる */ } } }
    if (!o || typeof o !== 'object') o = { answer: t || '', title: '', catch: '', points: [], call: '' };
    const str = v => String(v ?? '').trim();
    o.points = (Array.isArray(o.points) ? o.points : str(o.points).split(/\n+/)).map(str).filter(Boolean).slice(0, 5);
    o.check = (Array.isArray(o.check) ? o.check : []).map(str).filter(Boolean);
    ['answer', 'title', 'catch', 'call', 'color', 'icon'].forEach(k => { o[k] = str(o[k]); });
    return o;
  }
  async function planCall(model, prompt, imgs, key) {
    const make = cfg => ({ systemInstruction: { parts: [{ text: SYSTEM }] }, contents: [{ role: 'user', parts: [{ text: prompt + PLAN_ASK }, ...imgs] }], generationConfig: cfg });
    const path = `models/${encodeURIComponent(model)}:generateContent`;
    let v;
    try { v = await req(path, make({ responseMimeType: 'application/json', responseSchema: PLAN }), key); }
    catch (e) { if (e.status !== 400 || /API key/i.test(e.raw)) throw e; v = await req(path, make({ responseMimeType: 'application/json' }), key); }
    if (blocked(v) && !textOf(v)) throw new Error('安全のため、この内容では生成できませんでした。フォームの内容を見直してください。');
    const t = textOf(v); if (!t) throw new Error('回答が空でした。もう一度ためしてください。');
    return parsePlan(t);
  }
  function planText(o, form) {
    const L = [];
    if (o.answer) L.push(o.answer);
    const f = [];
    if (o.title) f.push(`【見出し】${o.title}`);
    if (o.catch) f.push(`【キャッチコピー】${o.catch}`);
    if (o.points.length) f.push(`【本文】\n${o.points.map(x => '・' + x).join('\n')}`);
    if (o.call) f.push(`【よびかけ】${o.call}`);
    if (f.length) L.push('―― チラシの中身 ――\n' + f.join('\n'));
    if (o.check.length) L.push(`【要確認】\n${o.check.map(x => '・' + x).join('\n')}`);
    return L.join('\n\n') || (form.theme || '');
  }

  // 生成：どのお願いでも、最後に「チラシの画像」が1枚できるようにする
  //  ・「画像」「両方」→ まず画像モデルでチラシ画像をつくる
  //  ・画像モデルが使えない（無料枠・未対応・文章だけ返した）／「文章」→ 文章モデルで中身をつくり、アプリでチラシ画像に組む
  async function generate(form, level) {
    const s = get(); if (!s.key) throw new Error('先生の端末で Gemini API の接続設定をしてください。');
    const prompt = frame(form, level);
    const imgs = (form.images || []).map(dataToPart).filter(Boolean);
    const wantImage = form.output === 'image' || form.output === 'both';
    let text = '', image = null, model = '', note = '', layout = false;
    if (wantImage) {
      if (s.imageModel) {
        try {
          const r = await imageCall(s.imageModel, prompt, imgs, s.key);
          if (r.blocked && !r.image) throw Object.assign(new Error('安全のため、この内容では画像を生成できませんでした。'), { status: -1 });
          text = r.text; image = r.image; model = s.imageModel;
          if (!image) note = '画像モデルが文章だけを返したため';
        } catch (e) {
          if (/API key/i.test(e.raw || '')) throw e;
          note = e.status === 429 && /limit: ?0\b|free_tier/i.test(e.raw || '') ? 'このAPIキー（無料枠）では画像モデルが使えないため'
            : e.status === -1 ? '安全のため画像が生成されなかったため' : `画像モデルでつくれなかったため（${e.message}）`;
        }
      } else note = 'このAPIキーで画像をつくれるモデルが見つからないため';
    }
    if (!image) {
      if (!s.textModel) throw new Error('モデルが選ばれていません。接続テストをしてください。');
      const plan = await planCall(s.textModel, prompt, imgs, s.key);
      const t = planText(plan, form);
      text = text && !wantImage ? text : t;
      image = await renderFlyer(plan, form);
      model = model ? `${model}→${s.textModel}` : s.textModel;
      layout = true;
    } else image = await shrink(image);
    return { text: (text || '').trim(), image, model, layout, note };
  }

  // ふつうの文章（Geminiの画面からコピーした答えなど）から、チラシの中身を取り出す
  function planFromText(text, form) {
    const raw = String(text || '').replace(/\r/g, '');
    const lines = raw.split('\n').map(l => l.replace(/^[#＃>\s*]+|\*\*/g, '').trim()).filter(Boolean);
    const pick = re => { for (let i = 0; i < lines.length; i++) { const m = re.exec(lines[i]); if (m) { const v = lines[i].slice(m.index + m[0].length).replace(/^[：:】\]\s「『]+|[」』]+$/g, '').trim(); return v || (lines[i + 1] || '').replace(/^[「『]|[」』]$/g, ''); } } return ''; };
    const title = pick(/(大?見出し|タイトル)/) || form.theme || lines[0] || 'わたしたちのチラシ';
    const ctch = pick(/キャッチ(コピー)?/);
    const call = pick(/(よびかけ|呼びかけ|しめ|メッセージ)/);
    let points = lines.filter(l => /^([・\-–•●◆■□○◎]|\d+[.．)）]|[①-⑩])/.test(l)).map(l => l.replace(/^([・\-–•●◆■□○◎]|\d+[.．)）]|[①-⑩])\s*/, '')).filter(l => l && l.length <= 80);
    if (!points.length) points = (raw.replace(/\s+/g, ' ').match(/[^。！？!?]+[。！？!?]?/g) || []).map(x => x.trim()).filter(x => x.length >= 6).slice(0, 4);
    return { answer: raw, title: title.slice(0, 30), catch: ctch.slice(0, 40), points: points.filter(p => p !== title && p !== ctch && p !== call).slice(0, 4), call: call.slice(0, 30) || 'みんなで来てね！', check: [], color: 'orange', icon: '' };
  }
  const flyerFromText = (text, form) => renderFlyer(planFromText(text, form), form);

  /* ---------- 文章からチラシ画像を組む（A4たて・1240×1754） ---------- */
  const PALETTE = { red: ['#e8505b', '#fff0f0'], orange: ['#ff8a3d', '#fff3e8'], yellow: ['#f2b705', '#fffbe6'], green: ['#2fae7a', '#eefaf3'],
    blue: ['#2d8fd5', '#eef7fd'], purple: ['#8b6cf0', '#f4f0ff'], pink: ['#ef6f9a', '#fff0f5'] };
  const FONT = '"Zen Maru Gothic","Hiragino Maru Gothic ProN","Hiragino Sans","Yu Gothic","Meiryo",sans-serif';
  const NOHEAD = '、。，．）」』】！？!?ーゃゅょっぁぃぅぇぉャュョッァィゥェォ…・';
  function wrap(g, text, maxW, maxLines) {
    const lines = []; let cur = '';
    for (const ch of [...String(text || '').replace(/\s+/g, ' ')]) {
      if (g.measureText(cur + ch).width > maxW && cur) {
        if (NOHEAD.includes(ch)) { cur += ch; continue; }
        lines.push(cur); cur = ch;
      } else cur += ch;
    }
    if (cur) lines.push(cur);
    if (maxLines && lines.length > maxLines) { const out = lines.slice(0, maxLines); out[maxLines - 1] = out[maxLines - 1].replace(/.$/, '…'); return out; }
    return lines;
  }
  // 行の長さをそろえて折り返す（「よう／こそ！」のような1〜2文字だけの行を作らない）
  function balanced(g, text, maxW) {
    const lines = wrap(g, text, maxW);
    if (lines.length < 2) return lines;
    const full = g.measureText(String(text).replace(/\s+/g, ' ')).width;
    for (let k = 1; k <= 1.3; k += 0.04) {
      const w = Math.min(maxW, full / lines.length * k);
      const ls = wrap(g, text, w);
      if (ls.length === lines.length) return ls;
    }
    return lines;
  }
  function fitText(g, text, weight, maxSize, minSize, maxW, maxLines) {
    for (let size = maxSize; size >= minSize; size -= 4) {
      g.font = `${weight} ${size}px ${FONT}`;
      const lines = balanced(g, text, maxW);
      const short = lines.length > 1 && [...lines[lines.length - 1]].length <= 2;
      if (lines.length <= maxLines && !short) return { size, lines };
    }
    g.font = `${weight} ${minSize}px ${FONT}`;
    return { size: minSize, lines: wrap(g, text, maxW, maxLines) };
  }
  function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  const loadImg = src => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  async function renderFlyer(o, form) {
    try { await Promise.race([Promise.all(['900 80px', '700 40px', '500 30px'].map(f => document.fonts.load(`${f} "Zen Maru Gothic"`, 'チラシ見出しあア'))), new Promise(r => setTimeout(r, 2500))]); } catch { /* 標準フォントで描く */ }
    const W = 1240, H = 1754, M = 70, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    const [main, light] = PALETTE[o.color] || PALETTE.orange;
    const title = o.title || form.theme || 'わたしたちのチラシ';
    g.fillStyle = light; g.fillRect(0, 0, W, H);
    // 上の帯：見出し
    const head = fitText(g, title, 900, 128, 72, W - M * 2 - 40, 2);
    const headH = 150 + head.lines.length * head.size * 1.2 + (o.catch ? 140 : 40);
    const grd = g.createLinearGradient(0, 0, W, headH); grd.addColorStop(0, main); grd.addColorStop(1, main + 'cc');
    g.fillStyle = grd; g.fillRect(0, 0, W, headH);
    g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.arc(W - 90, 90, 170, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(60, headH - 20, 110, 0, Math.PI * 2); g.fill();
    if (o.icon) { g.font = `120px ${FONT}`; g.textAlign = 'right'; g.textBaseline = 'top'; g.fillText([...o.icon].slice(0, 2).join(''), W - M, 50); }
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; g.font = `900 ${head.size}px ${FONT}`;
    g.shadowColor = 'rgba(0,0,0,.18)'; g.shadowOffsetY = 4;
    head.lines.forEach((l, i) => g.fillText(l, M, 150 + head.size * (i + 1) * 1.15 - head.size * .15));
    g.shadowColor = 'transparent';
    let y = 150 + head.lines.length * head.size * 1.2 + 30;
    if (o.catch) {
      const cf = fitText(g, o.catch, 700, 46, 30, W - M * 2 - 60, 2);
      const ch = cf.lines.length * cf.size * 1.35 + 34;
      g.fillStyle = '#fff'; rrect(g, M, y, W - M * 2, ch, ch / 2 > 50 ? 40 : ch / 2); g.fill();
      g.fillStyle = main; g.font = `700 ${cf.size}px ${FONT}`;
      cf.lines.forEach((l, i) => g.fillText(l, M + 30, y + 17 + cf.size * (i + 1) * 1.25));
      y += ch;
    }
    y = Math.max(y, headH) + 40;
    // 写真（あれば）
    const photo = (form.images || [])[0] ? await loadImg(form.images[0]) : null;
    const footH = 230;
    if (photo) {
      const ph = Math.min(430, (H - footH - y) * .34), pw = W - M * 2;
      g.save(); rrect(g, M, y, pw, ph, 28); g.clip();
      const k = Math.max(pw / photo.width, ph / photo.height); g.drawImage(photo, M + (pw - photo.width * k) / 2, y + (ph - photo.height * k) / 2, photo.width * k, photo.height * k);
      g.restore(); g.lineWidth = 8; g.strokeStyle = '#fff'; rrect(g, M, y, pw, ph, 28); g.stroke();
      y += ph + 36;
    }
    if (!photo && o.icon && H - footH - y > 900) {
      g.fillStyle = '#fff'; g.beginPath(); g.arc(W / 2, y + 150, 140, 0, Math.PI * 2); g.fill();
      g.font = `170px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText([...o.icon].slice(0, 2).join(''), W / 2, y + 158); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      y += 330;
    }
    // 本文のポイント
    const pts = o.points.length ? o.points : [o.answer].filter(Boolean);
    const room = H - footH - y - 20;
    let fs = 56, blocks, need = 0;
    for (; fs >= 26; fs -= 2) {
      g.font = `700 ${fs}px ${FONT}`;
      blocks = pts.map(p => wrap(g, p, W - M * 2 - 150));
      need = blocks.reduce((a, b) => a + b.length * fs * 1.45 + 56, 0) + (pts.length - 1) * 24;
      if (need <= room) break;
    }
    g.font = `700 ${fs}px ${FONT}`; blocks = pts.map(p => wrap(g, p, W - M * 2 - 150, 4));
    // 余白が大きいときは、間をひろげて全体を上下中央に（すき間だらけにしない）
    const spare = Math.max(0, room - need);
    const gap = 24 + Math.min(70, spare / Math.max(1, pts.length + 1));
    const used = blocks.reduce((a, b) => a + b.length * fs * 1.45 + 56, 0) + (pts.length - 1) * gap;
    y += Math.max(0, (room - used) / 2);
    blocks.forEach((ls, i) => {
      const bh = ls.length * fs * 1.45 + 56;
      if (y + bh > H - footH - 10) return;
      g.fillStyle = '#fff'; rrect(g, M, y, W - M * 2, bh, 26); g.fill();
      g.fillStyle = main; g.beginPath(); g.arc(M + 62, y + bh / 2, 40, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff'; g.font = `900 44px ${FONT}`; g.textAlign = 'center'; g.fillText(String(i + 1), M + 62, y + bh / 2 + 16); g.textAlign = 'left';
      g.fillStyle = '#1d2b36'; g.font = `700 ${fs}px ${FONT}`;
      ls.forEach((l, j) => g.fillText(l, M + 124, y + 28 + fs * (j + 1) * 1.38));
      y += bh + gap;
    });
    // 下の帯：よびかけ
    g.fillStyle = main; g.fillRect(0, H - footH, W, footH);
    if (o.call) { const cf = fitText(g, o.call, 900, 64, 36, W - M * 2, 2); g.fillStyle = '#fff'; g.font = `900 ${cf.size}px ${FONT}`; g.textAlign = 'center';
      const top = H - footH + (footH - 60 - cf.lines.length * cf.size * 1.2) / 2; cf.lines.forEach((l, i) => g.fillText(l, W / 2, top + cf.size * (i + 1) * 1.15)); g.textAlign = 'left'; }
    g.fillStyle = 'rgba(255,255,255,.9)'; g.font = `500 22px ${FONT}`; g.textAlign = 'center';
    g.fillText('みんなの生成AI チラシ制作AIスタジオ｜Geminiの答えをもとに作成。「要確認」は自分で確かめよう', W / 2, H - 28); g.textAlign = 'left';
    return c.toDataURL('image/jpeg', .9);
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
  // 回答ストレージに残す「だれ・どのモデルで」の表示
  const label = (r, where) => `Gemini（${where}・${r.model}）${r.layout ? '｜チラシはアプリで組版' : ''}`;
  const WEB = 'https://gemini.google.com/app';
  // ---- Geminiの画面から、画像・文章をアプリに取りこむための部品 ----
  const blobToDataUrl = b => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(b); });
  // 画像ファイル（貼り付け・ドロップ・ダウンロードした画像）→ 保存用の画像
  async function fileToImage(file) {
    if (!file || !/^image\//.test(file.type)) throw new Error('画像ではないようです。');
    return shrink(await blobToDataUrl(file));
  }
  // 画像のURL（Geminiの画面からドラッグしたとき等）→ 保存用の画像（取れないときは null）
  async function urlToImage(url) {
    if (!/^https?:|^data:image\//.test(url || '')) return null;
    if (/^data:/.test(url)) return shrink(url);
    try { const r = await fetch(url, { mode: 'cors', credentials: 'omit' }); if (!r.ok) return null; const b = await r.blob(); return /^image\//.test(b.type) ? shrink(await blobToDataUrl(b)) : null; }
    catch { return null; }
  }
  const htmlImgSrc = html => { const m = /<img[^>]+src=["']([^"']+)["']/i.exec(html || ''); return m ? m[1].replace(/&amp;/g, '&') : ''; };
  const htmlToText = html => { const d = document.createElement('div'); d.innerHTML = String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n'); return (d.textContent || '').replace(/\n{3,}/g, '\n\n').trim(); };
  /** DataTransfer（貼り付け・ドロップ）から画像と文章を取り出す */
  async function fromTransfer(dt) {
    const out = { text: '', image: null, imageUrl: '' };
    if (!dt) return out;
    const file = [...(dt.files || [])].find(f => /^image\//.test(f.type)) || [...(dt.items || [])].filter(i => i.kind === 'file' && /^image\//.test(i.type)).map(i => i.getAsFile()).find(Boolean);
    if (file) out.image = await fileToImage(file);
    const html = dt.getData && dt.getData('text/html');
    const plain = dt.getData && dt.getData('text/plain');
    const uri = dt.getData && (dt.getData('text/uri-list') || '').split('\n').find(x => /^https?:/.test(x));
    if (!out.image) { out.imageUrl = htmlImgSrc(html) || (uri && /\.(png|jpe?g|webp|gif)|googleusercontent|gstatic/i.test(uri) ? uri : ''); if (out.imageUrl) out.image = await urlToImage(out.imageUrl); }
    out.text = (plain || htmlToText(html) || '').trim();
    if (out.imageUrl && out.text === out.imageUrl) out.text = '';
    return out;
  }
  /** ボタンでクリップボードを読む（画像・文章・HTMLの画像） */
  async function fromClipboard() {
    const out = { text: '', image: null, imageUrl: '' };
    try {
      if (!navigator.clipboard?.read) throw new Error('no read');
      for (const item of await navigator.clipboard.read()) {
        const imgType = item.types.find(t => /^image\//.test(t));
        if (imgType && !out.image) out.image = await shrink(await blobToDataUrl(await item.getType(imgType)));
        if (item.types.includes('text/html')) { const h = await (await item.getType('text/html')).text(); if (!out.image) { out.imageUrl = htmlImgSrc(h); if (out.imageUrl) out.image = await urlToImage(out.imageUrl); } if (!out.text) out.text = htmlToText(h); }
        if (item.types.includes('text/plain')) { const t = (await (await item.getType('text/plain')).text()).trim(); if (t) out.text = t; }
      }
    } catch (e) {
      try { out.text = (await navigator.clipboard.readText()).trim(); }
      catch { throw new Error('クリップボードを読みとれませんでした。この画面で Ctrl+V（Macは ⌘+V）を押して貼り付けてください。'); }
    }
    if (out.imageUrl && out.text === out.imageUrl) out.text = '';
    return out;
  }
  return { get, set, clear, ready, frame, test, generate, renderFlyer, flyerFromText, label, guide, fromClipboard, fromTransfer, fileToImage, webUrl: WEB, openWeb: () => window.open(WEB, '_blank', 'noopener') };
})();
