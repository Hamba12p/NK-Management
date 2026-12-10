// Own the fixture and preview lifecycle for one complete browser check.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
const mode=process.argv[2]||'journeys'
if(!['journeys','baseline','after','selectors-before','selectors-after'].includes(mode))throw new Error('Unknown validation mode')
const children=[]
function start(file,args=[],options={}){const child=spawn(process.execPath,[file,...args],{windowsHide:true,stdio:'inherit',...options});children.push(child);return child}
try{
  const fixture=start('scripts/2027/search-ui-fixture.mjs')
  const env={...process.env}
  for(const line of readFileSync('.env.local','utf8').split(/\r?\n/)){
    const key=line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/)?.[1]
    if(key)env[key]=''
  }
  Object.assign(env,{NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:55440',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'synthetic-fixture',SUPABASE_SERVICE_ROLE_KEY:''})
  const cwd=mode==='baseline'?join(process.cwd(),'..','NK-Search-Baseline-a61a20d'):process.cwd()
  const preview=start(join(cwd,'node_modules/next/dist/bin/next'),['start','--hostname','127.0.0.1','--port','3123'],{env,cwd})
  let ready=false
  for(let i=0;i<40;i++){
    if(fixture.exitCode!==null||preview.exitCode!==null)throw new Error('Fixture or preview stopped before validation')
    try{const response=await fetch('http://127.0.0.1:3123/login');if(response.ok){ready=true;break}}catch{}
    await new Promise(resolve=>setTimeout(resolve,250))
  }
  if(!ready)throw new Error('Preview did not become ready')
  const check=start(mode.startsWith('selectors-')?'scripts/2027/check-search-selectors.mjs':mode==='journeys'?'scripts/2027/check-search-browser.mjs':'scripts/2027/capture-search-routes.mjs',mode==='selectors-before'?['--before']:mode==='baseline'?['--resume']:mode==='after'?['--after']:[])
  const [code]=await once(check,'exit')
  if(code!==0)throw new Error('Browser validation failed')
}finally{
  for(const child of children.reverse())if(child.exitCode===null){const closed=once(child,'exit');child.kill();await closed}
}
