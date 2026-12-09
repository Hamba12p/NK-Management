'use client'
import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { DAY_NAMES, generateCalendar, formatHubDate, computersNeeded, overlap } from '@/lib/hub/schedule'
import type { HubData } from '@/lib/hub/types'

export default function ClassWizard({ data, onCancel }: { data: HubData; onCancel: () => void }) {
  const router = useRouter()
  const [programmeId, setProgrammeId] = useState(data.programmes[0]?.id || '')
  const programme = data.programmes.find(p => p.id === programmeId)
  const working = data.equipment.filter(e => e.status === 'working' && e.is_computer).length
  const [form, setForm] = useState({ name: `${data.programmes[0]?.title || 'Entry Level'}, Cohort 1`, start_date: '', meeting_days: data.programmes[0]?.meeting_days || [1, 2, 4], start_time: '09:00', end_time: '11:00', room: 'NK Udada Hub', capacity: working ? String(working * (programme?.learners_per_computer || 2)) : '', lead_instructor: '', support: [] as string[], closures: '', design_tool: '' })
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const closed = useMemo(() => form.closures.split(/[\s,]+/).filter(Boolean), [form.closures])
  const calendar = useMemo(() => { try { return generateCalendar(form.start_date, form.meeting_days, programme?.session_count || 15, closed) } catch { return [] } }, [form.start_date, form.meeting_days, programme, closed])
  const lessons = data.lessons.filter(l => l.programme_id === programmeId).sort((a, b) => a.sequence - b.sequence)
  const warnings = calendar.flatMap(date => {
    const start = `${date}T${form.start_time}:00+03:00`, end = `${date}T${form.end_time}:00+03:00`
    const conflicts = data.sessions.filter(s => s.status !== 'cancelled' && data.events.some(e => e.id === s.event_id && overlap(start, end, e.starts_at, e.ends_at)))
    const machines = computersNeeded(Number(form.capacity), programme?.learners_per_computer || 1) + conflicts.reduce((sum, s) => { const c = data.classes.find(c => c.id === s.class_id); return sum + computersNeeded(c?.capacity || 0, data.programmes.find(p => p.id === c?.programme_id)?.learners_per_computer || 1) }, 0)
    return machines > working ? [`${formatHubDate(date)}: ${machines} computers needed; ${working} recorded as working.${conflicts.length ? ' Another class overlaps.' : ''}`] : []
  })
  const update = (patch: Partial<typeof form>) => { setForm(current => ({ ...current, ...patch })); setPreview(false) }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError('')
    if (!calendar.length || lessons.length !== programme?.session_count) { setError('Choose a valid schedule and a complete curriculum.'); return }
    if (form.end_time <= form.start_time || (programme?.level === 'advanced' && form.start_time < '12:00')) { setError('End time must follow start time. Advanced classes run in the afternoon.'); return }
    if (closed.some(d => !/^\d{4}-\d{2}-\d{2}$/.test(d))) { setError('Enter closure dates as YYYY-MM-DD, separated by commas.'); return }
    if (!preview) { setPreview(true); return }
    setBusy(true)
    try {
      const { data: id, error } = await createClient().rpc('create_hub_class', { p: { ...form, programme_id: programmeId, capacity: Number(form.capacity), closed_dates: closed } })
      if (error) throw new Error(error.message)
      router.push(`/dashboard/classes/${id}`)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The class could not be saved.'); setBusy(false) }
  }
  return <form onSubmit={submit} className="card space-y-5">
    <h2 className="serif-display text-2xl">Create a class</h2>
    <p className="text-sm text-muted">Choose a curriculum, confirm the schedule, then review every session. The class starts as a draft.</p>
    {error && <p role="alert" className="text-danger">{error}</p>}
    <div className="grid gap-4 sm:grid-cols-2">
      <label>Curriculum<select className="mt-1 w-full p-3" value={programmeId} onChange={e => { const p = data.programmes.find(p => p.id === e.target.value)!; setProgrammeId(p.id); update({ name: `${p.title}, Cohort 1`, meeting_days: p.meeting_days, start_time: p.level === 'entry' ? '09:00' : '14:00', end_time: p.level === 'entry' ? '11:00' : '16:00', capacity: working ? String(working * p.learners_per_computer) : '' }) }}>{data.programmes.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select></label>
      <label>Class name<input className="mt-1 w-full p-3" required minLength={2} maxLength={120} value={form.name} onChange={e => update({ name: e.target.value })} /></label>
      <label>Start date<input type="date" className="mt-1 w-full p-3" required value={form.start_date} onChange={e => update({ start_date: e.target.value })} /></label>
      <label>Room<input className="mt-1 w-full p-3" required maxLength={200} value={form.room} onChange={e => update({ room: e.target.value })} /></label>
      <label>Start time (Kampala)<input type="time" className="mt-1 w-full p-3" required value={form.start_time} onChange={e => update({ start_time: e.target.value })} /></label>
      <label>End time (Kampala)<input type="time" className="mt-1 w-full p-3" required value={form.end_time} onChange={e => update({ end_time: e.target.value })} /></label>
      <label>Seat capacity<input type="number" min="1" max="500" className="mt-1 w-full p-3" required value={form.capacity} onChange={e => update({ capacity: e.target.value })} /><span className="text-xs text-muted">{working} working computers × {programme?.learners_per_computer} learner(s). Confirm the equipment log and adjust as needed.</span></label>
      <label>Lead instructor<select className="mt-1 w-full p-3" value={form.lead_instructor} onChange={e => update({ lead_instructor: e.target.value })}><option value="">Assign later</option>{data.volunteers.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}</select></label>
    </div>
    <p className="text-sm text-muted">Suggested times are editable. Advanced tracks run in the afternoon; schedule Graphics after Web for learners taking both.</p>
    <fieldset><legend className="font-semibold">Meeting days</legend><div className="mt-2 flex flex-wrap gap-4">{[1,2,4,5,3,6,0].map(day => <label key={day} className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={form.meeting_days.includes(day)} onChange={e => update({ meeting_days: e.target.checked ? [...form.meeting_days, day] : form.meeting_days.filter(d => d !== day) })} />{DAY_NAMES[day]}</label>)}</div></fieldset>
    <fieldset><legend className="font-semibold">Supporting volunteers</legend><div className="mt-2 flex flex-wrap gap-4">{data.volunteers.filter(v => v.id !== form.lead_instructor).map(v => <label key={v.id} className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={form.support.includes(v.id)} onChange={e => update({ support: e.target.checked ? [...form.support, v.id] : form.support.filter(id => id !== v.id) })} />{v.name}</label>)}{!data.volunteers.length && <p className="text-sm text-muted">No active volunteers are registered. Assign instructors after staff accounts are ready.</p>}</div></fieldset>
    <label className="block">Hub closure dates<textarea className="mt-1 w-full p-3" placeholder="2026-12-25, 2027-01-01" value={form.closures} onChange={e => update({ closures: e.target.value })} /><span className="text-xs text-muted">YYYY-MM-DD, separated by commas. Affected sessions shift to the next chosen meeting day.</span></label>
    {programme?.code === 'ADV_GFX' && <label className="block">Design tool (optional)<input maxLength={100} className="mt-1 w-full p-3" value={form.design_tool} onChange={e => update({ design_tool: e.target.value })} /></label>}
    {preview && <section className="space-y-3" aria-label="Session calendar preview"><h3 className="font-bold">Review {calendar.length} sessions</h3>{calendar[0] !== form.start_date && <p role="status">The first session moves to {formatHubDate(calendar[0])}.</p>}{warnings.length > 0 && <details className="rounded border border-warning p-3"><summary>{warnings.length} capacity warnings — review before saving</summary><ul>{warnings.map(w => <li key={w}>{w}</li>)}</ul></details>}<ol className="grid gap-2 sm:grid-cols-2">{calendar.map((date, i) => <li key={date} className="rounded border border-border p-3"><strong>{i + 1}. {formatHubDate(date)}</strong><p className="text-sm">Week {lessons[i]?.week_number}: {lessons[i]?.title}</p><p className="text-xs text-muted">{form.start_time}–{form.end_time} EAT</p></li>)}</ol></section>}
    <div className="flex flex-wrap gap-3"><button disabled={busy} className="btn-primary">{busy ? 'Creating class…' : preview ? 'Confirm and create draft' : 'Preview session calendar'}</button><button type="button" disabled={busy} className="btn-secondary" onClick={onCancel}>Cancel</button></div>
  </form>
}
