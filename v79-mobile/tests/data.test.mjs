import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { categories, games, providers, banners, promotions, popular, shortcuts, memberShortcuts, demoProfile } from '../src/data.js'
import { loginPreview } from '../src/login.js'
import { amountError, withdrawalMethods, withdrawalPreview } from '../src/withdraw.js'
import { calendarSheet, nextStatusChange, reportRange, reportRows, reportView, statusSheet } from '../src/withdraw-report.js'
import { memberBar, demoPanel, getDemo, setDemo, readDemoNews } from '../src/member.js'
import { drawer } from '../src/drawer.js'
import { cards } from '../src/home.js'
import { lobbyView, tableList } from '../src/sexy.js'
import { groups, tables } from '../src/sexy-data.js'
import { createWallet, practiceWallet } from '../src/wallet.js'
import { tableView } from '../src/table/view.js'

test('Switching guest and member views without browser storage keeps the same practice funds', () => {
  const before = practiceWallet.balance
  try {
    setDemo(true)
    assert.deepEqual(getDemo(), {active:true, unread:true})
    readDemoNews()
    assert.deepEqual(getDemo(), {active:true, unread:false})
    assert.ok(memberBar(getDemo()).includes(practiceWallet.text))
  } finally {
    setDemo(false)
  }
  assert.equal(getDemo().active, false)
  assert.equal(practiceWallet.balance, before)
  assert.ok(lobbyView(false).includes(practiceWallet.text))
})

test('Settled local funds appear in the table, lobby, home, withdrawal and account panel', () => {
  practiceWallet.apply(-2000)
  try {
    for (const html of [tableView('C08'),lobbyView(false),lobbyView(true),memberBar({active:true}),withdrawalPreview(),demoPanel()]) {
      assert.ok(html.includes('8,000.00'))
    }
  } finally {
    practiceWallet.apply(2000)
  }
})

function checkMedia(path) {
  assert.ok(existsSync(new URL('../media/' + path, import.meta.url)), path)
}

test('Login preview uses local art and cannot accept credentials', () => {
  const view = loginPreview()
  assert.match(view, /<h1[^>]*>Đăng nhập<\/h1>\s*<\/header>/)
  assert.match(view, /Không cần mật khẩu/)
  assert.match(view, /data-action="leaveLogin"/)
  assert.match(view, /data-action="enterDemo">Vào bằng tài khoản mẫu/)
  assert.doesNotMatch(view, /<(?:input|textarea|form|iframe)\b|contenteditable|\bhref=/i)
  const images = [...view.matchAll(/<img[^>]+src="media\/([^"]+)"/g)]
  assert.equal(images.length, 1)
  assert.doesNotMatch(view, /login-banner|login-eye|Minh họa/)
  for (const [, path] of images) checkMedia(path)
})

test('Withdrawal preview accepts an amount and an unnamed practice field', () => {
  const view = withdrawalPreview()
  assert.match(view, /data-action="leaveWithdraw"/)
  assert.match(view, /<h1 [^>]*>Rút tiền<\/h1>/)
  assert.doesNotMatch(view, /wd-mode|Bản thử/)
  assert.doesNotMatch(view, /wd-scope|Thông tin tham khảo\. Không chuyển tiền thật\./)
  assert.match(view, /aria-describedby="wd-error"/)
  assert.doesNotMatch(view, /Giao dịch chỉ trừ điểm trong ví|wd-notice/)
  assert.doesNotMatch(view, /mô phỏng/i)
  assert.doesNotMatch(view, />[^<]*demo/i)
  for (const name of ['Thẻ ngân hàng', 'Ví ảo', 'Ví điện tử']) assert.ok(view.includes(name))
  assert.equal(view.match(/<input\b/g).length, 2)
  assert.match(view, /<span>Số tiền<\/span>\s*<input [^>]*inputmode="numeric"/)
  assert.match(view, /<span>Mật khẩu rút tiền<\/span>\s*<input type="text" placeholder="Mật khẩu rút tiền" autocomplete="off"/)
  assert.doesNotMatch(view, /<input[^>]*\bname=|wd-code-tip|Dùng mẫu/)
  assert.doesNotMatch(view, /<(?:textarea|form|iframe)\b|contenteditable|type="password"|\bhref=/i)
  assert.match(view, /<button class="wd-submit" disabled>Xác nhận<\/button>/)
  checkMedia('ui/withdraw-empty.svg')
})

