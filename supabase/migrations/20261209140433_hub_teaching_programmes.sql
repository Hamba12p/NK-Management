begin;
create schema if not exists hub_private;
revoke all on schema hub_private from public, anon;
grant usage on schema hub_private to authenticated;

create table public.hub_programmes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null check (length(title) between 2 and 160),
  level text not null check (level in ('entry','advanced')),
  track text,
  session_count integer not null check (session_count between 1 and 100),
  meeting_days integer[] not null,
  learners_per_computer integer not null check (learners_per_computer in (1,2)),
  final_outcome text not null,
  rhythm text,
  updated_at timestamptz not null default now()
);
create table public.hub_lessons (
  id uuid primary key default gen_random_uuid(),
  programme_id uuid not null references public.hub_programmes(id),
  sequence integer not null check (sequence between 1 and 100),
  week_number integer not null check (week_number between 1 and 5),
  theme text not null,
  title text not null,
  content text not null,
  unique(programme_id, sequence)
);
alter table public.hub_programmes enable row level security;
alter table public.hub_lessons enable row level security;

alter table public.hub_classes add column programme_id uuid references public.hub_programmes(id);
alter table public.hub_classes add column start_date date;
alter table public.hub_classes add column meeting_days integer[];
alter table public.hub_classes add column start_time time;
alter table public.hub_classes add column end_time time;
alter table public.hub_classes add column room text not null default 'NK Udada Hub';
alter table public.hub_classes add column capacity integer check (capacity between 1 and 500);
alter table public.hub_classes add column lead_instructor uuid references public.volunteer_profiles(profile_id);
alter table public.hub_classes add column closed_dates date[] not null default '{}';
alter table public.hub_classes add column design_tool text check (length(design_tool) <= 100);
alter table public.hub_classes drop constraint hub_classes_status_check;
alter table public.hub_classes add constraint hub_classes_status_check check (status in ('active','inactive','draft','open_for_enrolment','in_progress','completed','cancelled'));
alter table public.hub_classes alter column status set default 'draft';
alter table public.hub_classes add constraint hub_class_times check (end_time > start_time);
create index hub_classes_programme_idx on public.hub_classes(programme_id);
create index hub_classes_lead_idx on public.hub_classes(lead_instructor);

alter table public.hub_class_sessions add column lesson_id uuid references public.hub_lessons(id);
alter table public.hub_class_sessions add column is_ad_hoc boolean not null default false;
alter table public.hub_class_sessions add column cancellation_reason text check (length(cancellation_reason) <= 500);
alter table public.hub_class_sessions add column rescheduled_from timestamptz;
alter table public.hub_class_sessions drop constraint hub_class_sessions_status_check;
alter table public.hub_class_sessions add constraint hub_class_sessions_status_check check (status in ('scheduled','completed','cancelled','rescheduled'));
create index hub_sessions_lesson_idx on public.hub_class_sessions(lesson_id);

alter table public.equipment add column is_computer boolean not null default false;
update public.equipment set is_computer = true where lower(name) ~ '(computer|laptop|desktop)';

create table public.hub_session_support (
  session_id uuid not null references public.hub_class_sessions(id) on delete cascade,
  volunteer_profile_id uuid not null references public.volunteer_profiles(profile_id),
  volunteer_name text not null,
  assigned_by uuid not null references public.profiles(id),
  primary key(session_id, volunteer_profile_id)
);
create index hub_support_volunteer_idx on public.hub_session_support(volunteer_profile_id,session_id);
alter table public.hub_session_support enable row level security;

