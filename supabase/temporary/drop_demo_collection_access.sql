-- סגירת הגישה הזמנית של מסך "ניהול קולקציה". מריצים כשיש כניסה עם גוגל והרשאות.
drop function if exists public.demo_update_collection_item(bigint, numeric, boolean);
drop function if exists public.demo_collection_items();
