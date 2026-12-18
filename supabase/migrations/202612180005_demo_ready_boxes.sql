-- גישה זמנית: מארזים מוכנים במסך "ניהול קולקציה", בלי כניסה. נוצר ב־18.12.2026.
-- מה זה פותח: רשימת המארזים המוכנים של קולקציית הדמה, שמירת מארז (חדש או קיים: שם, תיאור, גודל,
-- מחיר, מוצג ללקוחות והרכב), והצגה או הסתרה מהירה. ההרכב חייב להיות מקינוחי הקולקציה ולהגיע
-- בדיוק לגודל המארז. המחיר נקבע ידנית ולא מחושב מההרכב. אין מחיקה (מסתירים במקום).
-- הזמנות קיימות לא משתנות: הן שומרות את הקינוחים והמחיר שלהן בנפרד.
-- סוגרים יחד עם שאר הגישה הזמנית: supabase/temporary/drop_demo_collection_access.sql
-- מריצים פעם אחת ב־SQL Editor. אפשר להריץ שוב בלי נזק.

-- המארזים המוכנים של קולקציית הדמה, עם ההרכב ומספר ההזמנות (בלי שבוטלו).
create or replace function public.demo_ready_boxes()
returns table(
  id bigint, name text, description text, size integer, box_price numeric,
  is_listed boolean, items jsonb, active_orders integer
)
language sql stable security definer set search_path = '' as $$
  select b.id, b.name, b.description, b.size, b.box_price, b.is_listed,
         coalesce((select jsonb_agg(jsonb_build_object('collection_item_id', bi.collection_item_id, 'quantity', bi.quantity)
                                    order by bi.collection_item_id)
                   from public.ready_box_items bi where bi.ready_box_id = b.id), '[]'::jsonb),
         (select count(*)::integer from public.orders o where o.ready_box_id = b.id and o.status <> 'cancelled')
  from public.ready_boxes b
  join public.collections c on c.id = b.collection_id
  where c.is_demo
  order by b.id
$$;

