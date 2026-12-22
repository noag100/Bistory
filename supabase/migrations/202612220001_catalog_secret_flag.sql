-- מסך הרכבת מארז (22.12.2026): הקטלוג הציבורי מחזיר גם is_secret, כדי שהמסך יגביל את הטעימה הסודית ליחידה אחת.
-- לא נחשף איזה קינוח מסתתר בה: השם, התיאור, הרכיבים והתמונה נשארים מוסתרים כמו קודם.
-- המסך בייצור (דף הבית) לא מושפע: נוספת רק עמודה בסוף.
begin;

drop function if exists public.catalog_items();
create function public.catalog_items()
  returns table (id bigint, collection_id bigint, name text, description text, ingredients text, image_path text,
                 price numeric, available_quantity integer, is_secret boolean)
  language sql stable security definer set search_path = '' as $$
  select ci.id, ci.collection_id,
         case when ci.is_secret then 'טעימה סודית' else ci.display_name end,
         case when ci.is_secret then 'הפתעה שבועית לבחירה' else d.description end,
         case when ci.is_secret then '' else d.ingredients end,
         case when ci.is_secret then null else d.image_path end,
         ci.weekly_price, ci.available_quantity, ci.is_secret
    from public.collection_items ci
    join public.collections c on c.id = ci.collection_id
    join public.desserts d on d.id = ci.dessert_id
   where c.is_published and not c.is_demo and not d.is_demo and ci.is_listed and d.is_listed
$$;
revoke all on function public.catalog_items() from public;
grant execute on function public.catalog_items() to anon, authenticated, service_role;

notify pgrst, 'reload schema';
commit;
