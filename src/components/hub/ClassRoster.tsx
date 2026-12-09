'use client'
import type { HubData } from '@/lib/hub/types'
import { EnrolmentActions, attendanceSummary } from './LearnerJourney'
export default function ClassRoster({ data, classId, canManage, onSaved }: { data: HubData; classId: string; canManage: boolean; onSaved: () => Promise<void> }) {
  const rows = data.enrolments.filter(e => e.class_id === classId)
  return <section className="card space-y-4"><h2 className="serif-display text-2xl">Class roster</h2>{rows.map(e => <article key={e.id} className="rounded border border-border p-4"><h3 className="font-bold">{data.learners.find(l => l.id === e.learner_id)?.full_name || 'Learner'}</h3><p className="text-sm capitalize">{e.status === 'active' ? 'Enrolled' : e.status}</p><p className="mt-2 text-sm text-muted">{attendanceSummary(data,e.learner_id,classId)}</p><p className="text-sm">{data.tasks.filter(t => t.class_id === classId && t.learner_id === e.learner_id && t.status === 'completed').length} session tasks completed</p>{canManage && <EnrolmentActions enrolment={e} data={data} onSaved={onSaved} />}</article>)}{!rows.length && <p>No learners in this class yet. {canManage ? 'Open enrolment, then add a learner.' : 'A manager will enrol learners before teaching begins.'}</p>}</section>
}
