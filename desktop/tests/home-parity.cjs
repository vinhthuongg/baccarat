// Run against the packaged EXE. The PC popup and the QR client use separate storage.
const {chromium, webkit} = require('playwright-core')
const assert = require('node:assert/strict')
const path = require('node:path')
const origin = 'http://127.0.0.1:18176'
const sizes = [[320,568],[360,800],[390,844],[430,842],[480,920]]

async function layout(page, selectors) {
  return page.evaluate(async selectors => {
    await document.fonts.ready
    await new Promise(requestAnimationFrame)
    const boxes = {}
    for (const selector of selectors) {
      const nodes = [...document.querySelectorAll(selector)]
      if (!nodes.length) throw Error('Missing ' + selector)
      boxes[selector] = nodes.map(node => {
        const {x,y,width,height} = node.getBoundingClientRect()
        const css = getComputedStyle(node)
        return [x,y,width,height].map(Math.round).concat(css.fontSize,css.color)
      })
    }
    return {title:document.title,boxes,overflow:document.documentElement.scrollWidth>innerWidth+1}
  }, selectors)
}

async function compare(pc,phone,name,selectors) {
  await Promise.all([pc,phone].map(page=>page.evaluate(async()=>{
    const images=[...document.images].filter(img=>img.loading!=='lazy' && img.getClientRects().length)
    await Promise.all(images.map(async img=>{
      try { await img.decode() }
      catch { throw Error('Cannot decode ' + img.getAttribute('src')) }
    }))
  })))
  for (const [width,height] of sizes) {
    await Promise.all([pc,phone].map(async page=>{
      await page.setViewportSize({width,height})
      // The playfield applies its scale in a ResizeObserver after layout.
      if (name==='table') await page.waitForFunction(({width,height})=>{
        const box=document.querySelector('.mt-board').getBoundingClientRect()
        return Math.abs(box.width-Math.min(width,height*430/842))<1
      },{width,height})
    }))
    const [reference,actual] = await Promise.all([pc,phone].map(page=>layout(page,selectors)))
    assert.equal(actual.overflow,false,name+' overflow '+width)
    assert.deepEqual(actual,reference,name+' PC and QR '+width)
    if (process.env.UI_SHOTS && (width===430 || width===320)) {
      await Promise.all([pc,phone].map((page,i)=>page.screenshot({
        path:path.join(process.env.UI_SHOTS,name+'-'+width+(i?'-qr':'-pc')+'.png'),animations:'disabled',
      })))
    }
  }
  console.log('PASS',name,'PC and QR geometry, type and color at',sizes.map(([w])=>w).join('/'))
}

