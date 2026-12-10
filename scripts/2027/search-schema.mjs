import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { sql } from './local-db.mjs'
const { snapshot }=JSON.parse(readFileSync(join(process.env.LOCALAPPDATA,'NK-Management-tests','r02-databases.json'),'utf8'))
const result=sql(snapshot,"select jsonb_object_agg(table_name,cols) from(select table_name,jsonb_agg(column_name order by ordinal_position) cols from information_schema.columns where table_schema='public' group by table_name)t;")
writeFileSync('artifacts/2027-upgrade/search/schema-columns.json',JSON.stringify(JSON.parse(result.stdout),null,2)+'\n')
console.log('Local schema column inventory recorded; no data queried.')
