'use client'
import Link from 'next/link'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { Enrolment, HubData } from '@/lib/hub/types'
import { formatHubDate } from '@/lib/hub/schedule'

export function attendanceSummary(data: HubData, learnerId: string, classId: string) {
  const sessions = data.sessions.filter(s => s.class_id === classId && s.status === 'completed')
  const marks = data.attendance.filter(a => a.learner_id === learnerId && sessions.some(s => s.id === a.session_id))
  const present = marks.filter(a => a.status === 'present' || a.status === 'late').length
  return sessions.length ? `${Math.round(present / sessions.length * 100)}% · ${present}/${sessions.length} completed sessions attended; ${sessions.length-marks.length} unmarked` : 'No completed sessions yet'
}

export function EnrolmentActions({ enrolment, onSaved, data }: { enrolment: Enrolment; onSaved: () => Promise<void>; data: HubData }) {
  const [status, setStatus] = useState('')
  const [outcome, setOutcome] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function save(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError('')
    try {
      const result = await createClient().rpc('set_hub_enrolment', { p: { learner_id: enrolment.learner_id, class_id: enrolment.class_id, status, final_outcome: outcome } })
      if (result.error) throw new Error(result.error.message)
      await onSaved(); setStatus(''); setOutcome('')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to update enrolment.') }
    finally { setBusy(false) }
  }
  const c = data.classes.find(c => c.id === enrolment.class_id)
  const full = data.enrolments.filter(e => e.class_id === c?.id && e.status === 'active').length >= (c?.capacity || 0)
  if (['completed','withdrawn'].includes(enrolment.status)) return null
  return <form onSubmit={save} className="mt-3 space-y-3"><div className="flex flex-wrap items-end gap-3"><label className="min-w-0">Manager action<select required className="mt-1 w-full p-2" value={status} onChange={e => setStatus(e.target.value)}><option value="">Choose an action</option>{enrolment.status === 'waitlisted' ? <option disabled={full} value="active">{full ? 'No seat available yet' : 'Promote to enrolled'}</option> : <option value="completed">Mark completed</option>}<option value="withdrawn">Withdraw from class</option></select></label><button disabled={busy || !status} className="btn-secondary">{busy ? 'Saving…' : 'Confirm change'}</button></div>{status === 'completed' && <label className="block">Final outcome (optional)<textarea className="mt-1 w-full p-3" maxLength={500} value={outcome} onChange={e => setOutcome(e.target.value)} placeholder="For example: finished a personal budget" /><span className="text-xs text-muted">Completion is your decision. Review attendance and session tasks first.</span></label>}{error && <p role="alert" className="text-danger">{error}</p>}</form>
}

export default function LearnerJourney({ learnerId, data, canManage, onSaved }: { learnerId: string; data: HubData; canManage: boolean; onSaved: () => Promise<void> }) {
  return <section className="card space-y-4"><h2 className="serif-display text-2xl">Learning journey</h2>{['ENTRY','ADV_WEB','ADV_GFX'].map(code => { const p = data.programmes.find(p => p.code === code); const enrolments = data.enrolments.filter(e => e.learner_id === learnerId && data.classes.some(c => c.id === e.class_id && c.programme_id === p?.id)); return <div key={code} className="border-l-2 border-accent pl-4"><h3 className="font-bold">{p?.title || code}</h3>{!enrolments.length && <p className="text-sm text-muted">Not enrolled yet</p>}{enrolments.map(e => { const c = data.classes.find(c => c.id === e.class_id)!; const tasks = data.tasks.filter(t => t.class_id === c.id && t.learner_id === learnerId && t.status === 'completed'); const outcome = data.outcomes.find(o => o.class_id === c.id && o.learner_id === learnerId); return <div key={e.id} className="mt-2 space-y-2"><p>{canManage ? <Link className="font-semibold text-accent" href={`/dashboard/classes/${c.id}`}>{c.name}</Link> : c.name} · {e.status === 'active' ? 'Enrolled' : e.status}</p><p className="text-sm text-muted">Since {formatHubDate(e.enrolled_on)} · {attendanceSummary(data,learnerId,c.id)}</p><p className="text-sm">Session tasks: {tasks.length}/{p?.session_count || 0} completed</p><p className="text-sm">Final outcome: {outcome?.final_outcome || (e.status === 'completed' ? 'Completed — no outcome note recorded' : 'Not recorded yet')}</p>{canManage && <EnrolmentActions enrolment={e} data={data} onSaved={onSaved} />}</div> })}</div> })}</section>
}
