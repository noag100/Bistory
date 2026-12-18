-- רענון שבוע הדמה: מזיז את קולקציית הדמה לשבוע הנוכחי, כדי שדף הבית יציג אותה ללקוחות.
-- נוצר ב־18.12.2026. נתוני הדמה נטענו ב־16.11, ולכן תאריכי הקולקציה ומועד סגירת ההזמנות עברו.
-- מה זה משנה: רק את קולקציית הדמה (is_demo). תאריכים: מהיום ועד עוד שבוע; סגירת הזמנות: עוד 4 ימים.
-- אם יש פחות משני מועדי איסוף שמוצגים ללקוחות, מוסיף שני מועדים ב־16:00 (שעון ישראל),
-- בימים ראשון עד חמישי, 3 עד 6 ימים מהיום. לא מוחק דבר ולא נוגע בקינוחים, במלאי או בהזמנות.
-- אפשר להריץ שוב בכל שבוע. לא מחליף את seed.sql ואין להריץ את seed.sql שוב.

update public.collections c
   set starts_on = (now() at time zone 'Asia/Jerusalem')::date,
       ends_on   = (now() at time zone 'Asia/Jerusalem')::date + 7,
       closes_at = now() + interval '4 days'
 where c.is_demo and c.is_published;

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
