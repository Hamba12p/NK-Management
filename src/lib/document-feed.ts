import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'

export const feedHeaders = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
}

export function feedToken() {
  const token = process.env.DOCUMENT_HUB_AGENT_TOKEN
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null
}

// A download link can be shared without granting access to the rest of the Hub.
export function documentKey(token: string, id: string) {
  return createHmac('sha256', token).update(`document:${id}`).digest('hex')
}

export function acceptsFeedToken(value: string | null, expected: string) {
  return !!value && /^[a-f0-9]{64}$/.test(value)
    && timingSafeEqual(Buffer.from(expected), Buffer.from(value))
}
