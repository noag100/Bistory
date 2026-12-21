-- ההרשאות, קובץ שני (הסקיל permissions): סוגרים את הגישה הזמנית.
-- הגישה הזמנית כאן היא הפעולות demo_* של מסכי הניהול, שהיו פתוחות לכל מי שיש לה את המפתח הציבורי.
-- הטבלאות עצמן כבר סגורות מהקובץ הראשון של המסד (chef_access: רק הקונדיטורית, בלי מחיקה).
-- לפי התכנון: הקונדיטורית רואה ומשנה הכל; לקוחה רק את שלה (my_orders, my_profile); הקטלוג וכרטיס הברכה פתוחים.
-- נשלח למסד רק אחרי המיזוג, ואחרי שהמסכים החדשים נבדקו בייצור.
begin;

-- 1. כל פעולת demo_*: הפעולה המקורית עוברת ל־bistory_private, שאיש לא קורא לו ישירות,
--    ובמקומה, באותו שם ובאותם פרמטרים, פעולה שבודקת קודם שמי שמבקשת היא הקונדיטורית.
--    כך המסכים לא משתנים, והמסד חוסם כל מי שאינה הקונדיטורית, גם בלי המסכים.
do $wrap$
declare
  r record; call_args text; call_expr text; body text;
begin
  for r in
    select p.oid, p.proname, p.pronargs, p.proretset, p.prorettype, p.proargnames,
           pg_get_function_identity_arguments(p.oid) as ia,
           pg_get_function_arguments(p.oid) as fa,
           pg_get_function_result(p.oid) as fr
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname like 'demo\_%'
  loop
    execute format('alter function public.%I(%s) set schema bistory_private', r.proname, r.ia);
    execute format('revoke all on function bistory_private.%I(%s) from public, anon, authenticated', r.proname, r.ia);

    select coalesce(string_agg(quote_ident(r.proargnames[i]), ', ' order by i), '')
      into call_args from generate_series(1, r.pronargs) as i;
    call_expr := format('bistory_private.%I(%s)', r.proname, call_args);

    body := case
      when r.proretset then format('return query select * from %s;', call_expr)
      when r.prorettype = 'void'::regtype then format('perform %s;', call_expr)
      else format('return %s;', call_expr)
    end;

    execute format($f$
      create function public.%I(%s) returns %s
        language plpgsql security definer set search_path = '' as $b$
      begin
        if not bistory_private.is_chef() then
          raise exception 'chef_only' using errcode = '42501';
        end if;
        %s
      end
      $b$;$f$, r.proname, r.fa, r.fr, body);
    execute format('revoke all on function public.%I(%s) from public, anon', r.proname, r.ia);
    execute format('grant execute on function public.%I(%s) to authenticated, service_role', r.proname, r.ia);
  end loop;
end $wrap$;

-- 2. הפעולות של הלקוחה: רק למחוברות (בלי כניסה הן ממילא מחזירות כלום, אבל לא צריך לפתוח אותן)
revoke all on function public.my_profile() from public, anon;
revoke all on function public.my_orders() from public, anon;
grant execute on function public.my_profile() to authenticated;
grant execute on function public.my_orders() to authenticated;

-- 3. לפני השמירה: הקונדיטורית עדיין רואה את ההזמנות ואת מסך הניהול, ולקוחה נחסמת. אחרת שום דבר לא נשמר.
do $guard$
declare v_chef uuid; v_msg text; v_n int;
begin
  select auth_user_id into v_chef from public.profiles where role = 'pastry_chef' and not is_demo limit 1;
  if v_chef is null then
    raise exception 'lockout-guard: אין בטבלת המשתמשות קונדיטורית מחוברת';
  end if;
  begin
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_chef, 'role', 'authenticated')::text, true);
    if not bistory_private.is_chef() then raise exception 'lockout-guard: הקונדיטורית לא מזוהה'; end if;
    select count(*) into v_n from public.demo_orders();
    if v_n = 0 then raise exception 'lockout-guard: הקונדיטורית לא רואה הזמנות במסך הניהול'; end if;
    perform set_config('request.jwt.claims', jsonb_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
    begin
      perform count(*) from public.demo_orders();
      raise exception 'lockout-guard: לקוחה עדיין רואה את מסך הניהול';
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
