import test from 'node:test'
import assert from 'node:assert/strict'
import { filterSelectOptions,moveSelectIndex,typeaheadSelectIndex } from '../src/lib/select-options.ts'

const options=[
  {value:'all',label:'All categories'},
  {value:'classes',label:'Classes',group:'Teaching'},
  {value:'sessions',label:'Sessions and roll-call',group:'Teaching'},
  {value:'documents',label:'Documents',group:'Work',description:'Policies and templates'},
  {value:'cafe',label:'Café volunteers',group:'People'},
]
test('selector filtering matches labels, groups, accents and multiword descriptions',()=>{
  assert.deepEqual(filterSelectOptions(options,'teaching').map(x=>x.value),['classes','sessions'])
  assert.deepEqual(filterSelectOptions(options,'templates policy').map(x=>x.value),[])
  assert.deepEqual(filterSelectOptions(options,'policies templates').map(x=>x.value),['documents'])
  assert.deepEqual(filterSelectOptions(options,'cafe').map(x=>x.value),['cafe'])
  assert.deepEqual(filterSelectOptions(options,''),options)
  assert.equal(filterSelectOptions(options,'missing').length,0)
})
test('arrow, home and end navigation stays within available options',()=>{
  assert.equal(moveSelectIndex(5,0,'ArrowUp'),0)
  assert.equal(moveSelectIndex(5,4,'ArrowDown'),4)
  assert.equal(moveSelectIndex(5,1,'ArrowDown'),2)
  assert.equal(moveSelectIndex(5,2,'Home'),0)
  assert.equal(moveSelectIndex(5,0,'End'),4)
  assert.equal(moveSelectIndex(0,0,'ArrowDown'),-1)
})
test('compact selectors retain typeahead without changing the selected value',()=>{
  assert.equal(typeaheadSelectIndex(options,'doc',0),3)
  assert.equal(typeaheadSelectIndex(options,'cafe',3),4)
  assert.equal(typeaheadSelectIndex(options,'unknown',2),2)
  assert.equal(options[0].value,'all')
})
