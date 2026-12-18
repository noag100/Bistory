-- גישה זמנית: מועדי איסוף במסך "ניהול קולקציה", בלי כניסה. נוצר ב־18.12.2026.
-- מה זה פותח: רשימת מועדי האיסוף של קולקציית הדמה, הוספת מועד, ופתיחה או סגירה של מועד לבחירה.
-- מועדים לא נמחקים, כי הזמנות עשויות להיות משויכות אליהם. רק בקולקציית הדמה.
-- סוגרים יחד עם שאר הגישה הזמנית: supabase/temporary/drop_demo_collection_access.sql
-- מריצים פעם אחת ב־SQL Editor. אפשר להריץ שוב בלי נזק.

-- מועדי האיסוף של קולקציית הדמה, עם מספר ההזמנות בכל מועד (בלי הזמנות שבוטלו).
create or replace function public.demo_pickup_slots()
returns table(id bigint, pickup_at timestamptz, is_open boolean, active_orders integer)
language sql stable security definer set search_path = '' as $$
  select p.id, p.pickup_at, p.is_open,
         (select count(*)::integer from public.orders o where o.pickup_slot_id = p.id and o.status <> 'cancelled')
  from public.pickup_slots p
  join public.collections c on c.id = p.collection_id
  where c.is_demo
  order by p.pickup_at
$$;

-- הוספת מועד איסוף לקולקציית הדמה. המועד חייב להיות בעתיד, ולא יכול לחזור על מועד קיים.
create or replace function public.demo_add_pickup_slot(p_pickup_at timestamptz)
returns table(id bigint, pickup_at timestamptz, is_open boolean, active_orders integer)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_collection bigint;
  v_new bigint;
begin
  if p_pickup_at is null or p_pickup_at <= now() then
    raise exception 'מועד האיסוף צריך להיות בעתיד';
  end if;
  if p_pickup_at > now() + interval '90 days' then
    raise exception 'מועד האיסוף רחוק מדי (עד 90 יום קדימה)';
  end if;

  select c.id into v_collection from public.collections c where c.is_demo order by c.starts_on desc, c.id desc limit 1;
  if v_collection is null then
    raise exception 'לא נמצאה קולקציית דמה';
  end if;

  if exists (select 1 from public.pickup_slots p where p.collection_id = v_collection and p.pickup_at = p_pickup_at) then
    raise exception 'המועד הזה כבר קיים';
  end if;

  insert into public.pickup_slots(collection_id, pickup_at, is_open)
  values (v_collection, p_pickup_at, true)
  returning pickup_slots.id into v_new;

  return query select * from public.demo_pickup_slots() s where s.id = v_new;
end $$;

-- פתיחה או סגירה של מועד לבחירה. מועד סגור לא מוצג ללקוחות, אבל הזמנות קיימות נשארות משויכות אליו.
create or replace function public.demo_set_pickup_open(p_id bigint, p_is_open boolean)
returns table(id bigint, pickup_at timestamptz, is_open boolean, active_orders integer)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if p_is_open is null then
    raise exception 'חסר ערך פתוח או סגור';
  end if;

  update public.pickup_slots p set is_open = p_is_open
   where p.id = p_id
     and exists (select 1 from public.collections c where c.id = p.collection_id and c.is_demo);

  if not found then
    raise exception 'המועד לא נמצא בקולקציית הדמה';
  end if;

  return query select * from public.demo_pickup_slots() s where s.id = p_id;
end $$;

revoke all on function public.demo_pickup_slots() from public;
revoke all on function public.demo_add_pickup_slot(timestamptz) from public;
revoke all on function public.demo_set_pickup_open(bigint, boolean) from public;
grant execute on function public.demo_pickup_slots() to anon, authenticated;
grant execute on function public.demo_add_pickup_slot(timestamptz) to anon, authenticated;
grant execute on function public.demo_set_pickup_open(bigint, boolean) to anon, authenticated;

comment on function public.demo_pickup_slots() is 'זמני: מועדי איסוף בלי כניסה. למחוק כשיש כניסה עם גוגל.';
comment on function public.demo_add_pickup_slot(timestamptz) is 'זמני: מועדי איסוף בלי כניסה. למחוק כשיש כניסה עם גוגל.';
comment on function public.demo_set_pickup_open(bigint, boolean) is 'זמני: מועדי איסוף בלי כניסה. למחוק כשיש כניסה עם גוגל.';

-- בדיקה בסוף ההרצה: מועדי האיסוף של קולקציית הדמה, כמו שהמסך יראה אותם.
select to_char(pickup_at at time zone 'Asia/Jerusalem', 'DD.MM.YYYY HH24:MI') as "מועד",
       case when is_open then 'פתוח' else 'סגור' end as "מצב",
       active_orders as "הזמנות (בלי שבוטלו)"
from public.demo_pickup_slots();
