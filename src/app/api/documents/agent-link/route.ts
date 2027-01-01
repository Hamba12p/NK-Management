import { createServerSupabaseClient } from '@/lib/supabase/server'
import { feedHeaders, feedToken } from '@/lib/document-feed'

export async function POST() {
  const db = await createServerSupabaseClient()
  const { data: { user } } = await db.auth.getUser()
  if (!user) return Response.json({ error: 'Sign in required' }, { status: 401, headers: feedHeaders })
  const { data } = await db.from('profiles').select('role').eq('id', user.id).maybeSingle()
  if (data?.role !== 'admin') return Response.json({ error: 'Administrator required' }, { status: 403, headers: feedHeaders })
  const key = feedToken()
  if (!key) return Response.json({ error: 'Agent link is not configured' }, { status: 503, headers: feedHeaders })
  return Response.json({ path: `/api/document-feed?key=${key}` }, { headers: feedHeaders })
}
