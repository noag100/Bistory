-- מעבר מנתוני דמה למידע אמיתי, קובץ ראשון (21.12.2026): פעולות הניהול החדשות chef_*.
-- הן עובדות רק על מידע אמיתי (is_demo = false), ובודקות קודם שמי שמבקשת היא הקונדיטורית.
-- פעולות הקולקציה מקבלות את מספר הקולקציה. אפשר לפתוח קולקציה חדשה, ולהעתיק אליה קינוחים מקולקציה קודמת (מלאי מאפס).
-- הקובץ רק מוסיף: פעולות demo_* נשארות עד הקובץ הבא, כדי שהמסכים בייצור ימשיכו לעבוד עד המיזוג.
begin;

-- ===== עזר =====
create or replace function bistory_private.require_chef() returns void
  language plpgsql stable security definer set search_path = '' as $$
begin
  if not bistory_private.is_chef() then
    raise exception 'chef_only' using errcode = '42501';
  end if;
end $$;
revoke all on function bistory_private.require_chef() from public, anon, authenticated;

-- בדיקת פרטי קולקציה: שם, תאריכים ומועד סגירה
create or replace function bistory_private.check_collection(p_name text, p_starts_on date, p_ends_on date, p_closes_at timestamptz)
  returns void language plpgsql immutable set search_path = '' as $$
begin
  if length(btrim(coalesce(p_name, ''))) < 2 or length(btrim(p_name)) > 60 then
    raise exception 'שם הקולקציה צריך להיות באורך 2 עד 60 תווים';
  end if;
  if p_starts_on is null or p_ends_on is null then
    raise exception 'צריך תאריך התחלה ותאריך סיום';
  end if;
  if p_ends_on < p_starts_on then
    raise exception 'תאריך הסיום לפני תאריך ההתחלה';
  end if;
  if p_ends_on - p_starts_on > 13 then
    raise exception 'קולקציה יכולה להימשך עד שבועיים';
  end if;
  if p_closes_at is null then
    raise exception 'צריך מועד סגירת הזמנות';
  end if;
  if (p_closes_at at time zone 'Asia/Jerusalem')::date > p_ends_on then
    raise exception 'מועד סגירת ההזמנות צריך להיות עד תאריך הסיום';
  end if;
end $$;
revoke all on function bistory_private.check_collection(text, date, date, timestamptz) from public, anon, authenticated;

-- ===== קולקציות =====
create function public.chef_collections()
  returns table (id bigint, name text, starts_on date, ends_on date, closes_at timestamptz, is_published boolean,
                 items integer, active_orders integer)
  language plpgsql stable security definer set search_path = '' as $$
begin
  perform bistory_private.require_chef();
  return query
    select c.id, c.name, c.starts_on, c.ends_on, c.closes_at, c.is_published,
           (select count(*)::integer from public.collection_items ci where ci.collection_id = c.id),
           (select count(*)::integer from public.orders o where o.collection_id = c.id and o.status <> 'cancelled')
      from public.collections c
     where not c.is_demo
     order by c.starts_on desc, c.id desc;
end $$;

create function public.chef_create_collection(p_name text, p_starts_on date, p_ends_on date, p_closes_at timestamptz, p_copy_from bigint)
  returns setof bigint
  language plpgsql security definer set search_path = '' as $$
