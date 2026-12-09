'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { HubData } from '@/lib/hub/types'

export default function LearnerRegistration({ data, learnerId, onSaved }: { data: HubData; learnerId?: string; onSaved: () => Promise<void> }) {
  const l = data.learners.find(l => l.id === learnerId)
  const r = data.registrations.find(r => r.learner_id === learnerId)
  const [form, setForm] = useState({ full_name: l?.full_name || '', date_of_birth: r?.date_of_birth || '', contact_number: r?.contact_number || '', occupation: r?.occupation || '', starting_skill: r?.starting_skill || 'none', guardian_contact: data.guardians.find(g => g.learner_id === learnerId)?.guardian_contact || '', guardian_consent: r?.guardian_consent || false })
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(''); setMessage('')
    try {
      const result = await createClient().rpc('register_hub_learner', { p: { ...form, learner_id: learnerId || null } })
      if (result.error) throw new Error(result.error.message)
      setMessage('Learner details saved. Choose an open class to enrol.'); await onSaved()
      if (!learnerId) setForm({ full_name: '', date_of_birth: '', contact_number: '', occupation: '', starting_skill: 'none', guardian_contact: '', guardian_consent: false })
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Registration could not be saved.') }
    finally { setBusy(false) }
  }
  return <form onSubmit={submit} className="card space-y-4"><h2 className="serif-display text-2xl">{learnerId ? 'Update registration' : 'Register a learner'}</h2><p className="text-sm text-muted">Contact and guardian details are visible only to administrators, managers and the DPO.</p><div className="grid gap-4 sm:grid-cols-2">
    <label>Full name<input className="mt-1 w-full p-3" required minLength={2} maxLength={120} value={form.full_name} onChange={e => setForm({ ...form, full_name: e.target.value })} /></label>
    <label>Date of birth<input type="date" className="mt-1 w-full p-3" value={form.date_of_birth} onChange={e => setForm({ ...form, date_of_birth: e.target.value })} /><span className="text-xs text-muted">Used to identify guardian requirements.</span></label>
    <label>Contact number (optional)<input type="tel" placeholder="+256…" pattern="\+256[0-9]{9}" className="mt-1 w-full p-3" value={form.contact_number} onChange={e => setForm({ ...form, contact_number: e.target.value })} /></label>
    <label>School or occupation (optional)<input className="mt-1 w-full p-3" maxLength={160} value={form.occupation} onChange={e => setForm({ ...form, occupation: e.target.value })} /></label>
    <label>Starting computer skills<select className="mt-1 w-full p-3" value={form.starting_skill} onChange={e => setForm({ ...form, starting_skill: e.target.value })}><option value="none">None yet</option><option value="basic">Basic</option><option value="some">Some experience</option></select></label>
    <label>Guardian contact (for under-18s)<input type="tel" className="mt-1 w-full p-3" maxLength={200} value={form.guardian_contact} onChange={e => setForm({ ...form, guardian_contact: e.target.value })} /><span className="text-xs text-muted">Use +256 format for Ugandan numbers.</span></label>
    <label className="flex min-h-11 items-center gap-3"><input type="checkbox" checked={form.guardian_consent} onChange={e => setForm({ ...form, guardian_consent: e.target.checked })} />Guardian consent recorded</label>
  </div><button className="btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save learner'}</button>{error && <p role="alert" className="text-danger">{error}</p>}{message && <p role="status">{message}</p>}</form>
}
