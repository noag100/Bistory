-- BISTORY: במקום has_role('owner') מהסקיל, הבדיקה הקיימת במערכת: bistory_private.is_chef() (הקונדיטורית).
-- BISTORY: ב-log_event המייל במטא-דאטה נלקח מהחשבון המחובר, ולא מהדפדפן.
-- ============================================================================
-- יומן הפעולות: טבלת system_logs ופונקציית log_event()
-- ============================================================================
-- הקובץ של רות מהסקיל supabase-logging (migration.sql), כמו שהוא, עם השינויים של הקורס:
--   1. במקום is_admin(): has_role('owner') מהסקיל permissions, בתוך (select ...).
--   2. הרשאות לטבלה, ממצב ריק וידוע, כמו בסקיל permissions: מחוברות רק קוראות
--      (והכלל מחליט שרק בעלת העסק רואה שורות), service_role הכול, כדי שהגיבוי יראה
--      את הטבלה. אף אחת לא כותבת ישירות: רק דרך log_event().
--   3. if not exists, drop policy if exists ו-create or replace, כדי שהרצה חוזרת לא תיכשל.
-- כל השאר, כולל log_event() וההרשאה להריץ אותה, כמו אצל רות.
--
-- ⚠️ שם הקובץ במערכת: supabase/migrations/<YYYYMMDDHHMMSS>_system_logs.sql
-- דורש את bistory_private.is_chef().
-- ============================================================================

begin;


-- ============================================================================
-- 1. system_logs
-- ============================================================================
create table if not exists public.system_logs (
  id           uuid        primary key default gen_random_uuid(),
  event_type   text        not null,
  user_id      uuid        references auth.users(id) on delete set null,
  metadata     jsonb,
  created_at   timestamptz not null default now()
);

comment on table  public.system_logs                is 'לוג אירועים כללי של המערכת. מיועד לניטור ודיבאג.';
comment on column public.system_logs.event_type     is 'סוג האירוע — למשל: user_login, record_created, record_updated, record_deleted';
comment on column public.system_logs.user_id        is 'המשתמשת שביצעה את הפעולה. null = פעולה לא מאומתת / מ-Edge Function';
comment on column public.system_logs.metadata       is 'מידע נוסף כ-JSON — תוכן תלוי בסוג האירוע. אף פעם לא סיסמה או ערך מוצפן';


-- ============================================================================
-- 2. Indexes
-- ============================================================================
create index if not exists system_logs_event_type_idx  on public.system_logs (event_type);
create index if not exists system_logs_user_id_idx     on public.system_logs (user_id);
create index if not exists system_logs_created_at_idx  on public.system_logs (created_at desc);


-- ============================================================================
-- 3. הרשאות לטבלה (שכבה לפני הכללים), ו-RLS: בעלת העסק בלבד
-- ============================================================================
alter table public.system_logs enable row level security;

revoke all on public.system_logs from anon, authenticated;
grant select on public.system_logs to authenticated;
grant all on public.system_logs to service_role;

drop policy if exists system_logs_admin_all on public.system_logs;
create policy system_logs_admin_all on public.system_logs
  for all to authenticated
  using      ((select bistory_private.is_chef()))
  with check ((select bistory_private.is_chef()));


-- ============================================================================
-- 4. log_event() — פונקציית עזר לרישום אירועים
-- ============================================================================
create or replace function public.log_event(
  p_event_type text,
  p_metadata   jsonb default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.system_logs (event_type, user_id, metadata)
  -- BISTORY: המייל נלקח מהחשבון המחובר (auth.jwt), ולא ממה שהדפדפן שלח, כדי שאי אפשר יהיה לזייף מי עשתה.
  values (
    p_event_type,
    auth.uid(),
    case when auth.uid() is null then p_metadata
         else coalesce(p_metadata, '{}'::jsonb) || jsonb_build_object('email', lower(auth.jwt() ->> 'email'))
    end
  );
end;
$$;

comment on function public.log_event(text, jsonb) is
  'רושם אירוע ל-system_logs. user_id נלקח אוטומטית מה-session הנוכחי (null ב-Edge Functions עם service role).';

-- נגיש לכולם — security definer מגבילה את הכתיבה לטבלה עצמה
grant execute on function public.log_event(text, jsonb) to authenticated, anon;


commit;


-- ============================================================================
-- אימות
-- ============================================================================
select 'system_logs exists' as check_type,
  exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'system_logs'
  ) as ok;

select 'log_event exists' as check_type,
  exists (
    select 1 from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'log_event'
  ) as ok;

select policyname from pg_policies
  where schemaname = 'public' and tablename = 'system_logs';
