-- גישה זמנית: עדכון מלאי במסך "ניהול קולקציה", בלי כניסה. נוצר ב־18.12.2026.
-- כל שינוי בכמות נרשם גם ביומן תנועות המלאי (inventory_movements), כך שהמלאי הזמין
-- נשאר תמיד שווה לסכום התנועות. רק בשורות דמה. סוגרים יחד עם שאר הגישה הזמנית:
-- supabase/temporary/drop_demo_collection_access.sql
-- מריצים פעם אחת ב־SQL Editor. אפשר להריץ שוב בלי נזק.

-- קובעים כמות זמינה חדשה. המסד מחשב את ההפרש ורושם אותו כתנועה ביומן.
-- p_operation_key: מספר פעולה מהמסך. אם אותה פעולה נשלחת פעמיים, היא נרשמת פעם אחת בלבד.
create or replace function public.demo_set_stock(p_id bigint, p_new_quantity integer, p_operation_key text)
returns table(
  id bigint, collection_name text, display_name text, dessert_name text,
  weekly_price numeric, available_quantity integer, is_listed boolean, is_secret boolean
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_current integer;
  v_key text := 'demo:stock:' || coalesce(p_operation_key, '');
begin
  if p_new_quantity is null or p_new_quantity < 0 or p_new_quantity > 999 then
    raise exception 'כמות לא תקינה: צריכה להיות מספר שלם בין 0 ל־999';
  end if;
  if p_operation_key is null or length(p_operation_key) < 8 or length(p_operation_key) > 80 then
    raise exception 'חסר מספר פעולה';
  end if;

  -- נועלים את השורה, כדי שהזמנה שנשלחת באותו רגע לא תשבש את החישוב.
  select ci.available_quantity into v_current
    from public.collection_items ci
   where ci.id = p_id
     and exists (select 1 from public.collections c where c.id = ci.collection_id and c.is_demo)
     and exists (select 1 from public.desserts d where d.id = ci.dessert_id and d.is_demo)
   for update;

  if not found then
    raise exception 'הקינוח לא נמצא בקולקציית הדמה';
  end if;

  -- אותה פעולה כבר נרשמה (למשל לחיצה כפולה): לא רושמים שוב.
  if not exists (select 1 from public.inventory_movements m where m.operation_key = v_key)
     and p_new_quantity <> v_current then
    insert into public.inventory_movements(collection_item_id, quantity_delta, reason, operation_key)
    values (p_id, p_new_quantity - v_current, 'עדכון מלאי ידני במסך ניהול קולקציה (דמה)', v_key);

    update public.collection_items ci set available_quantity = p_new_quantity where ci.id = p_id;
  end if;

  return query select * from public.demo_collection_items() r where r.id = p_id;
end $$;

-- חמש התנועות האחרונות ביומן של קינוח אחד, להצגה במסך.
create or replace function public.demo_stock_history(p_id bigint)
returns table(created_at timestamptz, quantity_delta integer, reason text)
language sql stable security definer set search_path = '' as $$
  select m.created_at, m.quantity_delta, m.reason
  from public.inventory_movements m
  join public.collection_items ci on ci.id = m.collection_item_id
  join public.collections c on c.id = ci.collection_id
  join public.desserts d on d.id = ci.dessert_id
  where m.collection_item_id = p_id and c.is_demo and d.is_demo
  order by m.created_at desc, m.id desc
  limit 5
$$;

revoke all on function public.demo_set_stock(bigint, integer, text) from public;
revoke all on function public.demo_stock_history(bigint) from public;
grant execute on function public.demo_set_stock(bigint, integer, text) to anon, authenticated;
grant execute on function public.demo_stock_history(bigint) to anon, authenticated;

comment on function public.demo_set_stock(bigint, integer, text) is 'זמני: עדכון מלאי בלי כניסה. למחוק כשיש כניסה עם גוגל.';
comment on function public.demo_stock_history(bigint) is 'זמני: יומן מלאי בלי כניסה. למחוק כשיש כניסה עם גוגל.';

-- בדיקה בסוף ההרצה: לכל קינוח, המלאי הזמין מול סכום התנועות ביומן. בעמודה האחרונה צריך להופיע "תקין".
select ci.display_name as "קינוח",
       ci.available_quantity as "מלאי זמין",
       coalesce((select sum(m.quantity_delta) from public.inventory_movements m where m.collection_item_id = ci.id), 0) as "סכום ביומן",
       case when ci.available_quantity = coalesce((select sum(m.quantity_delta) from public.inventory_movements m where m.collection_item_id = ci.id), 0)
            then 'תקין' else 'לא תואם' end as "בדיקה"
from public.collection_items ci
order by ci.id;
