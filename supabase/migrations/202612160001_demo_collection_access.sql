-- גישה זמנית למסך "ניהול קולקציה", בלי כניסה. נוצר ב־16.12.2026.
-- מה זה פותח: קריאה של הקינוחים בקולקציית הדמה, ועדכון של מחיר שבועי ו"מוצג בתפריט" בלבד.
-- רק בשורות דמה (קולקציה וקינוח שמסומנים is_demo). לא נוגע במלאי, בהזמנות או בשום טבלה אחרת.
-- הטבלאות עצמן נשארות סגורות. הגישה היא רק דרך שתי הפעולות האלה.
-- סוגרים כשמגיעים לכניסה עם גוגל: מריצים את supabase/temporary/drop_demo_collection_access.sql
-- מריצים פעם אחת ב־SQL Editor. אפשר להריץ שוב בלי נזק.

create or replace function public.demo_collection_items()
returns table(
  id bigint, collection_name text, display_name text, dessert_name text,
  weekly_price numeric, available_quantity integer, is_listed boolean, is_secret boolean
)
language sql stable security definer set search_path = '' as $$
  select ci.id, c.name, ci.display_name, d.name, ci.weekly_price, ci.available_quantity, ci.is_listed, ci.is_secret
  from public.collection_items ci
  join public.collections c on c.id = ci.collection_id
  join public.desserts d on d.id = ci.dessert_id
  where c.is_demo and d.is_demo
  order by ci.id
$$;

create or replace function public.demo_update_collection_item(p_id bigint, p_weekly_price numeric, p_is_listed boolean)
returns table(
  id bigint, collection_name text, display_name text, dessert_name text,
  weekly_price numeric, available_quantity integer, is_listed boolean, is_secret boolean
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if p_weekly_price is null or p_weekly_price < 0 or p_weekly_price > 1000 then
    raise exception 'מחיר לא תקין: צריך להיות בין 0 ל־1000';
  end if;
  if p_is_listed is null then
    raise exception 'חסר ערך ל"מוצג בתפריט"';
  end if;

  update public.collection_items ci
     set weekly_price = round(p_weekly_price, 2), is_listed = p_is_listed
   where ci.id = p_id
     and exists (select 1 from public.collections c where c.id = ci.collection_id and c.is_demo)
     and exists (select 1 from public.desserts d where d.id = ci.dessert_id and d.is_demo);

  if not found then
    raise exception 'הקינוח לא נמצא בקולקציית הדמה';
  end if;

  return query select * from public.demo_collection_items() r where r.id = p_id;
end $$;

revoke all on function public.demo_collection_items() from public;
revoke all on function public.demo_update_collection_item(bigint, numeric, boolean) from public;
grant execute on function public.demo_collection_items() to anon, authenticated;
grant execute on function public.demo_update_collection_item(bigint, numeric, boolean) to anon, authenticated;

comment on function public.demo_collection_items() is 'זמני: מסך ניהול קולקציה בלי כניסה. למחוק כשיש כניסה עם גוגל.';
comment on function public.demo_update_collection_item(bigint, numeric, boolean) is 'זמני: מסך ניהול קולקציה בלי כניסה. למחוק כשיש כניסה עם גוגל.';

-- בדיקה בסוף ההרצה: כמה נתוני דמה יש עכשיו במסד, ומה המסך יראה.
select 'קינוחים בקולקציית הדמה' as what, count(*)::text as value from public.demo_collection_items()
union all select 'קולקציות דמה', count(*)::text from public.collections where is_demo
union all select 'קינוחי דמה', count(*)::text from public.desserts where is_demo
union all select 'הזמנות דמה', count(*)::text from public.orders where is_demo
union all select 'מועדי איסוף', count(*)::text from public.pickup_slots
union all select 'מארזים מוכנים', count(*)::text from public.ready_boxes;
