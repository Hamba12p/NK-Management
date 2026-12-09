'use client'
import Link from 'next/link'
import { useState } from 'react'
import SessionControls, { AssignmentEditor } from './SessionControls'
import ClassRoster from './ClassRoster'
import EnrolLearner from './EnrolLearner'
import PageHeader from '@/components/PageHeader'
import { useHubData } from '@/lib/hub/useHubData'
import { DAY_NAMES, formatHubDate, formatHubTime } from '@/lib/hub/schedule'

export default function ClassDetail({ classId }: { classId: string }) {
  const hub = useHubData(true)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const c = hub.data.classes.find(c => c.id === classId)
  const programme = hub.data.programmes.find(p => p.id === c?.programme_id)
  async function status(value: string) {
    setBusy(true)
    const result = await hub.supabase.from('hub_classes').update({ status: value, updated_at: new Date().toISOString() }).eq('id', classId).select('id').single()
    if (result.error) hub.setError(result.error.message)
    else { setMessage('Class status updated.'); await hub.load() }
    setBusy(false)
  }
  if (hub.loading) return <p role="status">Loading class…</p>
  if (!c) return <div className="card"><p role="alert">{hub.error || 'This class is unavailable or you do not have access.'}</p><Link href="/dashboard/classes" className="btn-secondary mt-3">Back to classes</Link></div>
  return <div className="space-y-6">
    <Link className="text-accent" href="/dashboard/classes">← Classes</Link>
    <PageHeader title={c.name} description={programme?.title || 'Existing Hub class'} />
    {hub.error && <p role="alert" className="text-danger">{hub.error}</p>}{message && <p role="status">{message}</p>}
    <section className="card space-y-3"><h2 className="serif-display text-2xl">Class overview</h2><p className="capitalize">{c.status.replaceAll('_', ' ')}</p><p>{c.start_date && formatHubDate(c.start_date)} · {(c.meeting_days || []).map(d => DAY_NAMES[d]).join(', ')}</p><p>{c.start_time?.slice(0,5)}–{c.end_time?.slice(0,5)} EAT · {c.room} · {c.capacity || 'Unconfirmed'} seats</p>{c.design_tool && <p>Design tool: {c.design_tool}</p>}<p>{programme?.final_outcome}</p>{programme?.rhythm && <p className="rounded bg-surface-muted p-3 text-sm">{programme.rhythm}</p>}
      {hub.canManage && c.programme_id && <label className="block max-w-sm">Class status<select className="mt-1 w-full p-3" disabled={busy} value={c.status} onChange={e => void status(e.target.value)}>{['draft','open_for_enrolment','in_progress','completed','cancelled'].map(value => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}</select><span className="text-xs text-muted">Open for enrolment makes this class available to learners. Completing a class does not automatically complete its learners.</span></label>}
    </section>
    {hub.canManage && <EnrolLearner data={hub.data} classId={classId} onSaved={hub.load} />}
    <ClassRoster data={hub.data} classId={classId} canManage={hub.canManage} onSaved={hub.load} />
    <SessionControls data={hub.data} classId={classId} canManage={hub.canManage} onSaved={hub.load} />
    <section className="space-y-4"><h2 className="serif-display text-2xl">Week-by-week timeline</h2>{[1,2,3,4,5].map(week => <div key={week} className="card"><h3 className="font-bold">Week {week} · {hub.data.lessons.find(l => l.programme_id === c.programme_id && l.week_number === week)?.theme}</h3><div className="mt-4 space-y-4">{hub.data.sessions.filter(s => s.class_id === classId && s.cycle_week === week).sort((a,b) => (hub.data.events.find(e => e.id === a.event_id)?.starts_at || '').localeCompare(hub.data.events.find(e => e.id === b.event_id)?.starts_at || '')).map(s => { const e = hub.data.events.find(e => e.id === s.event_id); const l = hub.data.lessons.find(l => l.id === s.lesson_id); const lead = hub.data.assignments.find(a => a.session_id === s.id); return <article key={s.id} className="rounded border border-border p-4"><h4 className="font-semibold">{l?.title || 'Additional session'}{s.is_ad_hoc ? ' · Ad hoc' : ''}</h4>{e && <p className="mt-1 text-sm text-muted">{formatHubDate(e.starts_at)} · {formatHubTime(e.starts_at)}–{formatHubTime(e.ends_at)} · {s.status}</p>}<p className="mt-2 text-sm">{l?.content}</p><p className="mt-2 text-sm">Lead: {lead?.volunteer_name || 'Not assigned'}</p><p className="text-sm text-muted">Supporting: {hub.data.support.filter(a => a.session_id === s.id).map(a => a.volunteer_name).join(', ') || 'None assigned'}</p>{s.cancellation_reason && <p className="text-sm">Cancellation: {s.cancellation_reason}</p>}<Link href={`/dashboard/classes/${s.id}/attendance`} className="btn-secondary mt-3">Session plan and roll-call</Link><SessionControls data={hub.data} classId={classId} session={s} canManage={hub.canManage} onSaved={hub.load} />{hub.canManage && ['scheduled','rescheduled'].includes(s.status) && <AssignmentEditor data={hub.data} sessionId={s.id} onSaved={hub.load} />}</article> })}</div></div>)}</section>
  </div>
}
