import { practiceWallet } from './wallet.js'
import { walletHeader } from './wallet-header.js?v=30'
import { demoBanks, withdrawalMethods } from './data.js'

export { withdrawalMethods }
const points = new Intl.NumberFormat('en-US')
const limits = ({ min, max }) => `${points.format(min)} ~ ${points.format(max)}`

export function amountError(value, method, balance) {
  if (balance === null) return 'Hãy đặt số dư cụ thể trên bảng điều khiển để rút điểm.'
  if (!value) return ''
  if (!/^\d+$/.test(value)) return 'Vui lòng nhập số điểm nguyên.'
  const amount = Number(value)
  if (amount < method.min || amount > method.max) return `Số tiền rút từ ${limits(method)} điểm.`
  if (amount > balance) return 'Số tiền vượt quá số dư ví chính.'
  return ''
}

const bitcoin = `<path fill="white" fill-rule="evenodd" d="M10 9h3V6h2v3h2V6h2v3c5 1 5 6 2 7 4 1 4 7-2 7v3h-2v-3h-2v3h-2v-3h-3v-2h2V11h-2zm5 2v4c6 0 6-4 0-4zm0 6v4c7 0 7-4 0-4z"/>`
const icons = {
  bank: `<circle cx="16" cy="16" r="16" fill="#4198ff"/>
    <path fill="white" d="M5 12v-2l11-6 11 6v2H5zm2 2h3v8H7zm7.5 0h3v8h-3zm7.5 0h3v8h-3zM5 23h22v3H5z"/>
    <circle cx="16" cy="9" r="1.6" fill="#4198ff"/>`,
  coin: `<circle cx="16" cy="16" r="16" fill="#ffb900"/>${bitcoin}`,
  wallet: `<circle cx="16" cy="16" r="16" fill="#ff00bc"/>
    <path fill="white" d="M8 11V9h15v2zM8 12h15v2h-3a4 4 0 0 0 0 8h3v1H9q-1 0-1-2zm12 4h5v4h-5a2 2 0 0 1 0-4"/>
    <path d="M11 16h4m-4 2h4" stroke="#ff00bc"/><circle cx="21" cy="18" r="1" fill="#ff00bc"/>`,
}

function methodTabs() {
  return `<div class="wd-tabs">
    <div class="wd-track" role="group" aria-label="Phương thức rút tiền">
      ${withdrawalMethods.map(({ name, icon }, i) => `
        <button data-method="${i}" aria-pressed="${i === 0}">
          <svg viewBox="0 0 32 32" aria-hidden="true">${icons[icon]}</svg><span>${name}</span>
        </button>`).join('')}
    </div>
    <button class="wd-next" aria-label="Phương thức tiếp theo">
      <svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true">
        <path d="m1 1 7 8-7 8m8-16 7 8-7 8"/>
      </svg>
    </button>
  </div>`
}

// Sample instruments exist only on this screen. Never accept account identifiers or PINs.
function accountCard(method, index) {
  const bank = method.icon === 'bank'
  return `<div class="wd-card">
    ${bank && index === 0 ? `<svg class="wd-logo" viewBox="0 0 80 30" role="img" aria-label="MB bank">
      <rect width="80" height="30" fill="white"/>
      <path d="m10 6 2 6h6l-5 4 2 6-5-4-5 4 2-6-5-4h6z" fill="none" stroke="#e91b43" stroke-width="1.6" stroke-dasharray="1.5 .8"/>
      <text x="20" y="20" font-size="14.5" font-weight="900" fill="#074790">MB bank</text>
    </svg>` : `<b class="wd-wallet-name">${bank ? demoBanks[index] : method.name}</b>`}
    <span class="wd-caption">${bank ? 'Tài khoản mẫu' : 'Ví mẫu'}</span>
    <strong>********${String(index).padStart(4, '0')}</strong>
    <span class="wd-owner">D*******</span>
    <span class="wd-date">Ngày liên kết ${bank ? 'thẻ' : 'ví'}<br>2026-01-01 00:00:00</span>
  </div>`
}

