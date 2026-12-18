-- גישה זמנית: מסך "ניהול הזמנות", בלי כניסה. נוצר ב־18.12.2026.
-- מה זה פותח: רשימת הזמנות הדמה בלבד (is_demo), שינוי מצב (אושרה, בהכנה, מוכנה, נאספה),
-- סימון שולם או לא שולם, וביטול הזמנה. אין מחיקה: הזמנה שבוטלה נשארת בהיסטוריה.
-- ביטול לפני שהמארז הוכן (לפני "מוכנה") מחזיר את הכמויות למלאי פעם אחת, ונרשם ביומן המלאי.
-- ביטול אחרי שהמארז הוכן לא מחזיר מלאי; מחזירים ידנית בעדכון מלאי במסך ניהול קולקציה.
-- הזמנה שנאספה לא מבוטלת. הזמנה שבוטלה לא חוזרת למצב אחר.
-- סוגרים יחד עם שאר הגישה הזמנית: supabase/temporary/drop_demo_collection_access.sql
-- מריצים פעם אחת ב־SQL Editor. אפשר להריץ שוב בלי נזק.

-- רשימת הזמנות הדמה עם פרטי האיסוף והקינוחים.
create or replace function public.demo_orders()
returns table(
  id bigint, placed_at timestamptz, size integer, status text, payment_status text, total_price numeric,
  customer_name text, customer_email text, pickup_name text, pickup_phone text, pickup_at timestamptz,
  ready_box_name text, items jsonb, prepared_at timestamptz, cancelled_at timestamptz, inventory_returned boolean
)
language sql stable security definer set search_path = '' as $$
  select o.id, o.placed_at, o.size, o.status, o.payment_status, o.total_price,
         u.name, u.email, o.pickup_name, o.pickup_phone, p.pickup_at, o.ready_box_name_snapshot,
         coalesce((select jsonb_agg(jsonb_build_object('name', oi.display_name_snapshot, 'quantity', oi.quantity,
                                                       'unit_price', oi.unit_price_snapshot) order by oi.collection_item_id)
                   from public.order_items oi where oi.order_id = o.id), '[]'::jsonb),
         o.prepared_at, o.cancelled_at, o.inventory_returned
  from public.orders o
  join public.profiles u on u.id = o.customer_id
  join public.pickup_slots p on p.id = o.pickup_slot_id
  where o.is_demo
  order by p.pickup_at, o.id
$$;

