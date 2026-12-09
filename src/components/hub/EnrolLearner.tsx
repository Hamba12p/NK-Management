'use client'
import Link from 'next/link'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { DAY_NAMES, formatHubDate, hubDate } from '@/lib/hub/schedule'
import type { HubData } from '@/lib/hub/types'

export function safeguardingFlags(data: HubData, learnerId: string) {
  const registration = data.registrations.find(r => r.learner_id === learnerId)
  const today = hubDate()
  const threshold = `${Number(today.slice(0,4)) - 18}${today.slice(4)}`
  if (!registration?.date_of_birth) return ['Age not recorded — confirm whether guardian details and consent are needed.']
  if (registration.date_of_birth <= threshold) return []
  const flags = []
  if (!data.guardians.some(g => g.learner_id === learnerId && g.guardian_contact)) flags.push('Under 18: guardian contact is missing.')
  if (!registration.guardian_consent) flags.push('Under 18: guardian consent has not been recorded.')
  return flags
}

export default function EnrolLearner({ data, learnerId, classId, onSaved }: { data: HubData; learnerId?: string; classId?: string; onSaved: () => Promise<void> }) {
  const [selectedLearner, setSelectedLearner] = useState(learnerId || '')
  const [selectedClass, setSelectedClass] = useState(classId || '')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [welcome, setWelcome] = useState('')
  const [message, setMessage] = useState('')
  const c = data.classes.find(c => c.id === selectedClass)
  const programme = data.programmes.find(p => p.id === c?.programme_id)
  const seats = data.enrolments.filter(e => e.class_id === selectedClass && e.status === 'active').length
  const full = !!c?.capacity && seats >= c.capacity
  const equivalent = programme?.level === 'advanced' && !data.enrolments.some(e => e.learner_id === selectedLearner && e.status === 'completed' && data.classes.some(c => c.id === e.class_id && data.programmes.some(p => p.id === c.programme_id && p.level === 'entry')))
  const existing = data.enrolments.find(e => e.learner_id === selectedLearner && e.class_id === selectedClass)
  const available = data.classes.filter(c => c.status === 'open_for_enrolment')
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError(''); setMessage(''); setWelcome(''); setBusy(true)
    try {
      const { error } = await createClient().rpc('set_hub_enrolment', { p: { learner_id: selectedLearner, class_id: selectedClass, status: full ? 'waitlisted' : 'active', manager_note: note } })
      if (error) throw new Error(error.message)
      setMessage(full ? 'Learner added to the waitlist. A manager can promote them when a seat opens.' : 'Learner enrolled. Notifications follow each recipient’s settings.')
      if (!full && c) setWelcome(`Welcome to ${c.name}! We meet ${(c.meeting_days || []).map(d => DAY_NAMES[d]).join(', ')} from ${c.start_time?.slice(0,5)} to ${c.end_time?.slice(0,5)} EAT at ${c.room}. Our first session is ${c.start_date ? formatHubDate(c.start_date) : 'to be confirmed'}. We look forward to learning together!`)
      await onSaved()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Enrolment could not be saved.') }
    finally { setBusy(false) }
  }
  return <form onSubmit={submit} className="card space-y-4">
    <h2 className="serif-display text-2xl">{classId ? 'Add learner' : 'Enrol in a class'}</h2>
    {!available.length ? <p>No classes are open for enrolment. <Link className="font-semibold text-accent underline" href="/dashboard/classes">Create a class or open an existing draft</Link>.</p> : <>
      <div className="grid gap-4 sm:grid-cols-2">
        {!learnerId && <label>Learner<select className="mt-1 w-full p-3" value={selectedLearner} required onChange={e => setSelectedLearner(e.target.value)}><option value="">Choose a learner</option>{data.learners.map(l => <option key={l.id} value={l.id}>{l.full_name}</option>)}</select>{!data.learners.length && <Link href="/dashboard/learners" className="text-sm text-accent underline">Register a learner first</Link>}</label>}
        {!classId && <label>Open class<select className="mt-1 w-full p-3" value={selectedClass} required onChange={e => setSelectedClass(e.target.value)}><option value="">Choose a class</option>{available.map(c => { const p = data.programmes.find(p => p.id === c.programme_id); const remaining = (c.capacity || 0)-data.enrolments.filter(e => e.class_id === c.id && e.status === 'active').length; return <option key={c.id} value={c.id}>{c.name} · {p?.title} · {c.start_date && formatHubDate(c.start_date)} · {(c.meeting_days || []).map(d => DAY_NAMES[d].slice(0,3)).join('/')} · {remaining > 0 ? `${remaining} seats` : 'Waitlist only'}</option> })}</select></label>}
      </div>
      {c && <p className="text-sm">{seats} of {c.capacity} seats filled. {full ? 'This class is full; this action adds the learner to its waitlist.' : ''}</p>}
      {selectedLearner && safeguardingFlags(data, selectedLearner).map(flag => <p key={flag} className="rounded border border-warning p-3 text-sm">{flag}</p>)}
      {equivalent && <p className="rounded bg-surface-muted p-3 text-sm">Advanced is designed for learners with equivalent basic skills. A completed Entry class is helpful, but prior skills are welcome. Add a short note to proceed.</p>}
      <label className="block">Manager note {equivalent ? '(required)' : '(optional)'}<textarea className="mt-1 w-full p-3" maxLength={500} required={equivalent} value={note} onChange={e => setNote(e.target.value)} /><span className="text-xs text-muted">Keep notes brief. Do not include medical, safeguarding or other sensitive case details.</span></label>
      {existing && ['active','waitlisted','completed'].includes(existing.status) ? <p>This learner already has an enrolment here ({existing.status === 'active' ? 'enrolled' : existing.status}). Manage it from the roster.</p> : <button disabled={busy || !c || c.status !== 'open_for_enrolment' || !selectedLearner} className="btn-primary">{busy ? 'Saving…' : full ? 'Add to waitlist' : 'Enrol learner'}</button>}
    </>}
    {error && <p role="alert" className="text-danger">{error}</p>}{message && <p role="status">{message}</p>}
    {welcome && <div className="space-y-2"><button type="button" className="btn-secondary" onClick={() => void navigator.clipboard.writeText(welcome).then(() => setMessage('Welcome message copied.')).catch(() => setError('Clipboard is unavailable. Select and copy the message below.'))}>Copy welcome message</button><p className="select-text rounded bg-surface-muted p-3 text-sm">{welcome}</p></div>}
  </form>
}
