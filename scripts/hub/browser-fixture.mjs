// Local-only HTTP adapter for browser QA against the disposable PostgreSQL DB.
// This is NOT Supabase/PostgREST emulation for production acceptance or deployment.
import http from 'node:http'
import { spawnSync } from 'node:child_process'
const manager='92000000-0000-4000-8000-000000000001'
const teacher='92000000-0000-4000-8000-000000000002'
const support='92000000-0000-4000-8000-000000000003'
const quote=v=>`'${String(v).replaceAll("'","''")}'`
function sql(query,uid){
 const input=uid?`begin;set local role authenticated;select set_config('request.jwt.claim.sub',${quote(uid)},true);${query};rollback;`:query
 const result=spawnSync('psql',['-X','-q','-t','-A','-w','-h','127.0.0.1','-p','55439','-U','postgres','-d','nk_hub_review','-v','ON_ERROR_STOP=1'],{input,encoding:'utf8',maxBuffer:10*1024*1024})
 if(result.status!==0)throw new Error(result.stderr)
 return result.stdout.trim().split('\n').filter(Boolean).at(-1)
}
function mutate(query,uid){
 const result=spawnSync('psql',['-X','-q','-t','-A','-w','-h','127.0.0.1','-p','55439','-U','postgres','-d','nk_hub_review','-v','ON_ERROR_STOP=1'],{input:`begin;set local role authenticated;select set_config('request.jwt.claim.sub',${quote(uid)},true);${query};commit;`,encoding:'utf8'})
 if(result.status!==0)throw new Error(result.stderr)
 return result.stdout.trim().split('\n').filter(Boolean).at(-1)
}
sql(`insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data) values
('${manager}','qa-manager@example.invalid','{"full_name":"QA Manager","role":"manager"}','{"staffhub_role":"manager"}'),
('${teacher}','qa-teacher@example.invalid','{"full_name":"QA Teacher","role":"volunteer"}','{"staffhub_role":"volunteer"}'),
('${support}','qa-support@example.invalid','{"full_name":"QA Support","role":"volunteer_senior"}','{"staffhub_role":"volunteer_senior"}') on conflict do nothing;
insert into public.equipment(asset_tag,name,status,is_computer,updated_by) select 'QA-PC-'||n,'Computer','working',true,'${manager}' from generate_series(1,3) n where not exists(select 1 from public.equipment where asset_tag='QA-PC-'||n);
update public.notification_settings set banner_snoozed_until=now()+interval '30 days';`)
const tables=new Set(['profiles','hub_programmes','hub_lessons','hub_classes','hub_class_sessions','hub_session_assignments','hub_session_support','equipment','volunteer_profiles','learner_enrolments','learners','learner_attendance','hub_task_progress','learner_progress','hub_learner_registration','learner_guardian_contacts','events','notifications','notification_settings','user_preferences','workspace_docs','volunteer_hours','announcements','activity_log'])
const rpcs=new Set(['create_hub_class','register_hub_learner','set_hub_enrolment','assign_hub_sessions','manage_hub_session','hub_teaching_access'])
const ident=value=>{if(!/^[a-z_][a-z0-9_]*$/.test(value))throw new Error('Invalid identifier');return `"${value}"`}
const server=http.createServer(async(req,res)=>{
 res.setHeader('Access-Control-Allow-Origin','http://127.0.0.1:3100');res.setHeader('Access-Control-Allow-Headers','*');res.setHeader('Access-Control-Allow-Methods','GET,POST,PATCH,DELETE,OPTIONS');res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store')
 if(req.method==='OPTIONS'){res.end();return}
 const send=(value,status=200)=>{res.statusCode=status;res.end(JSON.stringify(value))}
 try{
  const url=new URL(req.url,'http://127.0.0.1:55440');const token=req.headers.authorization?.replace(/^Bearer /,'')
  let uid
  try{uid=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString()).sub}catch{}
  if(![manager,teacher,support].includes(uid)){send({message:'Fixture session required'},401);return}
  if(url.pathname==='/auth/v1/user'){send({id:uid,aud:'authenticated',role:'authenticated',email:uid===manager?'qa-manager@example.invalid':'qa-teacher@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'});return}
  let raw='';for await(const chunk of req)raw+=chunk;const body=raw?JSON.parse(raw):null
  const name=url.pathname.split('/').at(-1)
  if(url.pathname.includes('/rpc/')){
   if(name==='chat_unread_counts'){send([]);return}
   if(!rpcs.has(name)){send([]);return}
   const query=`select to_json(public.${ident(name)}(${name==='hub_teaching_access'?'':quote(JSON.stringify(body.p))+'::jsonb'}))`
   send(JSON.parse(name==='hub_teaching_access'?sql(query,uid):mutate(query,uid)));return
  }
  if(!tables.has(name)){send([]);return}
  const filters=[]
  for(const [key,val] of url.searchParams){
   if(['select','order','limit','offset','on_conflict'].includes(key))continue
   if(val.startsWith('eq.'))filters.push(`${ident(key)}=${quote(val.slice(3))}`)
   else if(val.startsWith('in.('))filters.push(`${ident(key)} in (${val.slice(4,-1).split(',').map(quote).join(',')})`)
   else if(val==='is.null')filters.push(`${ident(key)} is null`)
  }
  const where=filters.length?' where '+filters.join(' and '):''
  if(req.method==='PATCH'){
   const set=Object.entries(body).map(([k,v])=>`${ident(k)}=${v===null?'null':quote(typeof v==='object'?JSON.stringify(v):v)}`).join(',')
   send(JSON.parse(mutate(`with changed as(update public.${ident(name)} set ${set}${where} returning *) select coalesce(jsonb_agg(changed),'[]') from changed`,uid)));return
  }
  if(req.method==='POST'){
   const records=Array.isArray(body)?body:[body];const keys=Object.keys(records[0]);const values=records.map(r=>'('+keys.map(k=>r[k]===null?'null':quote(typeof r[k]==='object'?JSON.stringify(r[k]):r[k])).join(',')+')').join(',')
   const conflict=url.searchParams.get('on_conflict')
   const upsert=conflict?` on conflict(${conflict.split(',').map(ident).join(',')}) do update set ${keys.filter(k=>!conflict.split(',').includes(k)).map(k=>`${ident(k)}=excluded.${ident(k)}`).join(',')}`:''
   send(JSON.parse(mutate(`with changed as(insert into public.${ident(name)}(${keys.map(ident).join(',')}) values ${values}${upsert} returning *) select coalesce(jsonb_agg(changed),'[]') from changed`,uid)));return
  }
  let rows=JSON.parse(sql(`select coalesce(jsonb_agg(t),'[]') from(select * from public.${ident(name)}${where}) t`,uid))
  if(name==='volunteer_profiles'){
   const profiles=JSON.parse(sql('select coalesce(jsonb_agg(p),\'[]\') from public.profiles p',uid));rows=rows.map(v=>({...v,profiles:profiles.find(p=>p.id===v.profile_id)}))
  }
  if(name==='profiles' && url.searchParams.get('select')?.includes('volunteer_profiles')){
   const volunteers=JSON.parse(sql('select coalesce(jsonb_agg(v),\'[]\') from public.volunteer_profiles v',uid));rows=rows.map(p=>({...p,volunteer_profiles:volunteers.find(v=>v.profile_id===p.id)}))
  }
  const order=url.searchParams.get('order')?.split('.')[0];if(order)rows.sort((a,b)=>String(a[order]).localeCompare(String(b[order])))
  const single=req.headers.accept?.includes('vnd.pgrst.object')
  send(single?rows[0] || null:rows)
 }catch(error){send({message:error.message,code:'FIXTURE_SQL'},400)}
})
server.listen(55440,'127.0.0.1',()=>console.log('Local fixture API ready on 55440; disposable DB only.'))