-- שינוי מצב. "מוכנה" ו"נאספה" רושמות מועד הכנה; חזרה ל"אושרה" או "בהכנה" מוחקת אותו.
create or replace function public.demo_set_order_status(p_id bigint, p_status text)
returns table(
  id bigint, placed_at timestamptz, size integer, status text, payment_status text, total_price numeric,
  customer_name text, customer_email text, pickup_name text, pickup_phone text, pickup_at timestamptz,
  ready_box_name text, items jsonb, prepared_at timestamptz, cancelled_at timestamptz, inventory_returned boolean
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v public.orders;
begin
  if p_status is null or p_status not in ('approved', 'preparing', 'ready', 'collected') then
    raise exception 'מצב לא תקין. לביטול יש כפתור נפרד';
  end if;
  select * into v from public.orders o where o.id = p_id and o.is_demo for update;
  if not found then
    raise exception 'ההזמנה לא נמצאה בהזמנות הדמה';
  end if;
  if v.status = 'cancelled' then
    raise exception 'ההזמנה בוטלה ואי אפשר לשנות את מצבה';
  end if;
  update public.orders o
     set status = p_status,
         prepared_at = case when p_status in ('ready', 'collected') then coalesce(o.prepared_at, now()) else null end,
         updated_at = now()
   where o.id = p_id;
  return query select * from public.demo_orders() d where d.id = p_id;
end $$;

-- סימון תשלום: שולם או לא שולם (מעקב בלבד; אין סליקה).
create or replace function public.demo_set_order_paid(p_id bigint, p_paid boolean)
returns table(
  id bigint, placed_at timestamptz, size integer, status text, payment_status text, total_price numeric,
  customer_name text, customer_email text, pickup_name text, pickup_phone text, pickup_at timestamptz,
  ready_box_name text, items jsonb, prepared_at timestamptz, cancelled_at timestamptz, inventory_returned boolean
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if p_paid is null then
    raise exception 'חסר מצב תשלום';
  end if;
  update public.orders o
     set payment_status = case when p_paid then 'paid' else 'unpaid' end, updated_at = now()
   where o.id = p_id and o.is_demo;
  if not found then
    raise exception 'ההזמנה לא נמצאה בהזמנות הדמה';
  end if;
  return query select * from public.demo_orders() d where d.id = p_id;
end $$;

-- ביטול הזמנה. לחיצה כפולה לא מחזירה מלאי פעמיים.
create or replace function public.demo_cancel_order(p_id bigint)
returns table(
  id bigint, placed_at timestamptz, size integer, status text, payment_status text, total_price numeric,
  customer_name text, customer_email text, pickup_name text, pickup_phone text, pickup_at timestamptz,
  ready_box_name text, items jsonb, prepared_at timestamptz, cancelled_at timestamptz, inventory_returned boolean
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v public.orders;
  r record;
  v_inserted integer;
begin
  select * into v from public.orders o where o.id = p_id and o.is_demo for update;
  if not found then
    raise exception 'ההזמנה לא נמצאה בהזמנות הדמה';
  end if;
  if v.status = 'cancelled' then
    return query select * from public.demo_orders() d where d.id = p_id;
    return;
  end if;
  if v.status = 'collected' then
    raise exception 'ההזמנה כבר נאספה ואי אפשר לבטל אותה';
  end if;

  if v.prepared_at is null then
    for r in select oi.collection_item_id, oi.quantity from public.order_items oi where oi.order_id = p_id loop
      insert into public.inventory_movements(collection_item_id, order_id, quantity_delta, reason, operation_key)
      values (r.collection_item_id, p_id, r.quantity, 'החזרה למלאי בביטול הזמנה (דמה)',
              'demo:cancel:' || p_id || ':item:' || r.collection_item_id)
      on conflict (operation_key) do nothing;
      get diagnostics v_inserted = row_count;
      if v_inserted > 0 then
        update public.collection_items ci set available_quantity = ci.available_quantity + r.quantity
         where ci.id = r.collection_item_id;
      end if;
    end loop;
  end if;

  update public.orders o
     set status = 'cancelled', cancelled_at = now(), inventory_returned = (v.prepared_at is null), updated_at = now()
   where o.id = p_id;
  return query select * from public.demo_orders() d where d.id = p_id;
end $$;

revoke all on function public.demo_orders() from public;
revoke all on function public.demo_set_order_status(bigint, text) from public;
revoke all on function public.demo_set_order_paid(bigint, boolean) from public;
revoke all on function public.demo_cancel_order(bigint) from public;
grant execute on function public.demo_orders() to anon, authenticated;
grant execute on function public.demo_set_order_status(bigint, text) to anon, authenticated;
grant execute on function public.demo_set_order_paid(bigint, boolean) to anon, authenticated;
grant execute on function public.demo_cancel_order(bigint) to anon, authenticated;

comment on function public.demo_orders() is 'זמני: ניהול הזמנות בלי כניסה. למחוק כשיש כניסה עם גוגל.';
comment on function public.demo_set_order_status(bigint, text) is 'זמני: ניהול הזמנות בלי כניסה. למחוק כשיש כניסה עם גוגל.';
comment on function public.demo_set_order_paid(bigint, boolean) is 'זמני: ניהול הזמנות בלי כניסה. למחוק כשיש כניסה עם גוגל.';
comment on function public.demo_cancel_order(bigint) is 'זמני: ניהול הזמנות בלי כניסה. למחוק כשיש כניסה עם גוגל.';

-- בדיקה בסוף ההרצה: הזמנות הדמה.
select id as "הזמנה", pickup_name as "שם לאיסוף", size as "גודל",
       case status when 'approved' then 'אושרה' when 'preparing' then 'בהכנה' when 'ready' then 'מוכנה'
                   when 'collected' then 'נאספה' else 'בוטלה' end as "מצב",
       case payment_status when 'paid' then 'שולם' else 'לא שולם' end as "תשלום", total_price as "סכום"
from public.demo_orders();