test('Bank withdrawal guidance quotes the reference separately from the current wallet balance', () => {
  const view = withdrawalPreview()
  const terms = view.match(/<div class="wd-bank-terms">([\s\S]*?)<\/div>/)[1]
  assert.match(terms, /Thời gian rút tiền： 24 giờ/)
  assert.match(terms, /Có thể rút trong ngày 10 \(số lần\), Số tiền có thể rút 10 \(số lần\)/)
  const balance = view.match(/<p class="wd-balance">([\s\S]*?)<\/p>/)[1]
  assert.deepEqual([...balance.matchAll(/<span>([^<]+)<\/span>/g)].map(m => m[1]),
    [practiceWallet.text, practiceWallet.text])
})

test('Withdrawal amount respects method limits and the local balance', () => {
  const before = practiceWallet.balance
  assert.deepEqual(withdrawalMethods.map(({min,max}) => [min,max]), [[100,100000],[1000,100000],[100,50000]])
  for (const method of withdrawalMethods) {
    const {min, max} = method
    assert.equal(amountError(String(min), method, min), '')
    assert.equal(amountError(String(max), method, max), '')
    assert.match(amountError(String(min), method, min - 1), /số dư/)
    for (const value of [String(min - 1), String(max + 1), '1e3', '-1000', '1000.5', 'abc']) {
      assert.ok(amountError(value, method, max + 1))
    }
  }
  assert.equal(practiceWallet.balance, before)
})

test('Demo debit and history share one write, preserve old balances and survive later rounds', () => {
  const memory = new Map([['v79.practice.balanceCents', '400075']])
  let writes = 0
  const store = {getItem:k => memory.get(k), setItem:(k,v) => { writes++; memory.set(k,v) }}
  const wallet = createWallet(10000, store)
  assert.equal(wallet.balance, 4000.75)
  assert.equal(wallet.withdraw(2000, 'coin', 1), true)
  assert.equal(writes, 1)
  assert.equal(wallet.text, '2,000.75')
  assert.equal(wallet.withdraw(500, 'bank', 0), true)
  assert.equal(writes, 2)
  wallet.apply(100)
  const restored = createWallet(10000, store)
  assert.equal(restored.text, '1,600.75')
  assert.deepEqual(restored.withdrawals.map(row => [row.method, row.account, row.amount, row.afterCents]),
    [['bank', 0, 500, 150075], ['coin', 1, 2000, 200075]])
  assert.deepEqual(Object.keys(restored.withdrawals[0]).sort(), ['account', 'afterCents', 'amount', 'at', 'code', 'method'])
  assert.deepEqual(restored.withdrawals, wallet.withdrawals)
})

test('Demo references keep the six-digit prefix, pad leading zeroes and resolve duplicates', t => {
  const random = t.mock.method(Math, 'random', () => 0.0000075)
  const wallet = createWallet(10000)
  assert.equal(wallet.withdraw(100, 'bank', 0), true)
  assert.equal(wallet.withdraw(100, 'bank', 1), true)
  random.mock.mockImplementation(() => 0.9999999)
  assert.equal(wallet.withdraw(100, 'bank', 2), true)
  const codes = wallet.withdrawals.map(row => row.code)
  assert.equal(codes[2], '512238000007')
  assert.equal(codes[0], '512238999999')
  assert.equal(new Set(codes).size, 3)
  for (const code of codes) assert.match(code, /^512238\d{6}$/)
  const report = reportView(new Date(), wallet.withdrawals)
  assert.match(report, /TPBANK/)
  assert.match(report, /VIETIN BANK/)
  for (const code of codes) assert.ok(report.includes(code))
  assert.equal(report, reportView(new Date(), wallet.withdrawals))
})

test('Upgrade existing demo history once without changing the balance or a valid reference', t => {
  t.mock.method(Math, 'random', () => 0)
  const row = {amount: 500, at: Date.now(), method: 'bank', account: 0, afterCents: 50000}
  const existing = { ...row, code: '512238000000' }
  let stored = JSON.stringify({cents:50000, withdrawals:[row, existing, existing, {...row,code:'<invalid>'}]})
  let writes = 0
  const storage = {getItem:() => stored, setItem:(_, v) => { writes++; stored = v }}
  const wallet = createWallet(10000, storage)
  const codes = wallet.withdrawals.map(item => item.code)
  assert.equal(wallet.balance, 500)
  assert.equal(codes[1], existing.code)
  assert.equal(new Set(codes).size, 4)
  for (const code of codes) assert.match(code, /^512238\d{6}$/)
  assert.deepEqual(createWallet(10000, storage).withdrawals, wallet.withdrawals)
  assert.equal(writes, 1)
})

