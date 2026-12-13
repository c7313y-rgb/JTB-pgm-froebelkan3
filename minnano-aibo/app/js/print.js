/* 紙ワークシートの印刷（セクションごと）
 *  ・原本どおり：非公開ストレージの原本PDFから、選んだセクションのページだけを取り出す（本番モード）
 *  ・アプリ版：まとめ＋問題＋記入欄をA4で印刷（体験モードでも可）
 *  どちらも末尾に「チラシ制作AIスタジオ」へのQRコードのページを付けられます（紙→QRコード）。
 */
window.PRINT = (() => {
  const { $, esc, rich, toast, modal, busy } = UI;
  const S = window.AIBO_STORE;

  function dialog(u, t, onUpdate) {
    const left = t.printQuota - t.printsUsed;
    const m = modal(`印刷：${u.ws.no} ${u.label}`, `
      <div class="stack">
        <p><b>${rich(u.title)}</b>　（原本 ${u.pages.join('・')}ページ）</p>
        <label class="field"><span>印刷する枚数（人数分）</span><input type="number" id="copies" min="1" max="200" value="${Math.max(1, t.studentCount || t.studentLimit)}" style="max-width:160px"></label>
        <div class="field"><span>印刷のしかた</span>
          <label class="row"><input type="radio" name="pm" value="orig" ${S.live ? 'checked' : 'disabled'} style="width:22px;height:22px"> 原本どおり（ワークシートPDFのページ）${S.live ? '' : '<span class="small muted">※本番モードで使えます</span>'}</label>
          <label class="row"><input type="radio" name="pm" value="app" ${S.live ? '' : 'checked'} style="width:22px;height:22px"> アプリ版レイアウト（まとめ＋問題＋記入欄）</label></div>
        <label class="row"><input type="checkbox" id="qr" ${u.ws.id === 'c2' ? 'checked' : ''} style="width:22px;height:22px"> 最後に「チラシ制作AIスタジオ」へのQRコードのページを付ける</label>
        <p class="small muted">印刷できる回数：のこり <b>${left}</b> 回（1回の発行で何枚でも印刷できます）。印刷後の再印刷の枚数はアプリでは数えられません。</p>
        <div class="row end"><button class="btn ghost" data-close>やめる</button><button class="btn sun" id="go" ${left > 0 ? '' : 'disabled'}>🖨 PDFをつくって印刷</button></div>
      </div>`);
    m.el.querySelector('#go').onclick = async e => {
      const mode = m.el.querySelector('[name=pm]:checked').value, withQr = m.el.querySelector('#qr').checked, copies = +m.el.querySelector('#copies').value || 1;
      busy(e.target, true, 'じゅんび中…');
      try {
        const t2 = await S.call('record_print', { units: [u.id], copies });
        onUpdate && onUpdate(t2);
        if (mode === 'orig') await original(u, t, withQr); else await appLayout(u, t, withQr);
        m.close();
      } catch (er) { APP.fail(er); busy(e.target, false); }
    };
  }

  const studioUrl = t => TEACHER.joinUrl(t.id, 'studio');

  // QRページを画像にする（pdf-libに日本語フォントを入れずに済むよう、ブラウザで描く）
  function qrPagePng(t) {
    const W = 1240, H = 1754, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#173d59'; g.textAlign = 'center'; g.font = '900 64px "Zen Maru Gothic", sans-serif';
    g.fillText('チラシ制作AIスタジオ', W / 2, 260);
    g.font = '700 36px "Zen Maru Gothic", sans-serif'; g.fillStyle = '#1d2b36';
    g.fillText('タブレットのカメラでQRコードを読みとろう', W / 2, 340);
    const q = window.qrcode(0, 'M'); q.addData(studioUrl(t)); q.make();
    const n = q.getModuleCount(), size = 640, cell = size / n, x0 = (W - size) / 2, y0 = 420;
    g.fillStyle = '#000'; for (let r = 0; r < n; r++) for (let col = 0; col < n; col++) if (q.isDark(r, col)) g.fillRect(x0 + col * cell, y0 + r * cell, Math.ceil(cell), Math.ceil(cell));
    g.fillStyle = '#1d2b36'; g.font = '700 34px "Zen Maru Gothic", sans-serif';
    const lines = ['読みとったら、学年・組・番号となまえ（カタカナ）を入れてね。', `クラスコード：${t.id}`, '※ 名前・住所・電話番号などの個人情報は、AIに入れないこと。'];
    lines.forEach((l, i) => g.fillText(l, W / 2, 1180 + i * 64));
    g.font = '500 24px sans-serif'; g.fillStyle = '#5b6b78'; g.fillText(studioUrl(t), W / 2, 1420);
    return c.toDataURL('image/png');
  }

  async function loadPdfLib() {
    if (window.PDFLib) return window.PDFLib;
    await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/pdf-lib.min.js'; s.onload = res; s.onerror = () => rej(new Error('PDFの部品を読みこめませんでした。')); document.head.appendChild(s); });
    return window.PDFLib;
  }

  async function original(u, t, withQr) {
    const url = await S.asset(`${u.ws.id}/worksheet.pdf`);
    if (!url) throw new Error('原本PDFが登録されていません（README「教材ファイルの登録」）。アプリ版レイアウトで印刷してください。');
    const { PDFDocument } = await loadPdfLib();
    const src = await PDFDocument.load(await (await fetch(url)).arrayBuffer());
    const out = await PDFDocument.create();
    const pages = await out.copyPages(src, u.pages.map(p => p - 1));
    pages.forEach(p => out.addPage(p));
    if (withQr) {
      const png = await out.embedPng(qrPagePng(t));
      const pg = out.addPage([595.28, 841.89]); pg.drawImage(png, { x: 0, y: 0, width: 595.28, height: 841.89 });
    }
    const blob = new Blob([await out.save()], { type: 'application/pdf' });
    const name = `${u.ws.no}${u.label}_${u.ws.title}.pdf`.replace(/[\\/:*?"<>|！？]/g, '');
    const w = window.open(URL.createObjectURL(blob), '_blank');
    if (!w) UI.downloadBlob(name, blob);
    toast('PDFをつくりました。印刷の画面で「倍率100%・A4」を選んでください。');
  }

  async function appLayout(u, t, withQr) {
    const urls = u.sec ? (await Promise.all(u.sec.illust.slice(0, 2).map(k => S.asset(`${u.ws.id}/${k}.jpg`).catch(() => null)))).filter(Boolean) : [];
    const qHtml = q => {
      const lines = n => `<div class="p-lines">${'<div></div>'.repeat(n)}</div>`;
      switch (q.t) {
        case 'fields': return q.fields.map(f => `<div class="p-box">${esc(f)}</div>`).join('');
        case 'free': return lines(4);
        case 'sort': return `<div>${q.items.map(([k, x]) => `${esc(k)}　${esc(x)}`).join('<br>')}</div>${q.cats.map(c => `<div class="p-box">${esc(c)}：</div>`).join('')}`;
        case 'fill': return `<div>${esc(q.text).replace(/［(\d)］/g, '（　　　　　）')}</div><div class="small">【 ${q.bank.map(esc).join(' ・ ')} 】</div>`;
        case 'multi': return `<div>${q.options.map(([k, x]) => `${esc(k)}　${esc(x)}`).join('<br>')}</div><div class="p-box">答え：</div>`;
        case 'scale': return `<table style="width:100%">${q.items.map(i => `<tr><td>${esc(i)}</td>${q.levels.map(l => `<td>□${esc(l)}</td>`).join('')}</tr>`).join('')}</table>`;
      }
      return '';
    };
    const body = `<section class="pg">
        <div class="p-head"><b>${esc(u.ws.no)} ${esc(u.ws.title)}　${esc(u.label)}</b><span>みんなの生成AI ワークシート</span></div>
        <div class="p-name">　　年　　組　　番　名前</div>
        <h2>${rich(u.title)}</h2>
        <div class="p-sum">${u.sec ? u.sec.summary.map(p => `<p>${rich(p)}</p>`).join('') : `<ol>${u.ws.review.points.map(p => `<li>${esc(p)}</li>`).join('')}</ol>`}</div>
        ${urls.length ? `<div style="display:flex;gap:8px">${urls.map(x => `<img src="${esc(x)}" style="width:48%;border-radius:6px">`).join('')}</div>` : ''}
      </section>
      <section class="pg"><div class="p-head"><b>${esc(u.label)}　問題（考えよう）</b><span>　　年　　組　　番</span></div>
        ${u.questions.map((q, i) => `<div class="p-q"><b>${i + 1}　${rich(q.q)}</b>${qHtml(q)}</div>`).join('')}
        <p class="p-src">出典：${esc(u.ws.source)}</p></section>
      ${withQr ? `<section class="pg p-qr"><h1>チラシ制作AIスタジオ</h1><p>タブレットのカメラでQRコードを読みとろう</p>${UI.qrSvg(studioUrl(t))}<p>クラスコード：<b>${esc(t.id)}</b></p><p>※ 名前・住所・電話番号などの個人情報は、AIに入れないこと。</p></section>` : ''}`;
    const area = $('#print-area'); area.innerHTML = body;
    await Promise.all([...area.querySelectorAll('img')].map(img => img.complete ? 0 : new Promise(r => { img.onload = img.onerror = r; })));
    setTimeout(() => { window.print(); }, 150);
  }

  // 完成したチラシのPDF（印刷画面から「PDFに保存」）
  function flyer(work, result, who) {
    $('#print-area').innerHTML = `<section class="pg p-flyer">
      <div class="p-head"><b>${esc(work.title || 'チラシ')}</b><span>みんなの生成AI チラシ制作AIスタジオ</span></div>
      ${result.image ? `<img src="${esc(result.image)}" alt="">` : ''}
      ${result.text ? `<div style="white-space:pre-wrap;font-size:10.5pt;margin-top:8px">${esc(result.text)}</div>` : ''}
      <p class="p-src">制作：${esc(who || '')}　｜　Geminiの回答をもとに、自分たちで確かめて完成（${UI.dt(result.at)}）</p></section>`;
    setTimeout(() => window.print(), 150);
  }
  return { dialog, flyer };
})();
