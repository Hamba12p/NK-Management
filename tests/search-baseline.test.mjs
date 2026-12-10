import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dashboardResourceHref } from '../src/lib/team-chat.ts'

test('search record destinations preserve established resource links', () => {
  const expected = {
    document: '/dashboard/documents?document=', workspace: '/dashboard/workspace?document=',
    task: '/dashboard/workspace?task=', meeting: '/dashboard/meetings?meeting=', announcement: '/dashboard/announcements?announcement=',
  }
  for (const [kind, prefix] of Object.entries(expected)) assert.equal(dashboardResourceHref(kind, 'id /?'), prefix + 'id%20%2F%3F')
})

test('baseline search source is captured before its interface changes', () => {
  const record = JSON.parse(readFileSync('artifacts/2027-upgrade/search/characterisation.json','utf8'))
  assert.deepEqual(record.tables, ['documents','workspace_docs','tasks','meetings','announcements'])
  assert.equal(record.limitPerTable,5)
  assert.equal(record.minimumCharacters,2)
  assert.equal(record.debounceMs,250)
})
