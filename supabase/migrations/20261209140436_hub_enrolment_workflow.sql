begin;
create table public.hub_learner_registration (
  learner_id uuid primary key references public.learners(id),
  date_of_birth date,
  contact_number text check (contact_number is null or contact_number ~ '^\+256[0-9]{9}$'),
  occupation text check (length(occupation)<=160),
  starting_skill text not null default 'none' check (starting_skill in ('none','basic','some')),
  guardian_consent boolean not null default false,
  updated_by uuid not null references public.profiles(id),
  updated_at timestamptz not null default now()
);
create table public.hub_enrolment_notes (
  learner_id uuid not null references public.learners(id),
  class_id uuid not null references public.hub_classes(id),
  manager_note text not null check(length(manager_note) between 1 and 500),
  updated_by uuid not null references public.profiles(id),
  primary key(learner_id,class_id)
);
create index hub_enrolment_notes_class_idx on public.hub_enrolment_notes(class_id);
alter table public.hub_learner_registration enable row level security;
alter table public.hub_enrolment_notes enable row level security;
create policy registration_read on public.hub_learner_registration for select to authenticated using(hub_private.reader());
create policy registration_manage on public.hub_learner_registration for all to authenticated using(hub_private.manager()) with check(hub_private.manager() and updated_by=auth.uid());
create policy enrolment_notes_read on public.hub_enrolment_notes for select to authenticated using(hub_private.reader());
create policy enrolment_notes_manage on public.hub_enrolment_notes for all to authenticated using(hub_private.manager()) with check(hub_private.manager() and updated_by=auth.uid());
grant select,insert,update on public.hub_learner_registration,public.hub_enrolment_notes to authenticated;
revoke all on public.hub_learner_registration,public.hub_enrolment_notes from anon;

alter table public.learner_enrolments drop constraint learner_enrolments_status_check;
alter table public.learner_enrolments add constraint learner_enrolments_status_check check(status in ('active','waitlisted','completed','withdrawn'));
alter table public.learner_enrolments add column first_notified_at timestamptz;
revoke update on public.learner_enrolments from authenticated;
grant update(status,enrolled_on,updated_at) on public.learner_enrolments to authenticated;
alter table public.learner_progress add column final_outcome text check(length(final_outcome)<=500);

create table public.hub_task_progress (
  learner_id uuid not null references public.learners(id),
  class_id uuid not null references public.hub_classes(id),
  lesson_id uuid not null references public.hub_lessons(id),
  status text not null check(status in ('not_started','needs_support','completed')),
  updated_by uuid not null references public.profiles(id),
  updated_at timestamptz not null default now(),
  primary key(learner_id,class_id,lesson_id)
);
create index hub_task_progress_class_idx on public.hub_task_progress(class_id,lesson_id);
alter table public.hub_task_progress enable row level security;
create policy task_progress_read on public.hub_task_progress for select to authenticated using(hub_private.class_access(class_id));
create policy task_progress_manage on public.hub_task_progress for all to authenticated
using(hub_private.manager() or exists(select 1 from public.hub_class_sessions s where s.class_id=hub_task_progress.class_id and s.lesson_id=hub_task_progress.lesson_id and hub_private.assigned(s.id)))
with check(updated_by=auth.uid() and (hub_private.manager() or exists(select 1 from public.hub_class_sessions s where s.class_id=hub_task_progress.class_id and s.lesson_id=hub_task_progress.lesson_id and hub_private.assigned(s.id)))
 and exists(select 1 from public.learner_enrolments e where e.learner_id=hub_task_progress.learner_id and e.class_id=hub_task_progress.class_id and e.status='active')
 and exists(select 1 from public.hub_classes c join public.hub_lessons l on l.programme_id=c.programme_id where c.id=hub_task_progress.class_id and l.id=hub_task_progress.lesson_id));
grant select,insert,update on public.hub_task_progress to authenticated;
revoke all on public.hub_task_progress from anon;

