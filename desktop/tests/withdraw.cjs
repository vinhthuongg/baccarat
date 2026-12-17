// Exercise the unpacked file:// build with a fresh offline practice wallet for each case.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { chromium } = require('playwright-core')

const dist = process.env.BACCARAT_DIST || path.resolve(__dirname, '../../dist')
const entry = pathToFileURL(path.resolve(dist, 'V79-Mobile/index.html')).href

async function checkHeader(page) {
  const header = page.locator('.wd-header')
  await header.locator('h1').waitFor()
  assert.equal(await header.locator('.wd-mode').count(), 0)
  assert.equal((await header.innerText()).trim(), await header.locator('h1').textContent())
  assert.ok(await header.evaluate(el => {
    const heading = el.querySelector('.wd-heading')
    const button = el.querySelector('.wd-history')
    const box = heading.getBoundingClientRect()
    const bar = el.getBoundingClientRect()
    return Math.abs(box.left + box.right - bar.left - bar.right) < 1 &&
      el.clientHeight === button.offsetHeight && el.scrollWidth <= el.clientWidth &&
      heading.scrollWidth <= heading.clientWidth
  }), 'The title must be centered in one row')
}

async function check(browser, fromHome, width) {
  const context = await browser.newContext({ viewport: { width, height: 810 }, hasTouch: true, offline: true })
  try {
    const page = await context.newPage()
    page.setDefaultTimeout(3500)
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const tap = action => page.locator('[data-action="' + action + '"]:visible').first().tap()
    const form = page.locator('.withdraw-view')
    await page.goto(entry + (fromHome ? '' : '#withdraw'))
    if (fromHome) {
      await tap('login')
      await tap('enterDemo')
      await tap('withdraw')
    }
    assert.deepEqual(errors, [])
    await form.waitFor()
    assert.equal(page.url(), entry + '#withdraw')
    assert.equal(await form.locator('#wd-heading').textContent(), 'Rút tiền')
    await checkHeader(page)
    const amount = form.getByRole('textbox', { name: 'Số tiền', exact: true })
    const mark = form.getByRole('button', { name: 'Mật khẩu rút tiền', exact: true })
    const checkMark = async pressed => {
      assert.equal(await mark.getAttribute('aria-pressed'), String(pressed))
      assert.equal(await mark.locator('span:last-child').innerText(), pressed ? '••••••' : 'Chạm để mô phỏng')
    }
    assert.equal(await form.locator('input, textarea, [contenteditable]').count(), 1)
    assert.match(await form.locator('#wd-wallet-info').innerText(), /ví mô phỏng\. Không chuyển tiền thật\./)
    await checkMark(false)
    const confirm = form.locator('.wd-submit')
    await amount.fill('100')
    assert.ok(await confirm.isDisabled())
    assert.ok(await form.locator('.wd-code').evaluate(el => {
      const label = el.firstElementChild
      return el.scrollWidth <= el.clientWidth && label.offsetHeight <= Math.ceil(parseFloat(getComputedStyle(label).lineHeight))
    }), 'The withdrawal label must fit on a single line')
    await mark.tap()
    await checkMark(true)
    assert.ok(await confirm.isEnabled())
    await mark.press('Space')
    await checkMark(false)
    assert.ok(await confirm.isDisabled())
    await mark.press('Enter')
    await checkMark(true)
    assert.ok(await confirm.isEnabled())
    await tap('withdrawReport')
    await page.locator('.withdraw-report .wr-results').waitFor()
    assert.equal(page.url(), entry + '#withdrawReport')
    await checkHeader(page)
    assert.equal(await page.locator('.wr-results').evaluate(el => getComputedStyle(el).display), 'flex')
    await tap('leaveWithdrawReport')
    await form.waitFor()
    assert.equal(await amount.inputValue(), '100')
    await checkMark(false)
    assert.ok(await confirm.isDisabled())
    await page.reload()
    await form.waitFor()
    await amount.fill('99')
    const typing = 'Check#735!'
    await mark.pressSequentially(typing)
    await checkMark(false)
    assert.ok(!((await form.innerText()).includes(typing)))
    await mark.tap()
    await checkMark(true)
    assert.ok(await confirm.isDisabled())
    await amount.fill('100')
    assert.ok(await confirm.isEnabled())
    await confirm.tap()
    const summary = page.locator('.wr-entry-summary')
    await summary.waitFor()
    assert.equal(await summary.count(), 1)
    const status = summary.locator('p:last-child')
    assert.equal(await status.evaluate(el => el.firstChild.textContent.trim()), 'Trạng thái')
    assert.equal(await status.locator('span').innerText(), 'Đang xử lý')
    const info = page.locator('.wr-entry-info')
    const method = info.locator('div', { hasText: 'Loại rút tiền' }).locator('dd')
    assert.equal(await method.innerText(), 'Thẻ ngân hàng')
    assert.deepEqual(await page.locator('.wr-total > span').allTextContents(), ['Tổng cộng:', '100.00'])
    assert.ok(await page.locator('.wr-total').evaluate(el => {
      const [label, total] = [...el.children].map(child => child.getBoundingClientRect())
      return label.right < total.left && label.top === total.top &&
        total.bottom <= innerHeight && el.scrollWidth <= el.clientWidth
    }), 'The total must fit on one line')
    assert.ok(await method.evaluate(el => el.offsetHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight))))
    const note = info.locator('div', { hasText: 'Ghi chú' }).locator('dd')
    assert.equal(await note.textContent(), '')
    const saved = await page.evaluate(() => JSON.stringify([sessionStorage, localStorage]))
    assert.ok(!saved.includes(typing))
    assert.ok(!saved.includes('••••••'))
    await tap('leaveWithdrawReport')
    await form.waitFor()
    await checkMark(false)
    assert.ok(await confirm.isDisabled())
    await tap('withdrawReport')
    await summary.waitFor()
    assert.equal(await note.textContent(), '')
    assert.ok(await summary.evaluate(el => {
      const [amount, status] = el.children
      return el.scrollWidth <= el.clientWidth && amount.offsetHeight === status.offsetHeight
    }), 'Amount and status must fit side by side')
    assert.deepEqual(errors, [])
    console.log('PASS', fromHome ? 'Home → RÚT' : '#withdraw', '→ history → back → reload → practice record', width)
  } finally {
    await context.close()
  }
}

