import { createClient } from '@supabase/supabase-js'
import { acceptsFeedToken, documentKey, feedHeaders, feedToken } from '@/lib/document-feed'

export const dynamic = 'force-dynamic'
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const pageSize = 100

function failure(status: number, error: string) {
  return Response.json({ error }, { status, headers: feedHeaders })
}

export async function GET(request: Request) {
  const url = new URL(request.url)
  const token = feedToken()
  const id = url.searchParams.get('file')
  const after = url.searchParams.get('after')
  if ((id !== null && !uuid.test(id)) || (after !== null && !uuid.test(after)) || (id && after)) {
    return failure(400, 'Invalid document or page identifier')
  }
  if (!token || !acceptsFeedToken(url.searchParams.get('key'), id ? documentKey(token, id) : token)) {
    return failure(401, 'Valid agent link required')
  }

  const endpoint = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!endpoint || !serviceKey) return failure(503, 'Document service unavailable')
  const db = createClient(endpoint, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  if (id) {
    const { data, error } = await db.from('documents').select('file_path')
      .eq('id', id).is('deleted_at', null).maybeSingle()
    if (error) return failure(502, 'Document lookup failed')
    if (!data) return failure(404, 'Document unavailable')
    const path = data.file_path
    if (!path || path.split('/').some((part: string) => !part || part === '.' || part === '..') || /[\\?#%]/.test(path)) {
      return failure(404, 'Document unavailable')
    }
    const signed = await db.storage.from('documents').createSignedUrl(path, 60, { download: true })
    if (signed.error || !signed.data) return failure(502, 'File download unavailable')
    return new Response(null, { status: 307, headers: { ...feedHeaders, Location: signed.data.signedUrl } })
  }

  let query = db.from('documents').select('id,name,mime_type,file_size,category,created_at')
    .is('deleted_at', null).order('id').limit(pageSize + 1)
  if (after) query = query.gt('id', after)
  const { data, error } = await query
  if (error) return failure(502, 'Document index unavailable')

  const page = data.slice(0, pageSize)
  const link = (field: 'file' | 'after', value: string) => {
    const target = new URL(url.pathname, url.origin)
    target.searchParams.set('key', field === 'file' ? documentKey(token, value) : token)
    target.searchParams.set(field, value)
    return target.href
  }
  return Response.json({
    documents: page.map(doc => ({ ...doc, download_url: link('file', doc.id) })),
    next: data.length > pageSize ? link('after', page[page.length - 1].id) : null,
  }, { headers: feedHeaders })
}
