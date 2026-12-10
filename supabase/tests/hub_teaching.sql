\set ON_ERROR_STOP on
begin;
insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data) values
 ('91000000-0000-4000-8000-000000000001','hub-manager@example.invalid','{"full_name":"Hub Manager","role":"manager"}','{"staffhub_role":"manager"}'),
 ('91000000-0000-4000-8000-000000000002','hub-admin@example.invalid','{"full_name":"Hub Admin","role":"admin"}','{"staffhub_role":"admin"}'),
 ('91000000-0000-4000-8000-000000000003','hub-lead@example.invalid','{"full_name":"Hub Lead","role":"volunteer"}','{"staffhub_role":"volunteer"}'),
 ('91000000-0000-4000-8000-000000000004','hub-support@example.invalid','{"full_name":"Hub Support","role":"volunteer_senior"}','{"staffhub_role":"volunteer_senior"}'),
 ('91000000-0000-4000-8000-000000000005','hub-other@example.invalid','{"full_name":"Hub Other","role":"volunteer"}','{"staffhub_role":"volunteer"}'),
 ('91000000-0000-4000-8000-000000000006','hub-dpo@example.invalid','{"full_name":"Hub DPO","role":"dpo"}','{"staffhub_role":"dpo"}'),
 ('91000000-0000-4000-8000-000000000007','hub-intern@example.invalid','{"full_name":"Hub Intern","role":"intern"}','{"staffhub_role":"intern"}');
create temp table hub_test_ids(k text primary key,v uuid);
grant all on hub_test_ids to authenticated;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000001',true);
set local role authenticated;
insert into hub_test_ids values('class',public.create_hub_class(jsonb_build_object('programme_id',(select id from public.hub_programmes where code='ENTRY'),'name','Local Entry Fixture','start_date','2027-01-04','meeting_days',jsonb_build_array(1,2,4),'start_time','09:00','end_time','11:00','capacity',1,'lead_instructor','91000000-0000-4000-8000-000000000003','support',jsonb_build_array('91000000-0000-4000-8000-000000000004'),'closed_dates',jsonb_build_array('2027-01-05'))));
insert into hub_test_ids values('learner',public.register_hub_learner('{"full_name":"Learner One","date_of_birth":"2012-01-01","contact_number":"+256700000001","guardian_contact":"+256700000002","guardian_consent":true}'));
insert into hub_test_ids values('second',public.register_hub_learner('{"full_name":"Learner Two"}'));
do $$ begin
 if (select count(*) from public.hub_class_sessions where class_id=(select v from hub_test_ids where k='class'))<>15 then raise exception 'Expected 15 sessions'; end if;
 if exists(select 1 from public.hub_class_sessions s join public.events e on e.id=s.event_id where s.class_id=(select v from hub_test_ids where k='class') and (e.starts_at at time zone 'Africa/Kampala')::date='2027-01-05') then raise exception 'Closure not skipped'; end if;
 begin perform public.set_hub_enrolment(jsonb_build_object('learner_id',(select v from hub_test_ids where k='learner'),'class_id',(select v from hub_test_ids where k='class'))); raise exception 'Draft enrolment accepted'; exception when raise_exception then if sqlerrm='Draft enrolment accepted' then raise; end if; end;
end $$;
update public.hub_classes set status='open_for_enrolment' where id=(select v from hub_test_ids where k='class');
select public.set_hub_enrolment(jsonb_build_object('learner_id',(select v from hub_test_ids where k='learner'),'class_id',(select v from hub_test_ids where k='class')));
-- Retrying exactly the same request must succeed without another seat or alert.
select public.set_hub_enrolment(jsonb_build_object('learner_id',(select v from hub_test_ids where k='learner'),'class_id',(select v from hub_test_ids where k='class')));
do $$ begin
 begin perform public.set_hub_enrolment(jsonb_build_object('learner_id',(select v from hub_test_ids where k='second'),'class_id',(select v from hub_test_ids where k='class'))); raise exception 'Overbooking accepted'; exception when raise_exception then if sqlerrm='Overbooking accepted' then raise; end if; end;
end $$;
select public.set_hub_enrolment(jsonb_build_object('learner_id',(select v from hub_test_ids where k='second'),'class_id',(select v from hub_test_ids where k='class'),'status','waitlisted'));
reset role;
do $$ begin
 if (select count(*) from public.notifications where type='enrolment')<>4 then raise exception 'Expected four recipient notifications'; end if;
 if exists(select 1 from public.notifications where type='enrolment' and (body like '%+256%' or body like '%2012%' or body like '%Learner One%')) then raise exception 'Private data in notification'; end if;
 if exists(select 1 from public.learner_enrolments where status='active' and first_notified_at is null) then raise exception 'Idempotency marker missing'; end if;
