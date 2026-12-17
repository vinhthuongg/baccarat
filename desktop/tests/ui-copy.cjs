// Start Baccarat.exe --serve --test-port first. Only loopback and packaged files are used.
// Set UI_SHOTS to a local directory for optional screenshots.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright-core')

const dist = path.resolve(process.env.BACCARAT_DIST || path.join(__dirname, '../../dist'))
const extension = process.env.BACCARAT_EXTENSION || path.join(dist, 'DOM-Bridge')
const origin = 'http://127.0.0.1:18176'
const local = (dir, file) => pathToFileURL(path.join(dir, file)).href
// Inspect rendered text and accessible names, not implementation names or HTML attributes such as data-preview.
const internal = /\b(?:demo|preview|prototype|sample|mock(?:up)?|development|placeholder|example|lorem ipsum|debug|TODO|DOM|Tool|gameMessage)\b|bản xem trước|bản dựng|minh h[ọo][aạ]|ví dụ|đang phát triển|VNNĐ|演示|预览|示例|开发中|ตัวอย่าง|デモ版|샘플/iu
// Only the supplied bank conversion example uses this spelling and wording.
const bankConversion = 'Mẹo : 1 ĐIỂM = 1.000 VNNĐ\n( Ví Dụ : 1000 điểm = 1,000,000 VNĐ )'
let checked = 0

async function audit(page, label, screenshot = false) {
  const result = await page.evaluate(async conversion => {
    await document.fonts.ready
    const body = document.body.innerText
    const tips = document.querySelector('.wd-bank-terms:not([hidden]) .wd-tips')?.innerText
    const strings = [document.title, tips?.includes(conversion) ? body.replace(conversion, '') : body]
    for (const el of document.querySelectorAll('[aria-label],[placeholder],[title],[alt],meta[content]')) {
      for (const key of ['aria-label', 'placeholder', 'title', 'alt', 'content']) {
        if (el.hasAttribute(key)) strings.push(el.getAttribute(key))
      }
    }
    const overflow = [...document.querySelectorAll('dialog[open],.dock button,.wd-heading,.wd-field,.wd-bank-terms,.wd-balance,.member-row,.login-cta,.wr-tabs button,.drawer-grid button,.quick-links button,#wallet-views button,.settings-button')]
      .filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1)
      .map(el => el.outerHTML.slice(0, 140))
    return { strings, overflow, extra: document.documentElement.scrollWidth - innerWidth }
  }, bankConversion)
  for (const line of result.strings) assert.doesNotMatch(line, internal, label + ' ' + line.match(internal)?.[0])
  assert.deepEqual(result.overflow, [], label + ' clipped controls')
  assert.ok(result.extra <= 1, label + ' page overflow ' + result.extra)
  if (screenshot && process.env.UI_SHOTS) {
    fs.mkdirSync(process.env.UI_SHOTS, { recursive: true })
    await page.screenshot({path: path.join(process.env.UI_SHOTS, label + '.png'), animations: 'disabled'})
  }
  checked++
}