declare v_new bigint;
begin
  perform bistory_private.require_chef();
  perform bistory_private.check_collection(p_name, p_starts_on, p_ends_on, p_closes_at);
  if p_ends_on < (now() at time zone 'Asia/Jerusalem')::date then
    raise exception 'תאריך הסיום כבר עבר';
  end if;
  if exists (select 1 from public.collections c
              where not c.is_demo and c.starts_on = p_starts_on and lower(btrim(c.name)) = lower(btrim(p_name))) then
    raise exception 'כבר יש קולקציה בשם הזה שמתחילה באותו יום';
  end if;
  if p_copy_from is not null and not exists (select 1 from public.collections c where c.id = p_copy_from and not c.is_demo) then
    raise exception 'הקולקציה להעתקה לא נמצאה';
  end if;

  insert into public.collections(name, starts_on, ends_on, closes_at, is_published, is_demo)
  values (btrim(p_name), p_starts_on, p_ends_on, p_closes_at, false, false)
  returning collections.id into v_new;

  -- העתקת הקינוחים: אותו שם, מחיר, מוצג או מוסתר, וטעימה סודית. המלאי מתחיל מ־0.
  if p_copy_from is not null then
    insert into public.collection_items(collection_id, dessert_id, display_name, weekly_price, available_quantity, is_listed, is_secret)
    select v_new, ci.dessert_id, ci.display_name, ci.weekly_price, 0, ci.is_listed, ci.is_secret
      from public.collection_items ci
      join public.desserts d on d.id = ci.dessert_id
     where ci.collection_id = p_copy_from and not d.is_demo
     order by ci.id;
  end if;
  return next v_new;
end $$;

create function public.chef_update_collection(p_id bigint, p_name text, p_starts_on date, p_ends_on date, p_closes_at timestamptz)
  returns setof bigint
  language plpgsql security definer set search_path = '' as $$
begin
  perform bistory_private.require_chef();
  perform bistory_private.check_collection(p_name, p_starts_on, p_ends_on, p_closes_at);
  if exists (select 1 from public.collections c
              where not c.is_demo and c.id <> p_id and c.starts_on = p_starts_on and lower(btrim(c.name)) = lower(btrim(p_name))) then
    raise exception 'כבר יש קולקציה בשם הזה שמתחילה באותו יום';
  end if;
  update public.collections c
     set name = btrim(p_name), starts_on = p_starts_on, ends_on = p_ends_on, closes_at = p_closes_at
   where c.id = p_id and not c.is_demo;
  if not found then
    raise exception 'הקולקציה לא נמצאה';
  end if;
  return next p_id;
end $$;

create function public.chef_set_collection_published(p_id bigint, p_published boolean)
  returns setof bigint
  language plpgsql security definer set search_path = '' as $$
begin
  perform bistory_private.require_chef();
  if p_published is null then
    raise exception 'חסר ערך "מפורסמת"';
  end if;
  if p_published and not exists (select 1 from public.collection_items ci where ci.collection_id = p_id and ci.is_listed) then
    raise exception 'אי אפשר לפרסם קולקציה בלי קינוח שמוצג בתפריט';
  end if;
  update public.collections c set is_published = p_published where c.id = p_id and not c.is_demo;
  if not found then
    raise exception 'הקולקציה לא נמצאה';
  end if;
  return next p_id;
end $$;

-- ===== קינוחים בקולקציה =====
create function public.chef_collection_items(p_collection_id bigint)
  returns table (id bigint, collection_name text, display_name text, dessert_name text, weekly_price numeric,
                 available_quantity integer, is_listed boolean, is_secret boolean)
  language plpgsql stable security definer set search_path = '' as $$
begin
  perform bistory_private.require_chef();
  return query
    select ci.id, c.name, ci.display_name, d.name, ci.weekly_price, ci.available_quantity, ci.is_listed, ci.is_secret
      from public.collection_items ci
      join public.collections c on c.id = ci.collection_id
      join public.desserts d on d.id = ci.dessert_id
     where c.id = p_collection_id and not c.is_demo and not d.is_demo
     order by ci.id;
end $$;

-- פריט אחד, לפי המספר שלו (להחזרה אחרי שינוי)
create function bistory_private.chef_item(p_id bigint)
  returns table (id bigint, collection_name text, display_name text, dessert_name text, weekly_price numeric,
                 available_quantity integer, is_listed boolean, is_secret boolean)
  language sql stable security definer set search_path = '' as $$
  select ci.id, c.name, ci.display_name, d.name, ci.weekly_price, ci.available_quantity, ci.is_listed, ci.is_secret
    from public.collection_items ci
    join public.collections c on c.id = ci.collection_id
    join public.desserts d on d.id = ci.dessert_id
   where ci.id = p_id and not c.is_demo and not d.is_demo
$$;
revoke all on function bistory_private.chef_item(bigint) from public, anon, authenticated;