test('Rejected attempts leave the ledger unchanged, including when storage is blocked', () => {
  const blocked = () => { throw new Error('blocked') }
  const wallet = createWallet(1000, {getItem:blocked, setItem:blocked})
  for (const args of [[0,'bank',0], [1,'bank',0], [999,'coin',0], [1001,'bank',0],
    [100,'wallet',1], [500,'unknown',0], [NaN,'bank',1], [100.5,'bank',1]]) {
    assert.equal(wallet.withdraw(...args), false)
  }
  assert.equal(wallet.balance, 1000)
  assert.equal(wallet.withdrawals.length, 0)
  assert.equal(wallet.withdraw(1000, 'wallet', 0), true)
  assert.equal(wallet.withdraw(1000, 'wallet', 0), false)
  assert.equal(wallet.balance, 0)
  assert.equal(wallet.withdrawals.length, 1)
})

function checkReportTotal(html, amount) {
  const summary = html.match(/<div class="wr-total">([\s\S]*?)<\/div>/)
  assert.ok(summary)
  const fields = [...summary[1].matchAll(/<span[^>]*>([^<]+)<\/span>/g)].map(match => match[1])
  assert.deepEqual(fields, ['Tổng cộng:', amount])
  assert.doesNotMatch(html, /wr-context|Giao dịch mô phỏng/i)
}

