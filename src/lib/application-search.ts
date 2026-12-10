import type { SupabaseClient } from '@supabase/supabase-js'

export type SearchContext = { id?: string; role?: string; teaching_only?: boolean; intern_team_directory_enabled?: boolean }
export type SearchFilters = { category: string; scope: 'all' | 'pages' | 'records'; status: string; facet: string; from: string; to: string; mine: boolean; sort: 'relevance' | 'name' | 'newest'; page: number }
export const defaultSearchFilters: SearchFilters = { category: 'all', scope: 'all', status: '', facet: '', from: '', to: '', mine: false, sort: 'relevance', page: 0 }
const staff = ['admin','manager','dpo','volunteer','volunteer_senior','volunteer_lead','intern','board_advisor']
const teachers = ['admin','manager','volunteer','volunteer_senior','volunteer_lead']
const managers = ['admin','manager']
const compliance = ['admin','dpo']
const oversight = ['admin','board_advisor']
const volunteerRoles = ['volunteer','volunteer_senior','volunteer_lead']

// Discovery is deliberately fail-closed. Route protection and RLS remain the
// authority; this catalogue never changes either of them.
export function canSearchPath(context: SearchContext, href: string): boolean {
  const role = context.role || ''
  if (!staff.includes(role)) return false
  const path = href.split(/[?#]/)[0]
  if (['/obx','/obx/trail','/obx/badge'].includes(path)) return true
  const isClass = /^\/dashboard\/classes(?:\/[^/]+(?:\/attendance)?)?$/.test(path)
  if (context.teaching_only ?? volunteerRoles.includes(role)) return isClass || ['/dashboard/hub','/dashboard/settings'].includes(path)
  if (role === 'intern') return ['/dashboard','/dashboard/documents','/dashboard/workspace','/dashboard/meetings','/dashboard/chat','/dashboard/announcements','/dashboard/settings'].includes(path)
    || (path === '/dashboard/team' && context.intern_team_directory_enabled === true)
  if (isClass) return teachers.includes(role)
  if (/^\/dashboard\/me(?:\/(?:findings|risks|reports|programs(?:\/[^/]+)?|documents\/[^/]+))?$/.test(path)) return oversight.includes(role)
  if (['/dashboard/advanced','/dashboard/analytics'].includes(path)) return role === 'admin'
  if (['/dashboard/activity-log','/dashboard/dpo/register','/dashboard/dpo/requests','/dashboard/dpo/incidents'].includes(path)) return compliance.includes(role)
  if (path === '/dashboard/volunteers') return managers.includes(role)
  if (['/dashboard/learners','/dashboard/learners/completions','/dashboard/onboarding'].includes(path)) return ['admin','manager','dpo'].includes(role)
  if (path === '/dashboard/hub') return teachers.includes(role)
  if (['/dashboard/volunteer-profile','/dashboard/volunteer-hours'].includes(path)) return volunteerRoles.includes(role)
  if (path === '/dashboard/meetings') return ['admin','manager','dpo','board_advisor'].includes(role)
  return ['/dashboard','/dashboard/documents','/dashboard/workspace','/dashboard/announcements','/dashboard/settings','/dashboard/team','/dashboard/chat'].includes(path)
}

export const searchCategories = [
  ['home','Home and My Work','Work','today overview queue assigned'],
  ['documents','Documents','Work','files policies policy upload download pdf report templates'],
  ['workspace','Workspace documents','Work','draft editor writing save versions'],
  ['tasks','Tasks','Work','assignments todo deadlines due work'],
  ['comments','Comments','Work','mentions replies discussion'],
  ['attachments','Task attachments','Work','submissions evidence files'],
  ['meetings','Meetings and agenda','Work','minutes calendar agenda decisions'],
  ['announcements','Announcements','Work','news updates notices'],
  ['chat','Chat','Work','messages conversations direct team'],
  ['classes','Classes','Teaching','cohorts enrol enrollment schedule entry advanced'],
  ['sessions','Sessions and roll-call','Teaching','roll call rollcall attendance teaching lesson plan'],
  ['curriculum','Curriculum programmes','Teaching','syllabus curriculum entry web graphics'],
  ['lessons','Lessons','Teaching','topics lesson plans curriculum tasks'],
  ['learners','Learners','Teaching','students registration enrolment transfer journey progress'],
  ['equipment','Equipment','Teaching','printer computer keyboard monitor router inventory repair assets'],
  ['hub','Hub overview','Teaching','today timetable capacity lesson links'],
  ['team','Team directory','People','staff colleagues names people'],
  ['volunteers','Volunteer management','People','rotation instructor allocation network'],
  ['hours','Volunteer hours','People','time hours contribution log'],
  ['onboarding','Onboarding and OBX','People','passport induction badge volunteer roster consent'],
  ['programmes','M&E programmes','Reporting','programmes outcomes monitoring evaluation'],
  ['kpis','KPIs','Reporting','indicators targets measurements performance'],
  ['findings','Findings','Reporting','findings evaluation feedback audit'],
  ['risks','Risks','Reporting','risk mitigation likelihood impact'],
  ['reports','Board reports','Reporting','report export word docx board evidence'],
  ['analytics','Analytics','Reporting','statistics charts summary dashboard'],
  ['processing','Processing register','Data protection','privacy processing purpose register'],
  ['requests','Data subject requests','Data protection','privacy access deletion correction dsr'],
  ['incidents','Incident log','Data protection','breach incident containment'],
  ['activity','Activity log','Data protection','audit history actions activity'],
  ['history','Document history','Administration','restore recover versions history'],
  ['settings','Settings','Account','password profile creator tag colour preferences theme dark mode'],
  ['notifications','Notifications','Account','alerts push device notification inbox'],
].map(([id,label,section,keywords])=>({id,label,section,keywords}))

export type SearchPage = { id: string; label: string; href: string; category: string; keywords: string; description: string; roles?: readonly string[] }
function page(id: string, label: string, href: string, category: string, keywords = '', description = '', roles?: readonly string[]): SearchPage {
  return {id,label,href,category,keywords,description:description || `Open ${label.toLowerCase()}.`,roles}
}
export const searchPages: SearchPage[] = [
  page('home','Home and My Work','/dashboard','home','today personal queue assigned tasks mentions'),
  page('documents','Documents','/dashboard/documents','documents','files upload download policy report template meeting categories'),
  page('workspace','Workspace','/dashboard/workspace','workspace','draft documents editor writing save collaboration'),
  page('tasks','Tasks and assignments','/dashboard/workspace','tasks','todo deadlines assign complete','Open Workspace to manage tasks and assignments.'),
  page('comments','Comments and replies','/dashboard/workspace','comments','mentions discussion threads','Open a workspace document to read or add comments.'),
  page('attachments','Task submissions and attachments','/dashboard/workspace','attachments','evidence upload files complete','Open Workspace to review task attachments.'),
  page('meetings','Meetings','/dashboard/meetings','meetings','calendar schedule minutes'),
  page('agenda','Meeting agenda and minutes','/dashboard/meetings','meetings','agenda decisions action points presenters','Open a meeting to work on its agenda and minutes.'),
  page('announcements','Announcements','/dashboard/announcements','announcements','news updates pinned acknowledgement'),
  page('chat','Chat and conversations','/dashboard/chat','chat','messages direct team communication'),
  page('classes','Classes','/dashboard/classes','classes','cohort Entry Advanced enrolment'),
  page('create-class','Create a class','/dashboard/classes','classes','wizard curriculum schedule capacity','Open Classes, then choose Create a class.',managers),
  page('sessions','Roll-call and attendance','/dashboard/classes','sessions','roll call rollcall attendance session plan','Open an assigned session to take roll-call.'),
  page('curriculum','Curriculum library','/dashboard/classes','curriculum','syllabus teaching entry web graphics','Open Classes to find the curriculum library.',managers),
  page('lessons','Session plans and lessons','/dashboard/classes','lessons','lesson topics task rhythm','Open a teaching session to read its lesson plan.'),
  page('hub','Hub overview','/dashboard/hub','hub','today week timetable capacity'),
  page('equipment','Equipment log','/dashboard/hub','equipment','printer router computers monitor inventory repair asset tags','Open Hub overview, then Equipment log and existing lesson-plan tools.',managers),
  page('lesson-links','Existing lesson-plan links','/dashboard/hub','curriculum','workspace curriculum week documents','Open the existing lesson-plan tools in Hub overview.',managers),
  page('learners','Learners','/dashboard/learners','learners','students directory registration'),
  page('enrol','Enrol a learner','/dashboard/learners','learners','enrol enrollment enrolment register class seats','Open Learners, choose a learner and an open class.',managers),
  page('progress','Learner journey and progress','/dashboard/learners','learners','progress learning history attendance outcomes','Open a learner to view their learning journey.'),
  page('completions','Completed learners and print list','/dashboard/learners/completions','learners','completion print showcase acknowledgement'),
  page('team','Team directory','/dashboard/team','team','staff colleagues roles people'),
  page('volunteers','Volunteer network','/dashboard/volunteers','volunteers','volunteers profiles hours'),
  page('rotation','Teaching rotation','/dashboard/volunteers','volunteers','instructors supporting volunteers allocation fair rotation','Open Volunteers to review teaching rotation.',managers),
  page('volunteer-profile','My volunteer profile','/dashboard/volunteer-profile','volunteers','profile department skills'),
  page('hours','My volunteer hours','/dashboard/volunteer-hours','hours','log time self reported contributions'),
  page('onboarding','Onboarding management','/dashboard/onboarding','onboarding','roster passport results progress consent exports'),
  page('obx','Udada Passport','/obx','onboarding','obx onboarding induction start'),
  page('obx-trail','OBX learning trail','/obx/trail','onboarding','passport stops lessons quiz','Continue the passport trail; a passport session is required.'),
  page('obx-badge','Volunteer badge','/obx/badge','onboarding','passport completion certificate badge','View your badge after completing OBX.'),
  page('me','M&E and Board overview','/dashboard/me','programmes','monitoring evaluation board oversight'),
  page('programmes','M&E programmes','/dashboard/me/programs','programmes','outcomes programme planning'),
  page('kpis','Programme KPIs and measurements','/dashboard/me/programs','kpis','indicators targets baseline results','Open an M&E programme to manage its KPIs.'),
  page('findings','Findings','/dashboard/me/findings','findings','feedback audit evaluation resolve'),
  page('risks','Risks','/dashboard/me/risks','risks','mitigation likelihood impact'),
  page('reports','Board reports and exports','/dashboard/me/reports','reports','word docx export aggregate evidence'),
  page('analytics','Analytics','/dashboard/analytics','analytics','statistics activity charts'),
  page('processing','Processing register','/dashboard/dpo/register','processing','privacy personal data purposes storage'),
  page('requests','Data subject requests','/dashboard/dpo/requests','requests','privacy access deletion correction dsr'),
  page('incidents','Incident log','/dashboard/dpo/incidents','incidents','breach containment reporting'),
  page('activity','Activity log','/dashboard/activity-log','activity','audit trail actions access events'),
  page('history','Document history and recovery','/dashboard/advanced','history','restore revisions versions recover'),
  page('settings','Settings','/dashboard/settings','settings','account profile preferences security'),
  page('profile','Profile and creator tag','/dashboard/settings?tab=profile','settings','name identity colour tag'),
  page('notifications','Notification settings and devices','/dashboard/settings?tab=notifications','notifications','push alerts device delivery subscriptions comments assignments uploads enrolments'),
  page('preferences','Appearance and preferences','/dashboard/settings?tab=preferences','settings','dark mode theme preferences'),
  page('password','Change password','/dashboard/settings?tab=password','settings','password security credentials'),
]

export const dynamicSearchRoutes: Record<string,string> = {
  '/dashboard/classes/[sessionId]':'classes', '/dashboard/classes/[sessionId]/attendance':'sessions',
  '/dashboard/me/programs/[id]':'programmes', '/dashboard/me/documents/[id]':'reports',
}
export const systemSearchRoutes: Record<string,string> = {
  '/':'Authenticated landing redirect', '/login':'Authentication entry, not a staff tool',
  '/access-ended':'Access-state screen', '/access-not-started':'Access-state screen', '/change-password':'Required password-change flow; voluntary changes are in Settings',
}

export type SearchSource = {
  id: string; category: string; label: string; table?: string; rpc?: string; title: string; fields: string[]; href: string;
  select: string[]; deleted?: boolean; roles?: readonly string[]; statuses?: string[];
  date?: string; dateOnly?: boolean; owner?: string; alwaysOwn?: string;
  facet?: { field: string; label: string; values: readonly string[] }; param?: string; detail?: string;
}
function source(id: string, label: string, table: string, title: string, href: string, options: Partial<SearchSource> = {}): SearchSource {
  return {id,category:id,label,table,title,fields:[title],href,select:[],...options}
}
export const searchSources: SearchSource[] = [
  source('documents','Documents','documents','name','/dashboard/documents',{param:'document',deleted:true,date:'created_at',owner:'uploaded_by',facet:{field:'category',label:'Document category',values:['general','policy','report','template','meeting']}}),
  source('workspace','Workspace documents','workspace_docs','title','/dashboard/workspace',{param:'document',deleted:true,date:'updated_at',owner:'author_id',statuses:['draft','final']}),
  source('tasks','Tasks','tasks','title','/dashboard/workspace',{param:'task',deleted:true,date:'due_date',dateOnly:true,owner:'assignee_id',statuses:['todo','in_progress','done']}),
  source('comments','Comments','workspace_comments','body','/dashboard/workspace',{param:'document',detail:'document_id',deleted:true,date:'created_at',owner:'author_id'}),
  source('attachments','Task attachments','task_attachments','file_name','/dashboard/workspace',{param:'task',detail:'task_id',date:'created_at',owner:'uploaded_by'}),
  source('meetings','Meetings','meetings','title','/dashboard/meetings',{param:'meeting',deleted:true,date:'scheduled_at',owner:'created_by',statuses:['upcoming','in_progress','completed','cancelled']}),
  source('announcements','Announcements','announcements','title','/dashboard/announcements',{param:'announcement',deleted:true,date:'created_at',owner:'author_id'}),
  source('chat','Chat messages','chat_messages','body','/dashboard/chat',{param:'room',detail:'room_id',date:'created_at',owner:'sender_id'}),
  source('classes','Classes','hub_classes','name','/dashboard/classes',{date:'start_date',dateOnly:true,owner:'created_by',statuses:['active','inactive','draft','open_for_enrolment','in_progress','completed','cancelled']}),
  source('sessions','Teaching sessions','hub_class_sessions','status','/dashboard/classes',{date:'created_at',owner:'created_by',statuses:['scheduled','rescheduled','completed','cancelled'],select:['class_id','cycle_week','hub_classes(name)','hub_lessons(title)']}),
  source('curriculum','Curriculum programmes','hub_programmes','title','/dashboard/classes',{roles:managers,fields:['title','code','track'],facet:{field:'level',label:'Level',values:['entry','advanced']}}),
  source('lessons','Lessons','hub_lessons','title','/dashboard/classes',{fields:['title','theme'],roles:managers}),
  source('learners','Learners','learners','full_name','/dashboard/learners',{date:'created_at',owner:'created_by'}),
  source('equipment','Equipment','equipment','name','/dashboard/hub',{fields:['name','asset_tag'],roles:managers,date:'updated_at',statuses:['working','in_repair','newly_arrived'],select:['asset_tag']}),
  source('team','Staff directory','profiles','full_name','/dashboard/team',{rpc:'staff_directory',facet:{field:'role',label:'Staff role',values:staff}}),
  source('onboarding','Onboarding roster','volunteer_roster','full_name','/dashboard/onboarding',{fields:['full_name','volunteer_number'],date:'issued_at',statuses:['active','inactive'],select:['volunteer_number']}),
  source('hours','My hour entries','volunteer_hours','notes','/dashboard/volunteer-hours',{date:'logged_at',alwaysOwn:'volunteer_id',select:['hours']}),
  source('programmes','M&E programmes','programs','name','/dashboard/me/programs',{deleted:true,date:'created_at',owner:'owner_id',statuses:['active','completed','paused','cancelled']}),
  source('kpis','KPIs','program_kpis','name','/dashboard/me/programs',{deleted:true,detail:'program_id',date:'created_at',owner:'created_by'}),
  source('findings','Findings','findings','title','/dashboard/me/findings',{deleted:true,date:'created_at',owner:'created_by',statuses:['open','under_review','resolved','closed'],facet:{field:'category',label:'Finding category',values:['monitoring','evaluation','feedback','audit','other']}}),
  source('risks','Risks','risks','title','/dashboard/me/risks',{deleted:true,date:'created_at',owner:'owner_id',statuses:['open','mitigating','closed']}),
  source('reports','Board reports','board_reports','title','/dashboard/me/reports',{deleted:true,date:'created_at',owner:'generated_by',select:['document_id']}),
  source('processing','Processing activities','processing_activities','activity_name','/dashboard/dpo/register',{deleted:true,date:'created_at',owner:'created_by'}),
  source('requests','Data subject requests','data_subject_requests','request_type','/dashboard/dpo/requests',{date:'received_at',dateOnly:true,owner:'created_by',statuses:['open','in_progress','resolved','rejected']}),
  source('incidents','Incidents','dpo_incidents','title','/dashboard/dpo/incidents',{date:'occurred_at',owner:'reported_by',statuses:['open','contained','resolved']}),
  source('activity','Activity log','activity_log','action_type','/dashboard/activity-log',{fields:['action_type','resource_type'],date:'created_at',owner:'user_id',select:['resource_type']}),
  source('notifications','My notifications','notifications','body','/dashboard/settings?tab=notifications',{fields:['body','type'],alwaysOwn:'recipient_id',date:'created_at',select:['type','entity_id','url']}),
]

export function visibleSearchPages(context: SearchContext) {
  return searchPages.filter(item=>canSearchPath(context,item.href) && (!item.roles || item.roles.includes(context.role || '')))
}
export function visibleSearchSources(context: SearchContext) {
  return searchSources.filter(item=>canSearchPath(context,item.href) && (!item.roles || item.roles.includes(context.role || '')))
}
export function availableSearchCategories(context: SearchContext) {
  const visible = new Set([...visibleSearchPages(context),...visibleSearchSources(context)].map(item=>item.category))
  return searchCategories.filter(item=>visible.has(item.id))
}
export function normaliseSearch(value: string) { return value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim() }
export function searchScore(query: string, title: string, keywords = '') {
  const q=normaliseSearch(query), label=normaliseSearch(title), text=`${label} ${normaliseSearch(keywords)}`
  if(!q)return 1
  if(label===q)return 100
  if(label.startsWith(q))return 80
  if(label.includes(q))return 60
  return q.split(' ').every(token=>text.includes(token))?30:0
}
export function findSearchPages(context: SearchContext, query: string, category='all') {
  return visibleSearchPages(context).filter(item=>category==='all'||item.category===category)
    .map(item=>({...item,score:searchScore(query,item.label,`${item.keywords} ${item.description}`)}))
    .filter(item=>item.score>0).sort((a,b)=>b.score-a.score||a.label.localeCompare(b.label))
}
export function suggestSearchCategories(context: SearchContext, query: string) {
  if(!normaliseSearch(query))return []
  return availableSearchCategories(context).map(item=>({...item,score:searchScore(query,item.label,item.keywords)}))
    .filter(item=>item.score>0).sort((a,b)=>b.score-a.score).slice(0,4)
}
export function sourceColumns(item: SearchSource) {
  return [...new Set(['id',item.title,...item.select,...(item.detail?[item.detail]:[]),...(item.statuses?['status']:[]),...(item.date?[item.date]:[]),...(item.facet?[item.facet.field]:[])])]
}
export function quotedSearchPattern(value: string) {
  // Escape LIKE wildcards, then PostgREST's quoted-value grammar. Field names
  // and operators come only from the catalogue, never from user input.
  const literal=value.replace(/[\\%_*]/g,character=>'\\'+character)
  return '"%'+literal.replace(/\\/g,'\\\\').replace(/"/g,'\\"')+'%"'
}
export function literalSearchFilter(field: string, value: string) {
  if(!value.includes('*'))return `${field}.ilike.${quotedSearchPattern(value)}`
  // PostgREST aliases '*' to '%' for LIKE even when escaped. Its regex operator
  // preserves a literal star; escape every regex metacharacter before quoting.
  const expression=value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
  return `${field}.imatch."${expression.replace(/\\/g,'\\\\').replace(/"/g,'\\"')}"`
}
export function validateSearchFilters(filters: SearchFilters, item?: SearchSource) {
  for(const value of [filters.from,filters.to]) if(value && (!/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)) throw new Error('Choose a valid date.')
  if(filters.from && filters.to && filters.from>filters.to)throw new Error('The end date must be on or after the start date.')
  if(!Number.isInteger(filters.page)||filters.page<0||filters.page>100000)throw new Error('Choose a valid result page.')
  if(filters.status && !item?.statuses?.includes(filters.status))throw new Error('Choose a status available in this category.')
  if(filters.facet && !item?.facet?.values.includes(filters.facet))throw new Error('Choose a filter available in this category.')
  if(filters.mine && !item?.owner)throw new Error('Choose a category that supports My items.')
  if((filters.from||filters.to) && !item?.date)throw new Error('Choose a category that supports dates.')
}

export type SearchRecord = { id:string; label:string; href:string; category:string; detail:string }
export type SearchGroup = { sourceId:string; label:string; items:SearchRecord[]; hasMore:boolean; error?:string }
export function recordSearchResult(item: SearchSource, row: Record<string,unknown>, context: SearchContext): SearchRecord {
  const id=String(row.id), target=encodeURIComponent(String(item.detail?row[item.detail]:row.id))
  let href=item.param?`${item.href}?${item.param}=${target}`:item.href
  let label=String(row[item.title] || item.label).slice(0,180)
  if(['classes','programmes'].includes(item.id))href=`${item.href}/${encodeURIComponent(id)}`
  if(item.id==='kpis')href=`/dashboard/me/programs/${target}`
  if(item.id==='sessions') {
    href=`/dashboard/classes/${encodeURIComponent(id)}/attendance`
    const cls=row.hub_classes as {name?:string}|null, lesson=row.hub_lessons as {title?:string}|null
    label=`${cls?.name || 'Class'} · ${lesson?.title || `Week ${row.cycle_week || ''} session`}`
  }
  if(item.id==='reports' && row.document_id)href=`/dashboard/me/documents/${encodeURIComponent(String(row.document_id))}`
  if(item.id==='requests')label=`${label.replaceAll('_',' ')} request · ${id.slice(0,8)}`
  if(item.id==='notifications') {
    const candidate=typeof row.url==='string'?row.url:''
    if(candidate.startsWith('/')&&!candidate.startsWith('//')&&!candidate.includes('\\')&&canSearchPath(context,candidate))href=candidate
  }
  const detail=[typeof row.status==='string'?row.status.replaceAll('_',' '):row.status,row.asset_tag,row.volunteer_number,row.role,row.resource_type].filter(Boolean).map(String).join(' · ')
  return {id,label,href,category:item.category,detail:detail || (item.param || ['classes','sessions','programmes','kpis'].includes(item.id)?item.label:`Open in ${item.label.toLowerCase()}`)}
}

export async function searchRecords(client: SupabaseClient, context: SearchContext, query: string, filters: SearchFilters, signal?: AbortSignal): Promise<SearchGroup[]> {
  if(!context.id || filters.scope==='pages')return []
  const term=query.trim().slice(0,120)
  if(term.length<2 && filters.category==='all')return []
  const sources=visibleSearchSources(context).filter(item=>filters.category==='all'||filters.category===item.category)
  if(filters.category!=='all'&&!availableSearchCategories(context).some(c=>c.id===filters.category))return []
  validateSearchFilters(filters,filters.category==='all'?undefined:sources[0])
  const limit=filters.category==='all'?5:20, offset=filters.category==='all'?0:filters.page*limit
  const groups: SearchGroup[]=[]
  // At most four requests at once, small projections, stable pages, real RLS.
  for(let index=0;index<sources.length;index+=4) {
    if(signal?.aborted)break
    const batch=await Promise.all(sources.slice(index,index+4).map(async item=>{
      try {
        let request=item.rpc?client.rpc(item.rpc).select(sourceColumns(item).join(',')):client.from(item.table!).select(sourceColumns(item).join(','))
        if(item.deleted)request=request.is('deleted_at',null)
        if(item.alwaysOwn)request=request.eq(item.alwaysOwn,context.id!)
        if(filters.mine && item.owner)request=request.eq(item.owner,context.id!)
        if(term.length>=2) {
          if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(term))request=request.eq('id',term)
          else request=request.or(item.fields.map(field=>literalSearchFilter(field,term)).join(','))
        }
        if(filters.status)request=request.eq('status',filters.status)
        if(filters.facet && item.facet)request=request.eq(item.facet.field,filters.facet)
        if(item.date && filters.from)request=request.gte(item.date,item.dateOnly?filters.from:`${filters.from}T00:00:00+03:00`)
        if(item.date && filters.to)request=item.dateOnly?request.lte(item.date,filters.to):request.lt(item.date,new Date(Date.parse(`${filters.to}T00:00:00+03:00`)+86400000).toISOString())
        request=filters.sort==='newest'&&item.date?request.order(item.date,{ascending:false,nullsFirst:false}):request.order(item.title,{ascending:true,nullsFirst:false})
        request=request.order('id').range(offset,offset+limit)
        if(signal)request=request.abortSignal(signal)
        const result=await request
        if(result.error)throw new Error('Source unavailable')
        const rows=(result.data||[]) as unknown as Record<string,unknown>[]
        const items=rows.slice(0,limit).map(row=>recordSearchResult(item,row,context))
        if(filters.sort==='relevance')items.sort((a,b)=>searchScore(term,b.label)-searchScore(term,a.label)||a.label.localeCompare(b.label))
        return {sourceId:item.id,label:item.label,items,hasMore:rows.length>limit}
      }catch{return {sourceId:item.id,label:item.label,items:[],hasMore:false,error:`${item.label} could not be searched. Retry or open the module.`}}
    }))
    groups.push(...batch)
  }
  return groups
}