async function mobile(page, url, width) {
  const name = 'mobile-' + width + '-'
  const click = selector => page.locator(selector).first().click()
  const action = id => click('[data-action="' + id + '"]:visible')
  const dialog = page.locator('#details[open]')
  async function checkDialog(label, expected) {
    await dialog.waitFor()
    assert.match(await dialog.innerText(), expected, label)
    await audit(page, name + label, label === 'guide')
    await click('#details .close-panel')
  }
  await page.goto(url + '#hot')
  await page.locator('.member').waitFor()
  await audit(page, name + 'home', true)
  assert.equal(await page.locator('.member .badge,.payments,.header-art,.jackpot').count(), 0)
  await action('register')
  await checkDialog('register', /chưa thể tạo/i)
  await action('menu')
  await audit(page, name + 'drawer', true)
  await click('.drawer [data-action=service]')
  await checkDialog('support', /chưa kết nối/)
  await action('guide')
  const topics = dialog.locator('[data-topic]')
  const count = await topics.count()
  assert.ok(count > 0)
  const answers = new Set()
  for (let i = 0; i < count; i++) {
    if (i) await action('guide')
    await topics.nth(i).click()
    const answer = await dialog.locator('#detail-content').innerText()
    assert.ok(answer.trim())
    answers.add(answer)
    await checkDialog('topic-' + i, /./)
  }
  assert.equal(answers.size, count)
  await page.locator('.info').scrollIntoViewIfNeeded()
  assert.ok(await page.locator('.info').evaluate(footer => {
    const top = footer.getBoundingClientRect().top
    return [...document.querySelectorAll('.floating')].every(link => link.getBoundingClientRect().bottom <= top + 1)
  }), 'Promotional links must not cover footer actions')
  await audit(page, name + 'footer', true)
  await action('app')
  await checkDialog('download', /chưa có liên kết/)
  await action('login')
  assert.equal(await page.locator('.login-eye,.login-banner').count(), 0)
  assert.equal(await page.title(), 'Đăng nhập · V79')
  assert.equal(await page.locator('.login-view input').count(), 0)
  await audit(page, name + 'login', true)
  await action('recovery')
  await checkDialog('recovery', /không cần mật khẩu/i)
  await action('enterDemo')
  await audit(page, name + 'member')
  await action('deposit')
  await checkDialog('deposit', /không hỗ trợ nạp tiền/)
  await action('member')
  await checkDialog('profile', /Số dư mô phỏng/)
  await action('withdraw')
  await audit(page, name + 'withdraw', true)
  assert.equal(await page.locator('#wd-scope,[aria-describedby~="wd-scope"]').count(), 0)
  assert.equal(await page.locator('.wd-body > :first-child > :first-child').innerText(), 'Thời gian rút tiền： 24 giờ')
  const checkSpacing = () => page.evaluate(() => {
    const body = document.querySelector('.wd-body')
    const first = body.querySelector('.wd-bank-terms:not([hidden]),.wd-balance')
    const top = first.getBoundingClientRect().top
    const padding = parseFloat(getComputedStyle(body).paddingTop)
    return Math.abs(top - body.getBoundingClientRect().top - padding) < 1 &&
      top > document.querySelector('.wd-add').getBoundingClientRect().bottom
  })
  assert.ok(await checkSpacing(), 'Bank instructions should start below the add button without an empty row')
  const checkMethods = () => page.evaluate(() => {
    const arrow = document.querySelector('.wd-next').getBoundingClientRect()
    return [...document.querySelectorAll('.wd-track span')].every(el => {
      const box = el.getBoundingClientRect()
      return box.left >= 0 && box.right <= innerWidth && (box.right <= arrow.left || box.left >= arrow.right)
    })
  })
  assert.ok(await checkMethods(), 'Withdrawal methods must not be covered by the next button')
  const terms = page.locator('.wd-bank-terms')
  const confirm = page.locator('.withdraw-view').getByRole('button', { name: 'Xác nhận', exact: true })
  assert.ok(await terms.isVisible() && await confirm.isVisible())
  assert.equal(await page.locator('.wd-caption').innerText(), 'Tài khoản')
  assert.match(await page.locator('#wd-wallet-info').innerText(), /ví mô phỏng\. Không chuyển tiền thật\./)
  assert.equal(await terms.locator('.wd-tips').innerText(), [
    'Vui lòng nhập số tiền muốn rút', bankConversion,
    'CHÚ Ý: Thông tin ngân hàng vui lòng liên kết chính xác thì mới có thể rút tiền thành công',
  ].join('\n'))
  if (process.env.UI_SHOTS) {
    await page.locator('.wd-body').screenshot({ path: path.join(process.env.UI_SHOTS, name + 'instructions.png') })
  }
  await click('.wd-refresh')
  await checkDialog('balance', /Số dư hiện tại/)
  for (const method of [1, 2]) {
    if (method === 2) await click('.wd-next')
    await click('[data-method="' + method + '"]')
    assert.ok(await terms.isHidden() && await confirm.isVisible())
    assert.ok(await checkSpacing(), 'Wallet balance should replace the bank instructions without a gap')
    assert.ok(await checkMethods(), 'Method navigation should leave each label visible')
    await audit(page, name + 'empty-' + method, true)
    await click('.wd-add')
    assert.equal(await page.locator('.wd-caption').innerText(), 'Ví')
    assert.ok(await page.locator('#wd-wallet-info').isVisible())
    await audit(page, name + 'card-' + method)
  }
  await click('[data-method="0"]')
  assert.ok(await terms.isVisible() && await confirm.isVisible())
  await action('withdrawReport')
  await audit(page, name + 'history', true)
  await click('.wr-status')
  await audit(page, name + 'status')
  await click('.wr-options button')
  await click('.wr-dates')
  await audit(page, name + 'calendar')
  await page.goto(url + '#slot')
  await page.locator('.catalog').waitFor()
  await click('[data-filter="3"]')
  assert.match(await page.locator('.empty').innerText(), /trái tim/)
  await page.locator('input[type=search]').fill('zzz999noresult')
  await audit(page, name + 'search', true)
  await page.goto(url + '#sexy')
  await page.locator('.sexy-top').waitFor()
  await audit(page, name + 'lobby')
  await page.goto(url + '#sexy/baccarat-c06')
  await click('[data-cmd=menu]')
  await checkDialog('table', /mô phỏng/)
  await click('[data-cmd=roads]')
  await checkDialog('roads', /Bảng cầu/)
}

