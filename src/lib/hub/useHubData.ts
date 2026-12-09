'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { emptyHubData, type HubData } from './types'

export function useHubData(withLearners: boolean | 'managers' = false) {
  const supabase = useMemo(() => createClient(), [])
  const [data, setData] = useState<HubData>(emptyHubData)
  const [role, setRole] = useState('')
  const [userId, setUserId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    try {
      const { data: auth, error: authError } = await supabase.auth.getUser()
      if (authError || !auth.user) throw new Error('Your session has ended. Sign in again.')
      const { data: profile, error: profileError } = await supabase.from('profiles').select('role').eq('id', auth.user.id).single()
      if (profileError || !profile) throw new Error('Unable to verify access.')
      setRole(profile.role); setUserId(auth.user.id)
      const reader = ['admin', 'manager', 'dpo'].includes(profile.role)
      const rows = async <T,>(table: string, columns: string): Promise<T[]> => {
        const all: T[] = []
        for (let offset = 0; ; offset += 500) {
          const keys: Record<string, string[]> = {
            hub_session_support: ['session_id', 'volunteer_profile_id'],
            hub_session_assignments: ['session_id'],
            learner_attendance: ['session_id', 'learner_id'],
            hub_learner_registration: ['learner_id'],
            learner_guardian_contacts: ['learner_id'],
            hub_task_progress: ['learner_id', 'class_id', 'lesson_id'],
          }
          let query = supabase.from(table).select(columns)
          for (const key of keys[table] || ['id']) query = query.order(key)
          const result = await query.range(offset, offset + 499)
          if (result.error) throw new Error(`Unable to load Hub records (${table}). ${result.error.code === 'PGRST205' || result.error.code === '42703' ? 'The Hub database update needs to be applied.' : 'Please retry or contact an administrator.'}`)
          all.push(...result.data as T[])
          if (result.data.length < 500) return all
        }
      }
      const [programmes, lessons, classes, sessions, assignments, support, equipment] = await Promise.all([
        rows<HubData['programmes'][number]>('hub_programmes', '*'), rows<HubData['lessons'][number]>('hub_lessons', '*'), rows<HubData['classes'][number]>('hub_classes', '*'), rows<HubData['sessions'][number]>('hub_class_sessions', '*'), rows<HubData['assignments'][number]>('hub_session_assignments', 'session_id,volunteer_profile_id,volunteer_name'), rows<HubData['support'][number]>('hub_session_support', 'session_id,volunteer_profile_id,volunteer_name'), reader ? rows<HubData['equipment'][number]>('equipment', 'id,name,status,is_computer') : Promise.resolve([]),
      ])
      const events: HubData['events'] = []
      programmes.sort((a, b) => ['ENTRY', 'ADV_WEB', 'ADV_GFX'].indexOf(a.code) - ['ENTRY', 'ADV_WEB', 'ADV_GFX'].indexOf(b.code))
      for (let offset = 0; offset < sessions.length; offset += 100) {
        const result = await supabase.from('events').select('id,name,starts_at,ends_at,location').in('id', sessions.slice(offset, offset + 100).map(s => s.event_id))
        if (result.error) throw new Error('Unable to load session times.')
        events.push(...result.data)
      }
      let volunteers: HubData['volunteers'] = []
      if (['admin', 'manager'].includes(profile.role)) {
        const result = await supabase.from('volunteer_profiles').select('profile_id,profiles!volunteer_profiles_profile_id_fkey(full_name)').eq('status', 'active')
        if (result.error) throw new Error('Unable to load active volunteers.')
        volunteers = (result.data || []).map(v => ({ id: v.profile_id, name: (Array.isArray(v.profiles) ? v.profiles[0] : v.profiles)?.full_name || 'Volunteer' }))
      }
      const next: HubData = { ...emptyHubData, programmes, lessons, classes, sessions, events: events.filter(e => sessions.some(s => s.event_id === e.id)), assignments, support, equipment, volunteers }
      if (withLearners === true || (withLearners === 'managers' && reader)) {
        const [enrolments, learners, attendance, tasks, outcomes, registrations, guardians] = await Promise.all([
          rows<HubData['enrolments'][number]>('learner_enrolments', 'id,learner_id,class_id,status,enrolled_on'), rows<HubData['learners'][number]>('learners', 'id,full_name'), rows<HubData['attendance'][number]>('learner_attendance', 'session_id,learner_id,status'), rows<HubData['tasks'][number]>('hub_task_progress', 'learner_id,class_id,lesson_id,status'), rows<HubData['outcomes'][number]>('learner_progress', 'id,learner_id,class_id,status,final_outcome'), reader ? rows<HubData['registrations'][number]>('hub_learner_registration', '*') : Promise.resolve([]), reader ? rows<HubData['guardians'][number]>('learner_guardian_contacts', 'learner_id,guardian_contact') : Promise.resolve([]),
        ])
        Object.assign(next, { enrolments, learners, attendance, tasks, outcomes, registrations, guardians })
      }
      setData(next); setError('')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to load the Hub. Please retry.') }
    finally { setLoading(false) }
  }, [supabase, withLearners])
  useEffect(() => {
    // Remote hydration: all state changes in load follow awaited network reads.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [load])
  return { data, role, userId, loading, error, setError, load, supabase, canManage: ['admin', 'manager'].includes(role) }
}
