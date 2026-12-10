import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdirSync,writeFileSync,readFileSync } from 'node:fs'
import { fixtureSession } from './search-ui-fixture.mjs'
const require=createRequire(join(tmpdir(),'nk-hub-browser-tools','package.json'))
const {chromium}=require('playwright')
const {default:AxeBuilder}=require('@axe-core/playwright')
const before=process.argv.includes('--before')
const output=`artifacts/2027-upgrade/search-selectors/${before?'before':'after'}`
mkdirSync(output,{recursive:true})
const browser=await chromium.launch({channel:'msedge',headless:true,ignoreDefaultArgs:['--hide-scrollbars']})
const results=[]
try{
  for(const role of ['admin','volunteer']){
    const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block',reducedMotion:'reduce'})
    await context.route('**/*',route=>['http://127.0.0.1:3123','http://127.0.0.1:55440'].includes(new URL(route.request().url()).origin)?route.continue():route.abort())
    await context.addCookies([{name:'sb-127-auth-token',value:'base64-'+Buffer.from(JSON.stringify(fixtureSession(role))).toString('base64url'),domain:'127.0.0.1',path:'/',sameSite:'Lax'}])
    const page=await context.newPage(),errors=[]
    page.on('pageerror',error=>errors.push(error.message))
    await page.goto('http://127.0.0.1:3123/dashboard/classes',{waitUntil:'networkidle'})
    await page.getByRole('button',{name:'Search the Hub',exact:true}).click()
    const dialog=page.getByRole('dialog',{name:'Search the Hub',exact:true})
    if(before){
      const category=dialog.getByLabel('Category',{exact:true})
      const values=await category.locator('option').evaluateAll(options=>options.map(option=>option.value))
      for(const width of [390,768,1280]){
        await page.setViewportSize({width,height:900})
        await category.focus()
        await page.screenshot({path:`${output}/${role}-${width}.png`,fullPage:true,animations:'disabled'})
      }
      results.push({role,values,errors})
    }else{
      const category=dialog.getByRole('combobox',{name:'Category',exact:true})
      for(const width of [390,768,1280]){
        await page.setViewportSize({width,height:900})
        await category.click()
        const panel=page.getByRole('dialog',{name:'Choose Category',exact:true})
        await panel.waitFor()
        const box=await panel.boundingBox()
        assert(box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=901,'Picker escaped viewport')
        const scroll=await panel.getByRole('listbox').evaluate(element=>({scrolls:element.scrollHeight>element.clientHeight,width:getComputedStyle(element,'::-webkit-scrollbar').width,buttons:getComputedStyle(element,'::-webkit-scrollbar-button').display}))
        assert(scroll.scrolls);assert.equal(scroll.width,'8px');assert.equal(scroll.buttons,'none')
        await page.screenshot({path:`${output}/${role}-${width}.png`,fullPage:true,animations:'disabled'})
        const scan=await new AxeBuilder({page}).include('dialog').analyze()
        assert.deepEqual(scan.violations.map(v=>({id:v.id,nodes:v.nodes.length})),[])
        await page.keyboard.press('Escape')
        assert(await dialog.isVisible(),'Escape closed the outer search dialog')
        assert(await category.evaluate(el=>el===document.activeElement))
      }
      await category.click()
      const filter=page.getByLabel('Filter Category',{exact:true})
      await filter.fill(role==='admin'?'equipment':'sessions')
      assert.equal(await page.getByRole('option').count(),1)
      await filter.press('ArrowDown');await filter.press('Enter')
      assert.equal(await category.getAttribute('data-value'),role==='admin'?'equipment':'sessions')
      await dialog.getByText(role==='admin'?'Refine equipment':'Refine teaching sessions',{exact:true}).click()
      const status=dialog.getByRole('combobox',{name:'Status',exact:true})
      await status.focus();await page.keyboard.press('ArrowDown');await page.keyboard.press('End');await page.keyboard.press('Enter')
      assert.equal(await status.getAttribute('data-value'),role==='admin'?'newly_arrived':'cancelled')
      await status.click();await page.keyboard.press('Escape')
      assert(await dialog.isVisible())
      await status.click();await page.keyboard.press(role==='admin'?'w':'s');await page.keyboard.press('Enter')
      assert.equal(await status.getAttribute('data-value'),role==='admin'?'working':'scheduled')
      await category.click();await page.keyboard.press('Tab')
      assert(!(await page.getByRole('dialog',{name:'Choose Category',exact:true}).isVisible()))
      assert(await dialog.isVisible())
      await category.click();await dialog.getByLabel('Search words or record ID').click()
      assert(!(await page.getByRole('dialog',{name:'Choose Category',exact:true}).isVisible()))
      await category.click();await filter.fill('not-a-real-category')
      await page.getByText('No options match. Try another word.').waitFor()
      await filter.press('Escape')
      if(role==='admin'){
        const choose=async(label,value)=>{
          await dialog.getByRole('combobox',{name:label,exact:true}).click()
          await page.getByRole('dialog',{name:`Choose ${label}`,exact:true}).locator(`[role="option"][data-value="${value}"]`).click()
        }
        await choose('Category','documents')
        const refinements=dialog.locator('details')
        if(await refinements.getAttribute('open')===null)await refinements.locator('summary').click()
        await choose('Document category','policy')
        assert.equal(await dialog.getByRole('combobox',{name:'Document category',exact:true}).getAttribute('data-value'),'policy')
        await choose('Sort records','newest')
        assert.equal(await dialog.getByRole('combobox',{name:'Sort records',exact:true}).getAttribute('data-value'),'newest')
        await choose('Search in','pages')
        assert.equal(await dialog.getByRole('combobox',{name:'Search in',exact:true}).getAttribute('data-value'),'pages')
        await choose('Search in','all')
      }
      await category.click()
      const names=await page.getByRole('option').evaluateAll(options=>options.map(option=>option.getAttribute('data-value')))
      const baseline=JSON.parse(readFileSync('artifacts/2027-upgrade/search-selectors/before/results.json','utf8')).find(item=>item.role===role)
      assert.deepEqual(names,baseline.values,'Category values or role permissions changed')
      if(role==='volunteer')for(const blocked of ['learners','requests','equipment','team'])assert(!names.includes(blocked))
      await page.keyboard.press('Escape')
      await page.evaluate(()=>document.documentElement.dataset.theme='dark')
      await category.click()
      await page.screenshot({path:`${output}/${role}-dark.png`,fullPage:true,animations:'disabled'})
      const dark=await new AxeBuilder({page}).include('dialog').analyze()
      assert.deepEqual(dark.violations.map(v=>({id:v.id,nodes:v.nodes.length})),[])
      await page.keyboard.press('Escape')
      await page.emulateMedia({forcedColors:'active'})
      await category.click()
      await page.screenshot({path:`${output}/${role}-forced-colours.png`,fullPage:true,animations:'disabled'})
      await page.keyboard.press('Escape')
      results.push({role,viewports:3,keyboard:'PASS',filtering:'PASS',nestedEscape:'PASS',darkTheme:'PASS',forcedColours:'captured',axeViolations:0,errors})
    }
    assert.deepEqual(errors,[])
    await context.close()
  }
}finally{await browser.close()}
writeFileSync(`${output}/results.json`,JSON.stringify(results,null,2)+'\n')
console.log(JSON.stringify(results,null,2))
