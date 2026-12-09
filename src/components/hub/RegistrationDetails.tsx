import type { HubData } from '@/lib/hub/types'
import { formatHubDate } from '@/lib/hub/schedule'
export default function RegistrationDetails({data,learnerId}:{data:HubData;learnerId:string}) {
  const r=data.registrations.find(r=>r.learner_id===learnerId)
  const values=[['Date of birth',r?.date_of_birth?formatHubDate(r.date_of_birth):'Not recorded'],['Contact',r?.contact_number || 'Not recorded'],['School or occupation',r?.occupation || 'Not recorded'],['Starting skills',r?.starting_skill || 'Not recorded'],['Guardian contact',data.guardians.find(g=>g.learner_id===learnerId)?.guardian_contact || 'Not recorded'],['Guardian consent',r?.guardian_consent?'Recorded':'Not recorded']]
  return <section className="card"><h2 className="serif-display text-2xl">Registration details</h2><dl className="mt-4 space-y-3">{values.map(([label,value])=><div key={label}><dt className="text-sm text-muted">{label}</dt><dd>{value}</dd></div>)}</dl></section>
}
