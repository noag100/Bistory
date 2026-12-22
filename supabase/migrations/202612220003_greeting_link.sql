-- "ההזמנות שלי" (22.12.2026): הקישור לכרטיס הברכה קבוע, ונשמר כדי שהלקוחה תוכל להעתיק אותו שוב (החלטת המשתמשת).
-- עמודה token בכרטיסי הברכה: רק פעולות במסד קוראות אותה. ללקוחה רק דרך my_orders, ורק להזמנות שלה.
-- place_order שומרת את הקישור; my_orders מחזירה גם את הברכה ואת הקישור, מהחדשה לישנה.
-- הקובץ רק מוסיף: עמודה שאינה חובה, ו־my_orders עם עמודה נוספת (אף מסך לא קרא לה עד עכשיו).
begin;

alter table public.greeting_cards add column if not exists token text;
create unique index if not exists greeting_cards_token_uq on public.greeting_cards (token) where token is not null;

create or replace function public.place_order(
  p_request_key uuid,
  p_collection_id bigint,
  p_size integer,
  p_items jsonb,            -- [{"id": <collection_item_id>, "quantity": n}, ...]
  p_ready_box_id bigint,    -- רק כשהמארז המוכן לא שונה
  p_pickup_slot_id bigint,
  p_pickup_name text,
  p_pickup_phone text,
  p_greeting jsonb          -- null, או {"template","sender_name","recipient_name","message"}
)
returns table (order_id bigint, total_price numeric, pickup_at timestamptz, greeting_token text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_uid uuid := auth.uid();
  v_email text := lower(auth.jwt() ->> 'email');
  v_profile uuid;
  v_col public.collections;
  v_slot public.pickup_slots;
  v_name text := btrim(coalesce(p_pickup_name, ''));
  v_phone text := regexp_replace(coalesce(p_pickup_phone, ''), '[\s\-()]', '', 'g');
  v_req jsonb;
  v_count integer;
  v_total numeric := 0;
  v_box public.ready_boxes;
  v_box_name text;
  v_order bigint;
  v_existing public.orders;
  r record;
  v_template text;
  v_sender text;
  v_recipient text;
  v_message text;
  v_token text;
begin
  if v_uid is null or v_email is null then
    raise exception 'צריך להיכנס עם גוגל כדי לשלוח הזמנה' using errcode = '42501';
  end if;
  if bistory_private.is_blocked() then
    raise exception 'אין לך גישה למערכת הזו' using errcode = '42501';
  end if;
  if p_request_key is null then
    raise exception 'חסר מזהה לשליחה. רענני את הדף ונסי שוב';
  end if;

  -- לחיצה שכבר נשלחה: מחזירים את אותה הזמנה, עם הקישור לברכה
  select o.* into v_existing from public.orders o where o.request_key = p_request_key;
  if found then
    if v_existing.customer_id is distinct from (select id from public.profiles where auth_user_id = v_uid) then
      raise exception 'לא הצלחנו לשלוח. רענני את הדף ונסי שוב';
    end if;
    return query select v_existing.id, v_existing.total_price,
                        (select s.pickup_at from public.pickup_slots s where s.id = v_existing.pickup_slot_id),
                        (select g.token from public.greeting_cards g where g.order_id = v_existing.id);
    return;
  end if;

  -- פרטי האיסוף
  if length(v_name) < 2 or length(v_name) > 60 then
    raise exception 'כתבי שם לאיסוף (2 עד 60 תווים)';
  end if;
  if v_phone ~ '^\+972' then v_phone := '0' || substr(v_phone, 5); end if;
  if v_phone !~ '^0[2-9][0-9]{7,8}$' then
    raise exception 'מספר הטלפון לא נראה תקין. למשל: 050-1234567';
  end if;

  -- הקולקציה: מפורסמת, אמיתית, ועוד לא הסתיימה
  select c.* into v_col from public.collections c where c.id = p_collection_id;
  if not found or not v_col.is_published or v_col.is_demo then
    raise exception 'הקולקציה הזו כבר לא פתוחה להזמנות';
  end if;
  if v_col.closes_at <= now() then
    raise exception 'ההזמנות לקולקציה הזו נסגרו';
  end if;

  -- המועד: של הקולקציה, פתוח, ולפחות 48 שעות מלאות מעכשיו
  select s.* into v_slot from public.pickup_slots s where s.id = p_pickup_slot_id and s.collection_id = v_col.id;
  if not found or not v_slot.is_open then
    raise exception 'מועד האיסוף שנבחר כבר לא פתוח. בחרי מועד אחר';
  end if;
  if v_slot.pickup_at < now() + interval '48 hours' then
    raise exception 'אפשר להזמין עד 48 שעות לפני האיסוף. בחרי מועד מאוחר יותר';
  end if;

  -- המארז: 6 או 12, בדיוק מלא, כל קינוח פעם אחת ברשימה
  if p_size not in (6, 12) then
    raise exception 'גודל המארז לא תקין';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'המארז ריק';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', (e ->> 'id')::bigint, 'quantity', (e ->> 'quantity')::int)), '[]'::jsonb)
    into v_req
    from jsonb_array_elements(p_items) e
   where coalesce((e ->> 'quantity')::int, 0) > 0;
  if (select count(*) from jsonb_array_elements(v_req)) <> (select count(distinct (e ->> 'id')) from jsonb_array_elements(v_req) e) then
    raise exception 'המארז לא תקין. חזרי להרכבת המארז';
  end if;
  if (select coalesce(sum((e ->> 'quantity')::int), 0) from jsonb_array_elements(v_req) e) <> p_size then
    raise exception 'המארז צריך להיות מלא: % יחידות', p_size;
  end if;

  -- נועלים את שורות המלאי, תמיד באותו סדר, ובודקים כל קינוח
  v_count := 0;
  for r in
    select ci.id, ci.display_name, ci.weekly_price, ci.available_quantity, ci.is_secret, ci.is_listed, d.is_listed as d_listed, d.is_demo as d_demo,
           (e ->> 'quantity')::int as qty
      from jsonb_array_elements(v_req) e
      join public.collection_items ci on ci.id = (e ->> 'id')::bigint and ci.collection_id = v_col.id
      join public.desserts d on d.id = ci.dessert_id
     order by ci.id
       for update of ci
  loop
    v_count := v_count + 1;
    if not r.is_listed or not r.d_listed or r.d_demo then
      raise exception '"%" כבר לא בתפריט. חזרי להרכבת המארז', case when r.is_secret then 'טעימה סודית' else r.display_name end;
    end if;
    if r.is_secret and r.qty > 1 then
      raise exception 'אפשר טעימה סודית אחת בלבד';
    end if;
    if r.available_quantity < r.qty then
      raise exception 'מ"%" נשארו רק % יחידות. חזרי להרכבת המארז ועדכני',
        case when r.is_secret then 'טעימה סודית' else r.display_name end, greatest(r.available_quantity, 0);
    end if;
    v_total := v_total + r.weekly_price * r.qty;
  end loop;
  if v_count <> jsonb_array_length(v_req) then
    raise exception 'יש במארז קינוח שלא שייך לקולקציה הזו. חזרי להרכבת המארז';
  end if;

  -- מארז מוכן: רק אם ההרכב זהה בדיוק, ואז המחיר שלו
  if p_ready_box_id is not null then
    select b.* into v_box from public.ready_boxes b
     where b.id = p_ready_box_id and b.collection_id = v_col.id and b.is_listed;
    if not found or v_box.size <> p_size or exists (
      select 1 from (
        select bi.collection_item_id as id, bi.quantity from public.ready_box_items bi where bi.ready_box_id = v_box.id
      ) a full join (
        select (e ->> 'id')::bigint as id, (e ->> 'quantity')::int as quantity from jsonb_array_elements(v_req) e
      ) z on a.id = z.id
      where a.id is null or z.id is null or a.quantity <> z.quantity
    ) then
      raise exception 'המארז המוכן השתנה. חזרי להרכבת המארז ובדקי את המחיר';
    end if;
    v_total := v_box.box_price;
    v_box_name := v_box.name;
  end if;

  -- הברכה (לא חובה): אחת משלוש התבניות, בלי תמונה
  if p_greeting is not null and jsonb_typeof(p_greeting) = 'object' then
    v_template := p_greeting ->> 'template';
    v_sender := nullif(btrim(coalesce(p_greeting ->> 'sender_name', '')), '');
    v_recipient := nullif(btrim(coalesce(p_greeting ->> 'recipient_name', '')), '');
    v_message := nullif(btrim(coalesce(p_greeting ->> 'message', '')), '');
    if v_template is null or v_template not in ('flowers', 'celebration', 'sweet_moment') then
      raise exception 'בחרי תבנית לכרטיס הברכה';
    end if;
    if length(coalesce(v_sender, '')) > 40 or length(coalesce(v_recipient, '')) > 40 then
      raise exception 'השמות בכרטיס הברכה ארוכים מדי (עד 40 תווים)';
    end if;
    if length(coalesce(v_message, '')) > 300 then
      raise exception 'הברכה ארוכה מדי (עד 300 תווים)';
    end if;
  end if;

  -- הפרופיל של הלקוחה: נוצר בהזמנה הראשונה. טלפון נשמר אם עוד אין
  select p.id into v_profile from public.profiles p where p.auth_user_id = v_uid;
  if v_profile is null then
    insert into public.profiles(auth_user_id, name, email, phone, role, is_demo)
    values (v_uid,
            coalesce(nullif(btrim(auth.jwt() -> 'user_metadata' ->> 'full_name'), ''), v_name),
            v_email, v_phone, 'customer', false)
    returning id into v_profile;
  else
    update public.profiles p set phone = v_phone where p.id = v_profile and p.phone is null;
  end if;

  insert into public.orders(customer_id, collection_id, size, pickup_slot_id, status, payment_status,
                            total_price, original_price, pickup_name, pickup_phone,
                            ready_box_id, ready_box_name_snapshot, request_key, is_demo)
  values (v_profile, v_col.id, p_size, v_slot.id, 'approved', 'unpaid',
          v_total, v_total, v_name, v_phone,
          v_box.id, v_box_name, p_request_key, false)
  returning id into v_order;

  -- הקינוחים במחיר של היום, והורדה מהמלאי עם רישום ביומן
  for r in
    select ci.id, ci.display_name, ci.weekly_price, (e ->> 'quantity')::int as qty
      from jsonb_array_elements(v_req) e
      join public.collection_items ci on ci.id = (e ->> 'id')::bigint
     order by ci.id
  loop
    insert into public.order_items(order_id, collection_item_id, collection_id, display_name_snapshot, quantity, unit_price_snapshot)
    values (v_order, r.id, v_col.id, r.display_name, r.qty, r.weekly_price);
    update public.collection_items ci set available_quantity = ci.available_quantity - r.qty where ci.id = r.id;
    insert into public.inventory_movements(collection_item_id, order_id, quantity_delta, reason, performed_by, operation_key)
    values (r.id, v_order, -r.qty, 'שמירת מלאי בשליחת הזמנה', v_profile, 'order:' || v_order || ':item:' || r.id);
  end loop;

  -- מחירי כל הקולקציה בזמן ההזמנה, לעריכה אחרי פנייה (התכנון, "מחיר בעקבות עריכה")
  insert into public.order_price_snapshots(order_id, collection_item_id, collection_id, name_snapshot, price_snapshot)
  select v_order, ci.id, v_col.id, ci.display_name, ci.weekly_price
    from public.collection_items ci where ci.collection_id = v_col.id;

  -- כרטיס הברכה: קישור ארוך שקשה לנחש. נשמר כדי שהלקוחה תוכל להעתיק אותו שוב ב"ההזמנות שלי" (החלטת המשתמשת, 22.12.2026).
  -- הבדיקה בפתיחת הכרטיס (read_greeting) ממשיכה לפי הגיבוב
  if v_template is not null then
    v_token := encode(extensions.gen_random_bytes(24), 'hex');
    insert into public.greeting_cards(order_id, template, sender_name, recipient_name, message, token, token_hash, is_active)
    values (v_order, v_template, v_sender, v_recipient, v_message, v_token,
            encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), true);
  end if;

  return query select v_order, v_total, v_slot.pickup_at, v_token;
