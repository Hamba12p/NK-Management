'use client'
import Link from 'next/link'
import RegistrationDetails from '@/components/hub/RegistrationDetails'
import LearnerJourney from '@/components/hub/LearnerJourney'
import { useState } from 'react'
import PageHeader from '@/components/PageHeader'
import { useHubData } from '@/lib/hub/useHubData'
import EnrolLearner, { safeguardingFlags } from '@/components/hub/EnrolLearner'
import LearnerRegistration from '@/components/hub/LearnerRegistration'

export default function LearnersPage() {
  const hub = useHubData(true)
  const [selected, setSelected] = useState('')
  const [search, setSearch] = useState('')
  if (hub.loading) return <p role="status">Loading learners…</p>
  return <div className="space-y-6"><PageHeader title="Learners" description="Register learners, choose the right class and follow their learning journey." />
    {hub.error && <p role="alert" className="text-danger">{hub.error}<button className="btn-secondary ml-3" onClick={() => void hub.load()}>Retry</button></p>}
    <Link href="/dashboard/learners/completions" className="btn-secondary">Completed learners and print list</Link>
    {hub.canManage && <LearnerRegistration data={hub.data} onSaved={hub.load} />}
    {!hub.canManage && <p className="card text-sm">DPO access is read-only. Changes remain with administrators and managers.</p>}
    <label className="block max-w-md">Find a learner<input type="search" className="mt-1 w-full p-3" value={search} onChange={e => setSearch(e.target.value)} /></label>
    <div className="grid gap-3 md:grid-cols-2">{hub.data.learners.filter(l => l.full_name.toLowerCase().includes(search.toLowerCase())).map(l => <button key={l.id} className="card text-left" onClick={() => setSelected(l.id)} aria-pressed={selected===l.id}><strong>{l.full_name}</strong><p className="text-sm text-muted">{hub.data.enrolments.filter(e => e.learner_id===l.id).length} class enrolment(s)</p>{safeguardingFlags(hub.data,l.id).map(f => <p className="mt-2 text-sm text-warning" key={f}>{f}</p>)}</button>)}</div>
    {!hub.data.learners.length && !hub.error && <p className="card">No learners registered yet. {hub.canManage ? 'Use the registration form above to add the first learner.' : 'A manager can register the first learner.'}</p>}
    {selected && <section className="space-y-5"><h2 className="serif-display text-2xl">{hub.data.learners.find(l=>l.id===selected)?.full_name}</h2>{!hub.canManage && <RegistrationDetails data={hub.data} learnerId={selected} />}<LearnerJourney learnerId={selected} data={hub.data} canManage={hub.canManage} onSaved={hub.load} />{hub.canManage && <><EnrolLearner key={`enrol-${selected}`} data={hub.data} learnerId={selected} onSaved={hub.load} /><details><summary className="cursor-pointer font-semibold text-accent">Registration and guardian details</summary><LearnerRegistration key={selected} data={hub.data} learnerId={selected} onSaved={hub.load} /></details></>}</section>}
  </div>
}
