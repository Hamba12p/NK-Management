import assert from 'node:assert/strict'
import test from 'node:test'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { availableSearchCategories, canSearchPath, defaultSearchFilters, dynamicSearchRoutes, findSearchPages, recordSearchResult, searchPages, searchSources, searchRecords, sourceColumns, suggestSearchCategories, systemSearchRoutes, validateSearchFilters, visibleSearchSources } from '../src/lib/application-search.ts'

const admin={id:'synthetic-admin',role:'admin',teaching_only:false}
const teacher={id:'synthetic-volunteer',role:'volunteer',teaching_only:true}
function routes(path){return readdirSync(path,{withFileTypes:true}).flatMap(e=>e.isDirectory()?routes(join(path,e.name)):e.name==='page.tsx'?[path.replaceAll('\\','/').slice('src/app'.length)||'/']:[])}

test('every page route has a search destination, dynamic provider, or explicit system exclusion',()=>{
  const covered=new Set([...searchPages.map(p=>p.href.split('?')[0]),...Object.keys(dynamicSearchRoutes),...Object.keys(systemSearchRoutes)])
  assert.deepEqual(routes('src/app').filter(path=>!covered.has(path)),[])
  for(const source of Object.values(dynamicSearchRoutes))assert(searchSources.some(item=>item.id===source))
  assert.equal(new Set(searchPages.map(p=>p.id)).size,searchPages.length)
})

test('discovery respects all eight role boundaries, intern flag, teaching shell and unknown paths',()=>{
  for(const role of ['admin','manager','dpo','volunteer','volunteer_senior','volunteer_lead','intern','board_advisor']){
    const context={id:'synthetic',role,teaching_only:role.startsWith('volunteer')}
    assert.equal(canSearchPath(context,'/dashboard/future-private-tool'),false)
    assert.equal(canSearchPath(context,'/dashboard/classes/id/unknown'),false)
    for(const source of visibleSearchSources(context))assert(canSearchPath(context,source.href))
    assert.equal(canSearchPath(context,'/dashboard/dpo/requests'),['admin','dpo'].includes(role))
    assert.equal(canSearchPath(context,'/dashboard/me/risks'),['admin','board_advisor'].includes(role))
  }
  assert.equal(canSearchPath({role:'future_role'},'/dashboard'),false)
  assert.equal(canSearchPath({role:'intern'},'/dashboard/team'),false)
  assert.equal(canSearchPath({role:'intern',intern_team_directory_enabled:true},'/dashboard/team'),true)
  assert.equal(canSearchPath({role:'volunteer_lead',teaching_only:false},'/dashboard/workspace'),true)
  assert.equal(canSearchPath(teacher,'/dashboard/workspace'),false)
  assert(!availableSearchCategories(teacher).some(c=>['requests','equipment','team','learners'].includes(c.id)))
})

test('local keyword suggestions find tools without inventing new features',()=>{
  assert.equal(findSearchPages(admin,'roll call')[0]?.id,'sessions')
  assert.equal(findSearchPages(admin,'printer')[0]?.id,'equipment')
  assert(suggestSearchCategories(admin,'passport').some(c=>c.id==='onboarding'))
  assert(findSearchPages(admin,'password').some(p=>p.href==='/dashboard/settings?tab=password'))
  assert.equal(findSearchPages(teacher,'privacy').length,0)
})

test('record projections use real columns and exclude private learner and account fields',()=>{
  const columns=JSON.parse(readFileSync('artifacts/2027-upgrade/search/schema-columns.json','utf8'))
  for(const source of searchSources){
    if(source.rpc)continue
    for(const col of [...sourceColumns(source),...source.fields,source.date,source.owner,source.alwaysOwn,source.facet?.field].filter(Boolean)){
      if(col.includes('('))continue
      assert(columns[source.table].includes(col),`${source.id}.${col}`)
    }
    assert(!sourceColumns(source).some(col=>['guardian_contact','date_of_birth','requester','email','phone','details','raw_user_meta_data','access_expires_at'].includes(col)))
    assert(!['hub_learner_registration','learner_guardian_contacts'].includes(source.table))
  }
})