end $$;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000004',true);
set local role authenticated;
do $$ begin
 if not public.hub_teaching_access() then raise exception 'Support teacher cannot access teaching'; end if;
 if (select count(*) from public.learners)<>1 then raise exception 'Support teacher should only see active learner names'; end if;
 if (select count(*) from public.hub_learner_registration)<>0 or (select count(*) from public.learner_guardian_contacts)<>0 then raise exception 'Private details leaked'; end if;
end $$;
insert into public.learner_attendance(session_id,learner_id,status,marked_by) select s.id,(select v from hub_test_ids where k='learner'),'present',auth.uid() from public.hub_class_sessions s where class_id=(select v from hub_test_ids where k='class') limit 1;
insert into public.hub_task_progress(learner_id,class_id,lesson_id,status,updated_by) select (select v from hub_test_ids where k='learner'),s.class_id,s.lesson_id,'completed',auth.uid() from public.hub_class_sessions s where class_id=(select v from hub_test_ids where k='class') limit 1;
reset role;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000005',true);
set local role authenticated;
do $$ begin
 if public.hub_teaching_access() or exists(select 1 from public.hub_classes) or exists(select 1 from public.learners) then raise exception 'Unassigned teacher access leaked'; end if;
 begin perform public.register_hub_learner('{"full_name":"Unauthorised"}'); raise exception 'Volunteer registered learner'; exception when raise_exception then if sqlerrm='Volunteer registered learner' then raise; end if; end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000006',true);
set local role authenticated;
do $$ begin if (select count(*) from public.hub_learner_registration)<>2 then raise exception 'DPO cannot read registration'; end if; end $$;
reset role;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000001',true);
set local role authenticated;
select public.set_hub_enrolment(jsonb_build_object('learner_id',(select v from hub_test_ids where k='learner'),'class_id',(select v from hub_test_ids where k='class'),'status','withdrawn'));
select public.set_hub_enrolment(jsonb_build_object('learner_id',(select v from hub_test_ids where k='second'),'class_id',(select v from hub_test_ids where k='class'),'status','active'));
reset role;
do $$ begin if (select count(*) from public.notifications where type='enrolment')<>8 then raise exception 'Promotion notifications missing or duplicated'; end if; end $$;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000001',true);
set local role authenticated;
insert into hub_test_ids values('web',public.create_hub_class(jsonb_build_object('programme_id',(select id from public.hub_programmes where code='ADV_WEB'),'name','Local Web Fixture','start_date','2027-01-04','meeting_days',jsonb_build_array(1,4),'start_time','14:00','end_time','16:00','capacity',2)));
insert into hub_test_ids values('gfx',public.create_hub_class(jsonb_build_object('programme_id',(select id from public.hub_programmes where code='ADV_GFX'),'name','Local Graphics Fixture','start_date','2027-02-08','meeting_days',jsonb_build_array(1,4),'start_time','14:00','end_time','16:00','capacity',2,'design_tool','Local test tool')));
update public.hub_classes set status='open_for_enrolment' where id in(select v from hub_test_ids where k in ('web','gfx'));
do $$begin
 if (select count(*) from public.hub_class_sessions where class_id in(select v from hub_test_ids where k in ('web','gfx')))<>20 then raise exception 'Advanced calendars must have ten sessions each'; end if;
 begin perform public.set_hub_enrolment(jsonb_build_object('learner_id',(select v from hub_test_ids where k='learner'),'class_id',(select v from hub_test_ids where k='web')));raise exception 'Advanced note omitted';exception when raise_exception then if sqlerrm='Advanced note omitted' then raise;end if;end;
end $$;
select public.set_hub_enrolment(jsonb_build_object('learner_id',(select v from hub_test_ids where k='learner'),'class_id',(select v from hub_test_ids where k='web'),'manager_note','Equivalent basic skills confirmed'));
select public.set_hub_enrolment(jsonb_build_object('learner_id',(select v from hub_test_ids where k='learner'),'class_id',(select v from hub_test_ids where k='gfx'),'manager_note','Equivalent basic skills confirmed'));
insert into hub_test_ids select 'session',id from public.hub_class_sessions where class_id=(select v from hub_test_ids where k='class') order by id limit 1;
select public.manage_hub_session(jsonb_build_object('action','complete','session_id',(select v from hub_test_ids where k='session')));
select public.manage_hub_session(jsonb_build_object('action','complete','session_id',(select v from hub_test_ids where k='session')));
do $$begin
 if (select count(*) from public.volunteer_hours where event_id=(select event_id from public.hub_class_sessions where id=(select v from hub_test_ids where k='session')))<>2 then raise exception 'Lead/support hours missing or duplicated';end if;
