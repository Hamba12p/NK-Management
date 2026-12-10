// Run the local visual fixture build without inheriting deployment credentials.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { spawn } from 'node:child_process'
const env={...process.env}
for(const line of readFileSync('.env.local','utf8').split(/\r?\n/)) {
  const key=line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/)?.[1]
  if(key)env[key]=''
}
Object.assign(env,{NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:55440',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic-fixture',SUPABASE_SERVICE_ROLE_KEY:''})
const baseline=process.argv.includes('--original')
const cwd=baseline?join(process.cwd(),'..','NK-Search-Baseline-a61a20d'):process.cwd()
const args=process.argv.includes('--build')?['build',...(baseline?['--webpack']:[])]:['start','--hostname','127.0.0.1','--port','3123']
const app=spawn(process.execPath,[join(cwd,'node_modules/next/dist/bin/next'),...args],{cwd,env,windowsHide:true,stdio:'inherit'})
process.on('SIGINT',()=>app.kill())
process.on('SIGTERM',()=>app.kill())
app.on('exit',code=>{process.exitCode=code||0})
