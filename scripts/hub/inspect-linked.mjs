// Read-only inspection. Uses configured DB credentials without logging them.
import { readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
process.loadEnvFile('.env.local')
const ref = readFileSync('supabase/.temp/project-ref', 'utf8').trim()
const url = new URL(readFileSync('supabase/.temp/pooler-url', 'utf8').trim())
if (new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname !== `${ref}.supabase.co` || !decodeURIComponent(url.username).includes(ref)) throw new Error('Linked and configured projects differ')
const query = process.argv.includes('--review') ? `begin read only;
select c.relname as table_name,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity;
select tablename,policyname,cmd,roles,qual,with_check from pg_policies where schemaname='public' and (qual='true' or with_check='true') order by tablename;
select p.proname,pg_get_function_identity_arguments(p.oid) as arguments,has_function_privilege('anon',p.oid,'execute') as anon_execute,has_function_privilege('authenticated',p.oid,'execute') as authenticated_execute,position('auth.uid()' in pg_get_functiondef(p.oid))>0 as mentions_auth_uid from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.prosecdef and has_function_privilege('anon',p.oid,'execute') order by p.proname;
select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('hub_user_role','protect_profile_is_founder');
select column_name from information_schema.columns where table_schema='public' and table_name='profiles' order by ordinal_position;
commit;` : `begin read only;
select 'hub_classes' as relation, count(*) from public.hub_classes union all select 'learners', count(*) from public.learners union all select 'hub_class_sessions',count(*) from public.hub_class_sessions union all select 'working_equipment',count(*) from public.equipment where status='working';
select tablename,policyname,roles,cmd,qual,with_check from pg_policies where schemaname='public' and tablename in ('hub_classes','hub_class_sessions','hub_session_assignments','learners','learner_enrolments','learner_attendance','profiles');
select event_object_table,trigger_name from information_schema.triggers where event_object_schema='public' and event_object_table in ('notifications','learner_enrolments');
commit;`
const result = spawnSync('psql', ['-X','-w','-h',url.hostname,'-p',url.port || '5432','-U',decodeURIComponent(url.username),'-d',url.pathname.slice(1),'-v','ON_ERROR_STOP=1','-c',query], { encoding:'utf8', env:{ ...process.env, PGPASSWORD:process.env.SUPABASE_DB_PASSWORD, PGCONNECT_TIMEOUT:'15' } })
if (result.status !== 0) { console.error('Read-only database inspection failed:', result.stderr.replaceAll(process.env.SUPABASE_DB_PASSWORD || '__missing__','[redacted]')); process.exit(1) }
writeFileSync(process.argv.includes('--review') ? 'artifacts/hub-upgrade/linked-security-metadata.txt' : 'artifacts/hub-upgrade/linked-inspection.txt',result.stdout)
console.log(result.stdout)
