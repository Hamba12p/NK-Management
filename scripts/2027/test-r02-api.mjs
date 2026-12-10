// Real local PostgREST with synthetic JWTs. No hosted requests or Auth service.
import assert from 'node:assert/strict'
import { randomBytes, createHmac, randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { sql } from './local-db.mjs'

const folder = join(process.env.LOCALAPPDATA, 'NK-Management-tests')
const { snapshot: database } = JSON.parse(readFileSync(join(folder, 'r02-databases.json'), 'utf8'))
const secret = randomBytes(48).toString('hex')
const quote = value => "'" + String(value).replaceAll("'", "''") + "'"
sql(database, `create or replace function auth.uid() returns uuid language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid $$;
  do $$ begin if not exists(select from pg_roles where rolname='r02_authenticator') then create role r02_authenticator login noinherit; end if; end $$;
  grant anon,authenticated,service_role to r02_authenticator;`)
function token(role, sub) {
  const payload = [ { alg: 'HS256', typ: 'JWT' }, { role, sub, exp: Math.floor(Date.now() / 1000) + 600 } ]
    .map(value => Buffer.from(JSON.stringify(value)).toString('base64url')).join('.')
  return payload + '.' + createHmac('sha256', secret).update(payload).digest('base64url')
}
const env = { ...process.env }
for (const key of Object.keys(env)) if (key.startsWith('PGRST_') || key.startsWith('PG')) delete env[key]
Object.assign(env, {
  PGRST_DB_URI: `postgresql://r02_authenticator@127.0.0.1:55439/${database}`,
  PGRST_DB_SCHEMAS: 'public', PGRST_DB_ANON_ROLE: 'anon', PGRST_JWT_SECRET: secret,
  PGRST_SERVER_HOST: '127.0.0.1', PGRST_SERVER_PORT: '55441', PGRST_LOG_LEVEL: 'crit',
})
const server = spawn(join(folder, 'postgrest-16.8', 'postgrest.exe'), [], { env, windowsHide: true, stdio: ['ignore','ignore','pipe'] })
let serverError = ''
server.stderr.on('data', data => { serverError += data.toString() })
const results = []
async function request(path, jwt, method = 'GET', body) {
  return fetch(`http://127.0.0.1:55441/${path}`, { method, headers: {
    ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}), 'Content-Type': 'application/json', Prefer: 'return=representation,resolution=merge-duplicates',
  }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10000) })
}
try {
  let ready = false
  for (let i = 0; i < 40; i++) {
    if (server.exitCode !== null) throw new Error('Local PostgREST stopped: ' + serverError.slice(0, 400))
    try { const response = await request(''); if (response.status === 200) { ready = true; break } } catch { /* local startup */ }
    await new Promise(resolve => setTimeout(resolve, 250))
  }
  assert.ok(ready, 'Local PostgREST did not become ready')
  for (const role of ['admin','manager','dpo','volunteer','volunteer_senior','volunteer_lead','intern','board_advisor']) {
    const id = randomUUID()
    sql(database, `insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data) values(${quote(id)},${quote(id+'@example.invalid')},'{"full_name":"API Synthetic"}',${quote(JSON.stringify({ staffhub_role: role }))});
      update public.profiles set intern_access_enabled=true,access_starts_on=current_date-1,must_change_password=false where id=${quote(id)};`)
    const jwt = token('authenticated', id)
    const read = await request(`profiles?id=eq.${id}&select=id,role`, jwt)
    assert.equal(read.status, 200, `${role} own-profile read`)
    assert.equal((await read.json())[0]?.role, role)
    const attempted = role === 'admin' ? 'manager' : 'admin'
    const update = await request(`profiles?id=eq.${id}`, jwt, 'PATCH', { role: attempted })
    if (role === 'admin') assert.equal(update.status, 200)
    else {
      assert.ok([400,401,403].includes(update.status), `${role} self-escalation status ${update.status}`)
      assert.equal(sql(database, `select role from public.profiles where id=${quote(id)};`).stdout.trim(), role)
    }
    const rpc = await request('rpc/handle_new_user', jwt, 'POST', {})
    assert.ok([400,401,403,404].includes(rpc.status), 'Trigger callable through Data API')
    results.push({ role, ownProfileRead: read.status, roleChange: update.status, triggerRpc: rpc.status, result: 'PASS' })
  }
  const anon = await request('profiles?select=id&limit=1')
  assert.ok([401,403].includes(anon.status))
  const target = randomUUID()
  sql(database, `insert into auth.users(id,email,raw_user_meta_data) values(${quote(target)},${quote(target+'@example.invalid')},'{"role":"admin","full_name":"API Seed"}');`)
  const service = await request('profiles?on_conflict=id', token('service_role'), 'POST', { id: target, full_name: 'API Seed', role: 'manager' })
  assert.ok([200,201].includes(service.status), 'Trusted seed-style upsert failed')
  assert.equal(sql(database, `select role from public.profiles where id=${quote(target)};`).stdout.trim(), 'manager')
  results.push({ anonymousProfileRead: anon.status, trustedServiceUpsert: service.status, result: 'PASS' })
  writeFileSync('artifacts/2027-upgrade/r02/data-api-results.json', JSON.stringify({
    engine: 'PostgREST 16.8 on native PostgreSQL 18', scope: 'profiles/trigger RPC, all 8 schema roles; synthetic JWTs; no GoTrue Auth service or hosted mutations', results,
  }, null, 2) + '\n')
  console.log(JSON.stringify(results, null, 2))
} finally {
  if (server.exitCode === null) { server.kill(); await once(server, 'exit') }
}