async function pc(page) {
  await page.goto(origin + '/index.html')
  await audit(page, 'pc-lobby')
  await page.click('#history')
  await audit(page, 'pc-history')
  await page.click('#close-panel')
  await page.click('#language')
  await page.getByRole('button', {name:'English'}).click()
  assert.equal(await page.locator('#category-toggle span').textContent(), 'Categories')
  assert.equal(await page.title(), 'Sexy · Game lobby')
  await audit(page, 'pc-en')
  await page.click('#account')
  await page.click('.studio-settings summary')
  await audit(page, 'pc-settings', true)
  await page.goto(origin + '/tool.html')
  await audit(page, 'controller', true)
  await page.selectOption('#mode','file')
  await audit(page, 'controller-file')
}

async function popup(page) {
  await page.addInitScript(() => {
    window.chrome ??= {}
    window.chrome.runtime = { sendMessage: async ({type}) => ({
      ok: true, result: type === 'find-frames' ? {
        candidates: [{clock:true,roads:5,stats:true,hands:true,messages:true}], blocked:[],
      } : type === 'export-messages' ? [] : null,
    }) }
    window.chrome.tabs = {query: async () => [{id:1}]}
  })
  await page.goto(local(extension, 'popup.html'))
  await page.waitForFunction(() => !document.getElementById('retry').disabled)
  assert.match(await page.locator('#status').innerText(), /thông báo/)
  await audit(page, 'extension', true)
  await page.click('#export')
  await page.getByText('Chưa ghi được thông báo trên tab này.').waitFor()
  await audit(page, 'extension-empty')
}

async function wifi(page) {
  // Exercise the guest UI against the packaged assets without opening a LAN listener.
  for (const file of ['wifi-view.html','wifi-view.js','wifi-account.js','wagers.js','settlement.js']) {
    await page.route(origin + '/mobile/' + file, async route => {
      const asset = file.startsWith('wifi-') ? '/desktop/' + file : '/web/shared/' + file
      await route.fulfill({response:await route.fetch({url:origin + asset})})
    })
  }
  await page.route(origin + '/mobile/watch', route => route.fulfill({status:200,body:''}))
  await page.route(origin + '/mobile/profile', route => route.fulfill({json:{version:1,history:0,name:'',homeName:'',balance:10000}}))
  await page.goto(origin + '/mobile/wifi-view.html')
  await page.locator('.mt-mode:visible').waitFor()
  await audit(page, 'wifi-wait')
  await page.click('[data-cmd=menu]')
  assert.match(await page.locator('#detail-content').innerText(), /Chip mô phỏng/)
  await audit(page, 'wifi-menu', true)
}

async function main() {
  const manifest = require(path.join(extension, 'manifest.json'))
  for (const text of [manifest.name,manifest.description,manifest.action.default_title]) assert.doesNotMatch(text,internal)
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_TEST_BINARY})
  try {
    for (const [width,height,run] of [
      [320,568,page => mobile(page,local(dist, 'V79-Mobile/index.html'),320)],
      [430,932,page => mobile(page,origin+'/mobile/index.html',430)],
      [1280,920,pc], [360,740,popup], [390,844,wifi],
    ]) {
      const page = await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
      const errors = []
      page.setDefaultTimeout(4000)
      page.on('pageerror', e => errors.push(e.message))
      page.on('response', r => { if (r.status() >= 400) errors.push(r.status()+' '+r.url()) })
      try {
        await run(page)
        assert.deepEqual(errors, [])
        console.log('PASS',width,checked,'views checked so far')
      } catch (error) {
        console.error('FAIL',width,page.url(),errors,error)
        process.exitCode = 1
      } finally { await page.close() }
    }
  } finally { await browser.close() }
}
main().catch(e => { console.error(e); process.exitCode = 1 })
