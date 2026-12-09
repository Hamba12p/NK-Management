'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { HubData, HubSession } from '@/lib/hub/types'
import { hubDate, formatHubTime } from '@/lib/hub/schedule'

export default function SessionControls({ data, classId, session, canManage, onSaved }: { data: HubData; classId: string; session?: HubSession; canManage: boolean; onSaved: () => Promise<void> }) {
  const ev = data.events.find(e => e.id === session?.event_id)
  const [action, setAction] = useState(session ? 'reschedule' : 'add')
  const [date, setDate] = useState(ev ? hubDate(new Date(ev.starts_at)) : '')
  const [start, setStart] = useState(ev ? formatHubTime(ev.starts_at) : '14:00')
  const [end, setEnd] = useState(ev ? formatHubTime(ev.ends_at) : '16:00')
  const [reason, setReason] = useState('')
  const [title, setTitle] = useState('')
  const [week, setWeek] = useState('1')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(''); setMessage('')
    try {
      const result = await createClient().rpc('manage_hub_session', { p: { action, class_id: classId, session_id: session?.id, starts_at: date ? `${date}T${start}:00+03:00` : null, ends_at: date ? `${date}T${end}:00+03:00` : null, reason, title, week_number: Number(week) } })
      if (result.error) throw new Error(result.error.message)
      await onSaved(); setMessage(action === 'add' ? 'Session created and announcement posted.' : action === 'complete' ? 'Session completed. Teaching hours recorded once for each assigned volunteer.' : 'Session updated.')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to update session.') }
    finally { setBusy(false) }
  }
  if (session && !canManage) return null
  return <details className="mt-3 rounded border border-border p-3"><summary className="cursor-pointer font-semibold text-accent">{session ? 'Manage session' : 'Announce an additional Friday session'}</summary><form onSubmit={submit} className="mt-4 space-y-3">
    {session ? <label className="block">Action<select className="mt-1 w-full p-2" value={action} onChange={e=>setAction(e.target.value)}><option value="reschedule">Reschedule</option><option value="cancel">Cancel with a reason</option><option value="complete">Mark completed and record hours</option></select></label> : <><label className="block">Session title<input className="mt-1 w-full p-2" required minLength={3} maxLength={120} value={title} onChange={e=>setTitle(e.target.value)} /></label><label className="block">Programme week<select className="mt-1 w-full p-2" value={week} onChange={e=>setWeek(e.target.value)}>{[1,2,3,4,5].map(w=><option key={w}>{w}</option>)}</select></label></>}
    {['add','reschedule'].includes(action) && <div className="grid gap-3 sm:grid-cols-3"><label>Date<input className="mt-1 w-full p-2" type="date" required value={date} onChange={e=>setDate(e.target.value)} /></label><label>Start (EAT)<input className="mt-1 w-full p-2" type="time" required value={start} onChange={e=>setStart(e.target.value)} /></label><label>End (EAT)<input className="mt-1 w-full p-2" type="time" required value={end} onChange={e=>setEnd(e.target.value)} /></label></div>}
    {action==='cancel' && <label className="block">Cancellation reason<textarea className="mt-1 w-full p-2" required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)} /></label>}
    <p className="text-xs text-muted">{action==='add' ? 'This posts a class announcement. Include only teaching information.' : action==='reschedule' ? 'Attendance stays linked to this session. Review volunteer availability after rescheduling.' : action==='complete' ? 'Check the instructor assignments before confirming.' : 'The session and its attendance history remain available.'}</p>
    <button className="btn-secondary" disabled={busy}>{busy ? 'Saving…' : 'Confirm session change'}</button>{error && <p role="alert" className="text-danger">{error}</p>}{message && <p role="status">{message}</p>}
  </form></details>
}

export function AssignmentEditor({ data, sessionId, onSaved }: { data: HubData; sessionId: string; onSaved: () => Promise<void> }) {
  const [lead, setLead] = useState(data.assignments.find(a=>a.session_id===sessionId)?.volunteer_profile_id || '')
  const [support, setSupport] = useState(data.support.filter(a=>a.session_id===sessionId).map(a=>a.volunteer_profile_id))
  const [busy,setBusy] = useState(false)
  const [message,setMessage] = useState('')
  const [error,setError] = useState('')
  return <details className="mt-3 rounded border border-border p-3"><summary className="cursor-pointer text-sm font-semibold text-accent">Edit teaching assignments</summary><form className="mt-3 space-y-3" onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{const result=await createClient().rpc('assign_hub_sessions',{p:[{session_id:sessionId,volunteer_profile_id:lead,support}]});if(result.error)throw new Error(result.error.message);await onSaved();setMessage('Assignments updated.')}catch(cause){setError(cause instanceof Error?cause.message:'Unable to save.')}finally{setBusy(false)}}}><label className="block">Lead instructor<select className="mt-1 w-full p-2" value={lead} onChange={e=>setLead(e.target.value)}><option value="">Unassigned</option>{data.volunteers.map(v=><option key={v.id} value={v.id}>{v.name}</option>)}</select></label><fieldset><legend>Supporting volunteers</legend>{data.volunteers.filter(v=>v.id!==lead).map(v=><label key={v.id} className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={support.includes(v.id)} onChange={e=>setSupport(e.target.checked?[...support,v.id]:support.filter(id=>id!==v.id))} />{v.name}</label>)}</fieldset><button className="btn-secondary" disabled={busy}>Save assignments</button>{error && <p role="alert" className="text-danger">{error}</p>}{message && <p role="status">{message}</p>}</form></details>
}