create function public.chef_dessert_details(p_collection_id bigint)
  returns table (id bigint, description text, ingredients text)
  language plpgsql stable security definer set search_path = '' as $$
begin
  perform bistory_private.require_chef();
  return query
    select ci.id, d.description, d.ingredients
      from public.collection_items ci
      join public.collections c on c.id = ci.collection_id
      join public.desserts d on d.id = ci.dessert_id
     where c.id = p_collection_id and not c.is_demo and not d.is_demo
     order by ci.id;
end $$;

create function public.chef_update_collection_item(p_id bigint, p_weekly_price numeric, p_is_listed boolean)
  returns table (id bigint, collection_name text, display_name text, dessert_name text, weekly_price numeric,
                 available_quantity integer, is_listed boolean, is_secret boolean)
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform bistory_private.require_chef();
  if p_weekly_price is null or p_weekly_price < 0 or p_weekly_price > 1000 then
    raise exception 'מחיר לא תקין: צריך להיות בין 0 ל־1000';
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
end $$;

create function public.chef_set_stock(p_id bigint, p_new_quantity integer, p_operation_key text)
  returns table (id bigint, collection_name text, display_name text, dessert_name text, weekly_price numeric,
                 available_quantity integer, is_listed boolean, is_secret boolean)
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_current integer;
  v_key text := 'stock:' || coalesce(p_operation_key, '');
begin
  perform bistory_private.require_chef();
  if p_new_quantity is null or p_new_quantity < 0 or p_new_quantity > 999 then
    raise exception 'כמות לא תקינה: צריכה להיות מספר שלם בין 0 ל־999';
  end if;
  if p_operation_key is null or length(p_operation_key) < 8 or length(p_operation_key) > 80 then
    raise exception 'חסר מספר פעולה';
  end if;
  select ci.available_quantity into v_current
    from public.collection_items ci
   where ci.id = p_id
     and exists (select 1 from public.collections c where c.id = ci.collection_id and not c.is_demo)
     and exists (select 1 from public.desserts d where d.id = ci.dessert_id and not d.is_demo)
   for update;
  if not found then
    raise exception 'הקינוח לא נמצא';
  end if;
  if not exists (select 1 from public.inventory_movements m where m.operation_key = v_key)
     and p_new_quantity <> v_current then
    insert into public.inventory_movements(collection_item_id, quantity_delta, reason, operation_key)
    values (p_id, p_new_quantity - v_current, 'עדכון מלאי ידני במסך ניהול קולקציה', v_key);
    update public.collection_items ci set available_quantity = p_new_quantity where ci.id = p_id;
  end if;
  return query select * from bistory_private.chef_item(p_id);
end $$;

create function public.chef_stock_history(p_id bigint)
  returns table (created_at timestamptz, quantity_delta integer, reason text)
  language plpgsql stable security definer set search_path = '' as $$
begin
  perform bistory_private.require_chef();
  return query
    select m.created_at, m.quantity_delta, m.reason
      from public.inventory_movements m
      join public.collection_items ci on ci.id = m.collection_item_id
      join public.collections c on c.id = ci.collection_id
      join public.desserts d on d.id = ci.dessert_id
     where m.collection_item_id = p_id and not c.is_demo and not d.is_demo
     order by m.created_at desc, m.id desc
     limit 5;
end $$;

create function public.chef_add_dessert(p_collection_id bigint, p_name text, p_description text, p_ingredients text,
                                        p_weekly_price numeric, p_initial_quantity integer, p_operation_key text)
  returns table (id bigint, collection_name text, display_name text, dessert_name text, weekly_price numeric,
                 available_quantity integer, is_listed boolean, is_secret boolean)
  language plpgsql security definer set search_path = '' as $$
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
  if p_weekly_price is null or p_weekly_price < 0 or p_weekly_price > 1000 then
    raise exception 'מחיר לא תקין: צריך להיות בין 0 ל־1000';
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
end $$;

