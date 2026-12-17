// Use the isolated test server and two disposable browser profiles. Both
// profiles load the same unpacked extension (same ID, different storage).
const {chromium} = require('playwright-core')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const host = 'http://127.0.0.1:18176'
const source = process.env.BACCARAT_EXTENSION
const output = process.env.BACCARAT_TEST_OUTPUT
const contexts = []
const errors = []
const extension = fs.mkdtempSync(path.join(os.tmpdir(),'profile-test-'))
const full = process.env.CHROMIUM_PROFILE_BINARY || chromium.executablePath()
const options = {executablePath:full, headless:true}
const title = 'Bàn chung tên'
function configure() {
  fs.cpSync(source,extension,{recursive:true})
  // Install with the test origins granted, so headless runs need no native
  // permission dialog. No change to the unpacked release or a real profile.
  const file = path.join(extension,'manifest.json')
  const manifest = JSON.parse(fs.readFileSync(file))
  manifest.permissions.push(...manifest.optional_permissions)
  delete manifest.optional_permissions
  manifest.host_permissions = ['http://127.0.0.1/*']
  fs.writeFileSync(file,JSON.stringify(manifest))
  const registry = path.join(extension,'registry.js')
  const patched = fs.readFileSync(registry,'utf8').replace('[8176,8177]','[18176]')
  assert.ok(patched.includes('[18176]') && !patched.includes('[8176,8177]'))
  fs.writeFileSync(registry,patched)
}
async function launch(label,color,fixtureID,executablePath=full) {
  // Headless Chromium has no extension toolbar. Use its tabCapture test
  // switch only for the disposable test extension in a fresh fixture profile.
  const args = ['--disable-extensions-except='+extension,'--load-extension='+extension]
  if (fixtureID) args.push('--allowlisted-extension-id='+fixtureID)
  const profile = await chromium.launchPersistentContext('',{...options,executablePath,args})
  contexts.push(profile)
  profile.on('weberror',e=>errors.push(e.error().message))
  const sw = profile.serviceWorkers()[0] || await profile.waitForEvent('serviceworker',{timeout:10000})
  const tab = profile.pages()[0]
  await tab.route('**/feed*',r=>r.fulfill({contentType:'text/html; charset=utf-8',body:'<title>'+title+'</title><body style="background:'+color+'">'+label}))
  await tab.goto(host+'/feed?private=secret')
  const tabId = await sw.evaluate(async()=> (await chrome.tabs.query({active:true}))[0].id)
  const popup = await profile.newPage()
  popup.setDefaultTimeout(6000)
  await popup.goto(new URL('popup.html',sw.url()).href)
  await popup.fill('#profile-label',label)
  await popup.click('#profile-connect')
  await popup.locator('#profile-disconnect').waitFor()
  async function request(type,id) {
    const res = await popup.evaluate(msg=>chrome.runtime.sendMessage(msg),{type:'profile-'+type,tabId,id})
    assert.ok(res?.ok, res?.error || 'No response to '+type)
    return res.result
  }
  const status = () => request('status')
  const wait = async fn=>{
    for (let i=0;i<40;i++) {
      const info = await status()
      if (fn(info)) return info
      await new Promise(r=>setTimeout(r,250))
    }
    throw Error('Timeout '+label+' '+JSON.stringify(await status()))
  }
  await wait(s=>s.connected)
  console.log('Connected',label,tabId)
  return {tab,tabId,sw,popup,request,status,wait}
}
async function run() {
  configure()
  const headers = {'Content-Type':'application/json','X-Baccarat-Tabs':'1',Origin:'https://unrelated.invalid'}
  assert.equal((await fetch(host+'/tabs/list',{method:'POST',headers,body:'{}'})).status,403)
  const browser = await chromium.launch(options)
  contexts.push(browser)
  const tool = await browser.newPage()
  tool.setDefaultTimeout(10000)
  tool.on('pageerror',e=>errors.push(e.message))
  await tool.goto(host+'/tool.html')
  const edge = process.env.EDGE_PROFILE_BINARY
  const fromEdge = process.env.CAPTURE_FROM_EDGE==='1'
  const a = await launch('Hồ sơ A','red',null,fromEdge ? full : edge)
  const b = await launch('Hồ sơ Bảo','lime',new URL(a.sw.url()).hostname,fromEdge ? edge : full)
  assert.equal(a.sw.url(),b.sw.url())
  await tool.waitForFunction(()=>document.querySelectorAll('#tab-profile option').length===3)
  const row = tool.locator('#tab-results li').filter({hasText:title})
  assert.equal(await row.count(),2,await tool.innerText('#tab-results'))
  assert.ok(!(await tool.innerText('#tab-results')).includes('private='))
  assert.equal(await tool.locator('#tab-results .tab-share:disabled').count(),2)
  if (edge) {
    assert.equal(await tool.locator('.tab-browser.edge').count(),1)
    assert.equal((await b.status()).browser,fromEdge ? 'Edge' : 'Chrome')
  }
  for (const width of [360,1280]) {
    await tool.setViewportSize({width,height:860})
    assert.ok(await tool.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    if (output) await tool.screenshot({path:path.join(output,'tabs-'+width+'.png'),fullPage:true})
  }
  await tool.fill('#tab-search','ho so bao')
  assert.equal(await row.count(),1)
  const button = row.locator('.tab-share')
  await button.click()
  const stale = await b.wait(s=>s.pending)
  await b.tab.goto(host+'/feed?private=replaced')
  await b.tab.evaluate(()=>{ document.title += ' 2' })
  await tool.waitForSelector('#tab-error')
  await b.wait(s=>!s.pending)
  await assert.rejects(b.request('share',stale.pending))
  assert.ok(await tool.isHidden('#wifi-panel'))
  await row.filter({hasText:title+' 2'}).waitFor()
  await button.click()
  await b.wait(s=>s.pending)
  assert.equal((await a.status()).pending,null)
  assert.equal(await b.sw.evaluate(async()=> (await chrome.tabs.query({active:true}))[0].id),b.tabId)
  await tool.click('#tab-cancel')
  await b.wait(s=>!s.pending)
  console.log('Correct profile, tab focus, search, cancel and sizes passed')
  // Simulate the board reader on a controlled HTTP page. The tab's pixels,
  // extension worker, capture API, WebRTC, local broker and viewers are real.
  await b.sw.evaluate(id=>{
    const key = chrome.runtime.id+'.'+crypto.randomUUID()
    tabRegistry.snapshot(id,JSON.stringify(['baccarat-dom/8',key,Date.now(),true,56,null,
      '90','i0','90','BB..........','B0'+'.'.repeat(28),null,'a23.b17.c1.d41',0,
      255,255,false,'Baccarat C08','Trò chơi 26322 / 41',[1,'message_lose','PRIVATE_NOTICE'],
      '10-1M|2.2M;2149;82%|498.3K;754;18%|61.7K;274;']))
  },b.tabId)
  await row.locator('.tab-table').filter({hasText:'C08'}).waitFor()
  await button.click()
  const {pending} = await b.wait(s=>s.pending)
  await b.request('share',pending)
  await tool.waitForSelector('#tab-accept:enabled')
  await tool.locator('#tab-table').filter({hasText:'C08'}).waitFor()
  await tool.waitForFunction(()=>{
    const ctx = document.createElement('canvas').getContext('2d')
    ctx.drawImage(document.querySelector('#tab-video'),0,0,100,100)
    const [r,g] = ctx.getImageData(50,50,1,1).data
    return r<45 && g>195
  })
  assert.ok(await tool.isHidden('#wifi-panel'))
  for (const width of [360,1280]) {
    await tool.setViewportSize({width,height:720})
    assert.ok(await tool.locator('#tab-stage').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    if (output) await tool.screenshot({path:path.join(output,'tab-confirm-'+width+'.png')})
  }
  await tool.click('#tab-accept')
  await tool.locator('#stream-status').filter({hasText:'C08'}).waitFor()
  assert.equal(await tool.evaluate(()=>studioDom.frame.notice),null)
  await tool.waitForSelector('#wifi-link')
  const url = await tool.textContent('#wifi-link')
  assert.match(url,/^http:\/\/[\d.]+:\d+\/[a-f0-9]{32}\/$/)
  for (const endpoint of [new URL(url).origin+'/',url]) {
    const res=await fetch(endpoint+'tabs/list',{method:'POST',headers:{...headers,Origin:host},body:'{}'})
    assert.ok([404,405].includes(res.status))
  }
  const phone = await browser.newPage({viewport:{width:390,height:844}})
  await phone.goto(url)
  await phone.waitForFunction(()=>document.querySelector('.mt-info b')?.textContent.includes('C08') &&
    document.querySelector('.mt-studio canvas').getContext('2d').getImageData(200,100,1,1).data[1]>170)
  assert.doesNotMatch(await phone.innerText('body'),/Hồ sơ Bảo|PRIVATE_NOTICE|Bàn chung tên/)
  console.log('Verified captured pixels, correct board, approval and Wi-Fi isolation')
  for (const view of ['pc','mobile']) {
    await tool.selectOption('#sexy-view',view)
    const [child] = await Promise.all([tool.waitForEvent('popup'),tool.click('#open-sexy')])
    await child.waitForFunction(()=>window.baccaratPlayback?.hasSource && location.hash.includes('baccarat-c08'))
    await child.close()
  }
  await tool.bringToFront()
  await tool.fill('#tab-search','')
  const other = row.locator('.tab-share:enabled')
  await other.click()
  const next = await a.wait(s=>s.pending)
  await a.request('decline',next.pending)
  await tool.locator('#tab-error').filter({hasText:'từ chối'}).waitFor()
  assert.ok((await b.status()).sharing)
  assert.equal(await tool.textContent('#wifi-link'),url)
  await b.tab.goto(host+'/feed?new=page')
  await tool.waitForSelector('#tab-playing',{state:'hidden'})
  await b.wait(s=>!s.sharing)
  await b.request('disconnect')
  await tool.waitForFunction(()=>document.querySelectorAll('#tab-profile option').length===2)
  await a.request('disconnect')
  await tool.waitForSelector('#tab-empty')
  await tool.selectOption('#mode','file')
  assert.ok(await tool.isHidden('#tab-picker'))
  console.log('PC, mobile, keep playing on decline, stop on navigation and disconnect passed')
  assert.deepEqual(errors,[])
}
run().catch(e=>{console.error(e,errors);process.exitCode=1}).finally(async()=>{
  for (const ctx of contexts.reverse()) await ctx.close()
  fs.rmSync(extension,{recursive:true,force:true})
})
