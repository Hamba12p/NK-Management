import { spawn, spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { writeFileSync } from 'node:fs'
const args=['-X','-q','-t','-A','-w','-h','127.0.0.1','-p','55439','-U','postgres','-d','nk_hub_review','-v','ON_ERROR_STOP=1']
const actor=randomUUID()
const run=input=>{const r=spawnSync('psql',args,{input,encoding:'utf8'});if(r.status!==0)throw new Error(r.stderr);return r.stdout.trim().split('\n').at(-1)}
run(`insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data) values('${actor}','${actor}@example.invalid','{"full_name":"Concurrency QA","role":"manager"}','{"staffhub_role":"manager"}');`)
const prefix=`begin;set local role authenticated;select set_config('request.jwt.claim.sub','${actor}',true);`
const cls=JSON.parse(run(`${prefix}select to_json(public.create_hub_class(jsonb_build_object('programme_id',(select id from public.hub_programmes where code='ENTRY'),'name','Concurrency ${actor}','start_date','2027-01-04','meeting_days',jsonb_build_array(1,2,4),'start_time','09:00','end_time','11:00','capacity',1)));commit;`))
run(`${prefix}update public.hub_classes set status='open_for_enrolment' where id='${cls}';commit;`)
const learners=['One','Two'].map(name=>JSON.parse(run(`${prefix}select to_json(public.register_hub_learner('{"full_name":"Concurrency ${name}"}'));commit;`)))
function compete(id){return new Promise(resolve=>{const p=spawn('psql',args);let errors='';p.stderr.on('data',x=>errors+=x);p.on('close',code=>resolve({code,capacityRejected:errors.includes('This class is full')}));p.stdin.end(`${prefix}select public.set_hub_enrolment('{"learner_id":"${id}","class_id":"${cls}"}');select pg_sleep(0.5);commit;`)})}
const outcomes=await Promise.all(learners.map(compete))
assert.equal(outcomes.filter(x=>x.code===0).length,1)
assert.equal(outcomes.filter(x=>x.capacityRejected).length,1)
assert.equal(Number(run(`select count(*) from public.learner_enrolments where class_id='${cls}' and status='active';`)),1)
const report={result:'PASS',assertion:'Two concurrent requests for one seat: exactly one enrolment commits; the other receives the capacity error.',outcomes}
writeFileSync('artifacts/hub-upgrade/concurrency-results.json',JSON.stringify(report,null,2));console.log(report)
