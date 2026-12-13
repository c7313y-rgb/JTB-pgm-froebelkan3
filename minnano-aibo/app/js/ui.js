/* 画面づくりの共通部品 */
window.UI = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // {漢字|よみ} → ルビ、**強調**
  const rich = s => esc(s).replace(/\{([^|{}]+)\|([^{}]+)\}/g, '<ruby>$1<rt>$2</rt></ruby>').replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  const plain = s => String(s ?? '').replace(/\{([^|{}]+)\|[^{}]+\}/g, '$1').replace(/\*\*/g, '');

  let toastTimer;
  function toast(msg, bad = false) {
    const el = $('.toast'); el.textContent = msg; el.classList.toggle('bad', bad); el.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.hidden = true, bad ? 6000 : 3200);
  }
  function modal(title, html, { wide = false, onClose } = {}) {
    const bg = document.createElement('div'); bg.className = 'modal-bg';
    bg.innerHTML = `<section class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="head"><h2>${esc(title)}</h2><button class="icon-btn" data-close aria-label="閉じる">✕</button></div><div class="mbody">${html}</div></section>`;
    const close = () => { bg.remove(); document.removeEventListener('keydown', key); onClose && onClose(); };
    const key = e => { if (e.key === 'Escape') close(); };
    bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]')) close(); });
    document.addEventListener('keydown', key);
    document.body.appendChild(bg); setTimeout(() => (bg.querySelector('input,textarea,select,button:not([data-close])') || bg.querySelector('[data-close]')).focus(), 30);
    return { el: bg.querySelector('.mbody'), close };
  }
  function confirmBox(title, text, okLabel = 'はい') {
    return new Promise(res => {
      const m = modal(title, `<p>${esc(text)}</p><div class="row end"><button class="btn ghost" data-no>やめる</button><button class="btn coral" data-yes>${esc(okLabel)}</button></div>`, { onClose: () => res(false) });
      m.el.querySelector('[data-no]').onclick = () => { m.close(); };
      m.el.querySelector('[data-yes]').onclick = () => { res(true); m.close(); };
    });
  }
  function confetti(n = 80) {
    const box = $('#confetti'); const colors = ['#ffc531', '#ff7a59', '#4fb3e8', '#2fbf9b', '#8b6cf0', '#ef6f9a'];
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i');
      p.style.left = Math.random() * 100 + 'vw'; p.style.background = colors[i % colors.length];
      p.style.animationDelay = Math.random() * .6 + 's'; p.style.animationDuration = 1.4 + Math.random() * 1.2 + 's';
      box.appendChild(p); setTimeout(() => p.remove(), 3500);
    }
  }
  function qrSvg(text, cell = 6) {
    const q = window.qrcode(0, 'M'); q.addData(text); q.make();
    return q.createSvgTag({ cellSize: cell, margin: 2, scalable: true });
  }
  // ひらがな → カタカナ（入力をやさしく）
  const toKana = s => window.AIBO_IDS ? window.AIBO_IDS.normKana(s) : String(s || '').replace(/[ぁ-ゖ]/g, c => String.fromCharCode(c.charCodeAt(0) + 0x60)).replace(/ /g, '　');
  // ID・パスワードの早見表（先生用／生徒用）
  const idGuide = (audience = 'teacher') => modal(audience === 'student' ? 'クラスコードについて' : 'ID・パスワードの早見表', window.AIBO_IDS.guideHtml(audience), { wide: audience !== 'student' });
  const pad2 = n => String(n).padStart(2, '0');
  // 生徒識別番号の 〇△××（学年・学級・席番）
  const seatCode = s => `${s.grade}${s.klass}${pad2(s.seat)}`;
  const seatLabel = s => `${s.grade}年${s.klass}組${s.seat}番`;
  const dt = v => { if (!v) return ''; const d = new Date(v); return `${d.getMonth() + 1}/${d.getDate()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
  const ago = v => { if (!v) return '—'; const s = (Date.now() - new Date(v)) / 1000; return s < 60 ? 'いま' : s < 3600 ? `${Math.floor(s / 60)}分前` : s < 86400 ? `${Math.floor(s / 3600)}時間前` : dt(v); };
  function downloadCsv(name, rows) {
    const body = rows.map(r => r.map(v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + body], { type: 'text/csv' })); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  function downloadBlob(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
  // 写真を小さくしてから保存（タブレットの大きな写真でも送れるように）
  function resizeImage(file, max = 1024, quality = .82) {
    return new Promise((res, rej) => {
      if (!/^image\//.test(file.type)) return rej(new Error('画像ファイルを選んでください。'));
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', quality)); };
      img.onerror = () => rej(new Error('画像を読みこめませんでした。'));
      img.src = url;
    });
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); toast('コピーしました。'); return true; }
    catch { const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); toast('コピーしました。'); } catch { toast('コピーできませんでした。手で選んでコピーしてください。', true); } t.remove(); }
  }
  const robo = (msg, extra = '') => `<div class="robo-tip ${extra}"><img src="assets/robo.svg" alt=""><div class="bubble">${msg}</div></div>`;
  const empty = msg => `<div class="empty"><img src="assets/robo.svg" alt=""><p>${msg}</p></div>`;
  // イラスト（本番モードは非公開ストレージから。体験モードは表示しない）
  async function fillIllust(box, ws, keys) {
    if (!box) return;
    const urls = await Promise.all(keys.map(k => window.AIBO_STORE.asset(`${ws}/${k}.jpg`).catch(() => null)));
    const ok = urls.filter(Boolean);
    if (!ok.length) { box.innerHTML = `<div class="note sun small">📘 本番モードでは、ここにワークシートのイラストが表示されます（書籍画像のため、ログインした人だけに表示）。</div>`; return; }
    box.innerHTML = ok.map(u => `<img src="${esc(u)}" alt="ワークシートのイラスト" loading="lazy">`).join('');
    box.querySelectorAll('img').forEach(img => img.onclick = () => modal('イラスト', `<img src="${esc(img.src)}" alt="" style="width:100%">`, { wide: true }));
  }
  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.innerHTML; btn.disabled = true; btn.innerHTML = `<span class="spinner ${btn.classList.contains('ghost') || btn.classList.contains('sun') ? 'dark' : ''}"></span>${label ? ' ' + esc(label) : ''}`; }
    else { btn.disabled = false; if (btn.dataset.label) btn.innerHTML = btn.dataset.label; }
  }
  return { $, $$, esc, rich, plain, toast, modal, idGuide, confirmBox, confetti, qrSvg, toKana, seatCode, seatLabel, dt, ago, downloadCsv, downloadBlob, resizeImage, copy, robo, empty, fillIllust, busy, pad2 };
})();