function accountSection(method, count, index) {
  return `<h2>${method.title} (${count}/${method.limit})</h2>
    ${count ? accountCard(method, index) : `
      <div class="wd-empty">
        <img src="media/ui/withdraw-empty.svg" alt="">
        <svg viewBox="0 0 130 110" aria-hidden="true">
          ${method.icon === 'coin' ? `
            <path d="M42 29 34 8q12-8 23-2t18 0q9-6 20 0L86 29zM42 34h44c36 30 47 72-20 72S5 64 42 34" fill="#ddd"/>
            <g transform="translate(33 34) scale(2)">${bitcoin}</g>` : `
            <g transform="rotate(-19 58 52)" fill="#ddd"><rect x="9" y="14" width="92" height="62" rx="7"/>
              <rect x="9" y="24" width="92" height="10" fill="#fff"/></g>
            <g transform="rotate(10 81 69)"><rect x="32" y="39" width="92" height="62" rx="7" fill="#ccc" stroke="white" stroke-width="3"/>
              <path d="M42 63h17m-17 17h45m-45 8h30" stroke="#fff" stroke-width="4"/>
              <circle cx="105" cy="80" r="8" fill="white"/></g>`}
        </svg>
        <span>${method.empty}</span>
      </div>`}
    ${count > 1 ? `<div class="wd-dots">${Array.from({ length: count }, (_, i) =>
      `<button data-card="${i}" aria-label="Chọn ${method.icon === 'bank' ? 'thẻ' : 'ví'} số ${i + 1}" aria-pressed="${i === index}"></button>`).join('')}</div>` : ''}
    <button class="wd-add" aria-label="Thêm ${method.icon === 'bank' ? 'thẻ' : 'ví'} mẫu" ${count >= method.limit ? 'hidden' : ''}></button>`
}

export function withdrawalPreview(guest = false) {
  return `<section class="withdraw-view" aria-labelledby="wd-heading">
    ${walletHeader('withdraw')}
    ${methodTabs()}
    <div class="wd-accounts" aria-live="polite"></div>
    <div class="wd-body">
      <div class="wd-bank-terms">
        <p>Thời gian rút tiền： 24 giờ</p>
        <p class="wd-tips">Vui lòng nhập số tiền muốn rút<br>Mẹo : 1 ĐIỂM = 1.000 VNNĐ<br>( Ví Dụ : 1000 điểm = 1,000,000 VNĐ )<br>CHÚ Ý: Thông tin ngân hàng vui lòng liên kết chính xác thì mới có thể rút tiền thành công</p>
        <p>Có thể rút trong ngày 10 (số lần), Số tiền có thể rút 10 (số lần)</p>
      </div>
      <p class="wd-balance">Ví chính :<span>${practiceWallet.text}</span> K<br>Số tiền có thể rút : <span>${practiceWallet.text}</span> K</p>
      <button class="wd-refresh">
        <svg viewBox="0 0 28 28" aria-hidden="true">
          <circle cx="14" cy="14" r="14" fill="currentColor"/>
          <path d="M20 12a6.5 6.5 0 1 0-2.3 7.4M20 7v5h-5" stroke="white" stroke-width="1.5" fill="none"/>
        </svg>chuyển hết về tài khoản chính
      </button>
      <label class="wd-field">
        <span>Số tiền</span>
        <input type="text" inputmode="numeric" autocomplete="off" aria-describedby="wd-error">
      </label>
      <p id="wd-error" aria-live="polite"></p>
      <p class="wd-rate" hidden>Chưa có tỷ giá để quy đổi điểm.</p>
      ${guest ? `<p class="wd-field wd-guest" id="wd-wallet-info">
        <span>Ví mô phỏng</span>
        <span>Trừ điểm trong ví chung.<br>Không chuyển tiền thật.</span>
      </p>` : `<label class="wd-field wd-code">
        <span>Mật khẩu rút tiền</span>
        <input type="text" placeholder="Mật khẩu rút tiền" autocomplete="off"
          autocorrect="off" autocapitalize="off" spellcheck="false">
      </label>`}
      <button class="wd-submit" disabled>Xác nhận</button>
    </div>
  </section>`
}

