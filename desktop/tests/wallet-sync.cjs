// Run with Baccarat.exe --serve --test-port and a fresh browser profile.
const {chromium} = require('playwright-core')
const assert = require('node:assert/strict')
const path = require('node:path')
const {pathToFileURL} = require('node:url')
const origin = 'http://127.0.0.1:18176'
const entry = origin + '/mobile/index.html?profile=1'
const dist = process.env.BACCARAT_DIST || path.resolve(__dirname, '../../dist')
const offline = pathToFileURL(path.resolve(dist, 'V79-Mobile/index.html')).href

async function textIs(page, selector, value) {
  await page.waitForFunction(([s,v]) => document.querySelector(s)?.textContent === v, [selector,value])
}
async function prepare(page, amount) {
  await page.fill('.wd-field input[inputmode=numeric]',String(amount))
  await page.fill('.wd-code input','•')
  assert.ok(await page.isEnabled('.wd-submit'))
}
async function shot(page, file) {
  if (process.env.UI_SHOTS) await page.screenshot({path:path.join(process.env.UI_SHOTS,file+'.png'),fullPage:true})
}
async function main() {
  const browser = await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_TEST_BINARY})
  const context = await browser.newContext({viewport:{width:430,height:842}})
  const errors = []
  context.on('page', page => page.on('pageerror', error => errors.push(error.message)))
  context.setDefaultTimeout(7000)
  async function visit(url) {
    const page = await context.newPage()
    await page.goto(url)
    return page
  }
  try {
    const tool = await visit(origin+'/tool.html')
    const open = async id => (await Promise.all([tool.waitForEvent('popup'), tool.click('#open-'+id)]))[0]
    const save = async (id, value) => {
      await tool.fill('#'+id,value)
      await tool.click('form:has(#'+id+') button')
    }
    const home = await open('home')
    const withdraw = await visit(entry+'#withdraw')
    const sexy = await open('sexy')
    await tool.click('#wifi-off')
    const table = await visit(entry+'#sexy/baccarat-c06')
    const history = await visit(entry+'#withdrawReport')
    const check = async value => Promise.all([
      textIs(home,'.member-balance strong',value),
      textIs(sexy,'.sexy-balance',value),
      textIs(table,'.mt-wallet span',value),
      textIs(withdraw,'.wd-balance span',value),
      textIs(withdraw,'.wd-balance span:last-of-type',value),
    ])
    await check('10,000.00')
    await save('amount','4099.50')
    await check('4,099.50')
    await save('display-name','Bàn chính')
    await save('home-name','Hồ sơ <V79> & bạn')
    await textIs(home,'.member-name [data-home-name]','Hồ sơ <V79> & bạn')
    await textIs(sexy,'.sexy-user','Bàn chính')
    assert.equal(await home.locator('.member-name v79').count(),0)
    await home.click('.member-name [data-action=member]')
    await textIs(home,'#detail-content [data-home-name]','Hồ sơ <V79> & bạn')
    await prepare(withdraw,100)
    await withdraw.click('.wd-submit')
    await withdraw.waitForURL('**#withdrawReport')
    await history.waitForSelector('.wr-code')
    await textIs(home,'#detail-content [data-wallet-balance]','3,999.50 K')
    await tool.waitForFunction(()=>document.querySelector('#amount').value==='3,999.50')
    await withdraw.goBack()
    await check('3,999.50')
    await home.keyboard.press('Escape')
    await save('home-name','Tên trang chủ dài '.repeat(2))
    await home.setViewportSize({width:320,height:700})
    await home.reload()
    await textIs(home,'.member-name [data-home-name]','Tên trang chủ dài Tên trang chủ dài')
    await textIs(sexy,'.sexy-user','Bàn chính')
    assert.ok(await home.evaluate(()=>document.querySelector('.member-row').scrollWidth<=document.querySelector('.member-row').clientWidth+1))
    await shot(home,'wallet-home')
    await shot(sexy,'wallet-sexy')
    await tool.setViewportSize({width:1200,height:900})
    await shot(tool,'wallet-tool')
    console.log('PASS separate aliases, fresh profile, popup controls, history and decimal balances across five tabs')

    await table.reload()
    await table.click('[data-chip="2000"]')
    await table.click('[data-zone="0"]')
    await table.click('[data-cmd="confirm"]')
    await check('1,999.50')
    await withdraw.fill('[inputmode=numeric]','3000')
    assert.ok(await withdraw.isDisabled('.wd-submit'))
    await table.evaluate(()=>{ location.hash='sexy' })
    await textIs(withdraw,'.wd-balance span','3,999.50')
    await textIs(home,'.member-balance strong','3,999.50')
    console.log('PASS confirmed practice stake shared and refunded when leaving early')

    const other = await visit(entry+'#withdraw')
    await Promise.all([prepare(withdraw,3000),prepare(other,3000)])
    await Promise.all([withdraw,other].map(p=>p.evaluate(()=>document.querySelector('.wd-submit').click())))
    await textIs(home,'.member-balance strong','999.50')
    await history.waitForFunction(()=>document.querySelectorAll('.wr-code').length===2)
    const rows = await history.locator('.wr-code').allTextContents()
    assert.equal(new Set(rows).size,2)
    assert.ok(rows.every(code=>/^512238\d{6}$/.test(code)))
    await save('amount','')
    await textIs(sexy,'.sexy-balance','∞')
    const remaining = await visit(entry+'#withdraw')
    await textIs(remaining,'.wd-balance span','∞')
    assert.ok(await remaining.isDisabled('.wd-submit'))
    await save('amount','0')
    await textIs(remaining,'.wd-balance span','0.00')
    assert.equal(await history.locator('.wr-code').count(),2)
    console.log('PASS concurrent debits, zero and unlimited profiles')

    const local = await visit(offline+'#withdraw')
    const localLobby = await visit(offline+'#sexy')
    await prepare(local,100)
    await local.click('.wd-submit')
    await textIs(localLobby,'.sexy-balance','9,900.00')
    await localLobby.reload()
    await textIs(localLobby,'.sexy-balance','9,900.00')
    const localTable = await visit(offline+'#sexy/baccarat-c06')
    await localTable.click('[data-chip="5000"]')
    await localTable.click('[data-zone="0"]')
    await localTable.click('[data-cmd="confirm"]')
    await textIs(localLobby,'.sexy-balance','4,900.00')
    // A 15 s countdown and a full six-card reveal can take over 27 s.
    await localTable.waitForFunction(()=>JSON.parse(localStorage.getItem('v79.practice.wallet.v2')).holds.length===0,null,{timeout:35000})
    const settled = await localTable.locator('.mt-wallet span').textContent()
    assert.ok(['4,900.00','9,900.00','14,900.00'].includes(settled))
    await textIs(localLobby,'.sexy-balance',settled)
    await textIs(home,'.member-balance strong','0.00')
    assert.deepEqual(errors,[])
    console.log('PASS offline windows share their own profile and leave the Tool unchanged')
  } finally { await browser.close() }
}
main().catch(error=>{ console.error(error);process.exitCode=1 })
