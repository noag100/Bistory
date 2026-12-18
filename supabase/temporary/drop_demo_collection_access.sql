-- סגירת הגישה הזמנית של מסך "ניהול קולקציה". מריצים כשיש כניסה עם גוגל והרשאות.
drop function if exists public.demo_cancel_order(bigint);
drop function if exists public.demo_set_order_paid(bigint, boolean);
drop function if exists public.demo_set_order_status(bigint, text);
drop function if exists public.demo_orders();
drop function if exists public.demo_set_ready_box_listed(bigint, boolean);
drop function if exists public.demo_save_ready_box(bigint, text, text, integer, numeric, boolean, jsonb);
drop function if exists public.demo_ready_boxes();
drop function if exists public.demo_update_dessert(bigint, text, text, text);
drop function if exists public.demo_add_dessert(text, text, text, numeric, integer, text);
drop function if exists public.demo_dessert_details();
drop function if exists public.demo_set_pickup_open(bigint, boolean);
drop function if exists public.demo_add_pickup_slot(timestamptz);
drop function if exists public.demo_pickup_slots();
drop function if exists public.demo_stock_history(bigint);
drop function if exists public.demo_set_stock(bigint, integer, text);
drop function if exists public.demo_update_collection_item(bigint, numeric, boolean);
drop function if exists public.demo_collection_items();
