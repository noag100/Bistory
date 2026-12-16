begin;
do $$ declare n integer; begin
 select count(*) into n from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname='public' and c.relkind='r' and c.relrowsecurity;
 if n<>13 then raise exception 'Expected 13 protected tables, found %',n; end if;
 if exists(select 1 from public.orders o where size<>(select sum(quantity) from public.order_items i where i.order_id=o.id)) then raise exception 'Incomplete boxes'; end if;
 if exists(select 1 from public.collection_items c where available_quantity<>(select sum(quantity_delta) from public.inventory_movements m where m.collection_item_id=c.id)) then raise exception 'Inventory ledger mismatch'; end if;
 if exists(select 1 from public.ready_boxes b where size<>(select sum(quantity) from public.ready_box_items i where i.ready_box_id=b.id)) then raise exception 'Ready box mismatch'; end if;
 if exists(select 1 from public.orders o where ready_box_id is null and total_price<>(select sum(line_total) from public.order_items i where i.order_id=o.id)) then raise exception 'Price mismatch'; end if;
 if exists(select 1 from public.email_messages where is_demo and status<>'demo') then raise exception 'Demo mail could be sent'; end if;
 if (select public from storage.buckets where id='greeting-images') then raise exception 'Greeting storage must be private'; end if;
end $$;
set local role anon;
do $$ begin
 if has_table_privilege('anon','public.profiles','select') then raise exception 'Anonymous profile access'; end if;
 if has_table_privilege('anon','public.collection_items','select') then raise exception 'Raw catalog exposed'; end if;
 if exists(select 1 from public.catalog_items() where name like '%פטל%') then raise exception 'Secret name exposed'; end if;
 if exists(select 1 from public.catalog_items() where name='טעימה סודית' and (ingredients<>'' or image_path is not null)) then raise exception 'Secret details exposed'; end if;
 if (select count(*) from public.read_greeting('bistory-demo-greeting-1041-not-a-real-customer'))<>1 then raise exception 'Greeting link failed'; end if;
 if exists(select 1 from public.read_greeting('invalid')) then raise exception 'Invalid greeting token accepted'; end if;
end $$;
reset role;
update public.orders set status='cancelled' where id=1041;
set local role anon;
do $$ begin
 if exists(select 1 from public.read_greeting('bistory-demo-greeting-1041-not-a-real-customer')) then raise exception 'Cancelled greeting exposed'; end if;
end $$;
reset role;
set local role authenticated;
do $$ begin
 if exists(select 1 from public.profiles) or exists(select 1 from public.orders) then raise exception 'Unauthorized rows exposed'; end if;
 if exists(select 1 from public.my_orders()) then raise exception 'Personal order isolation failed'; end if;
end $$;
reset role;
rollback;
select 'PASS: structure, inventory, prices, RLS, secret catalog, greeting cancellation, demo mail isolation' as result;
