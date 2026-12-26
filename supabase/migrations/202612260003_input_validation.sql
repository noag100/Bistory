-- בדיקת קלט (26.12.2026): אותם כללים של הטפסים (app/src/lib/validation.ts), גם במסד.
-- בקשה שעוקפת את המסך נעצרת כאן. לא משנה ולא מוחק שורות קיימות: כולן נבדקו ועומדות בכללים.
--
-- שני כללים נשארים רק בפונקציות, ולא כאילוץ על הטבלה:
--   * מלאי עד 999: ביטול הזמנה מחזיר יחידות למלאי, ואילוץ היה עלול לחסום את הביטול.
--   * תאריך שכבר עבר: אחרת אי אפשר היה לעדכן שורות ישנות.
begin;

-- 1. מחיר: מעל 0, ועד שתי ספרות אחרי הנקודה. שאר הפונקציה בלי שינוי.
CREATE OR REPLACE FUNCTION public.chef_add_dessert(p_collection_id bigint, p_name text, p_description text, p_ingredients text, p_weekly_price numeric, p_initial_quantity integer, p_operation_key text)
 RETURNS TABLE(id bigint, collection_name text, display_name text, dessert_name text, weekly_price numeric, available_quantity integer, is_listed boolean, is_secret boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_dessert bigint;
  v_item bigint;
begin
  perform bistory_private.require_chef();
  if length(v_name) < 2 or length(v_name) > 60 then
    raise exception 'שם הקינוח צריך להיות באורך 2 עד 60 תווים';
  end if;
  if length(coalesce(p_description, '')) > 300 or length(coalesce(p_ingredients, '')) > 300 then
    raise exception 'התיאור והרכיבים יכולים להיות עד 300 תווים כל אחד';
  end if;
  if p_weekly_price is null or p_weekly_price <= 0 or p_weekly_price > 1000 or p_weekly_price <> round(p_weekly_price, 2) then
    raise exception 'צריך מחיר מעל 0 ועד 1,000 ₪, עם עד שתי ספרות אחרי הנקודה';
  end if;
  if p_initial_quantity is null or p_initial_quantity < 0 or p_initial_quantity > 999 then
    raise exception 'כמות לא תקינה: צריכה להיות מספר שלם בין 0 ל־999';
  end if;
  if p_operation_key is null or length(p_operation_key) < 8 or length(p_operation_key) > 80 then
    raise exception 'חסר מספר פעולה';
  end if;
  if not exists (select 1 from public.collections c where c.id = p_collection_id and not c.is_demo) then
    raise exception 'הקולקציה לא נמצאה';
  end if;
  select m.collection_item_id into v_item
    from public.inventory_movements m where m.operation_key = 'new-dessert:' || p_operation_key;
  if v_item is not null then
    return query select * from bistory_private.chef_item(v_item);
    return;
  end if;
  if exists (select 1 from public.collection_items ci
              where ci.collection_id = p_collection_id and lower(btrim(ci.display_name)) = lower(v_name)) then
    raise exception 'כבר יש בקולקציה קינוח בשם הזה';
  end if;
  insert into public.desserts(name, description, ingredients, base_price, is_listed, is_demo)
  values (v_name, btrim(coalesce(p_description, '')), btrim(coalesce(p_ingredients, '')), round(p_weekly_price, 2), true, false)
  returning desserts.id into v_dessert;
  insert into public.collection_items(collection_id, dessert_id, display_name, weekly_price, available_quantity, is_listed, is_secret)
  values (p_collection_id, v_dessert, v_name, round(p_weekly_price, 2), p_initial_quantity, true, false)
  returning collection_items.id into v_item;
  if p_initial_quantity > 0 then
    insert into public.inventory_movements(collection_item_id, quantity_delta, reason, operation_key)
    values (v_item, p_initial_quantity, 'כמות התחלתית לקינוח חדש', 'new-dessert:' || p_operation_key);
  end if;
  return query select * from bistory_private.chef_item(v_item);
end $function$;

CREATE OR REPLACE FUNCTION public.chef_save_ready_box(p_collection_id bigint, p_id bigint, p_name text, p_description text, p_size integer, p_price numeric, p_is_listed boolean, p_items jsonb)
 RETURNS TABLE(id bigint, name text, description text, size integer, box_price numeric, is_listed boolean, items jsonb, active_orders integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_box bigint := p_id;
  v_total integer;
  v_rows integer;
  v_distinct integer;
  v_valid integer;
begin
  perform bistory_private.require_chef();
  if length(v_name) < 2 or length(v_name) > 60 then
    raise exception 'שם המארז צריך להיות באורך 2 עד 60 תווים';
  end if;
  if length(coalesce(p_description, '')) > 300 then
    raise exception 'התיאור יכול להיות עד 300 תווים';
  end if;
  if p_size is null or p_size not in (6, 12) then
    raise exception 'גודל המארז צריך להיות 6 או 12';
  end if;
  if p_price is null or p_price <= 0 or p_price > 2000 or p_price <> round(p_price, 2) then
    raise exception 'צריך מחיר מעל 0 ועד 2,000 ₪, עם עד שתי ספרות אחרי הנקודה';
  end if;
  if p_is_listed is null then
    raise exception 'חסר ערך "מוצג ללקוחות"';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'צריך לבחור קינוחים למארז';
  end if;
  if not exists (select 1 from public.collections c where c.id = p_collection_id and not c.is_demo) then
    raise exception 'הקולקציה לא נמצאה';
  end if;

  select count(*), count(distinct (e->>'collection_item_id')::bigint), coalesce(sum((e->>'quantity')::integer), 0),
         count(*) filter (where (e->>'quantity')::integer > 0
                            and exists (select 1 from public.collection_items ci
                                         where ci.id = (e->>'collection_item_id')::bigint and ci.collection_id = p_collection_id))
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
              where b.collection_id = p_collection_id and lower(btrim(b.name)) = lower(v_name)
                and (v_box is null or b.id <> v_box)) then
    raise exception 'כבר יש מארז בשם הזה';
  end if;

  if v_box is null then
    insert into public.ready_boxes(collection_id, name, description, size, box_price, is_listed)
    values (p_collection_id, v_name, btrim(coalesce(p_description, '')), p_size, round(p_price, 2), p_is_listed)
    returning ready_boxes.id into v_box;
  else
    update public.ready_boxes b
       set name = v_name, description = btrim(coalesce(p_description, '')), size = p_size,
           box_price = round(p_price, 2), is_listed = p_is_listed
     where b.id = v_box and b.collection_id = p_collection_id;
    if not found then
      raise exception 'המארז לא נמצא בקולקציה';
    end if;
    delete from public.ready_box_items bi where bi.ready_box_id = v_box;
  end if;

  insert into public.ready_box_items(ready_box_id, collection_item_id, collection_id, quantity)
  select v_box, (e->>'collection_item_id')::bigint, p_collection_id, (e->>'quantity')::integer
    from jsonb_array_elements(p_items) e;

  return query select * from public.chef_ready_boxes(p_collection_id) r where r.id = v_box;
end $function$;

CREATE OR REPLACE FUNCTION public.chef_update_collection_item(p_id bigint, p_weekly_price numeric, p_is_listed boolean)
 RETURNS TABLE(id bigint, collection_name text, display_name text, dessert_name text, weekly_price numeric, available_quantity integer, is_listed boolean, is_secret boolean)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
#variable_conflict use_column
begin
  perform bistory_private.require_chef();
  if p_weekly_price is null or p_weekly_price <= 0 or p_weekly_price > 1000 or p_weekly_price <> round(p_weekly_price, 2) then
    raise exception 'צריך מחיר מעל 0 ועד 1,000 ₪, עם עד שתי ספרות אחרי הנקודה';
  end if;
  if p_is_listed is null then
    raise exception 'חסר ערך ל"מוצג בתפריט"';
  end if;
  update public.collection_items ci
     set weekly_price = round(p_weekly_price, 2), is_listed = p_is_listed
   where ci.id = p_id
     and exists (select 1 from public.collections c where c.id = ci.collection_id and not c.is_demo)
     and exists (select 1 from public.desserts d where d.id = ci.dessert_id and not d.is_demo);
  if not found then
    raise exception 'הקינוח לא נמצא';
  end if;
  return query select * from bistory_private.chef_item(p_id);
end $function$;

-- 2. אילוצים על הטבלאות. עמודות המחיר הן numeric(10,2), ולכן שתי הספרות נבדקות בפונקציות
alter table public.desserts
  add constraint desserts_name_len check (length(btrim(name)) between 2 and 60),
  add constraint desserts_text_len check (length(description) <= 300 and length(ingredients) <= 300),
  add constraint desserts_price_valid check (base_price > 0 and base_price <= 1000);

alter table public.collection_items
  add constraint collection_items_name_len check (length(btrim(display_name)) between 2 and 60),
  add constraint collection_items_price_valid check (weekly_price > 0 and weekly_price <= 1000);

alter table public.collections
  add constraint collections_name_len check (length(btrim(name)) between 2 and 60),
  add constraint collections_two_weeks check (ends_on - starts_on <= 13);

alter table public.ready_boxes
  add constraint ready_boxes_name_len check (length(btrim(name)) between 2 and 60),
  add constraint ready_boxes_text_len check (length(description) <= 300),
  add constraint ready_boxes_price_valid check (box_price > 0 and box_price <= 2000);

-- הטלפון חובה בכל הזמנה שאינה דמה (בחלק מהזמנות הדמה אין טלפון)
alter table public.orders
  add constraint orders_pickup_name_len check (length(btrim(pickup_name)) between 2 and 60),
  add constraint orders_pickup_phone_valid check (
    (pickup_phone is null and is_demo) or (pickup_phone is not null and pickup_phone ~ '^0[2-9][0-9]{7,8}$'));

alter table public.greeting_cards
  add constraint greeting_cards_names_len check (length(coalesce(sender_name, '')) <= 40 and length(coalesce(recipient_name, '')) <= 40),
  add constraint greeting_cards_message_len check (length(message) <= 300);

-- מועד איסוף: לא בשבת, וביום שישי עד 13:00, לפי שעון ישראל
alter table public.pickup_slots
  add constraint pickup_slots_no_shabbat check (
    extract(dow from pickup_at at time zone 'Asia/Jerusalem') <> 6
    and (extract(dow from pickup_at at time zone 'Asia/Jerusalem') <> 5
         or (pickup_at at time zone 'Asia/Jerusalem')::time <= time '13:00'));

alter table public.allowed_users
  add constraint allowed_users_email_valid check (length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  add constraint allowed_users_name_len check (length(coalesce(full_name, '')) <= 60);

commit;
