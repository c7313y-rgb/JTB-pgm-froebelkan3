-- =====================================================================
-- みんなの生成AI（みんAI）教材アプリ — Supabase セットアップSQL
-- 使い方：Supabase の「SQL Editor」にこのファイルの全文を貼り付けて「Run」。
-- 何度実行しても壊れないように作っています（再実行OK）。
--
-- 設計方針
--  ・テーブルは RLS を有効にし、直接の読み書きは一切許可しません。
--  ・アプリからの操作はすべて aibo_* 関数（security definer）経由で行い、
--    関数の中で「先生か・生徒か・どの先生のクラスか」を必ず確認します。
--  ・利用者は Supabase の匿名ログイン（Anonymous Sign-ins）で端末ごとに
--    識別し、教師ID／パスワード、または 学年・組・番号＋氏名 で役割を結び付けます。
--  ・ワークシート原本・イラスト（書籍画像を含む）は非公開バケット aibo-private に置き、
--    ログイン済みの先生・生徒だけが署名付きURLで閲覧できます。
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------- テーブル ----------
create table if not exists public.aibo_schools (
  id text primary key,
  name text not null,
  level text not null check (level in ('elementary','junior')),
  pref text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.aibo_teachers (
  id text primary key,
  school_id text not null references public.aibo_schools(id),
  name text not null default '',
  email text not null default '',
  pw_hash text not null,
  student_limit int not null default 40 check (student_limit between 1 and 200),
  print_quota int not null default 30,
  prints_used int not null default 0,
  open jsonb not null default '[]'::jsonb,          -- 生徒に開いている単元 ["c1-1","c2-3",...]
  settings jsonb not null default '{}'::jsonb,      -- {geminiWeb:true, ...}
  created_at timestamptz not null default now()
);

create table if not exists public.aibo_students (
  id uuid primary key default gen_random_uuid(),
  teacher_id text not null references public.aibo_teachers(id) on delete cascade,
  grade int not null check (grade between 1 and 6),
  klass int not null check (klass between 1 and 20),
  seat int not null check (seat between 1 and 60),
  kana text not null,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  unique (teacher_id, grade, klass, seat)
);

create table if not exists public.aibo_members (
  uid uuid primary key,
  role text not null check (role in ('teacher','student')),
  teacher_id text not null references public.aibo_teachers(id) on delete cascade,
  student_id uuid references public.aibo_students(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.aibo_answers (
  student_id uuid not null references public.aibo_students(id) on delete cascade,
  teacher_id text not null references public.aibo_teachers(id) on delete cascade,
  unit text not null,                      -- 例 "c1-1"
  data jsonb not null default '{}'::jsonb,
  done boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (student_id, unit)
);

create table if not exists public.aibo_tests (
  id uuid primary key default gen_random_uuid(),
  teacher_id text not null references public.aibo_teachers(id) on delete cascade,
  title text not null,
  questions jsonb not null default '[]'::jsonb,
  is_open boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.aibo_results (
  test_id uuid not null references public.aibo_tests(id) on delete cascade,
  student_id uuid not null references public.aibo_students(id) on delete cascade,
  teacher_id text not null,
  answers jsonb not null,
  score int not null,
  total int not null,
  submitted_at timestamptz not null default now(),
  primary key (test_id, student_id)
);

create table if not exists public.aibo_works (
  id uuid primary key default gen_random_uuid(),
  teacher_id text not null references public.aibo_teachers(id) on delete cascade,
  student_id uuid references public.aibo_students(id) on delete cascade,
  title text not null default '',
  form jsonb not null default '{}'::jsonb,       -- 定型フォーム（素材部＋プロンプト部）
  status text not null default 'draft' check (status in ('draft','sent','generated','ok')),
  results jsonb not null default '[]'::jsonb,    -- 回答ストレージ [{at,by,text,image}]
  log jsonb not null default '[]'::jsonb,        -- 操作ログ [{at,who,action,detail}]
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table if not exists public.aibo_prints (
  id bigint generated always as identity primary key,
  teacher_id text not null references public.aibo_teachers(id) on delete cascade,
  units jsonb not null,
  copies int not null,
  at timestamptz not null default now()
);

create table if not exists public.aibo_attempts (
  key text primary key,
  count int not null default 0,
  reset_at timestamptz not null
);

alter table public.aibo_schools  enable row level security;
alter table public.aibo_teachers enable row level security;
alter table public.aibo_students enable row level security;
alter table public.aibo_members  enable row level security;
alter table public.aibo_answers  enable row level security;
alter table public.aibo_tests    enable row level security;
alter table public.aibo_results  enable row level security;
alter table public.aibo_works    enable row level security;
alter table public.aibo_prints   enable row level security;
alter table public.aibo_attempts enable row level security;
-- ポリシーを作らない＝直接アクセス不可。すべて下の関数経由。

-- ---------- 共通ヘルパー ----------
create or replace function public._aibo_code(prefix text) returns text
language plpgsql as $$
declare a text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; r text := prefix || '-'; i int;
begin
  for i in 1..6 loop r := r || substr(a, 1 + floor(random()*length(a))::int, 1); end loop;
  return r;
end $$;

create or replace function public._aibo_me() returns public.aibo_members
language plpgsql security definer set search_path = public as $$
declare m public.aibo_members;
begin
  if auth.uid() is null then raise exception 'ログインが必要です。' using errcode = '28000'; end if;
  select * into m from public.aibo_members where uid = auth.uid();
  if not found then raise exception 'ログインが必要です。' using errcode = '28000'; end if;
  return m;
end $$;

create or replace function public._aibo_teacher_json(t public.aibo_teachers) returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object('id', t.id, 'schoolId', t.school_id, 'schoolName', s.name, 'level', s.level,
    'pref', s.pref, 'name', t.name, 'studentLimit', t.student_limit, 'printQuota', t.print_quota,
    'printsUsed', t.prints_used, 'open', t.open, 'settings', t.settings,
    'studentCount', (select count(*) from public.aibo_students x where x.teacher_id = t.id))
  from public.aibo_schools s where s.id = t.school_id
$$;

create or replace function public._aibo_rate(k text, mx int) returns void
language plpgsql security definer set search_path = public as $$
declare a public.aibo_attempts;
begin
  select * into a from public.aibo_attempts where key = k;
  if found and a.reset_at > now() and a.count >= mx then
    raise exception '試行回数が多すぎます。15分ほど待ってからお試しください。';
  end if;
  insert into public.aibo_attempts(key, count, reset_at) values (k, 1, now() + interval '15 minutes')
  on conflict (key) do update set
    count = case when aibo_attempts.reset_at < now() then 1 else aibo_attempts.count + 1 end,
    reset_at = case when aibo_attempts.reset_at < now() then excluded.reset_at else aibo_attempts.reset_at end;
end $$;

-- テストの正解を除いた設問（生徒向け）
create or replace function public._aibo_strip(q jsonb) returns jsonb
language sql immutable as $$
  select coalesce(jsonb_agg(x - 'answer' - 'explain'), '[]'::jsonb) from jsonb_array_elements(q) x
$$;

-- ---------- 先生：登録・ログイン ----------
create or replace function public.aibo_register_teacher(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare sid text := upper(trim(coalesce(p->>'schoolId',''))); tid text; t public.aibo_teachers; s public.aibo_schools;
begin
  if auth.uid() is null then raise exception 'ログインが必要です。'; end if;
  perform public._aibo_rate('reg:' || auth.uid()::text, 10);
  if length(coalesce(p->>'password','')) < 8 then raise exception 'パスワードは8文字以上にしてください。'; end if;
  if sid <> '' then
    select * into s from aibo_schools where id = sid;
    if not found then raise exception '学校IDが見つかりません。入力をお確かめください。'; end if;
  else
    if coalesce(trim(p->>'schoolName'),'') = '' then raise exception '学校名を入力してください。'; end if;
    if coalesce(p->>'level','') not in ('elementary','junior') then raise exception '校種を選んでください。'; end if;
    loop sid := _aibo_code('S'); exit when not exists(select 1 from aibo_schools where id = sid); end loop;
    insert into aibo_schools(id, name, level, pref) values (sid, trim(p->>'schoolName'), p->>'level', coalesce(p->>'pref',''))
    returning * into s;
  end if;
  loop tid := _aibo_code('T'); exit when not exists(select 1 from aibo_teachers where id = tid); end loop;
  insert into aibo_teachers(id, school_id, name, email, pw_hash, settings)
  values (tid, sid, left(coalesce(trim(p->>'teacherName'),''), 40), left(coalesce(trim(p->>'email'),''), 120),
          crypt(p->>'password', gen_salt('bf', 10)),
          jsonb_build_object('geminiWeb', s.level = 'junior'))
  returning * into t;
  insert into aibo_members(uid, role, teacher_id) values (auth.uid(), 'teacher', tid)
  on conflict (uid) do update set role = 'teacher', teacher_id = tid, student_id = null;
  return jsonb_build_object('schoolId', sid, 'teacherId', tid, 'teacher', _aibo_teacher_json(t));
end $$;

create or replace function public.aibo_teacher_login(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare tid text := upper(trim(coalesce(p->>'teacherId',''))); t public.aibo_teachers;
begin
  if auth.uid() is null then raise exception 'ログインが必要です。'; end if;
  perform _aibo_rate('login:' || tid, 10);
  select * into t from aibo_teachers where id = tid;
  if not found or t.pw_hash <> crypt(coalesce(p->>'password',''), t.pw_hash) then
    raise exception '教師IDまたはパスワードがちがいます。';
  end if;
  delete from aibo_attempts where key = 'login:' || tid;
  insert into aibo_members(uid, role, teacher_id) values (auth.uid(), 'teacher', tid)
  on conflict (uid) do update set role = 'teacher', teacher_id = tid, student_id = null;
  return _aibo_teacher_json(t);
end $$;

create or replace function public.aibo_logout(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
begin delete from aibo_members where uid = auth.uid(); return '{}'::jsonb; end $$;

create or replace function public.aibo_teacher_me(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m aibo_members := _aibo_me(); t aibo_teachers;
begin
  if m.role <> 'teacher' then raise exception '先生用の画面です。'; end if;
  select * into t from aibo_teachers where id = m.teacher_id;
  return _aibo_teacher_json(t);
end $$;

create or replace function public.aibo_teacher_update(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m aibo_members := _aibo_me(); t aibo_teachers;
begin
  if m.role <> 'teacher' then raise exception '先生だけが変更できます。'; end if;
  update aibo_teachers set
    student_limit = coalesce((p->>'studentLimit')::int, student_limit),
    open = coalesce(p->'open', open),
    settings = settings || coalesce(p->'settings', '{}'::jsonb),
    name = coalesce(left(p->>'name', 40), name)
  where id = m.teacher_id returning * into t;
  return _aibo_teacher_json(t);
end $$;

create or replace function public.aibo_change_password(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare m aibo_members := _aibo_me(); t aibo_teachers;
begin
  if m.role <> 'teacher' then raise exception '先生だけが変更できます。'; end if;
  select * into t from aibo_teachers where id = m.teacher_id;
  if t.pw_hash <> crypt(coalesce(p->>'current',''), t.pw_hash) then raise exception '今のパスワードがちがいます。'; end if;
  if length(coalesce(p->>'next','')) < 8 then raise exception '新しいパスワードは8文字以上にしてください。'; end if;
  update aibo_teachers set pw_hash = crypt(p->>'next', gen_salt('bf', 10)) where id = t.id;
  return '{}'::jsonb;
end $$;

-- ---------- 生徒：参加 ----------
create or replace function public.aibo_room_info(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t aibo_teachers; s aibo_schools;
begin
  perform _aibo_rate('room:' || coalesce(auth.uid()::text, 'anon'), 60);
  select * into t from aibo_teachers where id = upper(trim(coalesce(p->>'code','')));
  if not found then raise exception 'クラスコードが見つかりません。先生に確かめてね。'; end if;
  select * into s from aibo_schools where id = t.school_id;
  return jsonb_build_object('code', t.id, 'schoolName', s.name, 'level', s.level, 'teacherName', t.name);
end $$;

create or replace function public.aibo_student_join(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t aibo_teachers; s aibo_schools; st aibo_students; k text := trim(coalesce(p->>'kana',''));
  g int := (p->>'grade')::int; c int := (p->>'klass')::int; n int := (p->>'seat')::int;
begin
  if auth.uid() is null then raise exception 'ログインが必要です。'; end if;
  perform _aibo_rate('join:' || auth.uid()::text, 30);
  select * into t from aibo_teachers where id = upper(trim(coalesce(p->>'code','')));
  if not found then raise exception 'クラスコードが見つかりません。先生に確かめてね。'; end if;
  select * into s from aibo_schools where id = t.school_id;
  if k !~ '^[ァ-ヶー　 ]+$' or length(k) > 30 then raise exception 'なまえは全角カタカナで入力してね。'; end if;
  k := regexp_replace(k, '[　 ]+', '　', 'g');
  select * into st from aibo_students where teacher_id = t.id and grade = g and klass = c and seat = n;
  if found then
    if replace(st.kana, '　', '') <> replace(k, '　', '') then
      raise exception 'この番号は、ほかのなまえで登録されています。先生に伝えてね。';
    end if;
    update aibo_students set last_seen = now() where id = st.id returning * into st;
  else
    if (select count(*) from aibo_students where teacher_id = t.id) >= t.student_limit then
      raise exception '参加できる人数（%人）をこえています。先生に伝えてね。', t.student_limit;
    end if;
    insert into aibo_students(teacher_id, grade, klass, seat, kana) values (t.id, g, c, n, k) returning * into st;
  end if;
  insert into aibo_members(uid, role, teacher_id, student_id) values (auth.uid(), 'student', t.id, st.id)
  on conflict (uid) do update set role = 'student', teacher_id = t.id, student_id = st.id;
  return jsonb_build_object('student', jsonb_build_object('id', st.id, 'grade', st.grade, 'klass', st.klass,
      'seat', st.seat, 'kana', st.kana, 'schoolId', s.id, 'teacherId', t.id),
    'room', jsonb_build_object('code', t.id, 'schoolName', s.name, 'level', s.level, 'teacherName', t.name));
end $$;

create or replace function public.aibo_student_room(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m aibo_members := _aibo_me(); t aibo_teachers; s aibo_schools;
begin
  if m.role <> 'student' then raise exception '生徒用の画面です。'; end if;
  select * into t from aibo_teachers where id = m.teacher_id;
  select * into s from aibo_schools where id = t.school_id;
  update aibo_students set last_seen = now() where id = m.student_id;
  return jsonb_build_object('open', t.open, 'level', s.level, 'settings', t.settings,
    'tests', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title,
       'questions', _aibo_strip(x.questions),
       'done', exists(select 1 from aibo_results r where r.test_id = x.id and r.student_id = m.student_id)) order by x.created_at)
       from aibo_tests x where x.teacher_id = t.id and x.is_open), '[]'::jsonb));
end $$;

-- ---------- ワークシート回答 ----------
create or replace function public.aibo_save_answer(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m aibo_members := _aibo_me();
begin
  if m.role <> 'student' then raise exception '生徒の回答だけを保存できます。'; end if;
  if length((p->'data')::text) > 20000 then raise exception '文章が長すぎます。'; end if;
  insert into aibo_answers(student_id, teacher_id, unit, data, done, updated_at)
  values (m.student_id, m.teacher_id, p->>'unit', coalesce(p->'data','{}'::jsonb), coalesce((p->>'done')::boolean, false), now())
  on conflict (student_id, unit) do update set data = excluded.data, done = excluded.done, updated_at = now();
  return jsonb_build_object('savedAt', now());
end $$;

create or replace function public.aibo_my_answers(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m aibo_members := _aibo_me();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('unit', unit, 'data', data, 'done', done, 'updatedAt', updated_at))
    from aibo_answers where student_id = m.student_id), '[]'::jsonb);
end $$;

create or replace function public.aibo_list_students(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m aibo_members := _aibo_me();
begin
  if m.role <> 'teacher' then raise exception '先生用の画面です。'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'grade', s.grade, 'klass', s.klass, 'seat', s.seat,
     'kana', s.kana, 'lastSeen', s.last_seen,
     'units', (select coalesce(jsonb_object_agg(a.unit, a.done), '{}'::jsonb) from aibo_answers a where a.student_id = s.id))
     order by s.grade, s.klass, s.seat) from aibo_students s where s.teacher_id = m.teacher_id), '[]'::jsonb);
end $$;

create or replace function public.aibo_remove_student(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m aibo_members := _aibo_me();
begin
  if m.role <> 'teacher' then raise exception '先生だけが操作できます。'; end if;
  delete from aibo_students where id = (p->>'id')::uuid and teacher_id = m.teacher_id;
  return '{}'::jsonb;
end $$;

create or replace function public.aibo_list_answers(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m aibo_members := _aibo_me();
begin
  if m.role <> 'teacher' then raise exception '先生用の画面です。'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('studentId', a.student_id, 'data', a.data, 'done', a.done, 'updatedAt', a.updated_at))
    from aibo_answers a where a.teacher_id = m.teacher_id and a.unit = p->>'unit'), '[]'::jsonb);
end $$;

-- ---------- テスト ----------
create or replace function public.aibo_save_test(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m aibo_members := _aibo_me(); x aibo_tests;
begin
  if m.role <> 'teacher' then raise exception '先生だけが操作できます。'; end if;
  if p ? 'id' and p->>'id' is not null then
    update aibo_tests set title = coalesce(p->>'title', title), questions = coalesce(p->'questions', questions),
      is_open = coalesce((p->>'open')::boolean, is_open), updated_at = now()
    where id = (p->>'id')::uuid and teacher_id = m.teacher_id returning * into x;
    if not found then raise exception 'テストが見つかりません。'; end if;
  else
    insert into aibo_tests(teacher_id, title, questions, is_open)
    values (m.teacher_id, coalesce(p->>'title','テスト'), coalesce(p->'questions','[]'::jsonb), coalesce((p->>'open')::boolean,false))
    returning * into x;
  end if;
  return jsonb_build_object('id', x.id, 'title', x.title, 'questions', x.questions, 'open', x.is_open, 'createdAt', x.created_at);
end $$;

create or replace function public.aibo_delete_test(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m aibo_members := _aibo_me();
begin
  if m.role <> 'teacher' then raise exception '先生だけが操作できます。'; end if;
  delete from aibo_tests where id = (p->>'id')::uuid and teacher_id = m.teacher_id;
  return '{}'::jsonb;
end $$;

create or replace function public.aibo_list_tests(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m aibo_members := _aibo_me();
begin
  if m.role <> 'teacher' then raise exception '先生用の画面です。'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'questions', x.questions, 'open', x.is_open,
     'createdAt', x.created_at, 'count', (select count(*) from aibo_results r where r.test_id = x.id)) order by x.created_at desc)
    from aibo_tests x where x.teacher_id = m.teacher_id), '[]'::jsonb);
end $$;

create or replace function public.aibo_submit_test(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m aibo_members := _aibo_me(); x aibo_tests; q jsonb; i int := 0; sc int := 0; tot int; detail jsonb := '[]'::jsonb; ok boolean;
begin
  if m.role <> 'student' then raise exception '生徒だけが回答できます。'; end if;
  select * into x from aibo_tests where id = (p->>'testId')::uuid and teacher_id = m.teacher_id and is_open;
  if not found then raise exception 'このテストは今は受けられません。'; end if;
  tot := jsonb_array_length(x.questions);
  for q in select * from jsonb_array_elements(x.questions) loop
    ok := (p->'answers'->>i) is not null and (p->'answers'->>i) = (q->>'answer');
    if ok then sc := sc + 1; end if;
    detail := detail || jsonb_build_object('ok', ok, 'answer', q->'answer', 'explain', q->'explain');
    i := i + 1;
  end loop;
  insert into aibo_results(test_id, student_id, teacher_id, answers, score, total)
  values (x.id, m.student_id, m.teacher_id, p->'answers', sc, tot)
  on conflict (test_id, student_id) do update set answers = excluded.answers, score = excluded.score, total = excluded.total, submitted_at = now();
  return jsonb_build_object('score', sc, 'total', tot, 'detail', detail);
end $$;

create or replace function public.aibo_list_results(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m aibo_members := _aibo_me();
begin
  if m.role <> 'teacher' then raise exception '先生用の画面です。'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('studentId', r.student_id, 'answers', r.answers, 'score', r.score,
      'total', r.total, 'submittedAt', r.submitted_at))
    from aibo_results r where r.test_id = (p->>'testId')::uuid and r.teacher_id = m.teacher_id), '[]'::jsonb);
end $$;

-- ---------- チラシ制作AIスタジオ ----------
create or replace function public._aibo_work_json(w aibo_works, is_full boolean) returns jsonb
language sql security definer set search_path = public as $$
  select jsonb_build_object('id', w.id, 'studentId', w.student_id, 'title', w.title, 'status', w.status,
    'form', case when is_full then w.form else w.form - 'images' end,
    'results', case when is_full then w.results else
       coalesce((select jsonb_agg(jsonb_build_object('at', r->'at', 'by', r->'by', 'text', left(r->>'text', 200), 'hasImage', (r->>'image') is not null))
                 from jsonb_array_elements(w.results) r), '[]'::jsonb) end,
    'log', w.log, 'updatedAt', w.updated_at, 'createdAt', w.created_at)
$$;

create or replace function public.aibo_save_work(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m aibo_members := _aibo_me(); w aibo_works; entry jsonb;
begin
  if length(p::text) > 6000000 then raise exception '素材の画像が大きすぎます。枚数を減らしてください。'; end if;
  entry := jsonb_build_object('at', now(), 'who', m.role, 'action', coalesce(p->>'action','保存'), 'detail', coalesce(p->>'detail',''));
  if p->>'id' is not null then
    update aibo_works set form = coalesce(p->'form', form), title = coalesce(p->>'title', title),
      status = coalesce(p->>'status', status), log = (log || entry), updated_at = now()
    where id = (p->>'id')::uuid and teacher_id = m.teacher_id
      and (m.role = 'teacher' or student_id = m.student_id)
    returning * into w;
    if not found then raise exception '作品が見つかりません。'; end if;
  else
    insert into aibo_works(teacher_id, student_id, title, form, status, log)
    values (m.teacher_id, m.student_id, coalesce(p->>'title','チラシ'), coalesce(p->'form','{}'::jsonb), coalesce(p->>'status','draft'), jsonb_build_array(entry))
    returning * into w;
  end if;
  return _aibo_work_json(w, false);
end $$;

create or replace function public.aibo_add_result(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m aibo_members := _aibo_me(); w aibo_works;
begin
  if length(p::text) > 8000000 then raise exception '画像が大きすぎます。'; end if;
  update aibo_works set
    results = results || jsonb_build_object('at', now(), 'by', coalesce(p->>'by', m.role), 'text', coalesce(p->>'text',''), 'image', p->'image'),
    status = 'generated',
    log = log || jsonb_build_object('at', now(), 'who', m.role, 'action', 'Geminiの回答を保存', 'detail', coalesce(p->>'by','')),
    updated_at = now()
  where id = (p->>'workId')::uuid and teacher_id = m.teacher_id and (m.role = 'teacher' or student_id = m.student_id)
  returning * into w;
  if not found then raise exception '作品が見つかりません。'; end if;
  return _aibo_work_json(w, false);
end $$;

create or replace function public.aibo_get_work(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m aibo_members := _aibo_me(); w aibo_works;
begin
  select * into w from aibo_works where id = (p->>'id')::uuid and teacher_id = m.teacher_id
    and (m.role = 'teacher' or student_id = m.student_id);
  if not found then raise exception '作品が見つかりません。'; end if;
  return _aibo_work_json(w, true);
end $$;

create or replace function public.aibo_list_works(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m aibo_members := _aibo_me();
begin
  return coalesce((select jsonb_agg(_aibo_work_json(w, false) order by w.updated_at desc) from aibo_works w
    where w.teacher_id = m.teacher_id and (m.role = 'teacher' or w.student_id = m.student_id)), '[]'::jsonb);
end $$;

-- ---------- 印刷の記録（枚数・回数の上限） ----------
create or replace function public.aibo_record_print(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m aibo_members := _aibo_me(); t aibo_teachers;
begin
  if m.role <> 'teacher' then raise exception '先生だけが印刷できます。'; end if;
  select * into t from aibo_teachers where id = m.teacher_id for update;
  if t.prints_used >= t.print_quota then
    raise exception '印刷できる回数（%回）を使い切りました。JTB教育事業部へご相談ください。', t.print_quota;
  end if;
  insert into aibo_prints(teacher_id, units, copies) values (t.id, coalesce(p->'units','[]'::jsonb), coalesce((p->>'copies')::int, 1));
  update aibo_teachers set prints_used = prints_used + 1 where id = t.id returning * into t;
  return _aibo_teacher_json(t);
end $$;

-- ---------- 実行権限 ----------
-- aibo関連の関数だけを対象にします（同じプロジェクトの他の関数には触れません）
do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and (p.proname like 'aibo\_%' or p.proname like '\_aibo\_%') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.proname like 'aibo\_%' then
      execute format('grant execute on function %s to authenticated', f.sig);
    end if;
  end loop;
end $$;

-- ---------- 非公開の教材置き場（ワークシート原本・イラスト） ----------
insert into storage.buckets (id, name, public) values ('aibo-private', 'aibo-private', false)
on conflict (id) do update set public = false;

create or replace function public._aibo_is_member() returns boolean
language sql security definer set search_path = public as $$
  select exists(select 1 from public.aibo_members where uid = auth.uid())
$$;
grant execute on function public._aibo_is_member() to authenticated;

drop policy if exists "aibo members read materials" on storage.objects;
create policy "aibo members read materials" on storage.objects for select to authenticated
  using (bucket_id = 'aibo-private' and public._aibo_is_member());
