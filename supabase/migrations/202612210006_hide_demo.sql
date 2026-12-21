-- מעבר מנתוני דמה למידע אמיתי, קובץ שני (21.12.2026). נשלח רק אחרי המיזוג, כשהמסכים בייצור כבר עובדים עם chef_*.
-- 1. פעולות demo_* יוצאות (העטיפות ב־public והמקור ב־bistory_private).
-- 2. הקטלוג הציבורי (catalog_*) מציג רק קולקציות אמיתיות.
-- נתוני הדמה עצמם נשארים במסד, מסומנים is_demo, ולא מוצגים בשום מסך. לא נמחקת שום שורה.
begin;

-- ===== פעולות demo_* יוצאות (העטיפות ב־public והמקור ב־bistory_private) =====
do $drop$
declare r record;
begin
  for r in
    select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as ia
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname in ('public', 'bistory_private') and p.proname like 'demo\_%'
     order by n.nspname = 'public' desc
  loop
    execute format('drop function %I.%I(%s)', r.nspname, r.proname, r.ia);
  end loop;
end $drop$;

-- ===== הקטלוג הציבורי: רק קולקציות אמיתיות =====
create or replace function public.catalog_collections()
  returns table (id bigint, name text, starts_on date, ends_on date, closes_at timestamptz)
  language sql stable security definer set search_path = '' as $$
  select id, name, starts_on, ends_on, closes_at from public.collections where is_published and not is_demo
$$;

create or replace function public.catalog_items()
  returns table (id bigint, collection_id bigint, name text, description text, ingredients text, image_path text, price numeric, available_quantity integer)
  language sql stable security definer set search_path = '' as $$
  select ci.id, ci.collection_id,
         case when ci.is_secret then 'טעימה סודית' else ci.display_name end,
         case when ci.is_secret then 'הפתעה שבועית לבחירה' else d.description end,
         case when ci.is_secret then '' else d.ingredients end,
         case when ci.is_secret then null else d.image_path end,
         ci.weekly_price, ci.available_quantity
    from public.collection_items ci
    join public.collections c on c.id = ci.collection_id
    join public.desserts d on d.id = ci.dessert_id
   where c.is_published and not c.is_demo and not d.is_demo and ci.is_listed and d.is_listed
$$;

create or replace function public.catalog_boxes()
  returns table (id bigint, collection_id bigint, name text, description text, image_path text, size integer, box_price numeric, items jsonb)
  language sql stable security definer set search_path = '' as $$
  select b.id, b.collection_id, b.name, b.description, b.image_path, b.size, b.box_price,
         (select jsonb_agg(jsonb_build_object('collection_item_id', bi.collection_item_id, 'quantity', bi.quantity,
                                              'name', case when ci.is_secret then 'טעימה סודית' else ci.display_name end))
            from public.ready_box_items bi join public.collection_items ci on ci.id = bi.collection_item_id
           where bi.ready_box_id = b.id)
    from public.ready_boxes b
    join public.collections c on c.id = b.collection_id
   where b.is_listed and c.is_published and not c.is_demo
$$;

create or replace function public.catalog_pickups()
  returns table (id bigint, collection_id bigint, pickup_at timestamptz)
  language sql stable security definer set search_path = '' as $$
  select p.id, p.collection_id, p.pickup_at
    from public.pickup_slots p
    join public.collections c on c.id = p.collection_id
   where c.is_published and not c.is_demo and p.is_open
     and p.pickup_at >= now() + interval '48 hours' and c.closes_at > now()
$$;

-- ===== לפני השמירה: הקונדיטורית מגיעה לפעולות, לקוחה נחסמת, והדמה לא מוצגת. אחרת שום דבר לא נשמר. =====
do $guard$
declare v_chef text; v_msg text; v_n int;
begin
  select email into v_chef from public.allowed_users where role = 'pastry_chef' and is_active order by id limit 1;
  if v_chef is null then
    raise exception 'real-data-guard: אין קונדיטורית פעילה ברשימה';
  end if;
  select count(*) into v_n from public.catalog_collections() c join public.collections x on x.id = c.id where x.is_demo;
  if v_n > 0 then raise exception 'real-data-guard: קולקציית הדמה עדיין בדף הבית'; end if;
  begin
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', gen_random_uuid(), 'role', 'authenticated', 'email', v_chef)::text, true);
    perform count(*) from public.chef_collections();
    perform count(*) from public.chef_orders();
    select count(*) into v_n from public.chef_orders() o where o.customer_email is not null
      and exists (select 1 from public.orders x where x.id = o.id and x.is_demo);
    if v_n > 0 then raise exception 'real-data-guard: הזמנות דמה מוצגות'; end if;

    perform set_config('request.jwt.claims', jsonb_build_object('sub', gen_random_uuid(), 'role', 'authenticated', 'email', 'someone@example.invalid')::text, true);
    begin
      perform count(*) from public.chef_orders();
      raise exception 'real-data-guard: לקוחה מגיעה להזמנות';
    exception when insufficient_privilege then null;
    end;

    raise exception 'undo';
  exception when others then
    get stacked diagnostics v_msg = message_text;
    if v_msg <> 'undo' then raise exception '%', v_msg; end if;
  end;
end $guard$;

notify pgrst, 'reload schema';
commit;
