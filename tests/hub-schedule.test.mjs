import assert from 'node:assert/strict'
import test from 'node:test'
import { generateCalendar, computersNeeded, hubDate, overlap, suggestRotation } from '../src/lib/hub/schedule.ts'
import { canTeachingVolunteerAccessPath } from '../src/lib/staffhub-access.ts'

test('Entry has 15 sessions and closures shift the remaining sequence',()=>{
  const dates=generateCalendar('2027-01-03',[1,2,4],15,['2027-01-05'])
  assert.equal(dates.length,15);assert.deepEqual(dates.slice(0,3),['2027-01-04','2027-01-07','2027-01-11'])
  assert.equal(new Set(dates).size,15);assert(!dates.includes('2027-01-05'))
})
test('Advanced has ten afternoon-capable dates and rejects invalid inputs',()=>{
  assert.equal(generateCalendar('2027-01-04',[1,4],10).at(-1),'2027-02-04')
  assert.throws(()=>generateCalendar('2027-02-30',[1],10));assert.throws(()=>generateCalendar('2027-01-01',[],10));assert.throws(()=>generateCalendar('2027-01-01',[9],10))
})
test('Kampala date, paired machines and half-open overlaps remain precise',()=>{
  assert.equal(hubDate(new Date('2027-01-03T22:00:00Z')),'2027-01-04')
  assert.equal(computersNeeded(17,2),9);assert.equal(computersNeeded(10,1),10)
  assert.equal(overlap('2027-01-01T09:00Z','2027-01-01T11:00Z','2027-01-01T11:00Z','2027-01-01T13:00Z'),false)
})
test('rotation never double books a volunteer and leaves existing leads intact',()=>{
  const people=[{id:'a',name:'A'},{id:'b',name:'B'}]
  const slots=[{id:'1',starts_at:'2099-01-05T09:00Z',ends_at:'2099-01-05T11:00Z',lead:'a',support:[],completed:false},{id:'2',starts_at:'2099-01-05T09:00Z',ends_at:'2099-01-05T11:00Z',lead:null,support:[],completed:false}]
  assert.deepEqual(suggestRotation(people,slots),[{session_id:'2',volunteer_profile_id:'b'}])
  assert.equal(slots[1].lead,null)
})
test('teacher access is limited to teaching and notification settings',()=>{
  for(const p of ['/dashboard/classes','/dashboard/classes/id/attendance','/dashboard/hub','/dashboard/settings','/api/push/subscriptions'])assert(canTeachingVolunteerAccessPath(p))
  for(const p of ['/dashboard/learners','/dashboard/dpo/register','/dashboard/workspace','/dashboard/classes-other','/api/push/dispatch','/api/onboarding/roster'])assert.equal(canTeachingVolunteerAccessPath(p),false)
})
