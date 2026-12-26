-- BISTORY: במקום has_role('owner') מהסקיל, הבדיקה הקיימת במערכת: bistory_private.is_chef() (הקונדיטורית).
-- NN — טבלת error_log: תיעוד שגיאות עצמאי, בלי ספק חיצוני.
--
-- הקובץ של רות מהסקיל error-handling-doctrine (migration_error_log.sql), כמו שהוא,
-- עם השינויים של הקורס:
--   1. user_id מצביע על auth.users, כמו ב-system_logs. במערכות של הקורס אין טבלת
--      public.users.
--   2. במקום is_admin(): has_role('owner') מהסקיל permissions, בתוך (select ...).
--   3. הרשאות לטבלה, ממצב ריק וידוע, כמו בסקיל permissions: מחוברות מוסיפות, קוראות
--      ומוחקות (והכללים מחליטים מי), service_role הכול, כדי שהגיבוי יראה את הטבלה.
--      בלי ההרשאה להוסיף, logError() נכשל בשקט.
--
-- הטבלה נכתבת משלושה כיוונים:
--   1. הלקוח (src/lib/error-logging/log-error.ts) — כמשתמשת מחוברת, דרך RLS.
--   2. Edge Functions (_shared/log-error.ts) — עם service role, עוקף RLS.
--   3. טריגרים במסד (log_swallowed_db_error) — SECURITY DEFINER, עוקף RLS.
--
-- ⚠️ שם הקובץ במערכת: supabase/migrations/<YYYYMMDDHHMMSS>_error_log.sql
-- דורש את bistory_private.is_chef().

begin;

create table if not exists public.error_log (
  id                uuid primary key default gen_random_uuid(),

  -- מאיפה השגיאה הגיעה. קונבנציה:
  --   'client'                — קריאה ידנית מקוד לקוח
  --   'window_error'          — מאזין גלובלי
  --   'unhandledrejection'    — promise שנדחה בלי catch
  --   'vite_preload_error'    — chunk שנעלם אחרי דיפלוי (warning)
  --   'react_error_boundary'  — קריסת רינדור
  --   'web-vitals'            — מדדי ביצועים (warning, רועש)
  --   '<שם-מסך>'              — הודעה ברורה במסך, והטקסט הטכני כאן (friendly-error.ts)
  --   '<שם-edge-function>'    — catch עליון של פונקציה
  --   'db_trigger:<שם>'       — שגיאה שנבלעה בטריגר
  source            text not null,

  -- ⚠️ אין 'info'. יומן פעילות הוא טבלה אחרת (system_logs / log_event).
  level             text not null default 'error',

  error_message     text not null,
  error_type        text,
  stack_trace       text,

  url               text,
  user_id           uuid references auth.users(id) on delete set null,
  -- תמונת שם המשתמשת בזמן השגיאה — כדי שמחיקת משתמשת לא תמחק את ההקשר.
  user_name_snapshot text,
  user_agent        text,

  -- הקשר חופשי. חייב להיות ניתן לסריאליזציה — הלקוח מסנן דרך
  -- JSON.parse(JSON.stringify(...)) לפני השליחה.
  context           jsonb,

  created_at        timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'error_log_level_check'
  ) then
    alter table public.error_log
      add constraint error_log_level_check check (level in ('error', 'warning'));
  end if;
end $$;

-- הדוח השבועי שואל level+created_at; מסך יומן השגיאות שואל source+created_at.
create index if not exists idx_error_log_created_at on public.error_log (created_at desc);
create index if not exists idx_error_log_level_created on public.error_log (level, created_at desc);
create index if not exists idx_error_log_source_created on public.error_log (source, created_at desc);

alter table public.error_log enable row level security;

-- הרשאות לטבלה (שכבה לפני הכללים). אין update לאף אחת.
revoke all on public.error_log from anon, authenticated;
grant insert, select, delete on public.error_log to authenticated;
grant all on public.error_log to service_role;

-- ⚠️ שלוש המדיניות הן TO authenticated. המשמעות: שגיאה שקורית **לפני** התחברות
-- (דף לוגין, טעינת בסיס) נכשלת ב-RLS ונזרקת בשקט. זה מקובל כשכל האפליקציה
-- מאחורי אימות, ומכיוון שהרישום לא זורק (עיקרון 2) זה בלתי-מזיק.
-- אם יש באפליקציה שטח ציבורי אמיתי — הרחב **רק** את מדיניות ה-INSERT ל-anon
-- (ואז גם grant insert ל-anon, ורק אותו).
drop policy if exists "authenticated can insert errors" on public.error_log;
create policy "authenticated can insert errors"
  on public.error_log for insert to authenticated
  with check (true);

drop policy if exists "admins can read errors" on public.error_log;
create policy "admins can read errors"
  on public.error_log for select to authenticated
  using ((select bistory_private.is_chef()));

drop policy if exists "admins can delete errors" on public.error_log;
create policy "admins can delete errors"
  on public.error_log for delete to authenticated
  using ((select bistory_private.is_chef()));

-- אין מדיניות UPDATE במכוון: שורת שגיאה היא רשומה היסטורית ואינה ניתנת לעריכה.

comment on table public.error_log is
  'תיעוד שגיאות עצמאי. נקרא ע"י /admin/errors (מסך תחזוקה, לא בתפריט), ע"י Claude דרך הטוקן, וע"י הדוח השבועי cron-send-error-digest אם הותקן.';

commit;