export function mountWithdrawal(page, openPanel, showHistory, guest = false) {
  const methods = withdrawalMethods
  page.innerHTML = withdrawalPreview(guest)
  const root = page.querySelector('.withdraw-view')
  const accounts = root.querySelector('.wd-accounts')
  const tabs = root.querySelector('.wd-tabs')
  const next = root.querySelector('.wd-next')
  const input = root.querySelector('[inputmode=numeric]')
  const code = root.querySelector('.wd-code input')
  const error = root.querySelector('#wd-error')
  const submit = root.querySelector('.wd-submit')
  if (guest) submit.setAttribute('aria-describedby', 'wd-wallet-info')
  const counts = methods.map(method => method.empty ? 0 : 1)
  const selected = methods.map(() => 0)
  let current = 0
  let busy = false

  function validate() {
    const message = guest && (typeof WifiAccount === 'undefined' || !WifiAccount.connected) ? 'Đang kết nối với ví chung…' :
      amountError(input.value, methods[current], practiceWallet.balance)
    error.textContent = message
    input.setAttribute('aria-invalid', Boolean(message))
    submit.disabled = busy || !input.value || Boolean(message) || !counts[current] || (code && !code.value)
  }

  function renderAccounts() {
    accounts.innerHTML = accountSection(methods[current], counts[current], selected[current])
    validate()
  }

  function selectMethod(index) {
    if (index < 0 || index >= methods.length) return
    if (current !== index) {
      input.value = ''
      if (code) code.value = ''
    }
    current = index
    const last = index === methods.length - 1
    tabs.classList.toggle('wd-end', last)
    next.setAttribute('aria-label', last ? 'Phương thức trước' : 'Phương thức tiếp theo')
    tabs.querySelectorAll('[data-method]').forEach((tab, i) => tab.setAttribute('aria-pressed', i === index))
    root.querySelector('.wd-bank-terms').hidden = methods[current].icon !== 'bank'
    root.querySelector('.wd-rate').hidden = methods[current].icon !== 'coin'
    input.placeholder = limits(methods[current])
    renderAccounts()
  }

  tabs.addEventListener('click', event => {
    const tab = event.target.closest('[data-method]')
    if (tab) selectMethod(Number(tab.dataset.method))
    else if (next.contains(event.target)) selectMethod(current === methods.length - 1 ? current - 1 : current + 1)
  })
  let start
  tabs.addEventListener('touchstart', event => { start = event.touches[0] }, { passive: true })
  tabs.addEventListener('touchend', event => {
    const dx = event.changedTouches[0].clientX - start.clientX
    const dy = event.changedTouches[0].clientY - start.clientY
    if (Math.abs(dx) > Math.max(35, Math.abs(dy))) selectMethod(current - Math.sign(dx))
  }, { passive: true })

  accounts.addEventListener('click', event => {
    const choice = event.target.closest('[data-card]')
    if (choice) selected[current] = Number(choice.dataset.card)
    else if (event.target.closest('.wd-add') && counts[current] < methods[current].limit) {
      selected[current] = counts[current]++
    } else return
    renderAccounts()
  })
  function refreshBalance() {
    root.querySelectorAll('.wd-balance span').forEach(span => { span.textContent = practiceWallet.text })
    validate()
  }
  root.querySelector('.wd-refresh').onclick = () => {
    refreshBalance()
    openPanel('Ví chính', `<p>Số dư hiện tại <b data-wallet-balance>${practiceWallet.text} K</b></p>`)
  }
  // The practice wallet only needs a nonempty mark. Insert dots instead of the typed text.
  code?.addEventListener('beforeinput', event => {
    if (!event.cancelable || !event.inputType?.startsWith('insert')) return
    event.preventDefault()
    code.setRangeText('•'.repeat(event.data?.length || 1), code.selectionStart, code.selectionEnd, 'end')
    validate()
  })
  code?.addEventListener('input', () => {
    // Some keyboards use non-cancelable composition edits.
    const caret = code.selectionStart
    code.value = '•'.repeat(code.value.length)
    code.setSelectionRange(caret, caret)
    validate()
  })
  root.querySelector('.wd-history').onclick = () => {
    if (code) code.value = ''
    validate()
  }
  input.addEventListener('input', validate)
  submit.onclick = async () => {
    validate()
    if (submit.disabled) return
    busy = submit.disabled = true
    if (code) code.value = ''
    let saved = false
    try {
      saved = await practiceWallet.withdraw(Number(input.value), methods[current].icon, selected[current])
      if (saved) input.value = ''
    } catch {
      error.textContent = guest ? 'Chưa xác nhận được giao dịch. Hãy kiểm tra kết nối và số dư ví chung.' :
        'Không lưu được giao dịch trên thiết bị này.'
    } finally {
      busy = false
    }
    if (!saved) {
      const message = error.textContent
      refreshBalance()
      error.textContent ||= message || 'Chưa thể trừ điểm. Hãy kiểm tra số dư và phương thức rút.'
      return
    }
    refreshBalance()
    if (root.isConnected) showHistory()
  }
  selectMethod(0)
  return { root, refreshBalance }
}
