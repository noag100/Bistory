-- ההרשאות, קובץ ראשון (הסקיל permissions): התפקיד של מי שמחוברת, בשביל המסכים. הקובץ לא סוגר כלום.
-- לפי התכנון: הקונדיטורית מוגדרת מראש בטבלת המשתמשות (profiles, role = 'pastry_chef'), וכל חשבון אחר הוא לקוחה.
-- השורה של הקונדיטורית נוספת ישר במסד, ולא בקובץ, כדי שהמייל לא יהיה בגיטהאב.
begin;
create or replace function public.my_role() returns text
  language sql stable security definer set search_path = '' as $$
  select case
    when bistory_private.is_chef() then 'pastry_chef'
    when auth.uid() is not null then 'customer'
  end
$$;
revoke all on function public.my_role() from public;
grant execute on function public.my_role() to anon, authenticated, service_role;
commit;