-- Supporting instructors receive the same minimal name/roll-call access as leads.
drop policy learners_read_authorized on public.learners;
create policy learners_read_authorized on public.learners for select to authenticated using(hub_private.reader() or exists(select 1 from public.learner_enrolments e where e.learner_id=learners.id and e.status='active' and hub_private.class_access(e.class_id)));
drop policy learner_enrolments_read_authorized on public.learner_enrolments;
create policy learner_enrolments_read_authorized on public.learner_enrolments for select to authenticated using(hub_private.reader() or (status='active' and hub_private.class_access(class_id)));
drop policy learner_progress_read_authorized on public.learner_progress;
create policy learner_progress_read_authorized on public.learner_progress for select to authenticated using(hub_private.class_access(class_id));
drop policy learner_progress_insert_authorized on public.learner_progress;
drop policy learner_progress_update_authorized on public.learner_progress;
create policy progress_insert_managers on public.learner_progress for insert to authenticated with check(hub_private.manager() and updated_by=auth.uid());
create policy progress_update_managers on public.learner_progress for update to authenticated using(hub_private.manager()) with check(hub_private.manager() and updated_by=auth.uid());
drop policy learner_attendance_read_authorized on public.learner_attendance;
drop policy learner_attendance_insert_authorized on public.learner_attendance;
drop policy learner_attendance_update_authorized on public.learner_attendance;
create policy attendance_read on public.learner_attendance for select to authenticated using(hub_private.reader() or hub_private.assigned(session_id));
create policy attendance_insert on public.learner_attendance for insert to authenticated with check(marked_by=auth.uid() and (hub_private.manager() or hub_private.assigned(session_id)));
create policy attendance_update on public.learner_attendance for update to authenticated using(hub_private.manager() or hub_private.assigned(session_id)) with check(marked_by=auth.uid() and (hub_private.manager() or hub_private.assigned(session_id)));
create function hub_private.guard_attendance() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not (hub_private.manager() or hub_private.assigned(new.session_id)) then raise exception 'You are not assigned to this session'; end if;
 if tg_op='UPDATE' and (new.session_id<>old.session_id or new.learner_id<>old.learner_id) then raise exception 'Attendance identity cannot change'; end if;
 if not exists(select 1 from public.hub_class_sessions s join public.learner_enrolments e on e.class_id=s.class_id where s.id=new.session_id and s.status<>'cancelled' and e.learner_id=new.learner_id and e.status='active') then raise exception 'Attendance requires an enrolled learner and an available session'; end if;
 new.marked_by:=auth.uid(); return new;
end $$;
create trigger hub_guard_attendance before insert or update on public.learner_attendance for each row execute function hub_private.guard_attendance();

