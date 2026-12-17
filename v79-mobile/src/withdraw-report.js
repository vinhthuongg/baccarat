import { walletHeader } from './wallet-header.js?v=30'
import { demoBanks, withdrawalMethods } from './data.js'
import { formatBalance, practiceWallet, validWithdrawalCode } from './wallet.js'

const periods = ['Hôm nay', 'Hôm qua', 'Một tuần']
const processing = 'Đang xử lý'
const recorded = 'Đang xử lý'
const practiceCompleted = 'Rút tiền thành công'
const statuses = ['TẤT CẢ', processing, recorded, 'Xét duyệt thất bại',
  practiceCompleted, 'Rút tiền thất bại', 'Thanh toán một phần']
const stages = [
  { label: processing, until: 60_000 },
  { label: recorded, until: 90_000 },
  { label: practiceCompleted, until: Infinity },
]
const months = ['Một', 'Hai', 'Ba', 'Tư', 'Năm', 'Sáu', 'Bảy', 'Tám', 'Chín', 'Mười', 'Mười Một', 'Mười Hai']
const weekdays = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
const pad = n => String(n).padStart(2, '0')

// Only the on-screen simulation advances. Never replay a debit or change the stored code.
function stageAt(record, now) {
  return stages.find(stage => now - record.at < stage.until)
}

export function nextStatusChange(records, now) {
  let earliest = Infinity
  for (const record of records) {
    earliest = Math.min(earliest, record.at + stageAt(record, now).until)
  }
  return earliest
}

