begin;
create function hub_private.assign_sessions(p jsonb) returns integer language plpgsql security definer set search_path='' as $$
declare item jsonb; sid uuid; lead_id uuid; person uuid; support_ids uuid[]; ev public.events%rowtype; v_name text; changed integer:=0;
begin
 if not hub_private.manager() then raise exception 'Only managers can confirm assignments'; end if;
 if jsonb_typeof(p)<>'array' or jsonb_array_length(p)>100 then raise exception 'Review at most 100 sessions at a time'; end if;
 -- Serialise assignment decisions so two managers cannot double-book a volunteer.
 perform pg_advisory_xact_lock(7162091);
 for item in select value from jsonb_array_elements(p) loop
  sid:=(item->>'session_id')::uuid; lead_id:=nullif(item->>'volunteer_profile_id','')::uuid;
  if not exists(select 1 from public.hub_class_sessions where id=sid and status in ('scheduled','rescheduled')) then raise exception 'Only upcoming sessions can be assigned'; end if;
  if coalesce((item->>'only_if_unassigned')::boolean,false) and exists(select 1 from public.hub_session_assignments where session_id=sid) then raise exception 'Assignments changed. Refresh and review the suggestion again'; end if;
  select e.* into strict ev from public.events e join public.hub_class_sessions s on s.event_id=e.id where s.id=sid;
  if item ? 'support' then select coalesce(array_agg(distinct value::uuid),'{}') into support_ids from jsonb_array_elements_text(item->'support');
  else select coalesce(array_agg(volunteer_profile_id),'{}') into support_ids from public.hub_session_support where session_id=sid; end if;
  support_ids:=array_remove(support_ids,lead_id);
  foreach person in array array_remove(array_append(support_ids,lead_id),null) loop
   if not exists(select 1 from public.volunteer_profiles v join public.profiles pr on pr.id=v.profile_id where v.profile_id=person and v.status='active' and pr.role in ('volunteer','volunteer_senior','volunteer_lead')) then raise exception 'Choose active teaching volunteers'; end if;
   if exists(select 1 from public.hub_class_sessions s join public.events e on e.id=s.event_id where s.id<>sid and s.status<>'cancelled' and e.starts_at<ev.ends_at and ev.starts_at<e.ends_at and (exists(select 1 from public.hub_session_assignments a where a.session_id=s.id and a.volunteer_profile_id=person) or exists(select 1 from public.hub_session_support a where a.session_id=s.id and a.volunteer_profile_id=person))) then raise exception 'A volunteer is already assigned at this time'; end if;
  end loop;
  if lead_id is null then delete from public.hub_session_assignments where session_id=sid;
  else
   select full_name into v_name from public.profiles where id=lead_id;
   insert into public.hub_session_assignments(session_id,volunteer_profile_id,volunteer_name,assigned_by,is_override) values(sid,lead_id,v_name,auth.uid(),true)
    on conflict(session_id) do update set volunteer_profile_id=excluded.volunteer_profile_id,volunteer_name=excluded.volunteer_name,assigned_by=auth.uid(),assigned_at=now(),is_override=true;
  end if;
  delete from public.hub_session_support where session_id=sid;
  foreach person in array support_ids loop
   select full_name into v_name from public.profiles where id=person;
   insert into public.hub_session_support values(sid,person,v_name,auth.uid());
  end loop;
  changed:=changed+1;
 end loop;
 insert into public.activity_log(user_id,action_type,resource_type,details) values(auth.uid(),'hub.rotation.confirm','hub_session',jsonb_build_object('session_count',changed));
 return changed;
end $$;
create function public.assign_hub_sessions(p jsonb) returns integer language sql security invoker set search_path='' as $$select hub_private.assign_sessions(p)$$;