-- These helpers read assignment metadata, never learner details. They live outside
-- the exposed API schema, avoid recursive policies, and bind to the current user.
create function hub_private.manager() returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists(select 1 from public.profiles where id=auth.uid() and role in ('admin','manager'))
$$;
create function hub_private.reader() returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists(select 1 from public.profiles where id=auth.uid() and role in ('admin','manager','dpo'))
$$;
create function hub_private.assigned(p_session uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists(select 1 from public.volunteer_profiles v join public.profiles p on p.id=v.profile_id
    where v.profile_id=auth.uid() and v.status='active' and p.role in ('volunteer','volunteer_senior','volunteer_lead'))
  and (exists(select 1 from public.hub_session_assignments where session_id=p_session and volunteer_profile_id=auth.uid())
    or exists(select 1 from public.hub_session_support where session_id=p_session and volunteer_profile_id=auth.uid()))
$$;
create function hub_private.class_access(p_class uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (hub_private.reader() or exists(select 1 from public.hub_class_sessions s where s.class_id=p_class and hub_private.assigned(s.id)))
$$;
create function public.hub_teaching_access() returns boolean language sql stable security invoker set search_path = '' as $$
  select exists(select 1 from public.hub_class_sessions s where hub_private.assigned(s.id))
$$;
revoke all on all functions in schema hub_private from public, anon;
grant execute on all functions in schema hub_private to authenticated;
revoke all on function public.hub_teaching_access() from public, anon;
grant execute on function public.hub_teaching_access() to authenticated;

create policy programmes_read on public.hub_programmes for select to authenticated using (
  hub_private.reader() or exists(select 1 from public.profiles where id=auth.uid() and role in ('volunteer','volunteer_senior','volunteer_lead')));
create policy programmes_manage on public.hub_programmes for all to authenticated using (hub_private.manager()) with check (hub_private.manager());
create policy lessons_read on public.hub_lessons for select to authenticated using (
  hub_private.reader() or exists(select 1 from public.profiles where id=auth.uid() and role in ('volunteer','volunteer_senior','volunteer_lead')));
create policy lessons_manage on public.hub_lessons for all to authenticated using (hub_private.manager()) with check (hub_private.manager());
create policy support_read on public.hub_session_support for select to authenticated using (hub_private.reader() or hub_private.assigned(session_id));
create policy support_manage on public.hub_session_support for all to authenticated using (hub_private.manager()) with check (hub_private.manager() and assigned_by=auth.uid());
grant select,insert,update on public.hub_programmes,public.hub_lessons to authenticated;
grant select,insert,update,delete on public.hub_session_support to authenticated;
revoke all on public.hub_programmes,public.hub_lessons,public.hub_session_support from anon;

drop policy hub_classes_read_authenticated on public.hub_classes;
create policy hub_classes_read_authorised on public.hub_classes for select to authenticated using (hub_private.class_access(id));
drop policy hub_class_sessions_read on public.hub_class_sessions;
create policy hub_class_sessions_read on public.hub_class_sessions for select to authenticated using (hub_private.reader() or hub_private.assigned(id));
drop policy hub_session_assignments_read on public.hub_session_assignments;
create policy hub_session_assignments_read on public.hub_session_assignments for select to authenticated using (hub_private.reader() or hub_private.assigned(session_id));

create function hub_private.create_class(p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_class uuid; v_event uuid; v_session uuid; v_lesson public.hub_lessons%rowtype;
  v_programme public.hub_programmes%rowtype; v_date date; v_days integer[]; v_closed date[];
  v_start time; v_end time; v_lead uuid; v_support uuid; v_name text; v_attempts integer:=0;
begin
  if not hub_private.manager() then raise exception 'Only administrators and managers can create classes'; end if;
  select * into strict v_programme from public.hub_programmes where id=(p->>'programme_id')::uuid;
  if (select count(*) from public.hub_lessons where programme_id=v_programme.id) <> v_programme.session_count then raise exception 'Curriculum session count is incomplete'; end if;
  select array_agg(value::integer) into v_days from jsonb_array_elements_text(p->'meeting_days');
  select coalesce(array_agg(value::date),'{}') into v_closed from jsonb_array_elements_text(coalesce(p->'closed_dates','[]'));
  if coalesce(cardinality(v_days),0)=0 or not v_days <@ array[0,1,2,3,4,5,6] then raise exception 'Choose meeting days'; end if;
  v_date:=(p->>'start_date')::date; v_start:=(p->>'start_time')::time; v_end:=(p->>'end_time')::time;
  if v_date is null or v_start is null or v_end is null or v_end<=v_start then raise exception 'Choose a date and valid times'; end if;
  if v_programme.level='advanced' and v_start<time '12:00' then raise exception 'Advanced classes run in the afternoon'; end if;
  if nullif(p->>'capacity','') is null then raise exception 'Set a seat capacity'; end if;
  v_lead:=nullif(p->>'lead_instructor','')::uuid;
  if v_lead is not null and not exists(select 1 from public.volunteer_profiles v join public.profiles pr on pr.id=v.profile_id where v.profile_id=v_lead and v.status='active' and pr.role in ('volunteer','volunteer_senior','volunteer_lead')) then raise exception 'Choose an active teaching volunteer'; end if;
  insert into public.hub_classes(name,description,programme_id,start_date,meeting_days,start_time,end_time,room,capacity,lead_instructor,closed_dates,design_tool,status,created_by)
  values(trim(p->>'name'),nullif(trim(p->>'description'),''),v_programme.id,v_date,v_days,v_start,v_end,
    coalesce(nullif(trim(p->>'room'),''),'NK Udada Hub'),(p->>'capacity')::integer,v_lead,v_closed,nullif(trim(p->>'design_tool'),''),'draft',auth.uid()) returning id into v_class;
  for v_lesson in select * from public.hub_lessons where programme_id=v_programme.id order by sequence loop
    while not extract(dow from v_date)::integer=any(v_days) or v_date=any(v_closed) loop
      v_date:=v_date+1; v_attempts:=v_attempts+1;
      if v_attempts>730 then raise exception 'Review the meeting days and closure dates'; end if;
    end loop;
    if v_lesson.sequence=1 then update public.hub_classes set start_date=v_date where id=v_class; end if;
    insert into public.events(name,starts_at,ends_at,location,created_by)
    values(left(trim(p->>'name')||' — '||v_lesson.title,200),(v_date+v_start) at time zone 'Africa/Kampala',(v_date+v_end) at time zone 'Africa/Kampala',coalesce(nullif(trim(p->>'room'),''),'NK Udada Hub'),auth.uid()) returning id into v_event;
    insert into public.hub_class_sessions(class_id,event_id,cycle_start,cycle_week,time_slot,lesson_id,created_by)
    values(v_class,v_event,(p->>'start_date')::date,v_lesson.week_number,case when v_start<time '12:00' then 'morning' else 'afternoon' end,v_lesson.id,auth.uid()) returning id into v_session;
    if v_lead is not null then
      select full_name into v_name from public.profiles where id=v_lead;
      insert into public.hub_session_assignments(session_id,volunteer_profile_id,volunteer_name,assigned_by) values(v_session,v_lead,v_name,auth.uid());
    end if;
    for v_support in select distinct value::uuid from jsonb_array_elements_text(coalesce(p->'support','[]')) loop
      if v_support=v_lead then continue; end if;
      if not exists(select 1 from public.volunteer_profiles v join public.profiles pr on pr.id=v.profile_id where v.profile_id=v_support and v.status='active' and pr.role in ('volunteer','volunteer_senior','volunteer_lead')) then raise exception 'Choose active supporting volunteers'; end if;
      select full_name into v_name from public.profiles where id=v_support;
      insert into public.hub_session_support values(v_session,v_support,v_name,auth.uid());
    end loop;
    v_date:=v_date+1;
  end loop;
  insert into public.activity_log(user_id,action_type,resource_type,resource_id,details) values(auth.uid(),'hub.class.create','hub_class',v_class,jsonb_build_object('sessions',v_programme.session_count));
  return v_class;
end $$;
create function public.create_hub_class(p jsonb) returns uuid language sql security invoker set search_path = '' as $$select hub_private.create_class(p)$$;
revoke all on function hub_private.create_class(jsonb), public.create_hub_class(jsonb) from public, anon;
grant execute on function hub_private.create_class(jsonb), public.create_hub_class(jsonb) to authenticated;

-- Stable codes and sequence numbers preserve manager edits on reapplication.
insert into public.hub_programmes(code,title,level,track,session_count,meeting_days,learners_per_computer,final_outcome,rhythm) values ('ENTRY','Basic Computer Knowledge','entry',null,15,array[1,2,4],2,'A finished CV, small budget, or short email exchange; informal acknowledgement for everyone who completes.','Warm-up 10 min; Demo 20 min; Hands-on task 60 min; Show-and-tell 25 min; Wrap-up 5 min. Work in pairs and swap who is driving.') on conflict(code) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,1,1,'Meet the Computer and Navigating the Desktop','Meet the computer','naming the parts (screen, keyboard, mouse, tower or laptop body, power button); turning on and off safely and logging in; mouse control game (click, double-click, drag-and-drop).' from public.hub_programmes where code='ENTRY' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,2,1,'Meet the Computer and Navigating the Desktop','Keyboard basics and first typing','finger placement and posture; typing race with simple words, words-per-minute tracked for fun, not graded; shortcuts (copy, paste, undo).' from public.hub_programmes where code='ENTRY' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,3,1,'Meet the Computer and Navigating the Desktop','Navigating the desktop','windows, taskbar, opening and closing programs; folders and files (create, name, move, save). Task: create a personal folder and save three files into it.' from public.hub_programmes where code='ENTRY' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,4,2,'Typing, Word Processing and Intro to Spreadsheets','Word processing basics','opening a word processor; formatting text (bold, size, alignment). Task: write a short bio of three to four sentences.' from public.hub_programmes where code='ENTRY' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,5,2,'Typing, Word Processing and Intro to Spreadsheets','Writing something real','structure of a simple letter or CV. Task: draft a one-page CV or letter, save and reopen it to check it saved.' from public.hub_programmes where code='ENTRY' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,6,2,'Typing, Word Processing and Intro to Spreadsheets','Intro to spreadsheets','rows, columns and cells; typing a simple list; a basic total using addition. Task: build a small personal budget (money in, money out, total left over).' from public.hub_programmes where code='ENTRY' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,7,3,'The Internet and Digital Safety','Browsing the internet','what a browser is; typing an address versus searching; choosing good keywords and reading a results page.' from public.hub_programmes where code='ENTRY' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,8,3,'The Internet and Digital Safety','Real information versus fake','simple signs a website or story may not be trustworthy. Task: spot-the-fake group exercise using prepared examples.' from public.hub_programmes where code='ENTRY' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,9,3,'The Internet and Digital Safety','Staying safe online','strong passwords and not reusing them; privacy basics; spotting a common scam message; what not to share publicly on social media.' from public.hub_programmes where code='ENTRY' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,10,4,'Email and Communication','Setting up email','creating an account or logging into an existing one; inbox, sent and spam.' from public.hub_programmes where code='ENTRY' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,11,4,'Email and Communication','Writing a proper email','subject lines, greetings, tone, signing off. Task: draft an email asking for something, such as information about an event.' from public.hub_programmes where code='ENTRY' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,12,4,'Email and Communication','Real practice','pairs send each other a real email and reply. Group task: send one real email to a shared class address and check it arrives.' from public.hub_programmes where code='ENTRY' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,13,5,'Review, Mini Project and Showcase','Recap and project choice','whole-group recap game covering all four weeks; learners choose a mini project (finished CV, small budget, or short email exchange).' from public.hub_programmes where code='ENTRY' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,14,5,'Review, Mini Project and Showcase','Project work','working session with volunteer support and one-to-one help as needed.' from public.hub_programmes where code='ENTRY' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,15,5,'Review, Mini Project and Showcase','Showcase','learners present or share their finished project; informal certificates or acknowledgement for everyone who completed the five weeks.' from public.hub_programmes where code='ENTRY' on conflict(programme_id,sequence) do nothing;
insert into public.hub_programmes(code,title,level,track,session_count,meeting_days,learners_per_computer,final_outcome,rhythm) values ('ADV_WEB','Advanced Web Development','advanced','Web Development',10,array[1,4],1,'A published one-page personal website.',null) on conflict(code) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,1,1,'Intro to the Web and HTML Basics','What a website is','how browsers and websites work in plain terms; HTML structure (tags, elements, basic page skeleton). Task: start a personal profile page with a heading and a paragraph about yourself.' from public.hub_programmes where code='ADV_WEB' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,2,1,'Intro to the Web and HTML Basics','Building the page skeleton','headings at different levels, paragraphs, line breaks. Task: extend the profile page with a short "about me" section.' from public.hub_programmes where code='ADV_WEB' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,3,2,'HTML Deep Dive','Lists, images and links','ordered and unordered lists; adding an image; linking to another page or site. Task: add a list of hobbies or interests and one image.' from public.hub_programmes where code='ADV_WEB' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,4,2,'HTML Deep Dive','Basic forms','simple form elements, a text input and a button (no back-end processing at this level). Task: refine and tidy the page content before styling begins.' from public.hub_programmes where code='ADV_WEB' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,5,3,'CSS Styling','Colours, fonts and spacing','linking a stylesheet; changing colours and fonts; basic spacing. Task: give the page a colour scheme and font of the learner''s choice.' from public.hub_programmes where code='ADV_WEB' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,6,3,'CSS Styling','Layout basics','the box model (margin, border, padding, width). Task: lay out the page''s sections neatly.' from public.hub_programmes where code='ADV_WEB' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,7,4,'Basic JavaScript Interactivity','First script','what JavaScript does on a page; variables; a button that responds to a click. Task: add a button that changes a piece of text.' from public.hub_programmes where code='ADV_WEB' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,8,4,'Basic JavaScript Interactivity','A simple interactive touch','a short script that greets the visitor by name or reacts to input. Task: add one small interactive feature to the profile page.' from public.hub_programmes where code='ADV_WEB' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,9,5,'Project Week','Polish and debug','fixing layout issues, checking the page works as intended; one-to-one volunteer support for stuck learners.' from public.hub_programmes where code='ADV_WEB' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,10,5,'Project Week','Publish and showcase','publishing the finished site (for example via a free hosting option); each learner walks the group through their site.' from public.hub_programmes where code='ADV_WEB' on conflict(programme_id,sequence) do nothing;
insert into public.hub_programmes(code,title,level,track,session_count,meeting_days,learners_per_computer,final_outcome,rhythm) values ('ADV_GFX','Advanced Graphics and Design','advanced','Graphics and Design',10,array[1,4],1,'A real NK Udada flyer or social graphic set; selected pieces may be used by the Foundation.',null) on conflict(code) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,1,1,'Design Principles','The basics of good design','colour theory, spacing, contrast and why they matter; simple typography (pairing fonts, readable sizes).' from public.hub_programmes where code='ADV_GFX' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,2,1,'Design Principles','Meet the tool','guided tour of the chosen design tool. Task: recreate a simple existing design to get comfortable with the interface.' from public.hub_programmes where code='ADV_GFX' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,3,2,'Poster and Flyer Design','Planning a real flyer','choose a real upcoming NK Udada event to design for; sketch layout ideas on paper before opening the software.' from public.hub_programmes where code='ADV_GFX' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,4,2,'Poster and Flyer Design','First draft','build the flyer in the design tool; group check-in with quick feedback from the volunteer instructor.' from public.hub_programmes where code='ADV_GFX' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,5,3,'Refining and Branding','Applying NK Udada''s branding','using the Foundation''s colours and logo consistently. Task: bring the flyer in line with NK Udada''s visual identity.' from public.hub_programmes where code='ADV_GFX' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,6,3,'Refining and Branding','Peer feedback','learners review each other''s flyers and suggest one improvement each. Task: revise the flyer based on feedback.' from public.hub_programmes where code='ADV_GFX' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,7,4,'Photo Editing and Social Media Graphics','Basic photo editing','cropping, brightness and contrast, simple touch-ups. Task: prepare one photo for a social media post.' from public.hub_programmes where code='ADV_GFX' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,8,4,'Photo Editing and Social Media Graphics','Social media graphics','sizing and formatting for common platforms. Task: build a small set of two to three matching social graphics.' from public.hub_programmes where code='ADV_GFX' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,9,5,'Project Week','Finalise the real piece','polish the chosen flyer or graphic set to a finished standard; one-to-one volunteer support for stuck learners.' from public.hub_programmes where code='ADV_GFX' on conflict(programme_id,sequence) do nothing;
insert into public.hub_lessons(programme_id,sequence,week_number,theme,title,content) select id,10,5,'Project Week','Showcase','learners present their finished design to the group; best pieces can be handed to NK Udada''s team for actual use.' from public.hub_programmes where code='ADV_GFX' on conflict(programme_id,sequence) do nothing;

commit;
notify pgrst,'reload schema';
