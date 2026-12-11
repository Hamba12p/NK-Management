import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fixtureSession } from './search-ui-fixture.mjs'
const require=createRequire(join(tmpdir(),'nk-hub-browser-tools','package.json'))
const {chromium}=require('playwright')
const {default:AxeBuilder}=require('@axe-core/playwright')
const output='artifacts/2027-upgrade/search/journeys'
mkdirSync(output,{recursive:true})
const browser=await chromium.launch({channel:'msedge',headless:true})
const results=[]
try {
  for(const role of ['admin','volunteer']){
    const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block',reducedMotion:'reduce'})
    let failDocuments=false
    await context.route('**/*',route=>{
      const url=new URL(route.request().url())
      if(failDocuments&&url.pathname==='/rest/v1/documents'&&url.searchParams.has('or'))return route.fulfill({status:500,contentType:'application/json',body:'{"message":"Synthetic failure"}'})
      return ['http://127.0.0.1:3123','http://127.0.0.1:55440'].includes(url.origin)?route.continue():route.abort()
    })
    await context.addCookies([{name:'sb-127-auth-token',value:'base64-'+Buffer.from(JSON.stringify(fixtureSession(role))).toString('base64url'),domain:'127.0.0.1',path:'/',sameSite:'Lax'}])
    const page=await context.newPage(),errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.goto('http://127.0.0.1:3123/dashboard/classes',{waitUntil:'networkidle'})
    const launcher=page.getByRole('button',{name:'Search the Hub',exact:true})
    await launcher.focus();await page.keyboard.press('Control+k')
    const dialog=page.getByRole('dialog',{name:'Search the Hub'})
    await dialog.waitFor()
    const chooseOption=async(label,value)=>{
      await dialog.getByRole('combobox',{name:label,exact:true}).click()
      await page.getByRole('dialog',{name:`Choose ${label}`,exact:true}).locator(`[role="option"][data-value="${value}"]`).click()
    }
    const input=dialog.getByLabel('Search words or record ID')
    assert(await input.evaluate(element=>element===document.activeElement))
    await input.fill('roll call')
    await dialog.getByRole('link',{name:/Roll-call and attendance/}).waitFor()
    const last=dialog.locator('a,button,input,select').last()
    await last.focus();await page.keyboard.press('Tab')
    assert(await page.evaluate(()=>Boolean(document.activeElement.closest('dialog'))),'Focus escaped modal')
    await page.keyboard.press('Escape')
    assert(await launcher.evaluate(element=>element===document.activeElement),'Focus did not return')
    await launcher.click()
    if(role==='admin'){
      await input.fill('printer')
      await dialog.getByRole('button',{name:'Equipment',exact:true}).click()
      assert.equal(await dialog.getByRole('combobox',{name:'Category',exact:true}).getAttribute('data-value'),'equipment')
      await dialog.getByText('Refine equipment',{exact:true}).click()
      const request=page.waitForRequest(req=>new URL(req.url()).pathname==='/rest/v1/equipment'&&new URL(req.url()).searchParams.get('status')==='eq.working')
      await chooseOption('Status','working');await request
      await dialog.getByLabel('From date').fill('2027-02-10');await dialog.getByLabel('To date').fill('2027-02-01')
      await dialog.getByRole('alert').filter({hasText:'end date'}).waitFor()
      await dialog.getByRole('button',{name:'Reset search'}).click()
      failDocuments=true
      await input.fill('Synthetic')
      await dialog.getByRole('alert').filter({hasText:'Other results'}).waitFor()
      await dialog.getByRole('link',{name:/Synthetic Entry class/}).waitFor()
      assert.equal(await input.inputValue(),'Synthetic')
      failDocuments=false
      await dialog.getByRole('button',{name:'Retry search'}).click()
      await dialog.getByRole('link',{name:/Synthetic handbook/}).waitFor()
      await dialog.getByRole('button',{name:'Reset search'}).click()
    }else{
      await dialog.getByRole('combobox',{name:'Category',exact:true}).click()
      const options=await page.getByRole('option').evaluateAll(options=>options.map(option=>option.getAttribute('data-value')))
      for(const category of ['learners','requests','equipment','team'])assert(!options.includes(category))
      await page.keyboard.press('Escape')
    }
    for(const width of [390,768,1280]){
      await page.setViewportSize({width,height:900})
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
      await input.fill(role==='admin'?'password':'roll call')
      await page.waitForTimeout(500)
      await page.screenshot({path:`${output}/${role}-search-${width}.png`,fullPage:true,animations:'disabled'})
    }
    const axe=await new AxeBuilder({page}).include('dialog').analyze()
    const violations=axe.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.length}))
    assert.deepEqual(violations,[],'Search accessibility violations')
    await page.keyboard.press('Escape')
    await page.setViewportSize({width:390,height:900})
    const box=await launcher.boundingBox();assert(box.width>=44&&box.height>=44)
    if(role==='admin'){
      await page.goto('http://127.0.0.1:3123/dashboard/settings?tab=profile',{waitUntil:'networkidle'})
      await launcher.click();await input.fill('password')
      await dialog.getByRole('link',{name:/Change password/}).click()
      await page.waitForURL('**/dashboard/settings?tab=password')
      await page.getByLabel('New password',{exact:true}).waitFor()
      await launcher.click();await context.setOffline(true);await input.fill('printer')
      await dialog.getByRole('link',{name:/Equipment log/}).waitFor()
      await dialog.getByRole('alert').waitFor()
      assert.equal(await input.inputValue(),'printer')
      await context.setOffline(false)
      await dialog.getByRole('button',{name:'Retry search'}).click()
      await dialog.getByRole('alert').waitFor({state:'hidden'})
      await page.keyboard.press('Escape')
    }
    assert.deepEqual(errors,[])
    results.push({role,keyboard:'PASS',focusReturn:'PASS',mobile:'PASS',suggestions:'PASS',filters:role==='admin'?'PASS':'role-restricted',partialFailure:role==='admin'?'PASS':null,offlineRecovery:role==='admin'?'PASS':null,settingsDeepLink:role==='admin'?'PASS':null,axe:violations,errors})
    await context.close()
  }
}finally{await browser.close()}
writeFileSync(`${output}/results.json`,JSON.stringify(results,null,2)+'\n')
console.log(JSON.stringify(results,null,2))
