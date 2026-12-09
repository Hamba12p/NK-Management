export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const HUB_TIMEZONE = 'Africa/Kampala'

export function hubDate(value = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: HUB_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(value)
}

export function formatHubDate(value: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: HUB_TIMEZONE, day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(value.length === 10 ? `${value}T12:00:00+03:00` : value))
}

export function formatHubTime(value: string) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: HUB_TIMEZONE, hour: '2-digit', minute: '2-digit' }).format(new Date(value))
}

export function generateCalendar(start: string, days: number[], count: number, closed: string[] = []) {
  const date = new Date(`${start}T12:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== start) throw new Error('Choose a valid start date.')
  if (!days.length || days.some(day => !Number.isInteger(day) || day < 0 || day > 6)) throw new Error('Choose at least one meeting day.')
  if (!Number.isInteger(count) || count < 1 || count > 100) throw new Error('Invalid session count.')
  const dates: string[] = []
  for (let attempts = 0; dates.length < count && attempts < 730; attempts++) {
    const value = date.toISOString().slice(0, 10)
    if (days.includes(date.getUTCDay()) && !closed.includes(value)) dates.push(value)
    date.setUTCDate(date.getUTCDate() + 1)
  }
  if (dates.length !== count) throw new Error('The calendar extends beyond two years. Review meeting days and closures.')
  return dates
}

export function computersNeeded(seats: number, learnersPerComputer: number) {
  return Math.ceil(seats / learnersPerComputer)
}

export function overlap(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  return Date.parse(aStart) < Date.parse(bEnd) && Date.parse(bStart) < Date.parse(aEnd)
}

export type RotationSlot = { id: string; starts_at: string; ends_at: string; lead: string | null; support: string[]; completed: boolean; cancelled?: boolean }
export function suggestRotation(volunteers: { id: string; name: string }[], slots: RotationSlot[]) {
  const counts = new Map(volunteers.map(v => [v.id, slots.filter(s => s.completed && (s.lead === v.id || s.support.includes(v.id))).length]))
  const previousDay = new Map<string, number>()
  const weekdayCounts = new Map<string, number>()
  const booked = slots.filter(s => !s.cancelled).map(s => ({ ...s }))
  for (const slot of [...booked].sort((a, b) => a.starts_at.localeCompare(b.starts_at))) {
    const day = new Date(`${hubDate(new Date(slot.starts_at))}T12:00:00Z`).getUTCDay()
    for (const id of [slot.lead, ...slot.support].filter((id): id is string => !!id)) {
      previousDay.set(id, day)
      weekdayCounts.set(`${id}:${day}`, (weekdayCounts.get(`${id}:${day}`) || 0) + 1)
    }
  }
  const proposals: { session_id: string; volunteer_profile_id: string }[] = []
  for (const slot of booked.filter(s => !s.completed && !s.lead && Date.parse(s.starts_at) > Date.now()).sort((a, b) => a.starts_at.localeCompare(b.starts_at))) {
    const day = new Date(`${hubDate(new Date(slot.starts_at))}T12:00:00Z`).getUTCDay()
    const eligible = volunteers.filter(v => !slot.support.includes(v.id) && !booked.some(s => s.id !== slot.id && (s.lead === v.id || s.support.includes(v.id)) && overlap(s.starts_at, s.ends_at, slot.starts_at, slot.ends_at)))
    eligible.sort((a, b) => (counts.get(a.id)! - counts.get(b.id)!) || (weekdayCounts.get(`${a.id}:${day}`) || 0) - (weekdayCounts.get(`${b.id}:${day}`) || 0) || Number(previousDay.get(a.id) === day) - Number(previousDay.get(b.id) === day) || a.name.localeCompare(b.name))
    const selected = eligible[0]
    if (!selected) continue
    slot.lead = selected.id
    counts.set(selected.id, counts.get(selected.id)! + 1)
    previousDay.set(selected.id, day)
    weekdayCounts.set(`${selected.id}:${day}`, (weekdayCounts.get(`${selected.id}:${day}`) || 0) + 1)
    proposals.push({ session_id: slot.id, volunteer_profile_id: selected.id })
  }
  return proposals
}
