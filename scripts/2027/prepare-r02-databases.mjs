import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { sql } from './local-db.mjs'
import { sanitiseSchema } from './sanitise-schema.mjs'

const suffix = Date.now().toString(36)
const folder = join(process.env.LOCALAPPDATA, 'NK-Management-tests')
const snapshot = sanitiseSchema(readFileSync(join(folder, 'r02-public-schema.sql'), 'utf8'))
const authTrigger = readFileSync(join(folder, 'r02-auth-trigger.sql'), 'utf8')
const databases = { empty: `nk_r02_empty_${suffix}`, snapshot: `nk_r02_snapshot_${suffix}` }
const bootstrap = readFileSync('supabase/tests/me_bootstrap.sql', 'utf8')
  + '\nalter table auth.users add column deleted_at timestamptz, add column banned_until timestamptz;\n'
for (const database of Object.values(databases)) {
  sql('postgres', `create database ${database};`)
  sql(database, bootstrap)
}
const migrations = readdirSync('supabase/migrations').filter(file => file.endsWith('.sql') && !file.endsWith('_r02_trusted_signup_roles.sql')).sort()
for (const file of migrations) {
  let source = readFileSync(`supabase/migrations/${file}`, 'utf8')
  // Explicit test-only schema projection. Applied history stays unchanged.
  // The following production-person data repair cannot run on synthetic data.
  if (file === '20261026115500_obx_profile_link_schema.sql') source = source.split('do $$')[0]
  sql(databases.empty, source)
}
// The database template already provides public; retain it and its local grants.
sql(databases.snapshot, snapshot.replace('CREATE SCHEMA public;', 'CREATE SCHEMA IF NOT EXISTS public;'))
sql(databases.snapshot, authTrigger)
// Supabase service-role grants are platform-owned, not in the public schema dump.
for (const database of Object.values(databases)) {
  sql(database, 'grant usage on schema public,auth to service_role; grant all on all tables in schema public to service_role; grant all on all sequences in schema public to service_role;')
}
writeFileSync(join(folder, 'r02-databases.json'), JSON.stringify(databases, null, 2) + '\n')
writeFileSync('artifacts/2027-upgrade/r02/database-baselines.json', JSON.stringify({
  databases, nativePostgres: sql('postgres', 'show server_version;').stdout.trim(),
  empty: { migrationFiles: migrations.length, exception: '20261026115500: schema DDL only; named-person data repair omitted' },
  snapshot: { source: 'Read-only current hosted public and hub_private schemas; no data/grants/outbound webhook; test auth/storage primitives and local service grants' },
}, null, 2) + '\n')
console.log('Prepared fresh repository-schema and hosted-schema-copy databases on localhost:55439.')
