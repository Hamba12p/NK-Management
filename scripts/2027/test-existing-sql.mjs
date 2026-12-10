import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { sql } from './local-db.mjs'

const { empty } = JSON.parse(readFileSync(join(process.env.LOCALAPPDATA, 'NK-Management-tests', 'r02-databases.json'), 'utf8'))
if (!/^nk_r02_empty_[a-z0-9]+$/.test(empty)) throw new Error('Expected a disposable repository-schema database')
const database = `nk_r02_regression_${Date.now().toString(36)}`
sql('postgres', `create database ${database} template ${empty};`)
// This new clone contains synthetic test accounts only. Keep curriculum seeds.
sql(database, 'truncate auth.users cascade;')
const results = []
const oldSource = readFileSync('supabase/migrations/20261015120000_intern_access.sql', 'utf8')
const oldTrigger = oldSource.match(/create or replace function public\.handle_new_user\(\)[\s\S]*?\$\$;/i)?.[0]
if (!oldTrigger) throw new Error('Historical signup function not found')
const migration = readdirSync('supabase/migrations').find(file => file.endsWith('_r02_trusted_signup_roles.sql'))
for (const file of ['hub_teaching.sql', 'intern_access.sql']) {
  for (const phase of ['before', 'after']) {
    sql(database, phase === 'before' ? oldTrigger : readFileSync(`supabase/migrations/${migration}`, 'utf8'))
    const result = sql(database, readFileSync(`supabase/tests/${file}`, 'utf8'), { allowFailure: true })
    results.push({ file, phase, result: result.status === 0 ? 'PASS' : 'FAIL', error: result.status === 0 ? null : result.stderr.split('\n').find(line => line.startsWith('ERROR:')) })
  }
}
writeFileSync('artifacts/2027-upgrade/r02/existing-sql-results.json', JSON.stringify(results, null, 2) + '\n')
console.log(JSON.stringify(results, null, 2))
if (results.some(result => result.result === 'FAIL')) process.exitCode = 1
