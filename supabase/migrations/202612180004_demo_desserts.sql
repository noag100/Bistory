-- גישה זמנית: הוספה ועריכה של קינוחים במסך "ניהול קולקציה", בלי כניסה. נוצר ב־18.12.2026.
-- מה זה פותח: קריאת תיאור ורכיבים, הוספת קינוח חדש לקולקציית הדמה, ועריכת שם, תיאור ורכיבים.
-- קינוח חדש מסומן כדמה. הכמות ההתחלתית נרשמת ביומן תנועות המלאי, כך שהמלאי נשאר שווה לסכום התנועות.
-- אין מחיקה (מסתירים במקום) ואין סימון טעימה סודית חדשה. הטבלאות עצמן נשארות סגורות.
-- סוגרים יחד עם שאר הגישה הזמנית: supabase/temporary/drop_demo_collection_access.sql
-- מריצים פעם אחת ב־SQL Editor. אפשר להריץ שוב בלי נזק.

-- תיאור ומידע לאלרגנים (עמודת ingredients) של כל קינוחי הדמה, לתצוגה ולעריכה במסך.
create or replace function public.demo_dessert_details()
returns table(id bigint, description text, ingredients text)
language sql stable security definer set search_path = '' as $$
  select ci.id, d.description, d.ingredients
  from public.collection_items ci
  join public.collections c on c.id = ci.collection_id
  join public.desserts d on d.id = ci.dessert_id
  where c.is_demo and d.is_demo
  order by ci.id
$$;

