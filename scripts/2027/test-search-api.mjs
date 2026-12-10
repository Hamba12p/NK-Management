import assert from 'node:assert/strict'
import { createClient } from '@supabase/supabase-js'
import { randomBytes, createHmac, randomUUID } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { sql } from './local-db.mjs'
import { defaultSearchFilters, searchRecords, visibleSearchSources } from '../../src/lib/application-search.ts'

const folder=join(process.env.LOCALAPPDATA,'NK-Management-tests')
const {snapshot}=JSON.parse(readFileSync(join(folder,'r02-databases.json'),'utf8'))
assert.match(snapshot,/^nk_r02_snapshot_[a-z0-9]+$/)
const database=`nk_r02_search_${Date.now().toString(36)}`
sql('postgres',`create database ${database} template ${snapshot};`)
sql(database,'grant usage on schema hub_private to authenticated;')
const quote=value=>"'"+String(value).replaceAll("'","''")+"'"
const secret=randomBytes(48).toString('hex')
const env={...process.env}
for(const key of Object.keys(env))if(key.startsWith('PGRST_')||key.startsWith('PG'))delete env[key]
Object.assign(env,{PGRST_DB_URI:`postgresql://r02_authenticator@127.0.0.1:55439/${database}`,PGRST_DB_SCHEMAS:'public',PGRST_DB_ANON_ROLE:'anon',PGRST_JWT_SECRET:secret,PGRST_SERVER_HOST:'127.0.0.1',PGRST_SERVER_PORT:'55441',PGRST_LOG_LEVEL:'crit'})
const server=spawn(join(folder,'postgrest-16.8','postgrest.exe'),[],{env,windowsHide:true,stdio:'ignore'})
const results=[], httpErrors=[]
function clientFor(id){
  const payload=[{alg:'HS256',typ:'JWT'},{sub:id,role:'authenticated',exp:Math.floor(Date.now()/1000)+900}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')
  const token=payload+'.'+createHmac('sha256',secret).update(payload).digest('base64url')
  return createClient('http://127.0.0.1:55441','synthetic-only',{auth:{autoRefreshToken:false,persistSession:false},global:{headers:{Authorization:`Bearer ${token}`},fetch:async(input,options)=>{
    const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url)
    url.pathname=url.pathname.replace(/^\/rest\/v1/,'')
    const response=await fetch(url,options)
    if(!response.ok){const error=await response.clone().json();httpErrors.push({path:url.pathname,status:response.status,code:error.code,message:error.message})}
    return response
  }}})
}
try {
  let ready=false
  for(let i=0;i<40;i++){try{const response=await fetch('http://127.0.0.1:55441/');if(response.ok){ready=true;break}}catch{}await new Promise(resolve=>setTimeout(resolve,250))}
  assert(ready,'PostgREST did not start')
  let admin,adminId
  for(const role of ['admin','manager','dpo','volunteer','volunteer_senior','volunteer_lead','intern','board_advisor']){
    const id=randomUUID()
    sql(database,`insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data) values(${quote(id)},${quote(id+'@example.invalid')},'{"full_name":"Synthetic Search"}',${quote(JSON.stringify({staffhub_role:role}))}); update public.profiles set intern_access_enabled=true,access_starts_on=current_date-1,must_change_password=false where id=${quote(id)};`)
    const context={id,role,teaching_only:role.startsWith('volunteer'),intern_team_directory_enabled:true}
    const client=clientFor(id)
    const groups=await searchRecords(client,context,'Synthetic',defaultSearchFilters)
    assert.equal(groups.length,visibleSearchSources(context).length)
    const failed=groups.filter(g=>g.error)
    assert.deepEqual(failed.map(g=>g.sourceId),[],JSON.stringify({role,httpErrors}))
    results.push({role,sourceQueries:groups.length,result:'PASS'})
    if(role==='volunteer_lead'){
      const groups=await searchRecords(client,{...context,teaching_only:false},'Synthetic',defaultSearchFilters)
      assert.deepEqual(groups.filter(g=>g.error).map(g=>g.sourceId),[],JSON.stringify(httpErrors))
      results.push({role:'volunteer_lead_representative',sourceQueries:groups.length,result:'PASS'})
    }
    if(role==='admin'){admin=client;adminId=id}
  }
  sql(database,`insert into public.documents(name,file_path,file_size,mime_type,category,uploaded_by)
    select 'Search sample '||lpad(n::text,4,'0'),'synthetic/'||n||'.txt',10,'text/plain','general',${quote(adminId)} from generate_series(1,1005) n;
    insert into public.documents(name,file_path,file_size,mime_type,category,uploaded_by) values
    ('Search literal 100% A_B (*)','synthetic/literal.txt',10,'text/plain','policy',${quote(adminId)}),
    ('Search literal 1000 AXB plain','synthetic/control.txt',10,'text/plain','general',${quote(adminId)});`)
  const ctx={id:adminId,role:'admin',teaching_only:false}
  const filtered={...defaultSearchFilters,category:'documents',scope:'records'}
  for(const [query,count] of [['100%',1],['A_B',1],['(*)',1],['"),id.not.is.null',0]]){
    const result=await searchRecords(admin,ctx,query,filtered)
    assert(!result[0].error,JSON.stringify(httpErrors))
    assert.equal(result[0].items.length,count,`Literal query ${query}`)
  }
  const last=await searchRecords(admin,ctx,'Search sample',{...filtered,page:50,sort:'name'})
  assert.equal(last[0].items.length,5);assert.equal(last[0].hasMore,false)
  const category=await searchRecords(admin,ctx,'Search literal',{...filtered,facet:'policy',mine:true})
  assert.equal(category[0].items.length,1)
  results.push({pagination:'1,005 records; final page returns 5',literalQueries:4,documentCategoryAndOwner:'PASS'})
  writeFileSync('artifacts/2027-upgrade/search/data-api-results.json',JSON.stringify({evidence:'Native PostgreSQL 18 + PostgREST 16.8, synthetic data/JWTs, local schema copy only',results,httpErrors},null,2)+'\n')
  console.log(JSON.stringify(results,null,2))
}finally{if(server.exitCode===null){server.kill();await once(server,'exit')}}
