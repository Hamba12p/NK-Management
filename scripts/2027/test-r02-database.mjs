import assert from 'node:assert/strict'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { sql } from './local-db.mjs'

const databases = process.argv.includes('--repository-before')
  ? { empty: sql('postgres', "select datname from pg_database where datname like 'nk_r02_empty_%' order by datname desc limit 1;").stdout.trim() }
  : JSON.parse(readFileSync(join(process.env.LOCALAPPDATA, 'NK-Management-tests', 'r02-databases.json'), 'utf8'))
const checks = readFileSync('supabase/tests/r02_signup_roles.sql', 'utf8')
const before = process.argv.includes('--before') || process.argv.includes('--repository-before')
const results = []
for (const [kind, database] of Object.entries(databases)) {
  if (before) {
    const result = sql(database, checks, { allowFailure: true })
    assert.notEqual(result.status, 0)
    assert.match(result.stderr, /R02: user-editable role became admin/)
    results.push({ kind, regression: 'Reproduced: user-editable admin metadata creates an admin profile' })
    continue
  }
  const migration = readdirSync('supabase/migrations').find(file => file.endsWith('_r02_trusted_signup_roles.sql'))
  assert.ok(migration, 'R02 migration missing')
  // Pre-existing users/preferences deliberately have custom values to detect rewrites.
  sql(database, `do $$ declare r text; u uuid; begin
    foreach r in array array['admin','manager','dpo','volunteer','volunteer_senior','volunteer_lead','intern','board_advisor'] loop
      u:=gen_random_uuid();
      insert into auth.users(id,email,raw_user_meta_data) values(u,u::text||'@example.invalid',jsonb_build_object('full_name','Existing Synthetic','role',r));
      update public.profiles set role=r where id=u;
      update public.notification_settings set uploads_enabled=false where user_id=u;
      update public.user_preferences set dark_mode=true where profile_id=u;
    end loop; end $$;`)
  const snapshotQuery = `select jsonb_build_object(
    'profiles',(select jsonb_agg(to_jsonb(p) order by id) from public.profiles p),
    'preferences',(select jsonb_agg(to_jsonb(p) order by profile_id) from public.user_preferences p),
    'notifications',(select jsonb_agg(to_jsonb(p) order by user_id) from public.notification_settings p),
    'volunteers',(select jsonb_agg(to_jsonb(p) order by profile_id) from public.volunteer_profiles p));`
  const original = sql(database, snapshotQuery).stdout
  for (let iteration = 0; iteration < 2; iteration++) {
    sql(database, readFileSync(`supabase/migrations/${migration}`, 'utf8'))
    assert.equal(sql(database, snapshotQuery).stdout, original, 'Existing account data changed')
    sql(database, checks)
  }
  results.push({ kind, result: 'PASS', applications: 2, existingAccountsUnchanged: true,
    assertions: ['10 untrusted role cases', '8 trusted initial roles', 'presentation/default preservation', 'notification and volunteer defaults', 'metadata edits do not change canonical roles', 'unknown role fails closed', 'trigger is not a public RPC'] })
}
writeFileSync(`artifacts/2027-upgrade/r02/database-${before ? 'before' : 'after'}.json`, JSON.stringify(results, null, 2) + '\n')
console.log(JSON.stringify(results, null, 2))