create function hub_private.register_learner(p jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_dob date;
begin
 if not hub_private.manager() then raise exception 'Only managers can register learners'; end if;
 v_dob:=nullif(p->>'date_of_birth','')::date;
 if v_dob is not null and (v_dob>current_date or v_dob<current_date-interval '120 years') then raise exception 'Check the date of birth'; end if;
 v_id:=nullif(p->>'learner_id','')::uuid;
 if v_id is null then insert into public.learners(full_name,created_by) values(trim(p->>'full_name'),auth.uid()) returning id into v_id;
 else update public.learners set full_name=trim(p->>'full_name'),updated_at=now() where id=v_id; if not found then raise exception 'Learner not found'; end if; end if;
 insert into public.hub_learner_registration(learner_id,date_of_birth,contact_number,occupation,starting_skill,guardian_consent,updated_by)
 values(v_id,v_dob,nullif(trim(p->>'contact_number'),''),nullif(trim(p->>'occupation'),''),coalesce(p->>'starting_skill','none'),coalesce((p->>'guardian_consent')::boolean,false),auth.uid())
 on conflict(learner_id) do update set date_of_birth=excluded.date_of_birth,contact_number=excluded.contact_number,occupation=excluded.occupation,starting_skill=excluded.starting_skill,guardian_consent=excluded.guardian_consent,updated_by=auth.uid(),updated_at=now();
 if nullif(trim(p->>'guardian_contact'),'') is not null then
  insert into public.learner_guardian_contacts(learner_id,guardian_contact,updated_by) values(v_id,trim(p->>'guardian_contact'),auth.uid()) on conflict(learner_id) do update set guardian_contact=excluded.guardian_contact,updated_by=auth.uid(),updated_at=now();
 end if;
 insert into public.activity_log(user_id,action_type,resource_type,resource_id) values(auth.uid(),'hub.learner.register','learner',v_id);
 return v_id;
end $$;
create function public.register_hub_learner(p jsonb) returns uuid language sql security invoker set search_path='' as $$select hub_private.register_learner(p)$$;

create function hub_private.guard_enrolment() returns trigger language plpgsql security definer set search_path='' as $$
declare c public.hub_classes%rowtype; v_level text; v_count integer;
begin
 if not hub_private.manager() then raise exception 'Only managers can change enrolments'; end if;
 if tg_op='UPDATE' and (new.learner_id<>old.learner_id or new.class_id<>old.class_id) then raise exception 'Enrolment identity cannot change'; end if;
 select * into strict c from public.hub_classes where id=new.class_id for update;
 if tg_op='INSERT' then new.first_notified_at:=null; else new.first_notified_at:=old.first_notified_at; end if;
 if c.programme_id is not null and (tg_op='INSERT' or new.status is distinct from old.status) then
  if new.status in ('active','waitlisted') then
   if c.status<>'open_for_enrolment' and not (tg_op='UPDATE' and old.status='waitlisted' and c.status='in_progress') then raise exception 'This class is not open for enrolment'; end if;
   select count(*) into v_count from public.learner_enrolments where class_id=c.id and status='active' and id<>new.id;
   if new.status='active' and (c.capacity is null or v_count>=c.capacity) then raise exception 'This class is full. Add the learner to its waitlist'; end if;
   select level into v_level from public.hub_programmes where id=c.programme_id;
   if v_level='advanced' and not exists(select 1 from public.learner_enrolments e join public.hub_classes ec on ec.id=e.class_id join public.hub_programmes ep on ep.id=ec.programme_id where e.learner_id=new.learner_id and e.status='completed' and ep.level='entry')
    and not exists(select 1 from public.hub_enrolment_notes where learner_id=new.learner_id and class_id=c.id and length(trim(manager_note))>0) then raise exception 'Add a short note confirming equivalent basic skills for Advanced'; end if;
  end if;
 end if;
 new.updated_at:=now(); return new;
end $$;
create trigger hub_guard_enrolment before insert or update on public.learner_enrolments for each row execute function hub_private.guard_enrolment();

alter table public.notification_settings add column enrolments_enabled boolean not null default true;
alter table public.notifications add column body text check(length(body)<=500);
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check check(type in ('comment','assignment','upload','message','enrolment'));
create unique index notifications_enrolment_once on public.notifications(recipient_id,entity_id) where type='enrolment';

create function hub_private.notify_enrolment() returns trigger language plpgsql security definer set search_path='' as $$
declare c public.hub_classes%rowtype; v_person text; v_count integer; v_recipient uuid; v_body text;
begin
 if new.status<>'active' or new.first_notified_at is not null then return new; end if;
 select * into c from public.hub_classes where id=new.class_id;
 if c.programme_id is null then return new; end if;
 select split_part(trim(full_name),' ',1)||case when position(' ' in trim(full_name))>0 then ' '||left(regexp_replace(trim(full_name),'^.*\s',''),1)||'.' else '' end into v_person from public.learners where id=new.learner_id;
 select count(*) into v_count from public.learner_enrolments where class_id=c.id and status='active';
 v_body:='New enrolment: '||v_person||' joined '||c.name||'. '||v_count||' of '||c.capacity||' seats filled.';
 for v_recipient in
   select distinct p.id from public.profiles p join auth.users u on u.id=p.id
   left join public.user_preferences pref on pref.profile_id=p.id left join public.notification_settings ns on ns.user_id=p.id
   where u.deleted_at is null and (u.banned_until is null or u.banned_until<now()) and coalesce(pref.notifications_enabled,true) and coalesce(ns.enrolments_enabled,true)
   and (p.role in ('admin','manager') or (p.role in ('volunteer','volunteer_senior','volunteer_lead') and exists(select 1 from public.volunteer_profiles v where v.profile_id=p.id and v.status='active') and
     (p.id=c.lead_instructor or exists(select 1 from public.hub_class_sessions s join public.hub_session_assignments a on a.session_id=s.id where s.class_id=c.id and a.volunteer_profile_id=p.id) or exists(select 1 from public.hub_class_sessions s join public.hub_session_support a on a.session_id=s.id where s.class_id=c.id and a.volunteer_profile_id=p.id))))
 loop
  insert into public.notifications(recipient_id,type,entity_id,url,body) values(v_recipient,'enrolment',new.id,'/dashboard/classes/'||c.id,v_body) on conflict do nothing;
 end loop;
 -- Durable marker also prevents repeats after the notification retention window.
 update public.learner_enrolments set first_notified_at=now() where id=new.id;
 insert into public.activity_log(user_id,action_type,resource_type,resource_id,details) values(auth.uid(),'hub.enrolment.active','hub_class',c.id,jsonb_build_object('seats_filled',v_count,'capacity',c.capacity));
 return new;
end $$;
-- The before trigger owns first_notified_at, so populate the marker there when a
-- notification-trigger update arrives. Use trigger depth rather than caller input.
create function hub_private.enrolment_marker() returns trigger language plpgsql set search_path='' as $$
begin
 if pg_trigger_depth()>1 and new.status='active' and old.first_notified_at is null then new.first_notified_at:=now(); end if;
 return new;
end $$;
create trigger zz_hub_enrolment_marker before update on public.learner_enrolments for each row execute function hub_private.enrolment_marker();
create trigger hub_notify_enrolment after insert or update of status on public.learner_enrolments for each row execute function hub_private.notify_enrolment();

create function hub_private.enrol(p jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_learner uuid:=(p->>'learner_id')::uuid; v_class uuid:=(p->>'class_id')::uuid; v_status text:=coalesce(p->>'status','active');
begin
 if not hub_private.manager() then raise exception 'Only managers can enrol learners'; end if;
 if v_status not in ('active','waitlisted','withdrawn','completed') then raise exception 'Invalid enrolment status'; end if;
 perform 1 from public.hub_classes where id=v_class for update;
 if nullif(trim(p->>'manager_note'),'') is not null then insert into public.hub_enrolment_notes values(v_learner,v_class,trim(p->>'manager_note'),auth.uid()) on conflict(learner_id,class_id) do update set manager_note=excluded.manager_note,updated_by=auth.uid(); end if;
 select id into v_id from public.learner_enrolments where learner_id=v_learner and class_id=v_class;
 if v_id is null then
  if v_status not in ('active','waitlisted') then raise exception 'Enrol the learner before completing or withdrawing'; end if;
  insert into public.learner_enrolments(learner_id,class_id,status,created_by) values(v_learner,v_class,v_status,auth.uid()) returning id into v_id;
 else update public.learner_enrolments set status=v_status,updated_at=now() where id=v_id; end if;
 if v_status='completed' then
   insert into public.learner_progress(learner_id,class_id,week_number,status,updated_by,final_outcome) values(v_learner,v_class,5,'completed',auth.uid(),nullif(trim(p->>'final_outcome'),''))
   on conflict(learner_id,class_id) do update set status='completed',week_number=5,final_outcome=coalesce(excluded.final_outcome,public.learner_progress.final_outcome),updated_by=auth.uid(),updated_at=now();
 end if;
 return v_id;
end $$;
create function public.set_hub_enrolment(p jsonb) returns uuid language sql security invoker set search_path='' as $$select hub_private.enrol(p)$$;
revoke all on function hub_private.register_learner(jsonb),public.register_hub_learner(jsonb),hub_private.enrol(jsonb),public.set_hub_enrolment(jsonb) from public,anon;
grant execute on function hub_private.register_learner(jsonb),public.register_hub_learner(jsonb),hub_private.enrol(jsonb),public.set_hub_enrolment(jsonb) to authenticated;
revoke all on function hub_private.guard_attendance(),hub_private.guard_enrolment(),hub_private.notify_enrolment(),hub_private.enrolment_marker() from public,anon,authenticated;
commit;
notify pgrst,'reload schema';
