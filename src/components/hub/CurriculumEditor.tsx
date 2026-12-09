'use client'
import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { HubData, Lesson, Programme } from '@/lib/hub/types'

function LessonEditor({ lesson, onSaved }: { lesson: Lesson; onSaved: () => Promise<void> }) {
  const [form,setForm]=useState({title:lesson.title,theme:lesson.theme,content:lesson.content})
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  return <details className="rounded border border-border p-3"><summary className="cursor-pointer">{lesson.sequence}. Week {lesson.week_number}: {lesson.title}</summary><form className="mt-3 space-y-3" onSubmit={async e=>{e.preventDefault();setBusy(true);const result=await createClient().from('hub_lessons').update(form).eq('id',lesson.id).select('id').single();setMessage(result.error?'Lesson could not be saved.':'Lesson saved.');if(!result.error)await onSaved();setBusy(false)}}><label className="block">Week theme<input className="mt-1 w-full p-2" required maxLength={200} value={form.theme} onChange={e=>setForm({...form,theme:e.target.value})} /></label><label className="block">Session title<input className="mt-1 w-full p-2" required maxLength={160} value={form.title} onChange={e=>setForm({...form,title:e.target.value})} /></label><label className="block">Topics and task<textarea className="mt-1 min-h-32 w-full p-2" required maxLength={5000} value={form.content} onChange={e=>setForm({...form,content:e.target.value})} /></label><button disabled={busy} className="btn-secondary">Save lesson</button>{message && <p role="status">{message}</p>}</form></details>
}
function ProgrammeEditor({ programme, onSaved }: { programme: Programme; onSaved: () => Promise<void> }) {
  const [outcome,setOutcome]=useState(programme.final_outcome)
  const [message,setMessage]=useState('')
  return <form className="my-3 space-y-2" onSubmit={async e=>{e.preventDefault();const result=await createClient().from('hub_programmes').update({final_outcome:outcome,updated_at:new Date().toISOString()}).eq('id',programme.id).select('id').single();setMessage(result.error?'Outcome could not be saved.':'Outcome saved.');if(!result.error)await onSaved()}}><label className="block">Final outcome<textarea className="mt-1 w-full p-2" required maxLength={1200} value={outcome} onChange={e=>setOutcome(e.target.value)} /></label><button className="btn-secondary">Save outcome</button>{message && <p role="status">{message}</p>}</form>
}
export default function CurriculumEditor({data,onSaved}:{data:HubData;onSaved:()=>Promise<void>}) {
  return <details className="card"><summary className="cursor-pointer font-semibold text-accent">Edit curriculum library</summary><p className="my-3 text-sm text-muted">Changes appear in every class using this curriculum. Keep session tasks project-led; do not add marks or rankings.</p>{data.programmes.map(p=><section key={p.id} className="mt-5 space-y-2"><h2 className="serif-display text-xl">{p.title}</h2><ProgrammeEditor programme={p} onSaved={onSaved}/>{data.lessons.filter(l=>l.programme_id===p.id).sort((a,b)=>a.sequence-b.sequence).map(l=><LessonEditor key={l.id} lesson={l} onSaved={onSaved}/>)}</section>)}</details>
}