-- שמירת מארז מוכן. p_id ריק = מארז חדש. p_items: [{"collection_item_id": 1, "quantity": 3}, ...]
create or replace function public.demo_save_ready_box(
  p_id bigint, p_name text, p_description text, p_size integer,
  p_price numeric, p_is_listed boolean, p_items jsonb
)
returns table(
  id bigint, name text, description text, size integer, box_price numeric,
  is_listed boolean, items jsonb, active_orders integer
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_collection bigint;
  v_box bigint := p_id;
  v_total integer;
  v_rows integer;
  v_distinct integer;
  v_valid integer;
begin
  if length(v_name) < 2 or length(v_name) > 60 then
    raise exception 'שם המארז צריך להיות באורך 2 עד 60 תווים';
  end if;
  if length(coalesce(p_description, '')) > 300 then
    raise exception 'התיאור יכול להיות עד 300 תווים';
  end if;
  if p_size is null or p_size not in (6, 12) then
    raise exception 'גודל המארז צריך להיות 6 או 12';
  end if;
  if p_price is null or p_price < 0 or p_price > 2000 then
    raise exception 'מחיר לא תקין: צריך להיות בין 0 ל־2000';
  end if;
  if p_is_listed is null then
    raise exception 'חסר ערך "מוצג ללקוחות"';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'צריך לבחור קינוחים למארז';
  end if;

  select c.id into v_collection from public.collections c where c.is_demo order by c.starts_on desc, c.id desc limit 1;
  if v_collection is null then
    raise exception 'לא נמצאה קולקציית דמה';
  end if;

  -- בדיקת ההרכב: כמויות חיוביות, בלי קינוח כפול, רק מקינוחי הקולקציה, ובדיוק בגודל המארז.
  select count(*), count(distinct (e->>'collection_item_id')::bigint), coalesce(sum((e->>'quantity')::integer), 0),
         count(*) filter (where (e->>'quantity')::integer > 0
                            and exists (select 1 from public.collection_items ci
                                         where ci.id = (e->>'collection_item_id')::bigint and ci.collection_id = v_collection))
    into v_rows, v_distinct, v_total, v_valid
    from jsonb_array_elements(p_items) e;
  if v_distinct <> v_rows then
    raise exception 'אותו קינוח מופיע פעמיים בהרכב';
  end if;
  if v_valid <> v_rows then
    raise exception 'יש בהרכב קינוח שלא נמצא בקולקציה, או כמות לא תקינה';
  end if;
  if v_total <> p_size then
    raise exception 'ההרכב צריך להגיע בדיוק ל־% יחידות (כרגע %)', p_size, v_total;
  end if;

  if exists (select 1 from public.ready_boxes b
              where b.collection_id = v_collection and lower(btrim(b.name)) = lower(v_name)
                and (v_box is null or b.id <> v_box)) then
    raise exception 'כבר יש מארז בשם הזה';
  end if;

  if v_box is null then
    insert into public.ready_boxes(collection_id, name, description, size, box_price, is_listed)
    values (v_collection, v_name, btrim(coalesce(p_description, '')), p_size, round(p_price, 2), p_is_listed)
    returning ready_boxes.id into v_box;
  else
    update public.ready_boxes b
       set name = v_name, description = btrim(coalesce(p_description, '')), size = p_size,
           box_price = round(p_price, 2), is_listed = p_is_listed
     where b.id = v_box and b.collection_id = v_collection;
    if not found then
      raise exception 'המארז לא נמצא בקולקציית הדמה';
    end if;
    delete from public.ready_box_items bi where bi.ready_box_id = v_box;
  end if;

  insert into public.ready_box_items(ready_box_id, collection_item_id, collection_id, quantity)
  select v_box, (e->>'collection_item_id')::bigint, v_collection, (e->>'quantity')::integer
    from jsonb_array_elements(p_items) e;

  return query select * from public.demo_ready_boxes() r where r.id = v_box;
end $$;

-- הצגה או הסתרה מהירה של מארז ללקוחות.
create or replace function public.demo_set_ready_box_listed(p_id bigint, p_is_listed boolean)
returns table(
  id bigint, name text, description text, size integer, box_price numeric,
  is_listed boolean, items jsonb, active_orders integer
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  if p_is_listed is null then
    raise exception 'חסר ערך "מוצג ללקוחות"';
  end if;
  update public.ready_boxes b set is_listed = p_is_listed
   where b.id = p_id and exists (select 1 from public.collections c where c.id = b.collection_id and c.is_demo);
  if not found then
    raise exception 'המארז לא נמצא בקולקציית הדמה';
  end if;
  return query select * from public.demo_ready_boxes() r where r.id = p_id;
end $$;

revoke all on function public.demo_ready_boxes() from public;
revoke all on function public.demo_save_ready_box(bigint, text, text, integer, numeric, boolean, jsonb) from public;
revoke all on function public.demo_set_ready_box_listed(bigint, boolean) from public;
grant execute on function public.demo_ready_boxes() to anon, authenticated;
grant execute on function public.demo_save_ready_box(bigint, text, text, integer, numeric, boolean, jsonb) to anon, authenticated;
grant execute on function public.demo_set_ready_box_listed(bigint, boolean) to anon, authenticated;

comment on function public.demo_ready_boxes() is 'זמני: מארזים מוכנים בלי כניסה. למחוק כשיש כניסה עם גוגל.';
comment on function public.demo_save_ready_box(bigint, text, text, integer, numeric, boolean, jsonb) is 'זמני: מארזים מוכנים בלי כניסה. למחוק כשיש כניסה עם גוגל.';
comment on function public.demo_set_ready_box_listed(bigint, boolean) is 'זמני: מארזים מוכנים בלי כניסה. למחוק כשיש כניסה עם גוגל.';

-- בדיקה בסוף ההרצה: המארזים המוכנים, הגודל, המחיר ומספר היחידות בהרכב.
select name as "מארז", size as "גודל", box_price as "מחיר",
       case when is_listed then 'מוצג' else 'מוסתר' end as "מצב",
       (select sum((e->>'quantity')::integer) from jsonb_array_elements(items) e) as "יחידות בהרכב"
from public.demo_ready_boxes();