create function public.chef_update_dessert(p_id bigint, p_name text, p_description text, p_ingredients text)
  returns table (id bigint, collection_name text, display_name text, dessert_name text, weekly_price numeric,
                 available_quantity integer, is_listed boolean, is_secret boolean)
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_name text := btrim(coalesce(p_name, ''));
  v_dessert bigint;
  v_collection bigint;
  v_secret boolean;
begin
  perform bistory_private.require_chef();
  if length(v_name) < 2 or length(v_name) > 60 then
    raise exception 'שם הקינוח צריך להיות באורך 2 עד 60 תווים';
  end if;
  if length(coalesce(p_description, '')) > 300 or length(coalesce(p_ingredients, '')) > 300 then
    raise exception 'התיאור והרכיבים יכולים להיות עד 300 תווים כל אחד';
  end if;
  select ci.dessert_id, ci.collection_id, ci.is_secret into v_dessert, v_collection, v_secret
    from public.collection_items ci
   where ci.id = p_id
     and exists (select 1 from public.collections c where c.id = ci.collection_id and not c.is_demo)
     and exists (select 1 from public.desserts d where d.id = ci.dessert_id and not d.is_demo)
   for update;
  if v_dessert is null then
    raise exception 'הקינוח לא נמצא';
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
  return query select * from bistory_private.chef_item(p_id);
end $$;

-- ===== מארזים מוכנים =====
create function public.chef_ready_boxes(p_collection_id bigint)
  returns table (id bigint, name text, description text, size integer, box_price numeric, is_listed boolean, items jsonb, active_orders integer)
  language plpgsql stable security definer set search_path = '' as $$
begin
  perform bistory_private.require_chef();
  return query
    select b.id, b.name, b.description, b.size, b.box_price, b.is_listed,
           coalesce((select jsonb_agg(jsonb_build_object('collection_item_id', bi.collection_item_id, 'quantity', bi.quantity)
                                      order by bi.collection_item_id)
                       from public.ready_box_items bi where bi.ready_box_id = b.id), '[]'::jsonb),
           (select count(*)::integer from public.orders o where o.ready_box_id = b.id and o.status <> 'cancelled')
      from public.ready_boxes b
      join public.collections c on c.id = b.collection_id
     where c.id = p_collection_id and not c.is_demo
     order by b.id;
end $$;

create function public.chef_save_ready_box(p_collection_id bigint, p_id bigint, p_name text, p_description text, p_size integer,
                                           p_price numeric, p_is_listed boolean, p_items jsonb)
  returns table (id bigint, name text, description text, size integer, box_price numeric, is_listed boolean, items jsonb, active_orders integer)
  language plpgsql security definer set search_path = '' as $$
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
  if p_price is null or p_price < 0 or p_price > 2000 then
    raise exception 'מחיר לא תקין: צריך להיות בין 0 ל־2000';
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
end $$;

create function public.chef_set_ready_box_listed(p_id bigint, p_is_listed boolean)
  returns table (id bigint, name text, description text, size integer, box_price numeric, is_listed boolean, items jsonb, active_orders integer)
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v_collection bigint;
begin
  perform bistory_private.require_chef();
  if p_is_listed is null then
    raise exception 'חסר ערך "מוצג ללקוחות"';
  end if;
  update public.ready_boxes b set is_listed = p_is_listed
   where b.id = p_id and exists (select 1 from public.collections c where c.id = b.collection_id and not c.is_demo)
  returning b.collection_id into v_collection;
  if v_collection is null then
    raise exception 'המארז לא נמצא';
  end if;
  return query select * from public.chef_ready_boxes(v_collection) r where r.id = p_id;
end $$;

-- ===== מועדי איסוף =====
create function public.chef_pickup_slots(p_collection_id bigint)
  returns table (id bigint, pickup_at timestamptz, is_open boolean, active_orders integer)
  language plpgsql stable security definer set search_path = '' as $$
begin
  perform bistory_private.require_chef();
  return query
    select p.id, p.pickup_at, p.is_open,
           (select count(*)::integer from public.orders o where o.pickup_slot_id = p.id and o.status <> 'cancelled')
      from public.pickup_slots p
      join public.collections c on c.id = p.collection_id
     where c.id = p_collection_id and not c.is_demo
     order by p.pickup_at;
