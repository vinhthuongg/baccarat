// Run scripts/check.ps1 -Ui to manage the bundled and source fixture servers.
// Each case gets a new browser context with a clean simulated wallet.
const {chromium} = require('playwright-core')
const assert = require('node:assert/strict')
const cases = [
  ['Tool', '8183/tool.html', 1280],
  ['Mobile', '8183/tool.html', 430],
  ['30s', '8183/tool.html#delay30', 980],
  ['DOM', '8181/tests/dom.html', 980],
  ['Motion off', '8181/tests/dom.html', 980, 'reduce'],
  ['PC DOM', '8181/tests/desktop.html', 980],
  ['Layout', '8181/tests/layout.html', 1800],
  ['Source', '8182/#sexy/baccarat-c08', 430],
  ['Touch', '8183/tool.html#view', 430],
  ['Delay', '8183/tool.html#framing', 1280],
  ['Idle', '18176/tool.html', 1174],
]

async function idleDelay(page) {
  const other = await page.context().newPage()
  try {
    await other.goto(page.url())
    const range = page.locator('#delay')
    assert.ok(await page.isDisabled('#stop'))
    await range.press('Home')
    await range.press('ArrowRight')
    assert.equal(await range.inputValue(),'10')
    // Replay the values visible in the recording from a separate, older
    // window, before playback or any PC/Mobile viewer has been opened.
    await other.evaluate(async ()=>{
      for (const ms of [60,25940,26700,29970,30000,28070,60,26700,29970,60]) {
        localStorage.setItem('baccarat.studio-delay-ms',String(ms))
        await new Promise(resolve=>setTimeout(resolve,75))
      }
    })
    assert.equal(await range.inputValue(),'10','Idle Tool received an unrelated window change')
    const rect = await range.boundingBox()
    const y = rect.y+rect.height/2
    await page.bringToFront()
    await page.mouse.move(rect.x+9,y)
    await page.mouse.down()
    await page.mouse.move(rect.x+rect.width*.4,y,{steps:15})
    const selected = await range.inputValue()
    assert.ok(+selected > 11000 && +selected < 13000)
    await page.mouse.up()
    await other.locator('#delay').press('End')
    await page.waitForTimeout(1100)
    assert.equal(await range.inputValue(),selected,'Another Tool changed the selected delay')
    await page.reload()
    assert.equal(await range.inputValue(),selected,'The Tool did not remember its own delay')
    await range.press('Home')
    await page.reload()
    assert.equal(await range.inputValue(),'0')
  } finally { await other.close() }
}

async function delayControls(page) {
  await page.getByText('Xem thử căn hình',{exact:true}).waitFor({state:'attached',timeout:12000})
  const pc = page.frameLocator('iframe[title="pc"]')
  await pc.locator('[data-do="account"]').first().evaluate(button=>button.click())
  const toolSlider = page.locator('#delay')
  const pcSlider = pc.locator('.delay-control input')
  const key = 'baccarat.delay.v2.tool'
  await page.evaluate(key=>{
    window.delayEvents = 0
    addEventListener('storage',e=>{ if(e.key===key) window.delayEvents++ })
  },key)
  // Changes from the paired PC must go directly to the Tool without any
  // storage events from the PC, including when edits arrive in a burst.
  const burst = [20,90,40,80,180,200,100,350]
  await pcSlider.evaluate((range,values)=>{
    for (const ms of values) {
      range.value = ms
      range.dispatchEvent(new Event('input'))
    }
  },burst)
  await page.waitForTimeout(400)
  const updates = await page.evaluate(()=>window.delayEvents)
  assert.equal(updates,0,'The PC should never write the Tool preference')
  async function stable(value) {
    await page.waitForFunction(({key,value})=>{
      const pc = document.querySelector('iframe[title=pc]').contentDocument
      return document.querySelector('#delay').value===value &&
        pc.querySelector('.delay-control input').value===value && localStorage.getItem(key)===value
    },{key,value},{timeout:2500})
  }
  await stable('350')
  console.log('Delay burst PASS', updates, 'events')
  await toolSlider.press('End')
  await stable('30000')
  await pcSlider.press('Home')
  await stable('0')
  await toolSlider.press('ArrowRight')
  await stable('10')
  for (const [control,other] of [[toolSlider,pcSlider],[pcSlider,toolSlider]]) {
    if (control===pcSlider) await page.locator('iframe[title=pc]').scrollIntoViewIfNeeded()
    await control.scrollIntoViewIfNeeded()
    const rect = await control.boundingBox()
    const y = rect.y+rect.height/2
    const start = await control.inputValue()
    await page.mouse.move(rect.x+rect.width*.3,y)
    await page.mouse.down()
    await page.mouse.move(rect.x+rect.width*.63,y,{steps:14})
    const held = await control.inputValue()
    assert.ok(+held>17500 && +held<20000,'Mouse moves the slider while held: '+held)
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),start)
    await other.evaluate(range=>{
      range.value=710
      range.dispatchEvent(new Event('input'))
    })
    await page.waitForTimeout(1150)
    assert.equal(await control.inputValue(),held,'An external update and FPS refresh cannot move the thumb')
    await page.mouse.up()
    await stable(held)
    await control.press('Home')
    await stable('0')
  }
  await pcSlider.press('ArrowRight')
  await stable('10')
  await page.waitForTimeout(300)
  assert.equal(await toolSlider.inputValue(),'10')
  assert.equal(await page.locator('#delay-value').textContent(),'0,01 s')
  assert.equal(await pc.locator('.delay-control output').textContent(),'10 ms')
}