create function hub_private.session_action(p jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare action text:=p->>'action'; s public.hub_class_sessions%rowtype; c public.hub_classes%rowtype; ev public.events%rowtype; start_at timestamptz; end_at timestamptz; v_id uuid; person record; title text;
begin
 if auth.uid() is null then raise exception 'Sign in first'; end if;
 if action='add' then
  select * into strict c from public.hub_classes where id=(p->>'class_id')::uuid;
  if not hub_private.manager() and not hub_private.class_access(c.id) then raise exception 'Only an assigned instructor can announce a session'; end if;
  if not hub_private.manager() and hub_private.reader() then raise exception 'Only teaching staff can announce a session'; end if;
  if c.status in ('completed','cancelled','inactive') then raise exception 'This class has ended'; end if;
  start_at:=(p->>'starts_at')::timestamptz; end_at:=(p->>'ends_at')::timestamptz;
  if start_at is null or end_at is null or end_at<=start_at or end_at-start_at>interval '8 hours' then raise exception 'Set valid session times'; end if;
  if not hub_private.manager() and extract(dow from start_at at time zone 'Africa/Kampala')<>5 then raise exception 'Instructors can announce additional Friday sessions'; end if;
  title:=trim(p->>'title'); if title is null or length(title)<3 or length(title)>120 then raise exception 'Add a short session title'; end if;
  insert into public.events(name,starts_at,ends_at,location,created_by) values(left(c.name||' — '||title,200),start_at,end_at,c.room,auth.uid()) returning id into v_id;
  insert into public.hub_class_sessions(class_id,event_id,cycle_start,cycle_week,time_slot,is_ad_hoc,created_by) values(c.id,v_id,(start_at at time zone 'Africa/Kampala')::date,coalesce((p->>'week_number')::integer,1),case when extract(hour from start_at at time zone 'Africa/Kampala')<12 then 'morning' else 'afternoon' end,true,auth.uid()) returning id into v_id;
  if not hub_private.manager() then
   insert into public.hub_session_assignments(session_id,volunteer_profile_id,volunteer_name,assigned_by) select v_id,auth.uid(),full_name,auth.uid() from public.profiles where id=auth.uid();
  end if;
  insert into public.announcements(title,body,author_id) values(left('Additional class: '||c.name,200),title||' — '||to_char(start_at at time zone 'Africa/Kampala','Dy DD Mon YYYY HH24:MI')||'–'||to_char(end_at at time zone 'Africa/Kampala','HH24:MI')||' EAT at '||c.room||'.',auth.uid());
 else
  if not hub_private.manager() then raise exception 'Only managers can change or complete sessions'; end if;
  select * into strict s from public.hub_class_sessions where id=(p->>'session_id')::uuid for update;
  select * into strict ev from public.events where id=s.event_id;
  v_id:=s.id;
  if action='complete' then
   if s.status='cancelled' then raise exception 'A cancelled session cannot be completed'; end if;
   if not exists(select 1 from public.hub_session_assignments where session_id=s.id) then raise exception 'Assign a lead instructor before completing the session'; end if;
   update public.hub_class_sessions set status='completed',updated_at=now() where id=s.id;
   update public.events set status='completed' where id=ev.id;
   for person in select volunteer_profile_id from public.hub_session_assignments where session_id=s.id union select volunteer_profile_id from public.hub_session_support where session_id=s.id loop
    insert into public.volunteer_hours(volunteer_id,event_id,hours,notes) values(person.volunteer_profile_id,ev.id,round((extract(epoch from (ev.ends_at-ev.starts_at))/3600)::numeric,2),'Completed Hub teaching session') on conflict(volunteer_id,event_id) do nothing;
   end loop;
  elsif action='cancel' then
   if s.status='completed' then raise exception 'Completed sessions retain their attendance and hours'; end if;
   if nullif(trim(p->>'reason'),'') is null then raise exception 'Give a cancellation reason'; end if;
   update public.hub_class_sessions set status='cancelled',cancellation_reason=trim(p->>'reason'),updated_at=now() where id=s.id;
   update public.events set status='cancelled' where id=ev.id;
  elsif action='reschedule' then
   if s.status='completed' then raise exception 'Completed sessions cannot be rescheduled'; end if;
   start_at:=(p->>'starts_at')::timestamptz; end_at:=(p->>'ends_at')::timestamptz;
   if start_at is null or end_at is null or end_at<=start_at or end_at-start_at>interval '8 hours' then raise exception 'Set valid session times'; end if;
   update public.hub_class_sessions set status='rescheduled',rescheduled_from=ev.starts_at,cancellation_reason=null,updated_at=now() where id=s.id;
   update public.events set starts_at=start_at,ends_at=end_at,status='scheduled' where id=ev.id;
  else raise exception 'Unknown session action'; end if;
 end if;
 insert into public.activity_log(user_id,action_type,resource_type,resource_id) values(auth.uid(),'hub.session.'||action,'hub_session',v_id);
 return v_id;
end $$;
create function public.manage_hub_session(p jsonb) returns uuid language sql security invoker set search_path='' as $$select hub_private.session_action(p)$$;
revoke all on function hub_private.assign_sessions(jsonb),public.assign_hub_sessions(jsonb),hub_private.session_action(jsonb),public.manage_hub_session(jsonb) from public,anon;
grant execute on function hub_private.assign_sessions(jsonb),public.assign_hub_sessions(jsonb),hub_private.session_action(jsonb),public.manage_hub_session(jsonb) to authenticated;
commit;
notify pgrst,'reload schema';