async function main() {
  const engine = process.env.HOME_TEST_ENGINE==='webkit' ? webkit : chromium
  const browser = await engine.launch({headless:true,executablePath:engine===chromium ? process.env.CHROMIUM_TEST_BINARY : undefined})
  const context = await browser.newContext({viewport:{width:1120,height:960},reducedMotion:'reduce'})
  const mobile = await browser.newContext({isMobile:true,hasTouch:true,viewport:{width:390,height:844},reducedMotion:'reduce'})
  const errors = []
  for (const c of [context,mobile]) {
    c.setDefaultTimeout(10000)
    c.on('page',page=>page.on('pageerror',e=>errors.push([new URL(page.url()).hash,e.message.replace(/\/[a-f0-9]{32}\//g,'/…/')])))
  }
  const tool = await context.newPage()
  const phone = await mobile.newPage()
  try {
    await tool.goto(origin+'/tool.html')
    await tool.fill('#home-name','Hồ sơ V79')
    await tool.click('#home-name-form button')
    const [pc] = await Promise.all([tool.waitForEvent('popup'),tool.click('#open-home')])
    await tool.waitForSelector('#wifi-link')
    const home = await tool.locator('#wifi-link').innerText()
    assert.ok(home.endsWith('/mobile#hot') && pc.url().endsWith('/mobile/index.html?profile=1#hot'))
    await phone.goto(home)
    const both = callback=>Promise.all([pc,phone].map(callback))
    const press = selector=>Promise.all([pc.click(selector),phone.tap(selector)])
    await both(page=>page.waitForFunction(()=>document.querySelector('.member-name [data-home-name]')?.textContent==='Hồ sơ V79'))
    await compare(pc,phone,'home',['.header','.brand','.hero','.member-row','.member-balance','.quick-links button','.notice','.categories button','.popular button','.dock button'])
    await press('[data-action=menu]')
    await compare(pc,phone,'drawer',['.drawer','.drawer-grid button','.drawer .primary'])
    await press('#details .close-panel')
    await press('[data-group=slot]')
    await both(page=>page.waitForSelector('.matches article'))
    await compare(pc,phone,'catalog',['.catalog header','.search','.filters','.providers','.matches article'])
    await press('.matches article:first-child [data-preview]')
    await both(page=>page.locator('#details img').first().evaluate(img=>img.decode()))
    await press('#details .close-panel')
    await press('[data-action=back]')
    await press('[data-action=withdraw]')
    await compare(pc,phone,'withdraw',['.wd-header','.wd-track button','.wd-accounts','.wd-balance','.wd-field','.wd-submit'])
    await press('.wd-history')
    await compare(pc,phone,'report',['.wr-tabs','.wr-filters','.wr-results'])
    await press('[data-action=leaveWithdrawReport]')
    await press('[data-action=leaveWithdraw]')
    await press('[data-action=sexy]')
    await both(page=>page.waitForSelector('.sexy-card'))
    await compare(pc,phone,'lobby',['.sexy-top','.sexy-groups button','.sexy-card','.sexy-footer'])
    await press('[data-table=baccarat-c08]')
    await both(page=>page.waitForSelector('.mt-board'))
    await compare(pc,phone,'table',['.mt-board','.mt-studio','.mt-info','.mt-wallet','[data-zone]','.mt-chip','[data-cmd=confirm]'])
    await phone.tap('[data-chip="2000"]')
    await phone.tap('[data-zone="0"]')
    await pc.waitForFunction(()=>document.querySelector('.mt-wallet span').textContent==='8,000.00')
    await phone.tap('[data-cmd=repeat]')
    await pc.waitForFunction(()=>document.querySelector('.mt-wallet span').textContent==='6,000.00')
    await phone.waitForFunction(()=>document.querySelector('[data-zone="0"] .mt-stake')?.textContent==='4,000')
    assert.ok(await phone.isDisabled('[data-cmd=confirm]') && await phone.isDisabled('[data-cmd=cancel]'))
    await phone.tap('.mt-return')
    await phone.waitForFunction(()=>document.querySelector('.sexy-balance')?.textContent==='10,000.00')
    await phone.tap('[data-table=baccarat-c07]')
    await phone.waitForFunction(()=>document.querySelector('.mt-info b')?.textContent.startsWith('C07'))
    assert.ok(pc.url().endsWith('#sexy/baccarat-c08'))
    await mobile.setOffline(true)
    await phone.waitForSelector('#wifi-wallet-status')
    assert.ok(await phone.isDisabled('[data-zone="0"]'))
    await mobile.setOffline(false)
    await phone.waitForSelector('[data-zone="0"]:enabled')
    await phone.tap('[data-chip="2000"]')
    await phone.tap('[data-zone="0"]')
    await pc.waitForFunction(()=>document.querySelector('.mt-wallet span').textContent==='8,000.00')
    await phone.waitForFunction(()=>document.querySelector('[data-zone="0"] .mt-stake')?.textContent==='2,000')
    await mobile.setOffline(true)
    await phone.waitForSelector('#wifi-wallet-status')
    await phone.tap('.mt-return')
    await phone.waitForFunction(()=>Object.keys(localStorage).some(k=>k.includes('.settle.')))
    await mobile.setOffline(false)
    await phone.reload()
    await phone.waitForFunction(()=>document.querySelector('.sexy-balance')?.textContent==='10,000.00')
    await pc.waitForFunction(()=>document.querySelector('.mt-wallet span').textContent==='10,000.00')
    await phone.tap('.sexy-return')
    await phone.waitForSelector('.member-balance')
    assert.ok(phone.url().endsWith('#hot'))
    // Exercise all three catalogues, including images that need a WebP fallback.
    for (const group of ['fish','pvp']) {
      await phone.tap('[data-group='+group+']')
      await phone.waitForSelector('.matches article')
      await phone.locator('.matches img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())))
      await phone.tap('[data-action=back]')
    }
    await phone.tap('[data-action=withdraw]')
    await phone.tap('.wd-history')
    await phone.waitForSelector('.wr-empty')
    // Load more than one page from the host. Leave an unexpected property on
    // a valid record to verify the publisher exposes only the simulated fields.
    const codes = await tool.evaluate(async()=>{
      const withdrawals=Array.from({length:25},(_,i)=>({
        at:Date.now()-i*1000,amount:100,method:'bank',account:0,afterCents:100000+i*10000,
        code:String(512238000000+i),privateNote:'unshared',
      }))
      await BaccaratWallet.change(profile=>{profile.withdrawals=withdrawals;return true})
      return withdrawals.map(row=>row.code)
    })
    for (const reload of [false,true]) {
      if (reload) await phone.reload()
      await phone.waitForFunction(()=>document.querySelectorAll('.wr-code').length===25)
      assert.deepEqual(await phone.locator('.wr-code').allTextContents(),codes)
      assert.ok(await phone.evaluate(()=>WifiAccount.profile.withdrawals.every(row=>!('privateNote' in row))))
    }
    // After starting a new Wi-Fi session, retain the screen and wallet, never the old link.
    await phone.goto('about:blank')
    await tool.click('#wifi-off')
    await tool.click('#wifi-retry')
    await tool.waitForSelector('#wifi-link')
    const renewed=await tool.locator('#wifi-link').innerText()
    assert.notEqual(renewed,home)
    assert.ok(renewed.endsWith('/mobile#hot'))
    await phone.goto(renewed)
    await phone.tap('[data-action=withdraw]')
    await phone.tap('.wd-history')
    await phone.waitForFunction(()=>document.querySelectorAll('.wr-code').length===25)
    assert.deepEqual(await phone.locator('.wr-code').allTextContents(),codes)
    assert.deepEqual(errors,[])
    console.log('PASS',engine.name(),'QR practice bets, offline refund, navigation, images, 25 records and QR renewal')
  } finally {
    await tool.evaluate(()=>document.getElementById('wifi-off')?.click()).catch(()=>{})
    await browser.close()
  }
}
main().catch(error=>{console.error(error);process.exitCode=1})
