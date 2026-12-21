-- בלי מועד סגירת הזמנות נפרד (החלטה, 21.12.2026): מזמינות עד 48 שעות לפני מועד האיסוף, וזהו.
-- התפריט כמעט קבוע: כל שבוע נפתחת קולקציה, בדרך כלל בהעתקה מהשבוע הקודם. המלאי, מועדי האיסוף והטעימה הסודית נשארים שבועיים.
-- closes_at נשאר בטבלה (not null), והמסד קובע אותו לבד: סוף היום האחרון של הקולקציה, בשעון ישראל.
-- רק מחליף את chef_create_collection ו־chef_update_collection, שהמסכים בייצור לא משתמשים בהן עדיין.
begin;

create or replace function bistory_private.collection_end(p_ends_on date) returns timestamptz
  language sql immutable set search_path = '' as $$
  select ((p_ends_on + 1)::timestamp) at time zone 'Asia/Jerusalem'
$$;
revoke all on function bistory_private.collection_end(date) from public, anon, authenticated;

drop function if exists public.chef_create_collection(text, date, date, timestamptz, bigint);
drop function if exists public.chef_update_collection(bigint, text, date, date, timestamptz);
drop function if exists bistory_private.check_collection(text, date, date, timestamptz);

create function bistory_private.check_collection(p_name text, p_starts_on date, p_ends_on date)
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
end $$;
revoke all on function bistory_private.check_collection(text, date, date) from public, anon, authenticated;

create function public.chef_create_collection(p_name text, p_starts_on date, p_ends_on date, p_copy_from bigint)
  returns setof bigint
  language plpgsql security definer set search_path = '' as $$
declare v_new bigint;
begin
  perform bistory_private.require_chef();
  perform bistory_private.check_collection(p_name, p_starts_on, p_ends_on);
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
  values (btrim(p_name), p_starts_on, p_ends_on, bistory_private.collection_end(p_ends_on), false, false)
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

create function public.chef_update_collection(p_id bigint, p_name text, p_starts_on date, p_ends_on date)
  returns setof bigint
  language plpgsql security definer set search_path = '' as $$
begin
  perform bistory_private.require_chef();
  perform bistory_private.check_collection(p_name, p_starts_on, p_ends_on);
  if exists (select 1 from public.collections c
              where not c.is_demo and c.id <> p_id and c.starts_on = p_starts_on and lower(btrim(c.name)) = lower(btrim(p_name))) then
    raise exception 'כבר יש קולקציה בשם הזה שמתחילה באותו יום';
  end if;
  update public.collections c
     set name = btrim(p_name), starts_on = p_starts_on, ends_on = p_ends_on, closes_at = bistory_private.collection_end(p_ends_on)
   where c.id = p_id and not c.is_demo;
  if not found then
    raise exception 'הקולקציה לא נמצאה';
  end if;
  return next p_id;
end $$;

revoke all on function public.chef_create_collection(text, date, date, bigint) from public, anon;
revoke all on function public.chef_update_collection(bigint, text, date, date) from public, anon;
grant execute on function public.chef_create_collection(text, date, date, bigint) to authenticated, service_role;
grant execute on function public.chef_update_collection(bigint, text, date, date) to authenticated, service_role;

-- קולקציות אמיתיות שכבר נפתחו: סגירה בסוף היום האחרון שלהן
update public.collections c set closes_at = bistory_private.collection_end(c.ends_on) where not c.is_demo;

notify pgrst, 'reload schema';
commit;
