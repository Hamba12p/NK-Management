'use client'
import Link from 'next/link'
import { useState } from 'react'
import PageHeader from '@/components/PageHeader'
import CurriculumEditor from '@/components/hub/CurriculumEditor'
import ClassWizard from '@/components/hub/ClassWizard'
import { useHubData } from '@/lib/hub/useHubData'
import { formatHubDate, formatHubTime } from '@/lib/hub/schedule'

export default function ClassesPage() {
  const hub = useHubData()
  const [creating, setCreating] = useState(false)
  if (hub.loading) return <p role="status">Loading classes…</p>
  return <div className="space-y-6">
    <PageHeader title={hub.canManage ? 'Classes' : 'My teaching sessions'} description="From a first lesson to a finished project. All times are Kampala time." action={hub.canManage && !creating ? <button className="btn-primary" onClick={() => setCreating(true)}>Create a class</button> : undefined} />
    {hub.error && <div role="alert" className="card text-danger">{hub.error}<button className="btn-secondary ml-3" onClick={() => void hub.load()}>Retry</button></div>}
    {creating && hub.data.programmes.length > 0 && <ClassWizard data={hub.data} onCancel={() => setCreating(false)} />}
    {creating && !hub.data.programmes.length && <p role="alert">The curriculum library is not available yet. Apply the Hub database update before creating a class.</p>}
    {!hub.error && !hub.data.classes.length && !creating && <div className="card space-y-4"><h2 className="serif-display text-2xl">{hub.canManage ? 'No classes have been created yet' : 'No teaching sessions assigned yet'}</h2><p className="text-muted">{hub.canManage ? 'Create a cohort and preview its calendar, then open it for enrolment.' : 'A manager will assign your sessions here.'}</p>{hub.canManage && <button className="btn-primary" onClick={() => setCreating(true)}>Create the first class</button>}</div>}
    <div className="grid gap-4 md:grid-cols-2">{hub.data.classes.map(c => { const p = hub.data.programmes.find(p => p.id === c.programme_id); return <Link className="card block space-y-2" key={c.id} href={`/dashboard/classes/${c.id}`}><p className="text-xs font-semibold uppercase text-accent">{p?.title || 'Existing class'}</p><h2 className="serif-display text-2xl">{c.name}</h2><p className="text-sm text-muted">{c.status.replaceAll('_', ' ')} · {c.start_date ? formatHubDate(c.start_date) : 'Schedule to be confirmed'}</p><p className="text-sm">{hub.data.sessions.filter(s => s.class_id === c.id).length} sessions · {c.capacity ? `${c.capacity} seats` : 'Capacity not set'}</p><span className="text-sm font-semibold text-accent">Open class →</span></Link> })}</div>
    {hub.canManage && <CurriculumEditor data={hub.data} onSaved={hub.load} />}
    {!hub.canManage && <section className="card"><h2 className="serif-display text-2xl">Upcoming sessions</h2><ul className="mt-4 space-y-3">{hub.data.sessions.filter(s => ['scheduled','rescheduled'].includes(s.status)).sort((a,b) => (hub.data.events.find(e => e.id === a.event_id)?.starts_at || '').localeCompare(hub.data.events.find(e => e.id === b.event_id)?.starts_at || '')).map(s => { const e = hub.data.events.find(e => e.id === s.event_id); const lesson = hub.data.lessons.find(l => l.id === s.lesson_id); return <li key={s.id} className="rounded border border-border p-3"><Link className="font-semibold text-accent" href={`/dashboard/classes/${s.class_id}`}>{hub.data.classes.find(c => c.id === s.class_id)?.name}</Link><p>{lesson?.title || 'Additional session'}</p>{e && <p className="text-sm text-muted">{formatHubDate(e.starts_at)} · {formatHubTime(e.starts_at)}–{formatHubTime(e.ends_at)}</p>}<Link className="btn-secondary mt-2" href={`/dashboard/classes/${s.id}/attendance`}>Session plan and roll-call</Link></li> })}</ul></section>}
  </div>
}
