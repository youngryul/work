-- =============================================================================
-- 개인 데이터 테이블 RLS 강화 (2026-12-07)
--
-- 배경: 아래 14개 테이블은 RLS 가 꺼져 있었거나 모두 허용 정책이어서
--       앱에 공개되는 anon key 만으로 "모든 사용자"의 일기·할 일 등을
--       조회/수정/삭제할 수 있었다. (anon 조회로 diaries 5명, tasks 6명 분 확인)
--
-- 조치: 1) RLS 강제 활성화
--       2) 테이블에 걸린 기존 정책을 전부 제거 (허용 정책이 남아 있으면 OR 로 합쳐져 무력화되므로)
--       3) 본인(user_id = auth.uid()) 행만 select/insert/update/delete 허용
--       service role(backlog-mcp 등 Edge Function)은 RLS 를 우회하므로 영향 없음.
--       security definer RPC 도 영향 없음.
--
-- 실행: Supabase 대시보드 → SQL Editor 에 붙여넣고 Run. 여러 번 실행해도 안전하다.
-- =============================================================================

begin;

do $$
declare
  t   text;
  pol record;
  owner_tables text[] := array[
    'annual_review', 'books', 'bucketlists', 'categories', 'diaries',
    'habit_tracker_days', 'habit_trackers', 'monthly_goals', 'monthly_reflections',
    'project_records', 'reading_records', 'tasks', 'work_reports', 'yearly_goals'
  ];
begin
  foreach t in array owner_tables loop
    execute format('alter table public.%I enable row level security', t);

    for pol in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', pol.policyname, t);
    end loop;

    execute format($f$create policy "%1$s: select own" on public.%1$I
      for select to authenticated using (user_id = (select auth.uid()))$f$, t);
    execute format($f$create policy "%1$s: insert own" on public.%1$I
      for insert to authenticated with check (user_id = (select auth.uid()))$f$, t);
    execute format($f$create policy "%1$s: update own" on public.%1$I
      for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))$f$, t);
    execute format($f$create policy "%1$s: delete own" on public.%1$I
      for delete to authenticated using (user_id = (select auth.uid()))$f$, t);
  end loop;
end $$;

-- 5년 질문 목록: 모두가 같이 쓰는 카탈로그 → 읽기만 공개, 쓰기는 막는다 (관리는 SQL/service role 로)
alter table public.five_year_questions enable row level security;
do $$
declare pol record;
begin
  for pol in select policyname from pg_policies where schemaname = 'public' and tablename = 'five_year_questions' loop
    execute format('drop policy %I on public.five_year_questions', pol.policyname);
  end loop;
end $$;
create policy "five_year_questions: public read" on public.five_year_questions
  for select to anon, authenticated using (true);

commit;

-- 확인: 각 테이블 RLS on + 정책 4개(질문 목록은 1개)여야 한다
select c.relname as table_name, c.relrowsecurity as rls_on, count(p.policyname) as policies
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
  left join pg_policies p on p.schemaname = 'public' and p.tablename = c.relname
 where c.relname in ('annual_review','books','bucketlists','categories','diaries','habit_tracker_days',
                     'habit_trackers','monthly_goals','monthly_reflections','project_records',
                     'reading_records','tasks','work_reports','yearly_goals','five_year_questions')
 group by c.relname, c.relrowsecurity
 order by 1;
