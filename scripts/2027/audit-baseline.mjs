// Read-only Phase 0 inventory. Never prints credentials or fetches person records.
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'

const destination = process.argv.includes('--r02') ? 'artifacts/2027-upgrade/r02' : 'artifacts/2027-upgrade/baseline'
mkdirSync(destination, { recursive: true })
const save = (name, value) => writeFileSync(join(destination, name), JSON.stringify(value, null, 2) + '\n')
function walk(path) {
  return readdirSync(path, { withFileTypes: true }).flatMap(entry => {
    const file = join(path, entry.name)
    return entry.isDirectory() ? walk(file) : [file.replaceAll('\\', '/')]
  })
}
const files = walk('src/app')
const pages = files.filter(file => file.endsWith('/page.tsx')).map(file => ({
  file, path: file.slice('src/app'.length, -'/page.tsx'.length) || '/',
}))
const handlers = files.filter(file => file.endsWith('/route.ts')).map(file => ({
  file, path: file.slice('src/app'.length, -'/route.ts'.length),
  methods: [...readFileSync(file, 'utf8').matchAll(/export\s+(?:async\s+)?function\s+(GET|POST|PATCH|PUT|DELETE|OPTIONS|HEAD)\b/g)].map(match => match[1]),
}))
const migrations = readdirSync('supabase/migrations').filter(file => file.endsWith('.sql')).sort()
save('inventory.json', { baseCommit: spawnSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).stdout.trim(), node: process.version, pages, handlers, migrations })
console.log(`Inventory: ${pages.length} pages, ${handlers.length} handlers (${handlers.filter(h => h.path.startsWith('/api/')).length} API), ${migrations.length} migrations.`)

if (!process.argv.includes('--linked-read-only')) process.exit(0)
process.loadEnvFile('.env.local')
const ref = readFileSync('supabase/.temp/project-ref', 'utf8').trim()
const databaseUrl = new URL(readFileSync('supabase/.temp/pooler-url', 'utf8').trim())
const apiUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL)
if (apiUrl.hostname !== `${ref}.supabase.co` || !decodeURIComponent(databaseUrl.username).includes(ref)) throw new Error('Configured and linked projects differ')
const query = `begin read only;
set local statement_timeout = '20s';
select jsonb_build_object(
  'migration_versions', (select jsonb_agg(version order by version) from supabase_migrations.schema_migrations),
  'migration_records', (select jsonb_agg(jsonb_build_object('version',version,'name',name) order by version) from supabase_migrations.schema_migrations),
  'hub_tables', (select jsonb_agg(jsonb_build_object('name',c.relname,'rls',c.relrowsecurity) order by c.relname) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and (c.relname like 'hub_%' or c.relname like 'learner_%' or c.relname in ('learners','equipment','volunteer_profiles'))),
  'server_version', current_setting('server_version'),
  'profile_role_constraint', (select pg_get_constraintdef(oid) from pg_constraint where conrelid='public.profiles'::regclass and conname='profiles_role_check'),
  'role_enums', (select coalesce(jsonb_agg(jsonb_build_object('type',t.typname,'value',e.enumlabel)),'[]') from pg_type t join pg_enum e on e.enumtypid=t.oid join pg_namespace n on n.oid=t.typnamespace where n.nspname='public' and t.typname ilike '%role%'),
  'hub_role_helper', (select jsonb_build_object('exists',true,'definition',pg_get_functiondef(p.oid)) from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='hub_user_role' limit 1),
  'hub_counts', jsonb_build_object('classes',(select count(*) from public.hub_classes),'learners',(select count(*) from public.learners),'sessions',(select count(*) from public.hub_class_sessions),'equipment',(select count(*) from public.equipment),'working_equipment',(select count(*) from public.equipment where status='working')),
  'broad_policies', (select coalesce(jsonb_agg(jsonb_build_object('table',tablename,'policy',policyname,'command',cmd)),'[]') from pg_policies where schemaname='public' and (qual='true' or with_check='true')),
  'unprotected_tables', (select coalesce(jsonb_agg(c.relname),'[]') from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and not c.relrowsecurity),
  'signup_trusts_user_role', (select position('raw_user_meta_data->>''role''' in replace(pg_get_functiondef(p.oid),' ',''))>0 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='handle_new_user' limit 1)
);
commit;`
const result = spawnSync('psql', ['-X', '-q', '-t', '-A', '-w', '-h', databaseUrl.hostname, '-p', databaseUrl.port || '5432', '-U', decodeURIComponent(databaseUrl.username), '-d', databaseUrl.pathname.slice(1), '-v', 'ON_ERROR_STOP=1'], {
  input: query, encoding: 'utf8', timeout: 60000,
  env: { ...process.env, PGPASSWORD: process.env.SUPABASE_DB_PASSWORD, PGCONNECT_TIMEOUT: '15' },
})
if (result.status !== 0) {
  save('linked-audit-status.json', { status: 'unavailable', exitCode: result.status, errorCode: result.error?.code || null })
  console.log('Linked read-only audit unavailable; raw connection errors suppressed.')
} else {
  const data = JSON.parse(result.stdout.trim())
  save('linked-schema-audit.json', data)
  console.log(`Linked audit: ${data.migration_versions.length} migrations; ${data.broad_policies.length} unconditional policies; counts and role metadata saved.`)
}
try {
  const settingsUrl = new URL('/auth/v1/settings', apiUrl)
  settingsUrl.searchParams.set('audit', String(Date.now()))
  const response = await fetch(settingsUrl, {
    cache: 'no-store', headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(15000),
  })
  const data = response.ok ? await response.json() : {}
  save('hosted-signup-status.json', { checkedAt: new Date().toISOString(), status: response.status, disableSignup: data.disable_signup ?? null, emailProviderEnabled: data.external?.email ?? null })
  console.log(`Hosted Auth settings: HTTP ${response.status}; disable_signup=${data.disable_signup ?? 'unverified'}.`)
} catch {
  save('hosted-signup-status.json', { status: 'unavailable', disableSignup: null })
  console.log('Hosted Auth settings unavailable.')
}
