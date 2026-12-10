-- Run transactionally against a disposable database only. All identities synthetic.
begin;
do $$
declare
  requested text;
  uid uuid;
  actual text;
begin
  foreach requested in array array['admin','manager','dpo','volunteer','volunteer_senior','volunteer_lead','intern','board_advisor','future_role',''] loop
    uid := gen_random_uuid();
    insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data)
      values(uid,uid::text || '@example.invalid',jsonb_build_object(
        'full_name','Synthetic Signup','role',requested,'staffhub_role',requested,
        'app_metadata',jsonb_build_object('staffhub_role',requested),
        'display_tag','SS','display_color','rust','account_type','shared'), '{}');
    select role into actual from public.profiles where id=uid;
    if actual <> 'volunteer' then raise exception 'R02: user-editable role became %',actual; end if;
    if not exists(select 1 from public.profiles where id=uid and full_name='Synthetic Signup' and display_tag='SS' and display_color='rust' and account_type='shared') then raise exception 'Presentation defaults changed'; end if;
    if not exists(select 1 from public.volunteer_profiles where profile_id=uid and tier='volunteer') then raise exception 'Volunteer foundation missing'; end if;
  end loop;
  -- Top-level protected app metadata is set only by trusted Auth administration.
  foreach requested in array array['admin','manager','dpo','volunteer','volunteer_senior','volunteer_lead','intern','board_advisor'] loop
    uid := gen_random_uuid();
    insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data)
      values(uid,uid::text || '@example.invalid','{"full_name":"Synthetic Provisioned","role":"admin"}',jsonb_build_object('staffhub_role',requested));
    select role into actual from public.profiles where id=uid;
    if actual <> requested then raise exception 'Trusted initial role mismatch: %',requested; end if;
    if (select uploads_enabled from public.notification_settings where user_id=uid) is distinct from (requested in ('admin','manager','dpo')) then raise exception 'Notification defaults changed: %',requested; end if;
    if (exists(select 1 from public.volunteer_profiles where profile_id=uid)) <> (requested in ('volunteer','volunteer_senior','volunteer_lead')) then raise exception 'Volunteer foundation mismatch: %',requested; end if;
    -- Auth metadata edits after creation must not overwrite the canonical role.
    update auth.users set raw_user_meta_data='{"role":"admin"}',raw_app_meta_data='{"staffhub_role":"volunteer"}' where id=uid;
    if (select role from public.profiles where id=uid) <> requested then raise exception 'Existing profile role changed with metadata'; end if;
  end loop;
  uid := gen_random_uuid();
  insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data)
    values(uid,uid::text || '@example.invalid','{"role":"admin"}','{"staffhub_role":"unknown"}');
  if (select role from public.profiles where id=uid) <> 'volunteer' then raise exception 'Unknown trusted role must fail closed'; end if;
  if has_function_privilege('anon','public.handle_new_user()','execute') or has_function_privilege('authenticated','public.handle_new_user()','execute') then raise exception 'Signup trigger exposed as RPC'; end if;
end $$;
rollback;