async function checkHistoryLayout(browser) {
  const page = await browser.newPage({offline: true, viewport: {width: 480, height: 886}})
  try {
    // Keep all three status rows on the same day, even when run just after midnight.
    await page.clock.setFixedTime(new Date(2026, 11, 13, 12))
    await page.addInitScript(() => {
      const withdrawals = [1, 70, 120, 180, 240, 300].map((age, index) => ({
        method: 'bank', account: index % 2 ? 2 : 1, amount: 2500,
        code: '51223800000' + index, afterCents: index * 250000, at: Date.now() - age * 1000,
      }))
      sessionStorage.setItem('v79.practice.wallet.v2', JSON.stringify({cents: 0, withdrawals}))
    })
    await page.goto(entry + '#withdrawReport')
    const list = page.locator('.wr-records')
    await list.waitFor({timeout: 3500})
    await page.evaluate(() => document.fonts.ready)
    assert.equal(await list.locator('li').count(), 6)
    assert.deepEqual((await list.locator('.wr-entry-summary p:last-child span').allTextContents()).slice(0, 3),
      ['Đang xử lý', 'Đã ghi nhận trên máy', 'Rút tiền thành công (mô phỏng)'])
    for (const [width, height] of [[480,886], [390,844], [320,568]]) {
      await page.setViewportSize({width, height})
      await list.evaluate(el => { el.scrollTop = 0 })
      await checkHeader(page)
      const footer = page.locator('.wr-total')
      const initial = await footer.boundingBox()
      assert.ok(Math.abs(initial.y + initial.height - height) < 1)
      assert.equal(await footer.locator('span').last().textContent(), '15,000.00')
      assert.ok(await list.evaluate(el => el.scrollHeight > el.clientHeight && el.scrollWidth <= el.clientWidth))
      assert.ok(await list.locator('.wr-entry-summary p:last-child').evaluateAll(nodes => nodes.every(el =>
        el.firstChild.textContent.trim() === 'Trạng thái' && el.offsetHeight === el.previousElementSibling.offsetHeight
      )), 'The status heading and value must fit on two lines for every row')
      if (process.env.UI_SHOTS) {
        fs.mkdirSync(process.env.UI_SHOTS, {recursive: true})
        await page.screenshot({path: path.join(process.env.UI_SHOTS, 'records-' + width + '.png')})
      }
      await list.evaluate(el => { el.scrollTop = el.scrollHeight })
      assert.deepEqual(await footer.boundingBox(), initial)
      const last = await list.locator('.wr-entry-summary').last().boundingBox()
      assert.ok(last.y + last.height < initial.y)
    }
    await page.locator('.wr-status').click()
    await page.getByRole('button', {name: 'Rút tiền thành công (mô phỏng)', exact: true}).click()
    assert.equal(await list.locator('.wr-completed').count(), 4)
    assert.equal(await page.locator('.wr-total span').last().innerText(), '10,000.00')
    if (process.env.UI_SHOTS) {
      await page.screenshot({path: path.join(process.env.UI_SHOTS, 'filtered-320.png')})
    }
    console.log('PASS 6 history rows, three statuses, completion filter and pinned total at 480, 390, 320')
  } finally {
    await page.close()
  }
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_TEST_BINARY })
  try {
    for (const [fromHome, width] of [[false, 320], [true, 430]]) {
      try {
        await check(browser, fromHome, width)
      } catch (error) {
        console.error(fromHome ? 'Home → RÚT' : '#withdraw', error)
        process.exitCode = 1
      }
    }
    await checkHistoryLayout(browser)
  } finally {
    await browser.close()
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
