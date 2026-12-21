-- *** לא מריצים יותר (מ־21.12.2026). המערכת עובדת על מידע אמיתי, ונתוני הדמה מוסתרים מכל המסכים. ***
-- *** הקובץ נשאר רק לתיעוד. קולקציה שבועית חדשה נפתחת במסך "ניהול קולקציה". ***
-- רענון שבוע הדמה: מזיז את קולקציית הדמה לשבוע הנוכחי, כדי שדף הבית יציג אותה ללקוחות.
-- נוצר ב־18.12.2026. נתוני הדמה נטענו ב־16.11, ולכן תאריכי הקולקציה ומועד סגירת ההזמנות עברו.
-- מה זה משנה: רק את קולקציית הדמה (is_demo). תאריכים: מהיום ועד עוד שבוע; סגירת הזמנות: עוד 4 ימים.
-- מועד איסוף של הזמנות דמה שכבר עבר מוזז לימים ראשון עד חמישי הקרובים (מעוד 3 ימים) ב־17:30,
-- כדי שהזמנות הדמה יופיעו כהזמנות של השבוע. ההזמנות עצמן לא משתנות.
-- אם יש פחות משני מועדי איסוף שמוצגים ללקוחות, מוסיף שני מועדים ב־16:00 (שעון ישראל),
-- בימים ראשון עד חמישי, 3 עד 6 ימים מהיום. לא מוחק דבר ולא נוגע בקינוחים, במלאי או בהזמנות.
-- אפשר להריץ שוב בכל שבוע. לא מחליף את seed.sql ואין להריץ את seed.sql שוב.

update public.collections c
   set starts_on = (now() at time zone 'Asia/Jerusalem')::date,
       ends_on   = (now() at time zone 'Asia/Jerusalem')::date + 7,
       closes_at = now() + interval '4 days'
 where c.is_demo and c.is_published;

with past as (
  select p.id, p.collection_id, row_number() over (order by p.pickup_at, p.id) as rn
    from public.pickup_slots p
    join public.collections c on c.id = p.collection_id
   where c.is_demo and p.pickup_at < now()
     and exists (select 1 from public.orders o where o.pickup_slot_id = p.id and o.is_demo)
), days as (
  select g::date as d, row_number() over (order by g) as rn
    from generate_series((now() at time zone 'Asia/Jerusalem')::date + 3,
                         (now() at time zone 'Asia/Jerusalem')::date + 20, interval '1 day') g
   where extract(dow from g) between 0 and 4
)
update public.pickup_slots p
   set pickup_at = (days.d + time '17:30') at time zone 'Asia/Jerusalem'
  from past join days on days.rn = past.rn
 where p.id = past.id
   and not exists (select 1 from public.pickup_slots q
                    where q.collection_id = past.collection_id
                      and q.pickup_at = (days.d + time '17:30') at time zone 'Asia/Jerusalem');

insert into public.pickup_slots(collection_id, pickup_at)
select col.id, (d + time '16:00') at time zone 'Asia/Jerusalem'
  from (select c.id from public.collections c where c.is_demo and c.is_published order by c.starts_on desc, c.id desc limit 1) col
 cross join generate_series((now() at time zone 'Asia/Jerusalem')::date + 3,
                            (now() at time zone 'Asia/Jerusalem')::date + 6, interval '1 day') g(d0)
 cross join lateral (select g.d0::date as d) x
 where extract(dow from x.d) between 0 and 4
   and (select count(*) from public.catalog_pickups() p where p.collection_id = col.id) < 2
 order by x.d
 limit 2
on conflict do nothing;

-- בדיקה בסוף ההרצה: מה הלקוחות יראו בדף הבית.
select 'קולקציה' as "מה", name || ' · ' || to_char(starts_on, 'DD.MM') || '–' || to_char(ends_on, 'DD.MM')
       || ' · הזמנות עד ' || to_char(closes_at at time zone 'Asia/Jerusalem', 'DD.MM HH24:MI') as "פרטים"
  from public.catalog_collections()
union all
select 'קינוחים', count(*)::text from public.catalog_items()
union all
select 'מארזים מוכנים', count(*)::text from public.catalog_boxes()
union all
select 'מועדי איסוף ללקוחות', coalesce(string_agg(to_char(pickup_at at time zone 'Asia/Jerusalem', 'DD.MM HH24:MI'), ', ' order by pickup_at), 'אין')
  from public.catalog_pickups();
