-- הגבול לכל הקבצים יחד: כשהקבצים מגיעים אליו, המערכת עוצרת העלאות חדשות.
-- את הגבול היא בוחרת (שלב 1 בסקיל), והוא נשמר ב-system_settings. משנים אותו בשורה אחת, בלי קוד ובלי דיפלוי.
-- מהסקיל file-storage. הגבול: 1GB, מה שבחינם. אחרי 202612260004_catalog_images.sql.
begin;

-- 1. טבלת ההגדרות, בדיוק כמו בסקיל logs-and-errors (key/value, רק service_role) ----------------
-- כבר קיימת, מהדוח השבועי? "if not exists" לא נוגע בה, והשורות שלה נשארות.
create table if not exists public.system_settings (
  key        text primary key,
  value      text,
  updated_at timestamptz not null default now()
);
alter table public.system_settings enable row level security;
revoke all on public.system_settings from anon, authenticated;
grant all on public.system_settings to service_role;

-- 2. הגבול שבחרה. בהרצה חוזרת: הערך החדש --------------------------------------------------
insert into public.system_settings (key, value) values
  ('files_limit_supabase_bytes', '1000000000')
on conflict (key) do update set value = excluded.value, updated_at = now();

-- 3. דרך א: הבדיקה בכל העלאה -------------------------------------------------------------
-- הקובץ עולה ל-Bucket לפני השורה. לכן כשהשורה נכתבת, הקובץ החדש כבר בסכום, בגודל האמיתי שלו.
-- עבר את הגבול? השורה נדחית, ו-files.ts מוחק את הקובץ שעלה. כך הקבצים לא נשארים מעל הגבול.
-- הסכום: כל הקבצים בכל ה-Buckets של הפרויקט, כי המכסה של Supabase היא לכל הפרויקט.
create or replace function public.files_storage_limit_check()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit bigint;
  v_used  bigint;
begin
  -- אין שורה, או שהערך לא מספר? ברירת המחדל, 1GB. אף פעם לא "בלי גבול".
  select case when s.value ~ '^[0-9]{1,18}$' then s.value::bigint end
    into v_limit
    from public.system_settings s
   where s.key = 'files_limit_supabase_bytes';
  v_limit := coalesce(v_limit, 1000000000);

  select coalesce(sum((o.metadata->>'size')::bigint), 0)
    into v_used
    from storage.objects o;

  if v_used > v_limit then
    raise exception 'files_storage_limit_reached'
      using errcode = 'P0001',
            detail = format('used %s bytes, limit %s bytes', v_used, v_limit);
  end if;
  return new;
end;
$$;
revoke all on function public.files_storage_limit_check() from public, anon, authenticated;

drop trigger if exists desserts_files_storage_limit on public.desserts_files;
create trigger desserts_files_storage_limit
  before insert on public.desserts_files
  for each row execute function public.files_storage_limit_check();

drop trigger if exists ready_boxes_files_storage_limit on public.ready_boxes_files;
create trigger ready_boxes_files_storage_limit
  before insert on public.ready_boxes_files
  for each row execute function public.files_storage_limit_check();

commit;

-- לשנות את הגבול אחר כך (שורה אחת, בלי קוד):
--   update public.system_settings set value = '<בתים>', updated_at = now() where key = 'files_limit_supabase_bytes';
