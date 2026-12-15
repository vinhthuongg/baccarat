import { announcement, demoProfile, memberShortcuts, shortcuts } from './data.js'
import { practiceWallet } from './wallet.js'
import { sessionEntry } from './session.js'

const session = sessionEntry('v79.demo')

// The sign-in preview tracks its own UI state separately from practice chips.
export function getDemo() {
  const mode = session.value
  return { active: mode === 'new' || mode === 'read', unread: mode === 'new' }
}

export function setDemo(active) {
  session.value = active ? 'new' : null
}

export function readDemoNews() {
  if (getDemo().active) session.value = 'read'
}

function guestActions() {
  return `
    <div class="account">
      <button class="primary" data-action="login">Đăng nhập</button>
      <button class="register" data-action="register">
        <span class="blue-text">Đăng ký</span>
      </button>
    </div>`
}

function demoSummary() {
  const balance = practiceWallet.text
  return `
    <div class="member-summary">
      <div class="member-name">
        <button data-action="member">
          <svg viewBox="0 0 21 24" aria-hidden="true">
            <circle fill="#59bbff" cx="10.5" cy="6" r="6"/>
            <path fill="#249eff" d="M0 23a10.5 10.5 0 0 1 21 0Z"/>
            <path fill="white" d="m7 13 3.5 6 3.5-6Z"/>
          </svg>
          <span data-home-name>${demoProfile.name}</span>
        </button>
        <button data-action="copyDemo" aria-label="Sao chép tên tài khoản">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="3" y="2" width="15" height="17" rx="3" stroke="#555" fill="none" stroke-width="2"/>
            <rect x="6" y="5" width="15" height="17" rx="3" fill="#555"/>
          </svg>
        </button>
      </div>
      <button class="member-balance" data-action="refreshDemo" aria-label="Cập nhật số dư mô phỏng ${balance} K">
        <svg viewBox="0 0 22 22" aria-hidden="true">
          <circle cx="11" cy="11" r="11" fill="#d8170c"/>
          <path fill="#ffed19" d="m11 3 2 6h6l-5 3.5 2 6L11 15l-5 3.5 2-6L3 9h6Z"/>
        </svg>
        <strong class="blue-text">${balance}</strong><strong class="blue-text">K</strong>
        <img src="media/ui/member-refresh.svg" alt="">
      </button>
    </div>`
}

export function memberBar({ active = false, unread = false } = {}) {
  const items = active ? memberShortcuts : shortcuts
  const count = active && unread ? demoProfile.unread : 0
  const actions = items.map(([id, label]) => `
    <button data-action="${id}">
      <img src="media/ui/${id}.png" alt="">
      <span>${label}</span>
    </button>`)
  return `
    <section class="member" aria-label="Tiện ích">
      <div class="member-panel">
        <div class="member-row">
          ${active ? demoSummary() : guestActions()}
          <div class="quick-links">${actions.join('')}</div>
        </div>
        <button class="notice" data-action="news" aria-label="Thông báo${count ? ', ' + count + ' chưa đọc' : ''}">
          <img src="media/ui/notice.svg" alt="">
          <span class="ticker"><span>${announcement}</span></span>
          <img src="media/ui/notification.svg" alt="">
          ${count ? `<span class="unread">${count}</span>` : ''}
        </button>
      </div>
    </section>`
}

export function demoPanel() {
  return `
    <img src="media/ui/footer-member.png" alt="">
    <strong data-home-name>${demoProfile.name}</strong>
    <p>Số dư mô phỏng <b data-wallet-balance>${practiceWallet.text} K</b></p>
    <button data-action="guide">Cẩm nang</button>
    <button class="primary" data-action="exitDemo">Đăng xuất</button>`
}
