'use client'
import { useState } from 'react'
import PageHeader from '@/components/PageHeader'
import { useHubData } from '@/lib/hub/useHubData'
import { formatHubDate } from '@/lib/hub/schedule'
export default function CompletionList() {
  const hub = useHubData(true)
  const [classId, setClassId] = useState('')
  const rows = hub.data.enrolments.filter(e => e.status === 'completed' && (!classId || e.class_id === classId))
  return <div className="hub-completion-print space-y-5"><PageHeader title="Completed learners" description="For the showcase and informal acknowledgements. Completion is confirmed by a manager." />
    <style>{'@media print { aside, nav, header, .app-content > div:first-child, .no-print { display:none !important } .app-content { margin:0 !important; width:100% !important } }'}</style>
    <div className="no-print flex flex-wrap gap-4"><label>Class<select className="ml-2 p-2" value={classId} onChange={e => setClassId(e.target.value)}><option value="">All classes</option>{hub.data.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><button className="btn-primary" disabled={hub.loading || !!hub.error || !rows.length} onClick={() => window.print()}>Print completion list</button></div>
    {hub.error && <p role="alert">{hub.error}</p>}<div className="table-surface"><table className="w-full text-left text-sm"><thead><tr><th className="p-3">Learner</th><th className="p-3">Class</th><th className="p-3">Enrolled</th><th className="p-3">Final outcome</th></tr></thead><tbody>{rows.map(e => <tr key={e.id}><td className="p-3">{hub.data.learners.find(l => l.id === e.learner_id)?.full_name}</td><td className="p-3">{hub.data.classes.find(c => c.id === e.class_id)?.name}</td><td className="p-3">{formatHubDate(e.enrolled_on)}</td><td className="p-3">{hub.data.outcomes.find(o => o.learner_id === e.learner_id && o.class_id === e.class_id)?.final_outcome || 'Completed'}</td></tr>)}</tbody></table></div>{!rows.length && !hub.loading && <p>No completed learners match this class.</p>}
  </div>
}
