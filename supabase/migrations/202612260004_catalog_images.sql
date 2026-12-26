-- תמונות של קינוחים ושל מארזים מוכנים (הסקיל file-storage, דרך א: Supabase Storage).
-- ההבדל מהסקיל: ה-Bucket ציבורי לקריאה, כי התמונות מיועדות לכל המבקרות (דף הבית והרכבת מארז).
-- מעלה, רואה את הרשימה ומוחקת: רק הקונדיטורית (bistory_private.is_chef).
-- הקובץ עצמו ב-Bucket. בטבלה רק המפתח, השם המקורי, הסוג והגודל. התמונה המוצגת: החדשה ביותר.
begin;

-- 1. תמונות קינוחים ---------------------------------------------------------------
create table if not exists public.desserts_files (
  id            uuid primary key default gen_random_uuid(),
  dessert_id bigint not null references public.desserts(id) on delete restrict,
  storage_key   text not null unique,         -- desserts/<מזהה השורה>/<מזהה הקובץ>.jpg
  original_name text not null check (length(original_name) <= 255),
  mime_type     text not null,
  byte_size     bigint not null check (byte_size > 0),
  uploaded_by   uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  constraint desserts_files_key_in_folder
    check (starts_with(storage_key, 'desserts/' || dessert_id::text || '/'))
);
create index if not exists desserts_files_dessert_id_idx on public.desserts_files (dessert_id, created_at desc);
alter table public.desserts_files enable row level security;
revoke all on public.desserts_files from anon, authenticated;
grant select, insert, delete on public.desserts_files to authenticated;
grant all on public.desserts_files to service_role;

drop policy if exists "chef read desserts_files" on public.desserts_files;
create policy "chef read desserts_files" on public.desserts_files
  for select to authenticated using ((select bistory_private.is_chef()));
drop policy if exists "chef upload desserts_files" on public.desserts_files;
create policy "chef upload desserts_files" on public.desserts_files
  for insert to authenticated
  with check ((select bistory_private.is_chef()) and uploaded_by = (select auth.uid()));
drop policy if exists "chef delete desserts_files" on public.desserts_files;
create policy "chef delete desserts_files" on public.desserts_files
  for delete to authenticated using ((select bistory_private.is_chef()));

-- 2. תמונות מארזים מוכנים ---------------------------------------------------------------
create table if not exists public.ready_boxes_files (
  id            uuid primary key default gen_random_uuid(),
  ready_box_id bigint not null references public.ready_boxes(id) on delete restrict,
  storage_key   text not null unique,         -- ready_boxes/<מזהה השורה>/<מזהה הקובץ>.jpg
  original_name text not null check (length(original_name) <= 255),
  mime_type     text not null,
  byte_size     bigint not null check (byte_size > 0),
  uploaded_by   uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  constraint ready_boxes_files_key_in_folder
    check (starts_with(storage_key, 'ready_boxes/' || ready_box_id::text || '/'))
);
create index if not exists ready_boxes_files_ready_box_id_idx on public.ready_boxes_files (ready_box_id, created_at desc);
alter table public.ready_boxes_files enable row level security;
revoke all on public.ready_boxes_files from anon, authenticated;
grant select, insert, delete on public.ready_boxes_files to authenticated;
grant all on public.ready_boxes_files to service_role;

drop policy if exists "chef read ready_boxes_files" on public.ready_boxes_files;
create policy "chef read ready_boxes_files" on public.ready_boxes_files
  for select to authenticated using ((select bistory_private.is_chef()));
drop policy if exists "chef upload ready_boxes_files" on public.ready_boxes_files;
create policy "chef upload ready_boxes_files" on public.ready_boxes_files
  for insert to authenticated
  with check ((select bistory_private.is_chef()) and uploaded_by = (select auth.uid()));
drop policy if exists "chef delete ready_boxes_files" on public.ready_boxes_files;
create policy "chef delete ready_boxes_files" on public.ready_boxes_files
  for delete to authenticated using ((select bistory_private.is_chef()));

-- 3. ה-Bucket: ציבורי לקריאה. המסך מקטין כל תמונה ל-JPG לפני ההעלאה, ולכן רק JPG ועד 2MB ----
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('catalog-images', 'catalog-images', true, 2097152, array['image/jpeg'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- 4. כללי הגישה לקבצים. אין כלל update: לא דורסים קובץ, תמונה חדשה מקבלת מפתח חדש ----------
drop policy if exists "catalog-images read" on storage.objects;
create policy "catalog-images read" on storage.objects
  for select to authenticated
  using (bucket_id = 'catalog-images' and (select bistory_private.is_chef()));
drop policy if exists "catalog-images upload" on storage.objects;
create policy "catalog-images upload" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'catalog-images' and (select bistory_private.is_chef())
    and (
      ((storage.foldername(storage.objects.name))[1] = 'desserts'
        and exists (select 1 from public.desserts p where p.id::text = (storage.foldername(storage.objects.name))[2]))
      or ((storage.foldername(storage.objects.name))[1] = 'ready_boxes'
        and exists (select 1 from public.ready_boxes p where p.id::text = (storage.foldername(storage.objects.name))[2]))
    )
  );
drop policy if exists "catalog-images delete" on storage.objects;
create policy "catalog-images delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'catalog-images' and (select bistory_private.is_chef()));

-- 5. הקטלוג הציבורי מחזיר את מפתח התמונה בעמודה image_path שכבר קיימת בו. ----------------
-- בטעימה הסודית אין תמונה, כמו קודם. אותן עמודות ואותן הרשאות.
create or replace function public.catalog_items()
  returns table (id bigint, collection_id bigint, name text, description text, ingredients text, image_path text,
                 price numeric, available_quantity integer, is_secret boolean)
  language sql stable security definer set search_path = '' as $$
  select ci.id, ci.collection_id,
         case when ci.is_secret then 'טעימה סודית' else ci.display_name end,
         case when ci.is_secret then 'הפתעה שבועית לבחירה' else d.description end,
         case when ci.is_secret then '' else d.ingredients end,
         case when ci.is_secret then null else
           (select f.storage_key from public.desserts_files f where f.dessert_id = d.id order by f.created_at desc limit 1) end,
         ci.weekly_price, ci.available_quantity, ci.is_secret
    from public.collection_items ci
    join public.collections c on c.id = ci.collection_id
    join public.desserts d on d.id = ci.dessert_id
   where c.is_published and not c.is_demo and not d.is_demo and ci.is_listed and d.is_listed
$$;
create or replace function public.catalog_boxes()
  returns table (id bigint, collection_id bigint, name text, description text, image_path text, size integer, box_price numeric, items jsonb)
  language sql stable security definer set search_path = '' as $$
  select b.id, b.collection_id, b.name, b.description,
         (select f.storage_key from public.ready_boxes_files f where f.ready_box_id = b.id order by f.created_at desc limit 1),
         b.size, b.box_price,
         (select jsonb_agg(jsonb_build_object('collection_item_id', bi.collection_item_id, 'quantity', bi.quantity,
                                              'name', case when ci.is_secret then 'טעימה סודית' else ci.display_name end))
            from public.ready_box_items bi join public.collection_items ci on ci.id = bi.collection_item_id
           where bi.ready_box_id = b.id)
    from public.ready_boxes b
    join public.collections c on c.id = b.collection_id
   where b.is_listed and c.is_published and not c.is_demo
$$;

notify pgrst, 'reload schema';
commit;
