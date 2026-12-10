import test from 'node:test'
import assert from 'node:assert/strict'
import { provisionUser, trustedAccountMetadata } from '../scripts/lib/provision-user.mjs'

const member = { name: 'Synthetic Person', email: 'synthetic@example.invalid', role: 'manager', jobTitle: 'Synthetic role', tag: 'SP', color: 'burgundy', accountType: 'person' }
function client(fail = '') {
  const calls = []
  return { calls, auth: { admin: {
    async createUser(input) { calls.push(['create', input]); return fail === 'auth' ? { error: new Error('Synthetic auth failure') } : { data: { user: { id: 'synthetic-user' } } } },
    async updateUserById(id, input) { calls.push(['update', input]); return { data: { user: { id } } } },
  } }, from(table) { assert.equal(table, 'profiles'); return { async upsert(row, options) {
    calls.push(['profile', row, options]); return { error: fail === 'profile' ? new Error('Synthetic profile failure') : null }
  } } } }
}

test('administrative metadata keeps privileges out of user-editable fields', () => {
  for (const role of ['admin','manager','dpo','volunteer','volunteer_senior','volunteer_lead','intern','board_advisor']) {
    const metadata = trustedAccountMetadata(role, { full_name: 'Synthetic', role: 'admin', app_metadata: {}, staffhub_role: 'admin' })
    assert.deepEqual(metadata, { user_metadata: { full_name: 'Synthetic' }, app_metadata: { staffhub_role: role } })
  }
  assert.throws(() => trustedAccountMetadata('unknown', {}), /Unsupported/)
})

test('new seed users get trusted initial roles then the existing profile upsert', async () => {
  const api = client()
  await provisionUser(api, new Map(), member, 'synthetic-test-only')
  assert.deepEqual(api.calls.map(call => call[0]), ['create','profile'])
  assert.equal(api.calls[0][1].app_metadata.staffhub_role, 'manager')
  assert.equal(api.calls[0][1].user_metadata.role, undefined)
  assert.equal(api.calls[1][1].role, 'manager')
  assert.equal(api.calls[1][1].id, 'synthetic-user')
  assert.deepEqual(api.calls[1][2], { onConflict: 'id' })
})

test('seed reruns retain account IDs and non-board passwords; board password follows configuration', async () => {
  for (const board of [false, true]) {
    const api = client()
    await provisionUser(api, new Map([[member.email, { id: 'existing-id' }]]), { ...member, board }, 'synthetic-test-only')
    assert.equal(api.calls[0][0], 'update')
    assert.equal(Object.hasOwn(api.calls[0][1], 'password'), board)
    assert.equal(api.calls[1][1].id, 'existing-id')
  }
})

test('legacy email migration preserves identity and rejects duplicate identities before writes', async () => {
  const api = client()
  const legacy = { ...member, legacyEmail: 'legacy@example.invalid' }
  await provisionUser(api, new Map([[legacy.legacyEmail, { id: 'legacy-id' }]]), legacy, 'synthetic-test-only')
  assert.equal(api.calls[1][1].id, 'legacy-id')
  const blocked = client()
  await assert.rejects(provisionUser(blocked, new Map([[legacy.email, { id: 'a' }], [legacy.legacyEmail, { id: 'b' }]]), legacy, 'synthetic-test-only'), /different account/)
  assert.equal(blocked.calls.length, 0)
})

test('seed errors propagate and Auth failure prevents a profile write', async () => {
  const authFailure = client('auth')
  await assert.rejects(provisionUser(authFailure, new Map(), member, 'synthetic-test-only'), /auth failure/)
  assert.equal(authFailure.calls.length, 1)
  await assert.rejects(provisionUser(client('profile'), new Map(), member, 'synthetic-test-only'), /profile failure/)
})
