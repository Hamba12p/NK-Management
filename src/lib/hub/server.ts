import 'server-only'
import { redirect } from 'next/navigation'
import { createServerSupabaseClient } from '@/lib/supabase/server'

export async function requireHubRole(roles: string[]) {
  const client = await createServerSupabaseClient()
  const { data: { user } } = await client.auth.getUser()
  if (!user) redirect('/login')
  const { data: profile } = await client.from('profiles').select('role').eq('id', user.id).single()
  if (!profile || !roles.includes(profile.role)) redirect('/dashboard?access=denied')
  return { client, user, role: profile.role as string }
}
export const TEACHING_ROLES = ['admin', 'manager', 'volunteer', 'volunteer_senior', 'volunteer_lead']
