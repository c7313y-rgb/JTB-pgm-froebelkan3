/*
 * データの保存先（2つのモードを同じ操作で使えるようにしています）
 *  ・本番モード：config.js に Supabase の URL と anon キーを入れると有効。
 *      先生・生徒の端末から送った内容がサーバーに集まり、先生の画面に一覧表示されます。
 *  ・体験モード：設定が空のとき。データはこのブラウザの中だけに保存されます。
 *      同じブラウザで「先生のタブ」と「生徒のタブ」を開くと、集約の流れを体験できます。
 */
window.AIBO_STORE = (() => {
  const cfg = window.AIBO_APP_CONFIG || {};
  const live = !!(cfg.supabaseUrl && cfg.supabaseAnonKey);
  const WHO_KEY = 'aibo.who';
  const whoStore = live ? localStorage : sessionStorage; // 体験モードはタブごとに先生／生徒を分けられる

  const who = {
    get() { try { return JSON.parse(whoStore.getItem(WHO_KEY) || 'null'); } catch { return null; } },
    set(v) { v ? whoStore.setItem(WHO_KEY, JSON.stringify(v)) : whoStore.removeItem(WHO_KEY); }
  };

  /* ================= 本番：Supabase ================= */
  let sb = null, ready = null;
  function client() {
    if (!ready) ready = (async () => {
      if (!window.supabase) await new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = (window.AIBO_VENDOR_BASE || 'vendor/') + 'supabase.min.js'; sc.onload = res; sc.onerror = () => rej(new Error('サーバーに接続できません。ネットワークを確認してください。')); document.head.appendChild(sc); });
      sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, { auth: { persistSession: true, storageKey: 'aibo-auth' } });
      const { data } = await sb.auth.getSession();
      if (!data.session) {
        const { error } = await sb.auth.signInAnonymously();
        if (error) throw new Error('サーバーへの接続を準備できませんでした（匿名ログインが無効の可能性）。');
      }
      return sb;
    })().catch(e => { ready = null; throw e; });
    return ready;
  }
  async function rpcLive(name, p = {}) {
    const c = await client();
    const { data, error } = await c.rpc('aibo_' + name, { p });
    if (error) {
      const msg = (error.message || '').replace(/^.*?ERROR:\s*/, '');
      if (/JWT|expired|refresh/i.test(msg)) { ready = null; await c.auth.signOut().catch(() => {}); }
      throw new Error(msg || '通信に失敗しました。もう一度お試しください。');
    }
    return data;
  }
  const urlCache = {};
  async function assetLive(path) {
    if (urlCache[path] && urlCache[path].exp > Date.now()) return urlCache[path].url;
    const c = await client();
    const { data, error } = await c.storage.from('aibo-private').createSignedUrl(path, 3600);
    if (error || !data) return null;
    urlCache[path] = { url: data.signedUrl, exp: Date.now() + 3500e3 };
    return data.signedUrl;
  }

  /* ================= 体験：ブラウザ内 ================= */
  const DB_KEY = 'aibo.demo.db.v1';
  const load = () => { try { return JSON.parse(localStorage.getItem(DB_KEY)) || null; } catch { return null; } };
  const blank = () => ({ schools: {}, teachers: {}, students: {}, answers: {}, tests: {}, results: {}, works: {}, attempts: {} });
  const nowIso = () => new Date().toISOString();
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(16).slice(2) + Date.now());
  const code = p => { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let r = p + '-'; for (let i = 0; i < 6; i++) r += a[Math.floor(Math.random() * a.length)]; return r; };
  const fail = m => { throw new Error(m); };
  const ID = window.AIBO_IDS || { normId: v => String(v || '').trim().toUpperCase(), normKana: v => String(v || '').trim() };
  const notFound = code => fail(/^T-[A-Z0-9]{6}$/.test(code)
    ? 'クラスコードが見つかりません。先生に確かめてね。（体験モードでは、先生と同じ端末・同じブラウザで発行したクラスにだけ参加できます）'
    : 'クラスコードが見つかりません。先生に確かめてね。');
  async function sha(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
  function tx(fn) {
    const db = load() || blank(); const r = fn(db);
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); }
    catch { fail('この端末の保存できる量をこえました（画像が多いため）。古い作品の画像を減らすか、はじめの画面の「体験データを消す」で整理してください。'); }
    return r;
  }
  function me(db) { const w = who.get(); if (!w) fail('ログインが必要です。'); return w; }
  function teacherJson(db, t) {
    const s = db.schools[t.schoolId];
    return { id: t.id, schoolId: s.id, schoolName: s.name, level: s.level, pref: s.pref, name: t.name, studentLimit: t.studentLimit,
      printQuota: t.printQuota, printsUsed: t.printsUsed, open: t.open, settings: t.settings,
      studentCount: Object.values(db.students).filter(x => x.teacherId === t.id).length };
  }
  const asTeacher = db => { const w = me(db); if (w.role !== 'teacher') fail('先生用の画面です。'); return db.teachers[w.teacherId] || fail('ログインが必要です。'); };
  const asStudent = db => { const w = me(db); if (w.role !== 'student') fail('生徒用の画面です。'); return db.students[w.studentId] || fail('ログインが必要です。'); };
  const workJson = (w, full) => ({ ...w, form: full ? w.form : { ...w.form, images: undefined },
    results: full ? w.results : w.results.map(r => ({ at: r.at, by: r.by, text: (r.text || '').slice(0, 200), hasImage: !!r.image })) });

  const local = {
    async register_teacher(p) {
      if ((p.password || '').length < 8) fail('パスワードは8文字以上にしてください。');
      const pw = await sha('aibo|' + p.password);
      return tx(db => {
        let sid = ID.normId(p.schoolId);
        if (sid) { if (!db.schools[sid]) fail('学校IDが見つかりません。入力をお確かめください。'); }
        else {
          if (!(p.schoolName || '').trim()) fail('学校名を入力してください。');
          if (!['elementary', 'junior'].includes(p.level)) fail('校種を選んでください。');
          do sid = code('S'); while (db.schools[sid]);
          db.schools[sid] = { id: sid, name: p.schoolName.trim(), level: p.level, pref: p.pref || '' };
        }
        let tid; do tid = code('T'); while (db.teachers[tid]);
        db.teachers[tid] = { id: tid, schoolId: sid, name: (p.teacherName || '').trim().slice(0, 40), email: (p.email || '').trim(), pw,
          studentLimit: 40, printQuota: 30, printsUsed: 0, open: [], settings: { geminiWeb: db.schools[sid].level === 'junior' } };
        who.set({ role: 'teacher', teacherId: tid });
        return { schoolId: sid, teacherId: tid, teacher: teacherJson(db, db.teachers[tid]) };
      });
    },
    async teacher_login(p) {
      const pw = await sha('aibo|' + (p.password || ''));
      return tx(db => {
        const t = db.teachers[ID.normId(p.teacherId)];
        if (!t || t.pw !== pw) fail('教師IDまたはパスワードがちがいます。');
        who.set({ role: 'teacher', teacherId: t.id });
        return teacherJson(db, t);
      });
    },
    async logout() { who.set(null); return {}; },
    async teacher_me() { return tx(db => teacherJson(db, asTeacher(db))); },
    async teacher_update(p) {
      return tx(db => { const t = asTeacher(db);
        if (p.studentLimit) t.studentLimit = Math.max(1, Math.min(200, +p.studentLimit));
        if (p.open) t.open = p.open; if (p.settings) t.settings = { ...t.settings, ...p.settings }; if (p.name != null) t.name = p.name;
        return teacherJson(db, t); });
    },
    async change_password(p) {
      const cur = await sha('aibo|' + (p.current || '')), nx = await sha('aibo|' + (p.next || ''));
      return tx(db => { const t = asTeacher(db); if (t.pw !== cur) fail('今のパスワードがちがいます。'); if ((p.next || '').length < 8) fail('新しいパスワードは8文字以上にしてください。'); t.pw = nx; return {}; });
    },
    async room_info(p) {
      return tx(db => { const c = ID.normId(p.code); const t = db.teachers[c]; if (!t) notFound(c);
        const s = db.schools[t.schoolId]; return { code: t.id, schoolName: s.name, level: s.level, teacherName: t.name }; });
    },
    async student_join(p) {
      return tx(db => {
        const c = ID.normId(p.code); const t = db.teachers[c]; if (!t) notFound(c);
        const s = db.schools[t.schoolId];
        let k = ID.normKana(p.kana); if (!/^[ァ-ヶー　 ]+$/.test(k) || k.length > 30) fail('なまえは全角カタカナで入力してね。');
        k = k.replace(/[　 ]+/g, '　');
        let st = Object.values(db.students).find(x => x.teacherId === t.id && x.grade === +p.grade && x.klass === +p.klass && x.seat === +p.seat);
        if (st) { if (st.kana.replace(/　/g, '') !== k.replace(/　/g, '')) fail('この番号は、ほかのなまえで登録されています。先生に伝えてね。'); st.lastSeen = nowIso(); }
        else {
          if (Object.values(db.students).filter(x => x.teacherId === t.id).length >= t.studentLimit) fail(`参加できる人数（${t.studentLimit}人）をこえています。先生に伝えてね。`);
          st = { id: uuid(), teacherId: t.id, grade: +p.grade, klass: +p.klass, seat: +p.seat, kana: k, createdAt: nowIso(), lastSeen: nowIso() };
          db.students[st.id] = st;
        }
        who.set({ role: 'student', teacherId: t.id, studentId: st.id });
        return { student: { id: st.id, grade: st.grade, klass: st.klass, seat: st.seat, kana: st.kana, schoolId: s.id, teacherId: t.id },
          room: { code: t.id, schoolName: s.name, level: s.level, teacherName: t.name } };
      });
    },
    async student_room() {
      return tx(db => { const st = asStudent(db); const t = db.teachers[st.teacherId]; st.lastSeen = nowIso();
        return { open: t.open, level: db.schools[t.schoolId].level, settings: t.settings,
          tests: Object.values(db.tests).filter(x => x.teacherId === t.id && x.open).sort((a, b) => a.createdAt < b.createdAt ? -1 : 1)
            .map(x => ({ id: x.id, title: x.title, questions: x.questions.map(({ answer, explain, ...q }) => q), done: !!db.results[x.id + '|' + st.id] })) }; });
    },
    async save_answer(p) {
      return tx(db => { const st = asStudent(db);
        db.answers[st.id + '|' + p.unit] = { studentId: st.id, teacherId: st.teacherId, unit: p.unit, data: p.data || {}, done: !!p.done, updatedAt: nowIso() };
        return { savedAt: nowIso() }; });
    },
    async my_answers() { return tx(db => { const st = asStudent(db); return Object.values(db.answers).filter(a => a.studentId === st.id); }); },
    async list_students() {
      return tx(db => { const t = asTeacher(db);
        return Object.values(db.students).filter(s => s.teacherId === t.id)
          .sort((a, b) => a.grade - b.grade || a.klass - b.klass || a.seat - b.seat)
          .map(s => ({ id: s.id, grade: s.grade, klass: s.klass, seat: s.seat, kana: s.kana, lastSeen: s.lastSeen,
            units: Object.fromEntries(Object.values(db.answers).filter(a => a.studentId === s.id).map(a => [a.unit, a.done])) })); });
    },
    async remove_student(p) { return tx(db => { const t = asTeacher(db); const s = db.students[p.id]; if (s && s.teacherId === t.id) delete db.students[p.id]; return {}; }); },
    async list_answers(p) { return tx(db => { const t = asTeacher(db); return Object.values(db.answers).filter(a => a.teacherId === t.id && a.unit === p.unit && db.students[a.studentId]); }); },
    async save_test(p) {
      return tx(db => { const t = asTeacher(db); let x;
        if (p.id) { x = db.tests[p.id]; if (!x || x.teacherId !== t.id) fail('テストが見つかりません。');
          if (p.title != null) x.title = p.title; if (p.questions) x.questions = p.questions; if (p.open != null) x.open = !!p.open; }
        else { x = { id: uuid(), teacherId: t.id, title: p.title || 'テスト', questions: p.questions || [], open: !!p.open, createdAt: nowIso() }; db.tests[x.id] = x; }
        return { id: x.id, title: x.title, questions: x.questions, open: x.open, createdAt: x.createdAt }; });
    },
    async delete_test(p) { return tx(db => { const t = asTeacher(db); if (db.tests[p.id]?.teacherId === t.id) delete db.tests[p.id]; return {}; }); },
    async list_tests() {
      return tx(db => { const t = asTeacher(db);
        return Object.values(db.tests).filter(x => x.teacherId === t.id).sort((a, b) => a.createdAt < b.createdAt ? 1 : -1)
          .map(x => ({ ...x, count: Object.values(db.results).filter(r => r.testId === x.id).length })); });
    },
    async submit_test(p) {
      return tx(db => { const st = asStudent(db); const x = db.tests[p.testId];
        if (!x || x.teacherId !== st.teacherId || !x.open) fail('このテストは今は受けられません。');
        let score = 0; const detail = x.questions.map((q, i) => { const ok = p.answers[i] != null && p.answers[i] === q.answer; if (ok) score++; return { ok, answer: q.answer, explain: q.explain || null }; });
        db.results[x.id + '|' + st.id] = { testId: x.id, studentId: st.id, teacherId: st.teacherId, answers: p.answers, score, total: x.questions.length, submittedAt: nowIso() };
        return { score, total: x.questions.length, detail }; });
    },
    async list_results(p) { return tx(db => { const t = asTeacher(db); return Object.values(db.results).filter(r => r.testId === p.testId && r.teacherId === t.id && db.students[r.studentId]); }); },
    async save_work(p) {
      return tx(db => { const w = me(db); const entry = { at: nowIso(), who: w.role, action: p.action || '保存', detail: p.detail || '' }; let x;
        if (p.id) { x = db.works[p.id]; if (!x || x.teacherId !== w.teacherId || (w.role === 'student' && x.studentId !== w.studentId)) fail('作品が見つかりません。');
          if (p.form) x.form = p.form; if (p.title != null) x.title = p.title; if (p.status) x.status = p.status; x.log.push(entry); x.updatedAt = nowIso(); }
        else { x = { id: uuid(), teacherId: w.teacherId, studentId: w.studentId || null, title: p.title || 'チラシ', form: p.form || {}, status: p.status || 'draft',
          results: [], log: [entry], createdAt: nowIso(), updatedAt: nowIso() }; db.works[x.id] = x; }
        return workJson(x, false); });
    },
    async add_result(p) {
      return tx(db => { const w = me(db); const x = db.works[p.workId];
        if (!x || x.teacherId !== w.teacherId || (w.role === 'student' && x.studentId !== w.studentId)) fail('作品が見つかりません。');
        x.results.push({ at: nowIso(), by: p.by || w.role, text: p.text || '', image: p.image || null });
        x.status = 'generated'; x.log.push({ at: nowIso(), who: w.role, action: 'Geminiの回答を保存', detail: p.by || '' }); x.updatedAt = nowIso();
        return workJson(x, false); });
    },
    async get_work(p) {
      return tx(db => { const w = me(db); const x = db.works[p.id];
        if (!x || x.teacherId !== w.teacherId || (w.role === 'student' && x.studentId !== w.studentId)) fail('作品が見つかりません。');
        return workJson(x, true); });
    },
    async list_works() {
      return tx(db => { const w = me(db);
        return Object.values(db.works).filter(x => x.teacherId === w.teacherId && (w.role === 'teacher' || x.studentId === w.studentId))
          .sort((a, b) => a.updatedAt < b.updatedAt ? 1 : -1).map(x => workJson(x, false)); });
    },
    async record_print(p) {
      return tx(db => { const t = asTeacher(db); if (t.printsUsed >= t.printQuota) fail(`印刷できる回数（${t.printQuota}回）を使い切りました。JTB教育事業部へご相談ください。`);
        t.printsUsed++; return teacherJson(db, t); });
    }
  };

  // 入力のゆれをそろえてから送る（全角・「ー」・小文字・ハイフンなし・半角カナ・ひらがな）
  function prep(p) {
    if (!p || typeof p !== 'object') return p;
    const q = { ...p };
    ['code', 'teacherId', 'schoolId'].forEach(k => { if (typeof q[k] === 'string') q[k] = ID.normId(q[k]); });
    if (typeof q.kana === 'string') q.kana = ID.normKana(q.kana);
    return q;
  }
  async function call(name, p = {}) {
    p = prep(p);
    if (live) return rpcLive(name, p);
    if (!local[name]) throw new Error('unknown: ' + name);
    // 体験モードでも通信している感覚が出るよう、わずかに待つ
    await new Promise(r => setTimeout(r, 120));
    return local[name](p);
  }

  return {
    live, call, who,
    asset: path => live ? assetLive(path) : Promise.resolve(null),
    resetDemo() { localStorage.removeItem(DB_KEY); sessionStorage.removeItem(WHO_KEY); }
  };
})();