-- הוספת קינוח חדש לקולקציית הדמה.
create or replace function public.demo_add_dessert(
  p_name text, p_description text, p_ingredients text,
  p_weekly_price numeric, p_initial_quantity integer, p_operation_key text
)
returns table(
  id bigint, collection_name text, display_name text, dessert_name text,
  weekly_price numeric, available_quantity integer, is_listed boolean, is_secret boolean
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_collection bigint;
  v_dessert bigint;
  v_item bigint;
begin
  if length(v_name) < 2 or length(v_name) > 60 then
    raise exception 'שם הקינוח צריך להיות באורך 2 עד 60 תווים';
  end if;
  if length(coalesce(p_description, '')) > 300 or length(coalesce(p_ingredients, '')) > 300 then
    raise exception 'התיאור ומידע האלרגנים יכולים להיות עד 300 תווים כל אחד';
  end if;
  if p_weekly_price is null or p_weekly_price < 0 or p_weekly_price > 1000 then
    raise exception 'מחיר לא תקין: צריך להיות בין 0 ל־1000';
  end if;
  if p_initial_quantity is null or p_initial_quantity < 0 or p_initial_quantity > 999 then
    raise exception 'כמות לא תקינה: צריכה להיות מספר שלם בין 0 ל־999';
  end if;
  if p_operation_key is null or length(p_operation_key) < 8 or length(p_operation_key) > 80 then
    raise exception 'חסר מספר פעולה';
  end if;

  select c.id into v_collection from public.collections c where c.is_demo order by c.starts_on desc, c.id desc limit 1;
  if v_collection is null then
    raise exception 'לא נמצאה קולקציית דמה';
  end if;

  -- אותה פעולה כבר נשמרה (למשל לחיצה כפולה): מחזירים את הקינוח שכבר נוסף.
  select m.collection_item_id into v_item
    from public.inventory_movements m where m.operation_key = 'demo:new-dessert:' || p_operation_key;
  if v_item is not null then
    return query select * from public.demo_collection_items() r where r.id = v_item;
    return;
  end if;

  if exists (
    select 1 from public.collection_items ci
     where ci.collection_id = v_collection and lower(btrim(ci.display_name)) = lower(v_name)
  ) then
    raise exception 'כבר יש בקולקציה קינוח בשם הזה';
  end if;

  insert into public.desserts(name, description, ingredients, base_price, is_listed, is_demo)
  values (v_name, btrim(coalesce(p_description, '')), btrim(coalesce(p_ingredients, '')), round(p_weekly_price, 2), true, true)
  returning desserts.id into v_dessert;

  insert into public.collection_items(collection_id, dessert_id, display_name, weekly_price, available_quantity, is_listed, is_secret)
  values (v_collection, v_dessert, v_name, round(p_weekly_price, 2), p_initial_quantity, true, false)
  returning collection_items.id into v_item;

  if p_initial_quantity > 0 then
    insert into public.inventory_movements(collection_item_id, quantity_delta, reason, operation_key)
    values (v_item, p_initial_quantity, 'כמות התחלתית לקינוח חדש (דמה)', 'demo:new-dessert:' || p_operation_key);
  end if;

  return query select * from public.demo_collection_items() r where r.id = v_item;
end $$;

-- עריכת שם, תיאור ורכיבים. בטעימה הסודית משתנה רק שם הקינוח האמיתי; ללקוחות היא נשארת "טעימה סודית".
create or replace function public.demo_update_dessert(p_id bigint, p_name text, p_description text, p_ingredients text)
returns table(
  id bigint, collection_name text, display_name text, dessert_name text,
  weekly_price numeric, available_quantity integer, is_listed boolean, is_secret boolean
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_dessert bigint;
  v_collection bigint;
  v_secret boolean;
begin
  if length(v_name) < 2 or length(v_name) > 60 then
    raise exception 'שם הקינוח צריך להיות באורך 2 עד 60 תווים';
  end if;
  if length(coalesce(p_description, '')) > 300 or length(coalesce(p_ingredients, '')) > 300 then
    raise exception 'התיאור ומידע האלרגנים יכולים להיות עד 300 תווים כל אחד';
  end if;

  select ci.dessert_id, ci.collection_id, ci.is_secret into v_dessert, v_collection, v_secret
    from public.collection_items ci
   where ci.id = p_id
     and exists (select 1 from public.collections c where c.id = ci.collection_id and c.is_demo)
     and exists (select 1 from public.desserts d where d.id = ci.dessert_id and d.is_demo)
   for update;
  if v_dessert is null then
    raise exception 'הקינוח לא נמצא בקולקציית הדמה';
  end if;

  if not v_secret and exists (
    select 1 from public.collection_items ci
     where ci.collection_id = v_collection and ci.id <> p_id and lower(btrim(ci.display_name)) = lower(v_name)
  ) then
    raise exception 'כבר יש בקולקציה קינוח בשם הזה';
  end if;

  update public.desserts d
     set name = v_name, description = btrim(coalesce(p_description, '')), ingredients = btrim(coalesce(p_ingredients, ''))
   where d.id = v_dessert;

  if not v_secret then
    update public.collection_items ci set display_name = v_name where ci.id = p_id;
  end if;

  return query select * from public.demo_collection_items() r where r.id = p_id;
end $$;

revoke all on function public.demo_dessert_details() from public;
revoke all on function public.demo_add_dessert(text, text, text, numeric, integer, text) from public;
revoke all on function public.demo_update_dessert(bigint, text, text, text) from public;
grant execute on function public.demo_dessert_details() to anon, authenticated;
grant execute on function public.demo_add_dessert(text, text, text, numeric, integer, text) to anon, authenticated;
grant execute on function public.demo_update_dessert(bigint, text, text, text) to anon, authenticated;

comment on function public.demo_dessert_details() is 'זמני: קינוחים בלי כניסה. למחוק כשיש כניסה עם גוגל.';
comment on function public.demo_add_dessert(text, text, text, numeric, integer, text) is 'זמני: קינוחים בלי כניסה. למחוק כשיש כניסה עם גוגל.';
comment on function public.demo_update_dessert(bigint, text, text, text) is 'זמני: קינוחים בלי כניסה. למחוק כשיש כניסה עם גוגל.';

-- בדיקה בסוף ההרצה: קינוחי הדמה עם התיאור ומידע האלרגנים.
select i.display_name as "קינוח", d.description as "תיאור", d.ingredients as "מידע לאלרגנים"
from public.demo_collection_items() i join public.demo_dessert_details() d on d.id = i.id
order by i.id;