function dateTime(date) {
  const day = [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-')
  return day + ' ' + [date.getHours(), date.getMinutes(), date.getSeconds()].map(pad).join(':')
}

// Work with local calendar dates, including across month and year boundaries.
function dateAt(base, day, monthOffset = 0) {
  return new Date(base.getFullYear(), base.getMonth() + monthOffset, day, 12)
}

function shortDate(date) {
  return pad(date.getMonth() + 1) + '/' + pad(date.getDate())
}

export function reportRange(period, now = new Date()) {
  const today = now.getDate()
  const end = dateAt(now, period === 1 ? today - 1 : today)
  return { start: period === 2 ? dateAt(now, today - 6) : end, end }
}

function rangeLabel({ start, end }) {
  return `${shortDate(start)}- ${shortDate(end)}`
}

const calendarIcon = `<svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.35">
  <rect x="1.5" y="3.4" width="17" height="15" rx="1.5"/>
  <path d="M5 1v5m10-5v5M2 7h16M4 10h12M4 13h12M4 16h12" stroke-linecap="round"/>
  <path d="M6 8v9m4-9v9m4-9v9" stroke="#f0f0f0" stroke-width="1.5"/>
</svg>`

const diceIcon = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="#888">
  <path d="M3 19a3 3 0 0 1-3-3V3a3 3 0 0 1 3-3h13a3 3 0 0 1 3 3H7a4 4 0 0 0-4 4z"/>
  <rect x="4.5" y="4.5" width="19" height="19" rx="3"/>
  <g fill="white">
    <circle cx="9" cy="9" r="2"/><circle cx="19" cy="9" r="2"/><circle cx="14" cy="14" r="2"/>
    <circle cx="9" cy="19" r="2"/><circle cx="19" cy="19" r="2"/>
  </g>
</svg>`

export function reportRows(records, range, selected = 0, now = Date.now()) {
  const from = new Date(range.start).setHours(0, 0, 0, 0)
  const until = new Date(range.end).setHours(24, 0, 0, 0)
  const matches = records.filter(record => record.at >= from && record.at < until &&
    (!selected || stageAt(record, now).label === statuses[selected]))
  if (!matches.length) {
    return `<div class="wr-empty">
      <img src="media/ui/withdraw-report-empty.svg" alt="">
      <p>Không có giao dịch phù hợp</p>
    </div>`
  }
  const total = matches.reduce((sum, record) => sum + record.amount, 0)
  return `<ol class="wr-records" aria-label="Lịch sử rút tiền">${matches.map(record => {
    const method = withdrawalMethods.find(item => item.icon === record.method)
    const date = new Date(record.at)
    const state = stageAt(record, now).label
    const name = method.icon === 'bank' ? demoBanks[record.account] : method.name
    const code = validWithdrawalCode(record.code) ? record.code : '—'
    return `<li>
      <div class="wr-entry-head">
        <strong><svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="12" fill="#1296ed"/>
          <path fill="white" d="M5 10l7-5 7 5H5zm2 1h2v5H7zm4 0h2v5h-2zm4 0h2v5h-2zM5 17h14v1H5z"/>
        </svg>${name}</strong>
        <time datetime="${date.toISOString()}">${dateTime(date)}</time>
      </div>
      <dl class="wr-entry-info">
        <div><dt>Loại rút tiền：</dt><dd>${method.name}</dd></div>
        <div><dt>mã số rút tiền：</dt><dd class="wr-code">${code}</dd></div>
        <div><dt>Ghi chú：</dt><dd></dd></div>
      </dl>
      <div class="wr-entry-summary">
        <p>Số tiền rút<span>${formatBalance(record.amount)}</span></p>
        <p>Trạng thái<span class="${state === practiceCompleted ? 'wr-completed' : 'wr-pending'}">${state}</span></p>
      </div>
    </li>`
  }).join('')}</ol>
  <div class="wr-total">
    <span>Tổng cộng:</span>
    <span>${formatBalance(total)}</span>
  </div>`
}

function currentRows(records, range, selected, time) {
  if (practiceWallet.historyPending) {
    const status = practiceWallet.connected ? 'Đang tải lịch sử rút điểm…' : 'Chờ kết nối với ví chung…'
    return `<p class="wr-empty" role="status">${status}</p>`
  }
  return reportRows(records, range, selected, time)
}

export function reportView(now = new Date(), records = practiceWallet.withdrawals) {
  const range = reportRange(0, now)
  return `<section class="withdraw-report" aria-labelledby="wd-heading">
    ${walletHeader('withdrawReport')}
    <div class="wr-tabs" role="tablist" aria-label="Thời gian">
      ${periods.map((name, i) => `<button role="tab" id="wr-tab-${i}" aria-controls="wr-panel"
        aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}" data-period="${i}">${name}</button>`).join('')}
    </div>
    <div role="tabpanel" id="wr-panel" aria-labelledby="wr-tab-0">
      <div class="wr-filters">
        <button class="wr-status" aria-haspopup="dialog">${statuses[0]}</button>
        <button class="wr-dates" aria-haspopup="dialog">${calendarIcon}<span>${rangeLabel(range)}</span></button>
      </div>
      <div class="wr-results" aria-live="polite">${currentRows(records, range, 0, now.getTime())}</div>
    </div>
    <dialog class="wr-sheet"></dialog>
  </section>`
}

export function statusSheet(selected) {
  return `<div class="wr-status-heading">Trạng thái
    <button data-dismiss aria-label="Đóng"><svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
      <path d="m6.5 6.5 11 11m0-11-11 11"/></svg></button>
    </div>
    <div class="wr-options">${statuses.map((name, index) =>
      `<button data-status="${index}" aria-pressed="${index === selected}">${diceIcon}${name}</button>`).join('')}
    </div>`
}

export function calendarSheet(month, range, editing, now = new Date()) {
  const first = dateAt(month, 1)
  const { start, end } = range
  const lastAllowed = dateAt(now, now.getDate() + 2)
  const cells = Array.from({ length: 42 }, (_, i) => {
    const date = dateAt(first, i + 1 - first.getDay())
    const disabled = date.getMonth() !== first.getMonth() || date > lastAllowed
    const endpoint = !disabled && (+date === +start || +date === +end)
    const inside = !disabled && date > start && date < end
    return `<button data-day="${date.getDate()}" aria-pressed="${endpoint}" ${disabled ? 'disabled' : ''}
      class="${inside ? 'wr-between' : ''}"><span>${date.getDate()}</span></button>`
  }).join('')
  return `<div class="wr-picker-title">
      <button data-edit="start" aria-pressed="${editing === 'start'}">${start ? shortDate(start) : 'Ngày bắt đầu'}</button>
      <span>-</span>
      <button data-edit="end" aria-pressed="${editing === 'end'}">${end ? shortDate(end) : 'Ngày kết thúc'}</button>
      <button data-clear>Xóa</button>
    </div>
    <div class="wr-month">
      <button data-shift="-1" aria-label="Tháng trước"></button>
      <strong>Tháng ${months[first.getMonth()]} &nbsp; ${first.getFullYear()}</strong>
      <button data-shift="1" aria-label="Tháng sau" ${dateAt(first, 1, 1) > lastAllowed ? 'disabled' : ''}></button>
    </div>
    <div class="wr-week">${weekdays.map(day => `<span>${day}</span>`).join('')}</div>
    <div class="wr-days">${cells}</div>
    <button class="wr-apply" ${start && end ? '' : 'disabled'}>Xác nhận</button>`
}

export function mountWithdrawalReport(page) {
  let records = practiceWallet.withdrawals
  const now = new Date()
  page.innerHTML = reportView(now, records)
  const tabs = [...page.querySelectorAll('[data-period]')]
  const panel = page.querySelector('#wr-panel')
  const status = page.querySelector('.wr-status')
  const dates = page.querySelector('.wr-dates')
  const sheet = page.querySelector('.wr-sheet')
  let selected = 0
  let range = reportRange(0, now)
  let timer
  let deadline

  function updateResults(keepPosition = false, time = Date.now()) {
    const results = panel.querySelector('.wr-results')
    const top = keepPosition && results.querySelector('.wr-records')?.scrollTop
    results.innerHTML = currentRows(records, range, selected, time)
    const list = results.querySelector('.wr-records')
    if (list && top) list.scrollTop = top
  }

  // Watch all records, including those about to enter the selected status filter.
  function schedule(time) {
    clearTimeout(timer)
    deadline = nextStatusChange(records, time)
    if (Number.isFinite(deadline)) {
      timer = setTimeout(syncStatuses, Math.max(0, Math.min(60_000, deadline - Date.now())))
    }
  }

  function syncStatuses() {
    const time = Date.now()
    if (time >= deadline) updateResults(true, time)
    schedule(time)
  }
  schedule(now.getTime())
  function syncRecords() {
    records = practiceWallet.withdrawals
    updateResults(true)
    schedule(Date.now())
  }
  window.addEventListener('baccarat-wallet-change', syncRecords)
  document.addEventListener('visibilitychange', syncStatuses)
  window.addEventListener('pageshow', syncStatuses)

  function setRange(next, period) {
    range = next
    updateResults()
    dates.querySelector('span').textContent = rangeLabel(range)
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', i === period)
      tab.tabIndex = i === (period ?? 0) ? 0 : -1
    })
    if (period == null) {
      panel.removeAttribute('aria-labelledby')
      panel.setAttribute('aria-label', rangeLabel(range))
    } else {
      panel.removeAttribute('aria-label')
      panel.setAttribute('aria-labelledby', tabs[period].id)
    }
  }

  tabs.forEach((tab, i) => {
    tab.onclick = () => setRange(reportRange(i), i)
    tab.onkeydown = event => {
      const offset = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
      if (!offset) return
      event.preventDefault()
      const next = tabs[(i + offset + tabs.length) % tabs.length]
      next.focus()
      next.click()
    }
  })

  function showSheet(title, handleClick) {
    sheet.setAttribute('aria-label', title)
    sheet.onclick = event => {
      const button = event.target.closest('button')
      if (button) handleClick(button)
      else if (event.target === sheet) {
        const rect = sheet.getBoundingClientRect()
        if (event.clientY < rect.top || event.clientX < rect.left || event.clientX > rect.right) sheet.close()
      }
    }
    sheet.showModal()
  }

  status.onclick = () => {
    sheet.innerHTML = statusSheet(selected)
    showSheet('Trạng thái', button => {
      if (button.hasAttribute('data-status')) {
        selected = Number(button.dataset.status)
        status.textContent = statuses[selected]
        updateResults()
      }
      sheet.close()
    })
  }

  dates.onclick = () => {
    // Only commit a custom range on confirmation. Escape or backdrop cancels it.
    let draft = { ...range }
    let month = dateAt(range.start, 1)
    let editing = 'start'
    function render() {
      sheet.innerHTML = calendarSheet(month, draft, editing)
    }
    render()
    showSheet('Chọn khoảng thời gian', button => {
      const { shift, day, edit } = button.dataset
      if (shift) month = dateAt(month, 1, Number(shift))
      else if (button.hasAttribute('data-clear')) {
        draft = { start: null, end: null }
        editing = 'start'
      } else if (edit) {
        editing = edit
        if (draft[edit]) month = dateAt(draft[edit], 1)
      } else if (day) {
        const date = dateAt(month, Number(day))
        if (editing === 'end' && draft.start) {
          draft = date < draft.start ? { start: date, end: draft.start } : { start: draft.start, end: date }
          editing = null
        } else {
          draft = { start: date, end: null }
          editing = 'end'
        }
      } else if (button.classList.contains('wr-apply') && draft.start && draft.end) {
        const preset = periods.findIndex((_, i) => {
          const { start, end } = reportRange(i)
          return +draft.start === +start && +draft.end === +end
        })
        setRange(draft, preset < 0 ? null : preset)
        sheet.close()
        return
      }
      render()
    })
  }
  return () => {
    clearTimeout(timer)
    window.removeEventListener('baccarat-wallet-change', syncRecords)
    document.removeEventListener('visibilitychange', syncStatuses)
    window.removeEventListener('pageshow', syncStatuses)
  }
}