test('invalid or unsupported filters fail clearly instead of silently broadening results',()=>{
  const task=searchSources.find(s=>s.id==='tasks')
  assert.throws(()=>validateSearchFilters({...defaultSearchFilters,from:'2026-02-30'},task),/valid date/)
  assert.throws(()=>validateSearchFilters({...defaultSearchFilters,from:'2026-12-10',to:'2026-12-01'},task),/end date/)
  assert.throws(()=>validateSearchFilters({...defaultSearchFilters,status:'made-up'},task),/status/)
  assert.throws(()=>validateSearchFilters({...defaultSearchFilters,mine:true}),/My items/)
})

test('record links preserve resource selection and reject external notification destinations',()=>{
  const row={id:'id /?',title:'Synthetic',name:'Synthetic',body:'Synthetic',url:'https://outside.invalid',document_id:'document /?'}
  assert.equal(recordSearchResult(searchSources.find(s=>s.id==='documents'),row,admin).href,'/dashboard/documents?document=id%20%2F%3F')
  assert.equal(recordSearchResult(searchSources.find(s=>s.id==='comments'),row,admin).href,'/dashboard/workspace?document=document%20%2F%3F')
  for(const url of ['https://outside.invalid','//outside.invalid','/\\outside.invalid','/dashboard/dpo/requests'])assert.equal(recordSearchResult(searchSources.find(s=>s.id==='notifications'),{...row,url},teacher).href,'/dashboard/settings?tab=notifications')
})

function fakeClient(failTable) {
  const calls=[]
  const build=table=>{
    const call={table,ops:[]};calls.push(call)
    const proxy=new Proxy({}, {get(_,key){
      if(key==='then')return resolve=>resolve({data:table===failTable?null:Array.from({length:21},(_,i)=>({id:String(i),name:'Synthetic',title:'Synthetic',body:'Synthetic'})),error:table===failTable?{message:'Private raw database error'}:null})
      return (...args)=>{call.ops.push([key,...args]);return proxy}
    }})
    return proxy
  }
  return {calls,from:build,rpc:build}
}
test('search preserves successful sources on partial failure and uses bounded stable pages',async()=>{
  const client=fakeClient('documents')
  const result=await searchRecords(client,admin,'Synthetic',defaultSearchFilters)
  assert(result.find(r=>r.sourceId==='documents').error)
  assert.equal(result.find(r=>r.sourceId==='tasks').items.length,5)
  assert(result.find(r=>r.sourceId==='tasks').hasMore)
  assert(!JSON.stringify(result).includes('Private raw database error'))
  const taskClient=fakeClient()
  const page=await searchRecords(taskClient,admin,'Synthetic',{...defaultSearchFilters,category:'tasks',page:50,mine:true,status:'todo'})
  assert.equal(page[0].items.length,20)
  assert(taskClient.calls[0].ops.some(op=>op[0]==='range'&&op[1]===1000&&op[2]===1020))
  assert(taskClient.calls[0].ops.some(op=>op[0]==='eq'&&op[1]==='assignee_id'&&op[2]===admin.id))
  assert(taskClient.calls[0].ops.some(op=>op[0]==='order'&&op[1]==='id'))
})

test('short or page-only searches do not query records; notification queries always bind identity',async()=>{
  const client=fakeClient()
  assert.deepEqual(await searchRecords(client,admin,'a',defaultSearchFilters),[])
  assert.deepEqual(await searchRecords(client,admin,'Synthetic',{...defaultSearchFilters,scope:'pages'}),[])
  assert.equal(client.calls.length,0)
  await searchRecords(client,teacher,'',{...defaultSearchFilters,category:'notifications'})
  assert(client.calls[0].ops.some(op=>op[0]==='eq'&&op[1]==='recipient_id'&&op[2]===teacher.id))
})