test('Each simulated withdrawal changes independently at 60 and 90 seconds without another debit', t => {
  const at = new Date(2026, 11, 13, 10).getTime()
  const clock = t.mock.method(Date, 'now', () => at)
  const wallet = createWallet(5000)
  assert.ok(wallet.withdraw(1000, 'bank', 0))
  clock.mock.mockImplementation(() => at + 20000)
  assert.ok(wallet.withdraw(1500, 'bank', 1))
  const records = wallet.withdrawals
  const range = reportRange(0, new Date(at))
  const view = (ms, index = 0) => reportRows(records, range, index, at + ms)
  assert.equal(nextStatusChange(records, at), at + 60000)
  assert.equal(nextStatusChange(records, at + 60000), at + 80000)
  assert.equal(nextStatusChange(records, at + 80000), at + 90000)
  assert.equal(nextStatusChange(records, at + 90000), at + 110000)
  assert.equal(nextStatusChange(records, at + 110000), Infinity)
  checkReportTotal(view(59999, 1), '2,500.00')
  assert.match(view(59999, 2), /Không có giao dịch phù hợp/)
  checkReportTotal(view(60000, 1), '1,500.00')
  assert.match(view(60000, 2), /wr-pending">Đã ghi nhận trên máy/)
  assert.match(view(89999, 4), /Không có giao dịch phù hợp/)
  assert.match(view(90000, 4), /wr-completed">Rút tiền thành công \(mô phỏng\)<\/span>/)
  checkReportTotal(view(90000, 4), '1,000.00')
  checkReportTotal(view(110000, 4), '2,500.00')
  for (const elapsed of [20000, 60000, 90000, 110000]) {
    const cards = [...view(elapsed).matchAll(/<li>([\s\S]*?)<\/li>/g)]
    assert.equal(cards.length, 2)
    for (const [, card] of cards) {
      assert.match(card, /<p>Trạng thái<span class="wr-(?:pending|completed)">/)
      assert.match(card, /<dt>Loại rút tiền：<\/dt><dd>Thẻ ngân hàng<\/dd>/)
      assert.ok(card.includes('<dt>Ghi chú：</dt><dd></dd>'))
      assert.doesNotMatch(card, /wd-notice/)
    }
  }
  assert.doesNotMatch(view(110000), />[^<]*demo/i)
  assert.equal(wallet.balance, 2500)
  assert.deepEqual(wallet.withdrawals, records)
})

test('History matches local dates including midnight and only completed simulated withdrawals', () => {
  const now = new Date(2027, 0, 1, 10)
  const records = [0, -1, -86400001].map((offset, i) => ({
    at: new Date(2027, 0, 1).getTime() + offset,
    amount: 100 + i, method: 'bank', account: 0, afterCents: 90000, code: '51223800000' + i,
  }))
  const today = reportRows(records, reportRange(0, now), 4, now.getTime())
  assert.match(today, /<span>100.00<\/span>/)
  assert.match(today, /512238000000/)
  assert.match(today, /2027-01-01 00:00:00/)
  assert.doesNotMatch(today, /Số dư|900\.00 K/)
  assert.doesNotMatch(today, /512238000001/)
  assert.match(reportRows(records, reportRange(1, now)), /512238000001/)
  const week = reportRows(records, reportRange(2, now))
  assert.equal(week.match(/<li>/g).length, 3)
  checkReportTotal(week, '303.00')
  assert.match(reportRows(records, reportRange(2, now), 1, now.getTime()), /Không có giao dịch phù hợp/)
})

test('QR and local withdrawals share the bank instructions and controls, with no credential field on Wi-Fi', () => {
  const html = withdrawalPreview(true)
  const local = withdrawalPreview()
  assert.match(html, /Ví mô phỏng/)
  assert.match(html, /Trừ điểm trong ví chung/)
  assert.match(html, /Không chuyển tiền thật/)
  assert.doesNotMatch(html, /wd-code|mật khẩu|contenteditable|<textarea/i)
  assert.equal(html.match(/<input /g).length, 1)
  assert.match(html, /class="wd-bank-terms"/)
  assert.match(html, /chuyển hết về tài khoản chính/)
  assert.match(html, /class="wd-submit" disabled>Xác nhận</)
  assert.equal(html.slice(0, html.indexOf('<p class="wd-field wd-guest"')),
    local.slice(0, local.indexOf('<label class="wd-field wd-code"')))
})

test('Withdrawal history opens from the form and provides local status and calendar controls', () => {
  assert.match(withdrawalPreview(), /data-action="withdrawReport"/)
  const html = reportView(new Date(2026, 11, 13))
  assert.match(html, /data-action="leaveWithdrawReport"/)
  assert.match(html, /Lịch sử rút tiền/)
  assert.match(html, /<h1 [^>]*>Lịch sử rút tiền<\/h1>/)
  assert.doesNotMatch(html, /wd-mode|Bản thử/)
  assert.doesNotMatch(html, /mô phỏng/i)
  assert.equal(html.match(/role="tab"/g).length, 3)
  assert.match(html, /12\/13- 12\/13/)
  assert.match(html, /Không có giao dịch phù hợp/)
  assert.doesNotMatch(html, /<input|<form|<iframe|https?:/i)
  checkMedia('ui/withdraw-report-empty.svg')
  const options = statusSheet(6)
  assert.equal(options.match(/data-status=/g).length, 7)
  assert.match(options, /data-status="6" aria-pressed="true"/)
  assert.match(options, /Thanh toán một phần/)
})

test('Reports count seven calendar days including today across New Year and leap day', () => {
  const date = new Date(2027, 0, 1, 0, 1)
  const yesterday = new Date(2026, 11, 31, 12)
  assert.deepEqual(reportRange(1, date), { start: yesterday, end: yesterday })
  assert.deepEqual(reportRange(2, date), {
    start: new Date(2026, 11, 26, 12),
    end: new Date(2027, 0, 1, 12),
  })
  assert.deepEqual(reportRange(1, new Date(2028, 2, 1)).start, new Date(2028, 1, 29, 12))
})

test('Report calendar shows six rows, two selected endpoints and only the active month', () => {
  const now = new Date(2026, 11, 13)
  const html = calendarSheet(now, reportRange(2, now), 'start', now)
  assert.equal(html.match(/data-day=/g).length, 42)
  assert.equal(html.match(/class="wr-between"/g).length, 5)
  assert.match(html, /data-day="7" aria-pressed="true"/)
  assert.match(html, /data-day="13" aria-pressed="true"/)
  assert.match(html, /data-day="29" aria-pressed="false" disabled/)
  assert.match(html, /aria-label="Tháng sau" disabled/)
  assert.match(calendarSheet(now, {start:null, end:null}, 'start', now), /class="wr-apply" disabled/)
})

test('Guest and member actions are separate', () => {
  const guest = memberBar()
  const demo = memberBar({ active: true, unread: true })
  assert.match(guest, /data-action="login"/)
  assert.match(guest, /data-action="register"/)
  assert.doesNotMatch(guest, /member-balance|class="unread"|data-action="(?:deposit|withdraw)"/)
  assert.doesNotMatch(demo, /data-action="(?:login|register)"/)
  assert.ok(demo.includes(demoProfile.name) && demo.includes(demoProfile.balance))
  assert.ok(demo.includes(`class="unread">${demoProfile.unread}</span>`))
  assert.doesNotMatch(memberBar({ active: true, unread: false }), /class="unread"/)
  assert.deepEqual(memberShortcuts.map(([id]) => id), ['live', 'deposit', 'withdraw', 'agent', 'share'])
  for (const [id] of memberShortcuts) {
    assert.ok(demo.includes(`data-action="${id}"`))
    checkMedia(`ui/${id}.png`)
  }
  for (const [, path] of (demo + demoPanel()).matchAll(/<img[^>]+src="media\/([^"]+)"/g)) checkMedia(path)
  assert.match(drawer(), /data-action="login"/)
  assert.match(drawer(true), /data-action="exitDemo"/)
  assert.match(demoPanel(), /data-action="exitDemo"/)
})

test('Home media and category references', () => {
  assert.equal(new Set(popular).size, 55)
  assert.equal(new Set(categories.map(group => group.id)).size, 9)
  popular.forEach(id => checkMedia('popular/' + id + '.png'))
  shortcuts.forEach(([id]) => checkMedia('ui/' + id + '.png'))
  promotions.forEach(file => checkMedia('promos/' + file))
  banners.forEach((_, i) => checkMedia('banners/' + (i + 1) + '.avif'))
  for (const group of categories) {
    checkMedia('ui/nav-' + group.id + '.png')
    if (group.id === 'hot') continue
    if (!group.rows) assert.ok(games[group.id]?.length)
    for (let i = 1; i <= group.rows; i++) checkMedia(`vendors/${group.id}-${i}.png`)
  }
})

test('Catalog images, labels and favorite IDs', () => {
  const ids = new Set()
  for (const [key, entries] of Object.entries(games)) {
    providers[key].forEach(id => checkMedia('providers/' + id + '.png'))
    for (const [file, title, provider] of entries) {
      checkMedia('catalog/' + file)
      const id = file.split('.')[0]
      assert.ok(!ids.has(id), 'Duplicate ID ' + id)
      ids.add(id)
      assert.ok(title.trim())
      assert.ok(providers[key].includes(provider || file.match(/^[A-Z]+/)[0]), file)
    }
  }
})

test('Only Casino Sexy opens the lobby from Hot and Casino', () => {
  const markup = categories.filter(group => group.id === 'hot' || group.rows).map(cards).join('')
  const entries = [...markup.matchAll(/<button data-action="sexy"[^>]*>\s*<img[^>]*src="media\/([^"]+)"/g)]
  assert.deepEqual(entries.map(match => match[1]), ['popular/SEX055.png', 'vendors/live-1.png'])
  assert.equal(markup.match(/data-preview=/g).length, 76)
})

test('All six lobby groups have named tables, local images and valid charts', () => {
  assert.deepEqual(groups.map(g => g.tables.length), [4, 29, 2, 2, 1, 2])
  assert.deepEqual(groups[1].tables.slice(0, 6), ['06', '07', '08', '09', '10', '14'].map(n => 'baccarat-c' + n))
  assert.deepEqual(new Set(groups.flatMap(g => g.tables)), new Set(Object.keys(tables)))
  for (const [index, group] of groups.entries()) {
    assert.equal(new Set(group.tables).size, group.tables.length)
    const markup = tableList(index)
    assert.deepEqual([...markup.matchAll(/data-table="([^"]+)"/g)].map(m => m[1]), group.tables)
    for (const key of group.tables) {
      const table = tables[key]
      assert.ok(table.dealer && table.name && table.stats.length)
      if (table.road) continue
      assert.equal(table.rows.length, table.status ? 6 : 0)
      for (const row of table.rows) assert.match(row, /^[.RUBPbp2DHX]{0,12}$/)
    }
    for (const [, path] of markup.matchAll(/(?:href|src)="media\/([^"]+)"/g)) checkMedia(path)
  }
  const css = readFileSync(new URL('../styles/sexy.css', import.meta.url), 'utf8')
  for (const [, path] of css.matchAll(/url\('\.\.\/media\/([^']+)'\)/g)) checkMedia(path)
})

test('Sexy separates guest and demo navigation and keeps status apart from the table name', () => {
  const guest = lobbyView(false)
  const member = lobbyView(true)
  assert.match(guest, /data-action="login"/)
  assert.ok(!guest.includes(demoProfile.name))
  assert.ok(member.includes(demoProfile.name) && member.includes(demoProfile.balance))
  assert.match(member, /data-action="member"/)
  assert.match(member, /data-action="leaveSexy"/)
  assert.match(member, /data-category="1" aria-pressed="true"/)
  assert.equal(member.match(/aria-pressed="true"/g).length, 1)
  assert.match(member, /<span>Baccarat C06<\/span><span>Mở bài<\/span>/)
  assert.doesNotMatch(member, /<iframe|https?:\/\/|undefined/)
  for (const [, path] of member.matchAll(/src="media\/([^"]+)"/g)) checkMedia(path)
})