async function touch(page) {
  const table = page.frameLocator('iframe[title="mobile"]')
  const read = selector => table.locator(selector).textContent()
  const tap = selector => table.locator(selector).tap({timeout:3000})
  await page.getByText('Xem bàn đang phát',{exact:true}).waitFor({state:'attached',timeout:12000})
  await tap('[data-chip="5000"]')
  await tap('[data-zone="0"]')
  await table.locator('[data-zone="0"] .mt-stake').filter({hasText:'7,000'}).waitFor({timeout:2500})
  assert.equal(await read('.mt-wallet span'),'32,750.00')
  assert.equal(await read('[data-zone="0"] .mt-added'),'')
  assert.ok(await table.locator('[data-cmd="confirm"]').isDisabled())
  await tap('[data-cmd="repeat"]')
  await table.locator('[data-zone="0"] .mt-stake').filter({hasText:'14,000'}).waitFor({timeout:2500})
  assert.equal(await read('.mt-wallet span'),'25,750.00')
  assert.ok(await table.locator('[data-cmd="cancel"]').isDisabled())
}

async function check(browser, [label,path,width,reducedMotion]) {
  const context = await browser.newContext({viewport:{width,height:960},reducedMotion,hasTouch:label==='Touch'})
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.stack))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
  const status = path.startsWith('8183') ? 'body > output:first-child' : 'output'
  try {
    if (label === 'Tool' && process.env.UI_SHOTS) {
      await page.exposeFunction('capturePayout', async kind => {
        assert.ok(['tie','win'].includes(kind))
        for (const [view,selector] of [['pc','#gameMessage'],['mobile','.mt-notice']]) {
          const frame = page.locator('iframe[title="'+view+'"]')
          // The controller clips the test frames below its controls.
          const old = await frame.evaluate(el=>{
            const style = el.style.cssText
            el.style.cssText = 'position:fixed;inset:0;border:0;z-index:9999'
            return style
          })
          try {
            await frame.contentFrame().locator(selector).screenshot({
              path:require('node:path').join(process.env.UI_SHOTS,view+'-'+kind+'.png'),
              animations:'disabled',timeout:2000})
          } finally { await frame.evaluate((el,style)=>{el.style.cssText=style},old) }
        }
      })
    }
    await page.goto('http://127.0.0.1:' + path)
    if (label === 'Source') {
      await page.locator('#page .mt-board').waitFor({timeout:5000})
      const decoders = await page.evaluate(() =>
        [BaccaratWire.decode, BaccaratResult.decode, BaccaratStatistics.decodePools].map(fn => typeof fn))
      assert.deepEqual(decoders, ['function', 'function', 'function'])
      await page.goto('http://127.0.0.1:8182/tests/reference.html')
      await page.locator('.notice-examples').waitFor({timeout:5000})
      assert.deepEqual(errors, [])
      console.log('Source PASS C08, three shared decoders and reference page')
      return await context.close()
    }
    if (label === 'Touch' || label === 'Delay' || label === 'Idle') {
      if (label === 'Touch') await touch(page)
      else if (label === 'Idle') await idleDelay(page)
      else await delayControls(page)
      assert.deepEqual(errors,[])
      console.log(label,'PASS')
      return await context.close()
    }
    const expected = label === 'Layout' ? 4 : 1
    await page.waitForFunction(({status,expected}) => {
      const reports = Array.from(document.querySelectorAll(status))
      return reports.length === expected && reports.every(el => /PASS|FAIL/.test(el.textContent))
    },{status,expected},{timeout:label==='30s' ? 55000 : 23000})
  } catch (error) { errors.push(error.message) }
  const result = await page.locator(status).allTextContents()
  console.log(label, ...result, ...errors.slice(0,4))
  if (errors.length || !result.length || result.some(text => !text.includes('PASS'))) process.exitCode = 1
  await context.close()
}

async function main() {
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_TEST_BINARY})
  try {
    const selected = cases.filter(([label]) => process.argv.length < 3 || process.argv.slice(2).includes(label))
    if (!selected.length) throw Error('Unknown test name')
    for (let i=0;i<selected.length;i+=2) {
      await Promise.all(selected.slice(i,i+2).map(item=>check(browser,item)))
    }
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