end $$;

create function public.chef_add_pickup_slot(p_collection_id bigint, p_pickup_at timestamptz)
  returns table (id bigint, pickup_at timestamptz, is_open boolean, active_orders integer)
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_new bigint;
  v_starts date;
  v_ends date;
  v_day date := (p_pickup_at at time zone 'Asia/Jerusalem')::date;
begin
  perform bistory_private.require_chef();
  if p_pickup_at is null or p_pickup_at <= now() then
    raise exception 'מועד האיסוף צריך להיות בעתיד';
  end if;
  if p_pickup_at > now() + interval '90 days' then
    raise exception 'מועד האיסוף רחוק מדי (עד 90 יום קדימה)';
  end if;
  if extract(dow from p_pickup_at at time zone 'Asia/Jerusalem') = 6 then
    raise exception 'בשבת אין מועדי איסוף';
  end if;
  if extract(dow from p_pickup_at at time zone 'Asia/Jerusalem') = 5
     and (p_pickup_at at time zone 'Asia/Jerusalem')::time > time '13:00' then
    raise exception 'ביום שישי אפשר לקבוע מועד עד 13:00';
  end if;
  select c.starts_on, c.ends_on into v_starts, v_ends from public.collections c where c.id = p_collection_id and not c.is_demo;
  if v_starts is null then
    raise exception 'הקולקציה לא נמצאה';
  end if;
  if v_day < v_starts or v_day > v_ends then
    raise exception 'מועד האיסוף צריך להיות בתוך תאריכי הקולקציה';
  end if;
  if exists (select 1 from public.pickup_slots p where p.collection_id = p_collection_id and p.pickup_at = p_pickup_at) then
    raise exception 'המועד הזה כבר קיים';
  end if;
  insert into public.pickup_slots(collection_id, pickup_at, is_open)
  values (p_collection_id, p_pickup_at, true)
  returning pickup_slots.id into v_new;
  return query select * from public.chef_pickup_slots(p_collection_id) s where s.id = v_new;
end $$;

create function public.chef_set_pickup_open(p_id bigint, p_is_open boolean)
  returns table (id bigint, pickup_at timestamptz, is_open boolean, active_orders integer)
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v_collection bigint;
begin
  perform bistory_private.require_chef();
  if p_is_open is null then
    raise exception 'חסר ערך פתוח או סגור';
  end if;
  update public.pickup_slots p set is_open = p_is_open
   where p.id = p_id
     and exists (select 1 from public.collections c where c.id = p.collection_id and not c.is_demo)
  returning p.collection_id into v_collection;
  if v_collection is null then
    raise exception 'המועד לא נמצא';
  end if;
  return query select * from public.chef_pickup_slots(v_collection) s where s.id = p_id;
end $$;

-- ===== הזמנות =====
create function public.chef_orders()
  returns table (id bigint, placed_at timestamptz, size integer, status text, payment_status text, total_price numeric,
                 customer_name text, customer_email text, pickup_name text, pickup_phone text, pickup_at timestamptz,
                 ready_box_name text, items jsonb, prepared_at timestamptz, cancelled_at timestamptz, inventory_returned boolean)
  language plpgsql stable security definer set search_path = '' as $$
begin
  perform bistory_private.require_chef();
  return query
    select o.id, o.placed_at, o.size, o.status, o.payment_status, o.total_price,
           u.name, u.email, o.pickup_name, o.pickup_phone, p.pickup_at, o.ready_box_name_snapshot,
           coalesce((select jsonb_agg(jsonb_build_object('name', oi.display_name_snapshot, 'quantity', oi.quantity,
                                                         'unit_price', oi.unit_price_snapshot) order by oi.collection_item_id)
                     from public.order_items oi where oi.order_id = o.id), '[]'::jsonb),
           o.prepared_at, o.cancelled_at, o.inventory_returned
      from public.orders o
      join public.profiles u on u.id = o.customer_id
      join public.pickup_slots p on p.id = o.pickup_slot_id
     where not o.is_demo
     order by p.pickup_at, o.id;