end $$;
select public.set_hub_enrolment(jsonb_build_object('learner_id',(select v from hub_test_ids where k='second'),'class_id',(select v from hub_test_ids where k='class'),'status','completed','final_outcome','Finished a budget'));
do $$begin if not exists(select 1 from public.learner_progress where learner_id=(select v from hub_test_ids where k='second') and final_outcome='Finished a budget' and status='completed') then raise exception 'Manager outcome missing';end if;end $$;
select public.assign_hub_sessions(jsonb_build_array(jsonb_build_object('session_id',(select id from public.hub_class_sessions where class_id=(select v from hub_test_ids where k='web') order by id limit 1),'volunteer_profile_id','91000000-0000-4000-8000-000000000005','only_if_unassigned',true)));
reset role;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000004',true);
set local role authenticated;
insert into hub_test_ids values('friday',public.manage_hub_session(jsonb_build_object('action','add','class_id',(select v from hub_test_ids where k='class'),'starts_at','2027-02-12T14:00:00+03:00','ends_at','2027-02-12T16:00:00+03:00','title','Extra practice','week_number',5)));
do $$begin
 if not exists(select 1 from public.announcements where title like 'Additional class:%' and body like 'Extra practice%') then raise exception 'Friday announcement missing';end if;
 if not exists(select 1 from public.hub_session_assignments where session_id=(select v from hub_test_ids where k='friday') and volunteer_profile_id=auth.uid()) then raise exception 'Announcing instructor not assigned';end if;
 begin perform public.manage_hub_session(jsonb_build_object('action','cancel','session_id',(select v from hub_test_ids where k='friday'),'reason','Not allowed'));raise exception 'Volunteer cancelled session';exception when raise_exception then if sqlerrm='Volunteer cancelled session' then raise;end if;end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000007',true);
set local role authenticated;
do $$begin
 if exists(select 1 from public.hub_learner_registration) or exists(select 1 from public.hub_task_progress) or exists(select 1 from public.hub_classes) then raise exception 'Intern can read Hub records';end if;
 begin perform public.create_hub_class('{}');raise exception 'Intern created class';exception when raise_exception then if sqlerrm='Intern created class' then raise;end if;end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','91000000-0000-4000-8000-000000000001',true);
set local role authenticated;
do $$begin
 begin perform public.manage_hub_session(jsonb_build_object('action','cancel','session_id',(select v from hub_test_ids where k='friday'),'reason',''));raise exception 'Empty cancellation accepted';exception when raise_exception then if sqlerrm='Empty cancellation accepted' then raise;end if;end;
end $$;
select public.manage_hub_session(jsonb_build_object('action','reschedule','session_id',(select v from hub_test_ids where k='friday'),'starts_at','2027-02-19T14:00:00+03:00','ends_at','2027-02-19T16:00:00+03:00'));
insert into hub_test_ids values('overlap',public.manage_hub_session(jsonb_build_object('action','add','class_id',(select v from hub_test_ids where k='class'),'starts_at','2027-02-19T14:00:00+03:00','ends_at','2027-02-19T16:00:00+03:00','title','Overlap fixture','week_number',5)));
do $$begin
 begin perform public.assign_hub_sessions(jsonb_build_array(jsonb_build_object('session_id',(select v from hub_test_ids where k='overlap'),'volunteer_profile_id','91000000-0000-4000-8000-000000000004')));raise exception 'Double booking accepted';exception when raise_exception then if sqlerrm='Double booking accepted' then raise;end if;end;
end $$;
select public.manage_hub_session(jsonb_build_object('action','cancel','session_id',(select v from hub_test_ids where k='friday'),'reason','Hub closed'));
reset role;
update public.notification_settings set enrolments_enabled=false where user_id='91000000-0000-4000-8000-000000000002';
set local role authenticated;
insert into hub_test_ids values('third',public.register_hub_learner('{"full_name":"Privacy Three"}'));
insert into hub_test_ids values('third_enrolment',public.set_hub_enrolment(jsonb_build_object('learner_id',(select v from hub_test_ids where k='third'),'class_id',(select v from hub_test_ids where k='class'))));
select public.set_hub_enrolment(jsonb_build_object('learner_id',(select v from hub_test_ids where k='third'),'class_id',(select v from hub_test_ids where k='class'),'status','withdrawn'));
select public.set_hub_enrolment(jsonb_build_object('learner_id',(select v from hub_test_ids where k='third'),'class_id',(select v from hub_test_ids where k='class'),'status','active'));
reset role;
do $$begin
 if (select count(*) from public.notifications where entity_id=(select v from hub_test_ids where k='third_enrolment'))<>3 then raise exception 'Opt-out or re-enrolment deduplication failed';end if;
 if exists(select 1 from public.notifications where entity_id=(select v from hub_test_ids where k='third_enrolment') and recipient_id='91000000-0000-4000-8000-000000000002') then raise exception 'Opt-out ignored';end if;
 if has_function_privilege('anon','public.create_hub_class(jsonb)','execute') or has_function_privilege('anon','public.set_hub_enrolment(jsonb)','execute') then raise exception 'Anonymous RPC grant';end if;
end $$;
rollback;
select 'PASS: calendar, closure, draft gate, seat limit, retry, waitlist, promotion, notifications, lead/support/private RLS and DPO access' as result;