end $$;

revoke all on function public.place_order(uuid, bigint, integer, jsonb, bigint, bigint, text, text, jsonb) from public, anon;
grant execute on function public.place_order(uuid, bigint, integer, jsonb, bigint, bigint, text, text, jsonb) to authenticated, service_role;

drop function if exists public.my_orders();
create function public.my_orders()
 returns table(id bigint, placed_at timestamptz, size integer, status text, payment_status text, total_price numeric,
               pickup_name text, pickup_phone text, pickup_at timestamptz, ready_box_name text, items jsonb, greeting jsonb)
 language sql stable security definer set search_path = ''
as $$
select o.id, o.placed_at, o.size, o.status, o.payment_status, o.total_price, o.pickup_name, o.pickup_phone, p.pickup_at, o.ready_box_name_snapshot,
 (select jsonb_agg(jsonb_build_object('name', case when ci.is_secret then 'טעימה סודית' else oi.display_name_snapshot end,
                                      'quantity', oi.quantity, 'unit_price', oi.unit_price_snapshot, 'line_total', oi.line_total)
                   order by ci.is_secret, oi.collection_item_id)
    from public.order_items oi join public.collection_items ci on ci.id = oi.collection_item_id where oi.order_id = o.id),
 (select jsonb_build_object('template', g.template, 'recipient_name', g.recipient_name, 'sender_name', g.sender_name,
                            'message', g.message,
                            -- הקישור רק כשהכרטיס פעיל וההזמנה לא בוטלה, כמו בפתיחת הכרטיס
                            'token', case when g.is_active and o.status <> 'cancelled' then g.token end)
    from public.greeting_cards g where g.order_id = o.id)
from public.orders o join public.profiles u on u.id = o.customer_id join public.pickup_slots p on p.id = o.pickup_slot_id
where u.auth_user_id = auth.uid() and not u.is_demo and not o.is_demo and not bistory_private.is_blocked()
order by o.placed_at desc $$;

revoke all on function public.my_orders() from public, anon;
grant execute on function public.my_orders() to authenticated, service_role;

commit;
