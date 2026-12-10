import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readdirSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { fixtureIds, fixtureSession } from './search-ui-fixture.mjs'
const require=createRequire(join(tmpdir(),'nk-hub-browser-tools','package.json'))
const { chromium }=require('playwright')
const phase=process.argv.includes('--after')?'after':'baseline'
const output=`artifacts/2027-upgrade/search/${phase}`
mkdirSync(output,{recursive:true})
function pages(path){return readdirSync(path,{withFileTypes:true}).flatMap(e=>e.isDirectory()?pages(join(path,e.name)):e.name==='page.tsx'?[path.replaceAll('\\','/').slice('src/app'.length)||'/']:[])}
const routes=pages('src/app').sort()
const browser=await chromium.launch({channel:'msedge',headless:true})
const results=process.argv.includes('--resume')&&existsSync(`${output}/routes.json`)?JSON.parse(readFileSync(`${output}/routes.json`,'utf8')).results:[]
try {
  for(const role of ['admin','volunteer']) {
    const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block',reducedMotion:'reduce'})
    await context.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(['/api/obx/me','/api/onboarding/roster'].includes(url.pathname))return route.fulfill({status:401,contentType:'application/json',body:'{"error":"Synthetic fixture: no passport session"}'})
      return ['http://127.0.0.1:3123','http://127.0.0.1:55440'].includes(url.origin)?route.continue():route.abort()
    })
    await context.addCookies([{name:'sb-127-auth-token',value:'base64-'+Buffer.from(JSON.stringify(fixtureSession(role))).toString('base64url'),domain:'127.0.0.1',path:'/',sameSite:'Lax'}])
    const page=await context.newPage()
    for(const template of routes){
      if([390,768,1280].every(width=>results.some(result=>result.role===role&&result.template===template&&result.width===width&&!result.error)))continue
      const path=template.replace('/classes/[sessionId]/attendance',`/classes/${fixtureIds.session}/attendance`).replace('/classes/[sessionId]',`/classes/${fixtureIds.class}`).replace('/programs/[id]',`/programs/${fixtureIds.program}`).replace('/documents/[id]',`/documents/${fixtureIds.document}`)
      const errors=[];const onError=e=>errors.push(e.message.slice(0,160));page.on('pageerror',onError)
      try {
        await page.goto(`http://127.0.0.1:3123${path}`,{waitUntil:'networkidle',timeout:45000})
        await page.waitForTimeout(250)
        for(const width of [390,768,1280]){
          await page.setViewportSize({width,height:900})
          await page.screenshot({path:`${output}/${role}-${template.replaceAll('/','_').replaceAll('[','').replaceAll(']','')||'root'}-${width}.png`,fullPage:true,animations:'disabled'})
          results.push({role,template,width,actualPath:new URL(page.url()).pathname,errors:[...errors],overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)})
        }
      }catch(error){results.push({role,template,error:error.message.slice(0,180)})}
      page.off('pageerror',onError)
      writeFileSync(`${output}/routes.json`,JSON.stringify({evidence:'Synthetic HTTP visual fixture only; not Auth/RLS acceptance',phase,results},null,2)+'\n')
      console.log(`${phase}: ${role} ${template}`)
    }
    await context.close()
  }
}finally{await browser.close()}
console.log(`Captured ${results.filter(r=>r.width).length} route/role/viewport states.`)
