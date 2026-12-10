// Loopback-only, synthetic visual fixture. Not Auth, RLS or production evidence.
import http from 'node:http'
const stamp = '2026-12-10T09:00:00.000Z'
export const fixtureIds = {
  admin: '97000000-0000-4000-8000-000000000001', volunteer: '97000000-0000-4000-8000-000000000002',
  class: '97000000-0000-4000-8000-000000000010', session: '97000000-0000-4000-8000-000000000011',
  programme: '97000000-0000-4000-8000-000000000012', lesson: '97000000-0000-4000-8000-000000000013',
  event: '97000000-0000-4000-8000-000000000014', program: '97000000-0000-4000-8000-000000000015',
  document: '97000000-0000-4000-8000-000000000016',
}
export function fixtureSession(role) {
  const id = fixtureIds[role]
  const expiry = Math.floor(Date.now()/1000)+7200
  const user = { id, email: `${role}@example.invalid`, aud: 'authenticated', role: 'authenticated', user_metadata: {}, app_metadata: { provider: 'email' }, created_at: stamp }
  const token = [ {alg:'HS256',typ:'JWT'}, {sub:id,role:'authenticated',aud:'authenticated',exp:expiry}, 'synthetic-only' ].map(value => Buffer.from(typeof value === 'string' ? value : JSON.stringify(value)).toString('base64url')).join('.')
  return { access_token: token, refresh_token: 'synthetic-only', token_type: 'bearer', expires_in:7200, expires_at:expiry, user }
}
const profiles = ['admin','volunteer'].map(role => ({id:fixtureIds[role],role,email:`${role}@example.invalid`,full_name:`Synthetic ${role}`,display_tag:role==='admin'?'SA':'SV',display_color:'burgundy',account_type:'person',is_founder:false,created_at:stamp}))
const tables = {
  profiles,
  user_preferences: profiles.map(p=>({profile_id:p.id,dark_mode:false,email_digest:false,notifications_enabled:true})),
  notification_settings: profiles.map(p=>({user_id:p.id,banner_snoozed_until:'2099-01-01T00:00:00Z',uploads_enabled:true,assignments_enabled:true,comments_enabled:true,enrolments_enabled:true})),
  hub_programmes:[{id:fixtureIds.programme,code:'ENTRY',title:'Synthetic computer curriculum',level:'entry',session_count:15,meeting_days:[1,2,4],learners_per_computer:2,final_outcome:'Create a document',rhythm:'10, 20, 60, 25 and 5 minutes'}],
  hub_lessons:[{id:fixtureIds.lesson,programme_id:fixtureIds.programme,title:'Synthetic first lesson',theme:'Getting started',content:'Synthetic lesson content.',sequence:1,week_number:1}],
  hub_classes:[{id:fixtureIds.class,name:'Synthetic Entry class',status:'open_for_enrolment',programme_id:fixtureIds.programme,start_date:'2027-01-04',meeting_days:[1,2,4],start_time:'09:00',end_time:'11:00',capacity:20,closed_dates:[],created_at:stamp}],
  hub_class_sessions:[{id:fixtureIds.session,class_id:fixtureIds.class,lesson_id:fixtureIds.lesson,event_id:fixtureIds.event,status:'scheduled',week_number:1,session_number:1}],
  events:[{id:fixtureIds.event,name:'Synthetic teaching session',starts_at:'2027-01-04T06:00:00Z',ends_at:'2027-01-04T08:00:00Z',status:'scheduled',location:'Synthetic room'}],
  hub_session_assignments:[{session_id:fixtureIds.session,volunteer_profile_id:fixtureIds.volunteer,volunteer_name:'Synthetic volunteer'}],
  programs:[{id:fixtureIds.program,name:'Synthetic community programme',description:'Synthetic reporting fixture.',status:'active',start_date:'2027-01-04',created_at:stamp,deleted_at:null}],
  documents:[{id:fixtureIds.document,name:'Synthetic handbook',description:'Synthetic document',file_path:'synthetic/handbook.txt',mime_type:'text/plain',file_size:12,category:'general',visibility:'standard',uploaded_by:fixtureIds.admin,created_at:stamp,deleted_at:null,profiles:profiles[0]}],
}
function matches(row, params) {
  return [...params].every(([key,value])=>{
    if(key==='or'){
      const clauses=[...value.matchAll(/([a-z_]+)\.(ilike|imatch)\."((?:\\.|[^"])*)"/g)]
      if(clauses.length)return clauses.some(([,field,operator,pattern])=>{
        const decoded=JSON.parse('"'+pattern+'"')
        if(operator==='imatch')return new RegExp(decoded,'i').test(String(row[field]||''))
        return String(row[field]||'').toLowerCase().includes(decoded.slice(1,-1).replace(/\\([%_*\\])/g,'$1').toLowerCase())
      })
    }
    if (['select','order','limit','offset','or','on_conflict'].includes(key)) return true
    if(value.startsWith('eq.'))return String(row[key])===value.slice(3)
    if(value==='is.null')return row[key]==null
    if(value.startsWith('in.('))return value.slice(4,-1).split(',').includes(String(row[key]))
    if(value.startsWith('ilike.'))return String(row[key]||'').toLowerCase().includes(value.slice(6).replaceAll('%','').toLowerCase())
    return true
  })
}
if (process.argv[1]?.replaceAll('\\','/').endsWith('/search-ui-fixture.mjs')) {
  http.createServer(async(req,res)=>{
    res.setHeader('Access-Control-Allow-Origin','http://127.0.0.1:3123')
    res.setHeader('Access-Control-Allow-Headers','*');res.setHeader('Access-Control-Allow-Methods','GET,HEAD,POST,OPTIONS')
    res.setHeader('Access-Control-Expose-Headers','Content-Range');res.setHeader('Cache-Control','no-store')
    const send=(data,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(req.method==='HEAD'?undefined:JSON.stringify(data))}
    if(req.method==='OPTIONS'){res.writeHead(204);res.end();return}
    let uid
    try { uid=JSON.parse(Buffer.from(req.headers.authorization?.split('.')[1]||'', 'base64url').toString()).sub } catch { /* not a fixture session */ }
    const role=uid===fixtureIds.admin?'admin':uid===fixtureIds.volunteer?'volunteer':null
    const url=new URL(req.url,'http://127.0.0.1:55440')
    if(!role){send({message:'Synthetic session required'},401);return}
    if(url.pathname==='/auth/v1/user'){send(fixtureSession(role).user);return}
    if(url.pathname.includes('/rpc/')) {
      const name=url.pathname.split('/').at(-1)
      send(name==='hub_teaching_access'?true:[]);return
    }
    if(url.pathname.startsWith('/rest/v1/')) {
      if(!['GET','HEAD'].includes(req.method)){send({message:'Read-only UI fixture'},405);return}
      const table=url.pathname.split('/').at(-1)
      let rows=(tables[table]||[]).filter(row=>matches(row,url.searchParams))
      const total=rows.length, offset=Number(url.searchParams.get('offset')||0),limit=Number(url.searchParams.get('limit')||1000)
      rows=rows.slice(offset,offset+limit)
      res.setHeader('Content-Range',total?`${offset}-${offset+rows.length-1}/${total}`:'*/0')
      if(req.headers.accept?.includes('vnd.pgrst.object'))send(rows[0]||null)
      else send(rows)
      return
    }
    send({message:'Unavailable in synthetic fixture'},404)
  }).listen(55440,'127.0.0.1',()=>console.log('Synthetic visual fixture ready on 127.0.0.1:55440'))
}