end $$;

create function public.chef_set_order_status(p_id bigint, p_status text)
  returns table (id bigint, placed_at timestamptz, size integer, status text, payment_status text, total_price numeric,
                 customer_name text, customer_email text, pickup_name text, pickup_phone text, pickup_at timestamptz,
                 ready_box_name text, items jsonb, prepared_at timestamptz, cancelled_at timestamptz, inventory_returned boolean)
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v public.orders;
begin
  perform bistory_private.require_chef();
  if p_status is null or p_status not in ('approved', 'preparing', 'ready', 'collected') then
    raise exception 'מצב לא תקין. לביטול יש כפתור נפרד';
  end if;
  select * into v from public.orders o where o.id = p_id and not o.is_demo for update;
  if not found then
    raise exception 'ההזמנה לא נמצאה';
  end if;
  if v.status = 'cancelled' then
    raise exception 'ההזמנה בוטלה ואי אפשר לשנות את מצבה';
  end if;
  update public.orders o
     set status = p_status,
         prepared_at = case when p_status in ('ready', 'collected') then coalesce(o.prepared_at, now()) else null end,
         updated_at = now()
   where o.id = p_id;
  return query select * from public.chef_orders() o where o.id = p_id;
end $$;

create function public.chef_set_order_paid(p_id bigint, p_paid boolean)
  returns table (id bigint, placed_at timestamptz, size integer, status text, payment_status text, total_price numeric,
                 customer_name text, customer_email text, pickup_name text, pickup_phone text, pickup_at timestamptz,
                 ready_box_name text, items jsonb, prepared_at timestamptz, cancelled_at timestamptz, inventory_returned boolean)
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform bistory_private.require_chef();
  if p_paid is null then
    raise exception 'חסר מצב תשלום';
  end if;
  update public.orders o
     set payment_status = case when p_paid then 'paid' else 'unpaid' end, updated_at = now()
   where o.id = p_id and not o.is_demo;
  if not found then
    raise exception 'ההזמנה לא נמצאה';
  end if;
  return query select * from public.chef_orders() o where o.id = p_id;
end $$;

create function public.chef_cancel_order(p_id bigint)
  returns table (id bigint, placed_at timestamptz, size integer, status text, payment_status text, total_price numeric,
                 customer_name text, customer_email text, pickup_name text, pickup_phone text, pickup_at timestamptz,
                 ready_box_name text, items jsonb, prepared_at timestamptz, cancelled_at timestamptz, inventory_returned boolean)
  language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v public.orders;
  r record;
  v_inserted integer;
begin
  perform bistory_private.require_chef();
  select * into v from public.orders o where o.id = p_id and not o.is_demo for update;
  if not found then
    raise exception 'ההזמנה לא נמצאה';
  end if;
  if v.status = 'cancelled' then
    return query select * from public.chef_orders() o where o.id = p_id;
    return;
  end if;
  if v.status = 'collected' then
    raise exception 'ההזמנה כבר נאספה ואי אפשר לבטל אותה';
  end if;
  if v.prepared_at is null then
    for r in select oi.collection_item_id, oi.quantity from public.order_items oi where oi.order_id = p_id loop
      insert into public.inventory_movements(collection_item_id, order_id, quantity_delta, reason, operation_key)
      values (r.collection_item_id, p_id, r.quantity, 'החזרה למלאי בביטול הזמנה',
              'cancel:' || p_id || ':item:' || r.collection_item_id)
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
  return query select * from public.chef_orders() o where o.id = p_id;
end $$;

-- ===== הרשאות לכל פעולות chef_*: רק מחוברות (והבדיקה בפנים: רק הקונדיטורית) =====
do $grants$
declare r record;
begin
  for r in
    select p.proname, pg_get_function_identity_arguments(p.oid) as ia
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname like 'chef\_%'
  loop
    execute format('revoke all on function public.%I(%s) from public, anon', r.proname, r.ia);
    execute format('grant execute on function public.%I(%s) to authenticated, service_role', r.proname, r.ia);
  end loop;
end $grants$;

notify pgrst, 'reload schema';
commit;
