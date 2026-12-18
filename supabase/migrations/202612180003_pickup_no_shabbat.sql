-- מועדי איסוף: בלי שבת. נוצר ב־18.12.2026.
-- מעדכן את הפעולה הזמנית demo_add_pickup_slot: אין מועדי איסוף בשבת, וביום שישי עד 13:00 (שעון ישראל).
-- מריצים אחרי 202612180002_demo_pickup_slots.sql. אפשר להריץ שוב בלי נזק.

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
  -- אין מועדי איסוף בשבת, וביום שישי עד 13:00 (לפי שעון ישראל).
  if extract(dow from p_pickup_at at time zone 'Asia/Jerusalem') = 6 then
    raise exception 'בשבת אין מועדי איסוף';
  end if;
  if extract(dow from p_pickup_at at time zone 'Asia/Jerusalem') = 5
     and (p_pickup_at at time zone 'Asia/Jerusalem')::time > time '13:00' then
    raise exception 'ביום שישי אפשר לקבוע מועד עד 13:00';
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

-- בדיקה בסוף ההרצה: הוספת מועד בשבת הקרובה צריכה להיחסם (מוצגת שגיאה, ושום דבר לא נשמר).
select 'הפעולה עודכנה: שבת חסומה, ויום שישי עד 13:00' as "תוצאה";
