// Replay into the explicitly disposable local database only. No hosted credentials.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
const args = ['-X','-w','-h','127.0.0.1','-p','55439','-U','postgres','-v','ON_ERROR_STOP=1']
const database = process.env.NK_HUB_TEST_DB || 'nk_hub_review'
if (!/^nk_hub_[a-z0-9_]+$/.test(database)) throw new Error('Disposable test database name required')
function run(sql, db=database) {
  const r=spawnSync('psql',[...args,'-d',db],{input:sql,encoding:'utf8',maxBuffer:20*1024*1024})
  if(r.status!==0) throw new Error(r.stderr)
  return r.stdout
}
if(process.argv.includes('--bootstrap') || process.argv.includes('--resume')) {
 if(process.argv.includes('--bootstrap')) {
  run(`create database ${database};`, 'postgres')
  run(readFileSync('supabase/tests/me_bootstrap.sql','utf8')+'\nalter table auth.users add column deleted_at timestamptz, add column banned_until timestamptz;\n')
 }
  for(const file of readdirSync('supabase/migrations').filter(f=>f.endsWith('.sql')).sort()) {
    if(process.argv.includes('--resume') && file < '20261026115500') continue
    let sql=readFileSync(`supabase/migrations/${file}`,'utf8')
    // Existing production-only identity backfill cannot run on an empty test DB.
    if(file === '20261026115500_obx_profile_link_schema.sql') sql=sql.split('do $$')[0]
    try { run(sql); console.log('Applied',file) }
    catch(e){ console.error('Failed migration',file);throw e }
  }
}
if(process.argv.includes('--test')) {
  const result=run(readFileSync('supabase/tests/hub_teaching.sql','utf8'))
  writeFileSync('artifacts/hub-upgrade/database-tests.txt',result)
  console.log(result)
}
