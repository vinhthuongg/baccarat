const {chromium} = require('playwright-core')
const assert = require('node:assert/strict')
const {randomBytes} = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const origin = 'http://127.0.0.1:18791'
const token = fs.readFileSync(path.join(process.env.KEY_HOME,'setup.txt'),'utf8')
const password = () => randomBytes(24).toString('hex')
let count = 0
const errors = []
async function audit(page, name) {
  for (const width of [320,390,840,1360]) {
    await page.setViewportSize({width, height:860})
    const result = await page.evaluate(() => {
      const wide = [...document.querySelectorAll('main,.card,.stats,aside,nav,button,dialog[open],.actions,footer')]
        .filter(e => e.clientWidth && e.scrollWidth > e.clientWidth+1)
        .map(e => e.tagName + '.' + e.className)
      return {wide, overflow: document.documentElement.scrollWidth - innerWidth}
    })
    assert.deepEqual(result,{wide:[],overflow:0}, name+' '+width+' '+JSON.stringify(result))
    if (process.env.KEY_SHOTS && (name === 'dashboard' || name === 'accounts' || name === 'login') && (width===320||width===1360)) {
      await page.screenshot({path:path.join(process.env.KEY_SHOTS,name+width+'.png'),fullPage:true})
    }
    count++
  }
}
async function setup(page, url, who) {
  const pwd = password()
  page.setDefaultTimeout(6000)
  page.on('pageerror', e=>errors.push(e.message))
  page.on('response', res => {
    if(res.status() >= 400) console.error('UI response',new URL(res.url()).pathname,res.status())
  })
  page.on('dialog', dialog=>dialog.accept())
  await page.goto(url)
  assert.equal(await page.locator('#code').isVisible(), false)
  assert.equal(page.url().includes('#'),false)
  await audit(page,'setup')
  await page.fill('[name=new_password1]',pwd)
  await page.fill('[name=new_password2]',pwd)
  await page.click('button.primary')
  await page.waitForURL(origin+'/login/').catch(async e=>{
    console.error('Setup',await page.title(),await page.locator('[role=alert]').allTextContents())
    throw e
  })
  await audit(page,'login')
  await page.fill('[name=username]',who)
  await page.fill('[name=password]',pwd)
  await page.click('button.primary')
  await page.waitForURL(origin+'/')
}
async function run() {
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_TEST_BINARY})
  try {
    const owner = await browser.newPage()
    await setup(owner,origin+'/setup/superadmin/#'+token,'superadmin')
    await audit(owner,'empty')
    await owner.click('nav a[href="/accounts/"]')
    await audit(owner,'accounts')
    await owner.click('[value=invite]')
    const link = await owner.locator('output').innerText()
    const user = await browser.newPage()
    await setup(user,link,'admin')
    assert.equal(await user.locator('nav a[href="/accounts/"]').count(),0)
    await user.click('[data-open=issue]')
    await audit(user,'issue')
    await user.fill('[name=customer]','Minh Anh')
    await user.click('#issue .primary')
    const key = await user.locator('output').innerText()
    assert.equal(key.length,33)
    await audit(user,'result')
    await user.reload()
    await user.waitForURL(origin+'/')
    assert.equal(await user.locator('tbody tr').count(),1)
    const data = {key, device:password(), nonce:password()}
    const res = await user.request.post(origin+'/api/v1/activate/',{data})
    assert.equal(res.status(),200)
    await owner.goto(origin+'/')
    await audit(owner,'dashboard')
    await owner.click('td button')
    await audit(owner,'manage')
    await owner.click('[value=lock]')
    assert.equal((await user.request.post(origin+'/api/v1/verify/',{data})).status(),403)
    await owner.click('td button')
    await owner.click('[value=unlock]')
    await owner.click('td button')
    await owner.click('[value=extend]')
    await owner.getByText('60 ngày',{exact:false}).first().waitFor()
    await owner.click('td button')
    await owner.click('[value=reset]')
    assert.equal((await user.request.post(origin+'/api/v1/verify/',{data})).status(),403)
    await owner.click('nav a[href="/activity/"]')
    await audit(owner,'activity')
    await owner.click('summary')
    await owner.click('[href="/password/"]')
    await audit(owner,'password')
    assert.deepEqual(errors,[])
    console.log('PASS '+count+' layout checks, accounts, activation, lock/unlock, extend, reset, audit')
  } finally { await browser.close() }
}
run().catch(err=>{console.error(err);process.exitCode=1})
