'use client'
import Link from 'next/link'
import { useState } from 'react'
import { useParams } from 'next/navigation'
import PageHeader from '@/components/PageHeader'
import { useHubData } from '@/lib/hub/useHubData'
import { formatHubDate, formatHubTime } from '@/lib/hub/schedule'

export default function AttendancePage() {
  const {sessionId}=useParams<{sessionId:string}>()
  const hub=useHubData(true)
  const [busy,setBusy]=useState(false)
  const [message,setMessage]=useState('')
  const session=hub.data.sessions.find(s=>s.id===sessionId)
  const cls=hub.data.classes.find(c=>c.id===session?.class_id)
  const event=hub.data.events.find(e=>e.id===session?.event_id)
  const lesson=hub.data.lessons.find(l=>l.id===session?.lesson_id)
  const programme=hub.data.programmes.find(p=>p.id===cls?.programme_id)
  const roster=hub.data.enrolments.filter(e=>e.class_id===session?.class_id && e.status==='active')
  const writable=session?.status!=='cancelled' && (hub.canManage || [...hub.data.assignments,...hub.data.support].some(a=>a.session_id===sessionId && a.volunteer_profile_id===hub.userId))
  async function mark(ids:string[],status:string){
    setBusy(true);setMessage('');hub.setError('')
    try{const result=await hub.supabase.from('learner_attendance').upsert(ids.map(id=>({session_id:sessionId,learner_id:id,status,marked_by:hub.userId,marked_at:new Date().toISOString()})),{onConflict:'session_id,learner_id'});if(result.error)throw new Error(result.error.message);await hub.load();setMessage(ids.length===1?'Attendance saved.':'Attendance saved for the whole roster.')}
    catch(cause){hub.setError(cause instanceof Error?cause.message:'Attendance could not be saved. Please retry.')}
    finally{setBusy(false)}
  }
  async function task(learnerId:string,status:string){
    if(!lesson || !cls)return
    setBusy(true);hub.setError('')
    try{const result=await hub.supabase.from('hub_task_progress').upsert({learner_id:learnerId,class_id:cls.id,lesson_id:lesson.id,status,updated_by:hub.userId,updated_at:new Date().toISOString()},{onConflict:'learner_id,class_id,lesson_id'});if(result.error)throw new Error(result.error.message);await hub.load();setMessage('Session task progress saved.')}
    catch(cause){hub.setError(cause instanceof Error?cause.message:'Task progress could not be saved.')}
    finally{setBusy(false)}
  }
  if(hub.loading)return <p role="status">Loading session…</p>
  if(!session)return <div className="card"><p role="alert">{hub.error || 'Session unavailable or not assigned to you.'}</p><Link className="btn-secondary mt-3" href="/dashboard/classes">Back to classes</Link></div>
  return <div className="space-y-5"><Link className="text-accent" href={`/dashboard/classes/${session.class_id}`}>← Back to class</Link><PageHeader title={`${cls?.name || 'Class'} · Roll-call`} description={event?`${formatHubDate(event.starts_at)} · ${formatHubTime(event.starts_at)}–${formatHubTime(event.ends_at)} EAT · ${session.status}`:''}/>
    <section className="card space-y-3"><h2 className="serif-display text-2xl">{lesson?.title || event?.name || 'Additional session'}</h2><p className="text-sm font-semibold text-accent">{lesson?.theme}</p><p>{lesson?.content || 'Follow the announced session plan.'}</p>{programme?.rhythm && <p className="rounded bg-surface-muted p-3 text-sm">{programme.rhythm}</p>}<p className="text-sm text-muted">Final outcome: {programme?.final_outcome || 'Follow the class plan.'}</p></section>
    {hub.error && <p role="alert" className="text-danger">{hub.error}</p>}{message && <p role="status">{message}</p>}
    <div className="flex flex-wrap items-center justify-between gap-3"><p>{hub.data.attendance.filter(a=>a.session_id===sessionId && roster.some(e=>e.learner_id===a.learner_id)).length} of {roster.length} learners marked</p><button className="btn-secondary" disabled={busy || !writable || !roster.length} onClick={()=>void mark(roster.map(e=>e.learner_id),'present')}>Mark all present</button></div>
    {roster.map(e=>{const current=hub.data.attendance.find(a=>a.session_id===sessionId && a.learner_id===e.learner_id)?.status;return <article key={e.id} className="card space-y-3"><h2 className="font-semibold">{hub.data.learners.find(l=>l.id===e.learner_id)?.full_name || 'Learner'}</h2><div className="flex flex-wrap gap-2">{['present','late','absent'].map(status=><button key={status} disabled={busy || !writable} aria-pressed={current===status} className={`${current===status?'btn-primary':'btn-secondary'} capitalize`} onClick={()=>void mark([e.learner_id],status)}>{status}</button>)}</div>{lesson && <label className="block max-w-sm">Session task<select className="mt-1 w-full p-2" disabled={busy || !writable} value={hub.data.tasks.find(t=>t.learner_id===e.learner_id && t.class_id===cls?.id && t.lesson_id===lesson.id)?.status || 'not_started'} onChange={event=>void task(e.learner_id,event.target.value)}><option value="not_started">Not started</option><option value="needs_support">Needs support</option><option value="completed">Completed task</option></select></label>}</article>})}
    {!roster.length && <p className="card">No active learners are enrolled in this class. A manager can add learners from the class page.</p>}
  </div>
}
