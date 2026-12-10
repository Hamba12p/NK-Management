// Schema only, read-only remote connection. Never copies application rows.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { sanitiseSchema } from './sanitise-schema.mjs'

process.loadEnvFile('.env.local')
const ref = readFileSync('supabase/.temp/project-ref', 'utf8').trim()
const url = new URL(readFileSync('supabase/.temp/pooler-url', 'utf8').trim())
if (new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname !== `${ref}.supabase.co`
  || !decodeURIComponent(url.username).includes(ref)) throw new Error('Linked project mismatch')
const folder = join(process.env.LOCALAPPDATA, 'NK-Management-tests')
mkdirSync(folder, { recursive: true })
const path = join(folder, 'r02-public-schema.sql')
const connection = ['-h', url.hostname, '-p', url.port || '5432', '-U', decodeURIComponent(url.username), '-d', url.pathname.slice(1)]
const env = { ...process.env, PGPASSWORD: process.env.SUPABASE_DB_PASSWORD, PGCONNECT_TIMEOUT: '15', PGOPTIONS: '-c default_transaction_read_only=on' }
const dump = spawnSync('pg_dump', [...connection, '-w', '--schema-only', '--schema=public', '--schema=hub_private', '--no-owner', '--no-privileges'], { env, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024, timeout: 120000, windowsHide: true })
if (dump.status !== 0) throw new Error(`Read-only schema capture failed (${dump.error?.code || dump.status}); connection details suppressed`)
writeFileSync(path, sanitiseSchema(dump.stdout))
const trigger = spawnSync('psql', [...connection, '-X', '-w', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1'], {
  input: "select pg_get_triggerdef(oid) || ';' from pg_trigger where tgrelid='auth.users'::regclass and not tgisinternal and tgfoid='public.handle_new_user()'::regprocedure;",
  env, encoding: 'utf8', timeout: 30000, windowsHide: true,
})
if (trigger.status !== 0 || !trigger.stdout.trim()) throw new Error('Auth trigger schema capture failed')
writeFileSync(join(folder, 'r02-auth-trigger.sql'), trigger.stdout.trim() + '\n')
mkdirSync('artifacts/2027-upgrade/r02', { recursive: true })
writeFileSync('artifacts/2027-upgrade/r02/schema-snapshot.json', JSON.stringify({
  capturedAt: new Date().toISOString(), scope: 'public and hub_private schemas plus signup trigger definition; no data; no grants',
  sha256: createHash('sha256').update(readFileSync(path)).digest('hex'),
  location: '%LOCALAPPDATA%/NK-Management-tests/r02-public-schema.sql',
  excluded: ['Hosted outbound HTTP webhook, including its arguments'],
}, null, 2) + '\n')
console.log('Read-only schema snapshot captured outside the repository; no data copied.')
