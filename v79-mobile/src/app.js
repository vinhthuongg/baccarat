import { announcement, categories, demoProfile, games, helpTopics, promotions } from './data.js'
import { practiceWallet } from './wallet.js'
import { renderHome } from './home.js?v=29'
import { renderSexy } from './sexy.js?v=29'
import { tableForRoute, mountTable } from './table/table.js?v=30'
import { loginPreview } from './login.js?v=29'
import { mountWithdrawal } from './withdraw.js?v=40'
import { mountWithdrawalReport } from './withdraw-report.js?v=39'
import { renderCatalog } from './catalog.js?v=29'
import { carousel } from './carousel.js'
import { drawer } from './drawer.js?v=29'
import { renderFloatingLinks } from './floating.js?v=29'
import { demoPanel, getDemo, readDemoNews, setDemo } from './member.js?v=29'

const page = document.querySelector('#page')
const dock = document.querySelector('.dock')
const defaultTitle = document.title
const details = document.querySelector('#details')
const content = document.querySelector('#detail-content')
const title = document.querySelector('#detail-title')
let stopBanner
let stopPromo
let stopScreen
let withdrawalForm
const wifi = typeof WifiAccount === 'undefined' ? null : WifiAccount
const params = new URLSearchParams(location.search)
if ((wifi || params.get('profile') === '1' || params.get('tool') === '1') && !getDemo().active) setDemo(true)
const homeName = () => practiceWallet.homeName || demoProfile.name

function refreshProfile() {
  const balance = practiceWallet.text
  const sexyName = practiceWallet.sexyName || (getDemo().active ? demoProfile.name : 'Khách')
  for (const node of document.querySelectorAll('[data-home-name]')) node.textContent = location.hash === '#sexy' ? sexyName : homeName()
  for (const node of content.querySelectorAll('[data-wallet-balance]')) node.textContent = balance + ' K'
  const member = page.querySelector('.member-balance')
  if (member) {
    member.querySelector('strong').textContent = balance
    member.setAttribute('aria-label', 'Cập nhật số dư mô phỏng ' + balance + ' K')
  }
  const sexy = page.querySelector('.sexy-balance')
  if (sexy) {
    page.querySelector('.sexy-user').textContent = sexyName
    sexy.textContent = balance
    sexy.setAttribute('aria-label', 'Số dư mô phỏng ' + balance)
  }
  withdrawalForm?.refreshBalance()
}

function route() {
  const id = location.hash.slice(1)
  const login = id === 'login'
  const withdraw = id === 'withdraw'
  const report = id === 'withdrawReport'
  const sexy = id === 'sexy'
  const table = tableForRoute(id)
  const catalog = Object.hasOwn(games, id)
  const demo = getDemo()
  stopBanner?.()
  stopBanner = undefined
  stopScreen?.()
  stopScreen = undefined
  details.close()
  dock.hidden = login || withdraw || report || sexy || Boolean(table)
  dock.querySelector('[data-action=guide]').hidden = demo.active
  dock.querySelector('[data-action=member]').hidden = !demo.active
  document.body.classList.toggle('is-catalog', catalog)
  dock.querySelector('[data-action=home]').ariaCurrent = catalog || dock.hidden ? 'false' : 'page'
  if (report) {
    document.title = 'Lịch sử rút tiền · V79'
    // Keep the unfinished form only for the return trip from its history.
    stopScreen = mountWithdrawalReport(page)
    window.scrollTo(0, 0)
    return
  }
  if (!withdraw) withdrawalForm = undefined
  if (withdraw) {
    document.title = 'Rút tiền · V79'
    if (withdrawalForm) {
      page.replaceChildren(withdrawalForm.root)
      withdrawalForm.refreshBalance()
    } else withdrawalForm = mountWithdrawal(page, openPanel, actions.withdrawReport)
    window.scrollTo(0, history.state?.returnOffset ?? 0)
    return
  }
  if (table) {
    document.title = table.name + ' · V79 Mobile'
    stopScreen = mountTable(page, table, openPanel)
    window.scrollTo(0, 0)
    return
  }
  if (sexy) {
    document.title = 'Casino Sexy · V79 Mobile'
    renderSexy(page, demo, openPanel, openScreen)
    refreshProfile()
    window.scrollTo(0, 0)
    return
  }
  const group = categories.find(item => item.id === id) ?? categories[0]
  document.title = login ? 'Đăng nhập · V79' : group.id === 'hot' ? defaultTitle : group.name + ' · V79'
  let offset = 0
  if (login) {
    page.innerHTML = loginPreview()
    page.querySelector('h1').focus({ preventScroll: true })
  } else {
    if (catalog) renderCatalog(page, group)
    else stopBanner = renderHome(page, group, demo)
    if (group.rows) offset = page.querySelector('.hero').offsetHeight
  }
  renderFloatingLinks(page, { featuredOnly: login || catalog })
  refreshProfile()
  window.scrollTo(0, history.state?.returnOffset ?? offset)
}

function openScreen(id) {
  history.replaceState({ ...history.state, returnOffset: window.scrollY }, '')
  history.pushState({ fromLobby: true }, '', '#' + id)
  route()
}

function leaveScreen() {
  if (history.state?.fromLobby) history.back()
  else location.replace('#hot')
}

function switchDemo(active) {
  setDemo(active)
  history.replaceState(null, '', '#hot')
  route()
}

function showNews() {
  readDemoNews()
  const notice = page.querySelector('.notice')
  notice.querySelector('.unread')?.remove()
  notice.setAttribute('aria-label', 'Thông báo')
  openPanel('Thông báo', `<p>${announcement}</p>`)
}

async function copyDemoName() {
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(homeName())
    else {
      // Plain HTTP on the LAN can lack the async clipboard API.
      const selection = getSelection()
      const range = document.createRange()
      range.selectNodeContents(page.querySelector('.member-name [data-home-name]'))
      selection.removeAllRanges()
      selection.addRange(range)
      try {
        if (!document.execCommand('copy')) throw Error()
      } finally { selection.removeAllRanges() }
    }
    openPanel('Đã sao chép tên tài khoản', '<p data-home-name></p>')
  } catch {
    openPanel('Sao chép tên tài khoản', '<p>Chọn tên bên dưới để sao chép.</p><strong data-home-name></strong>')
  }
}

function refreshDemo() {
  wifi?.refresh()
  refreshProfile()
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    page.querySelector('.member-balance img').animate(
      [{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }],
      { duration: 500, easing: 'ease-out' },
    )
  }
}

function navigate(id) {
  details.close()
  if (location.hash === '#' + id) route()
  else location.hash = id
}

function openPanel(heading, html, variant = '') {
  stopPromo?.()
  details.className = variant
  title.textContent = heading
  content.innerHTML = html
  refreshProfile()
  if (!details.open) details.showModal()
  else details.querySelector('.close-panel').focus()
}

function showPromotions() {
  openPanel('Khuyến mãi', '<section class="carousel"></section>', 'promotion')
  const images = promotions.map((file, i) => ({ src: 'media/promos/' + file, alt: 'Khuyến mãi ' + (i + 1) }))
  stopPromo = carousel(content.firstChild, images, 'Khuyến mãi')
}

function showMenu() {
  openPanel('Danh mục', categories.map(({ id, name }) => `
    <button class="menu-option" data-group="${id}"><img src="media/ui/nav-${id}.png" alt="">${name}</button>
  `).join(''), 'menu')
}

function preview(button) {
  const image = button.querySelector('img')
  const label = image.alt || button.textContent.trim()
  openPanel(label, '', 'preview')
  content.append((image.closest('picture') || image).cloneNode(true))
}

function showGuide() {
  openPanel('Cẩm nang', helpTopics.map(({ title }, index) =>
    `<button class="menu-option" data-topic="${index}">${title}</button>`).join(''))
}

const actions = {
  home: () => navigate('hot'),
  back: () => navigate('hot'),
  login: () => openScreen('login'),
  withdraw: () => openScreen('withdraw'),
  leaveWithdraw: leaveScreen,
  withdrawReport: () => openScreen('withdrawReport'),
  leaveWithdrawReport: () => history.state?.fromLobby ? history.back() : location.replace('#withdraw'),
  depositReport: () => openPanel('Lịch sử nạp tiền', '<p>Tài khoản mẫu không hỗ trợ nạp tiền.</p>'),
  sexy: () => openScreen('sexy'),
  leaveLogin: leaveScreen,
  leaveSexy: leaveScreen,
  leaveTable: () => history.state?.fromLobby ? history.back() : location.replace('#sexy'),
  enterDemo: () => switchDemo(true),
  exitDemo: () => switchDemo(false),
  member: () => openPanel('Tài khoản', demoPanel(), 'demo-panel'),
  copyDemo: copyDemoName,
  refreshDemo,
  groups: showMenu,
  menu: () => openPanel('Dịch vụ V79', drawer(getDemo().active), 'drawer'),
  close: () => details.close(),
  promo: showPromotions,
  news: showNews,
  highlights: () => document.querySelector('.highlights').scrollIntoView({ behavior: 'smooth', block: 'center' }),
  guide: showGuide,
}

const serviceMessages = {
  app: ['Tải ứng dụng', 'Hiện chưa có liên kết tải ứng dụng. Bạn có thể tiếp tục sử dụng V79 trên trình duyệt.'],
  deposit: ['Nạp tiền', 'Tài khoản mẫu không hỗ trợ nạp tiền. Số dư chỉ dùng để chơi mô phỏng.'],
  register: ['Đăng ký', 'Hiện chưa thể tạo tài khoản mới. Bạn có thể chọn Đăng nhập để sử dụng tài khoản mẫu.'],
  recovery: ['Khôi phục mật khẩu', 'Tài khoản mẫu không cần mật khẩu. Bạn có thể đăng nhập trực tiếp.'],
  service: ['Chăm sóc khách hàng', 'Hỗ trợ trực tuyến hiện chưa kết nối. Bạn có thể xem hướng dẫn trong Cẩm nang.'],
  vip: ['VIP', 'Tài khoản mẫu không tích lũy điểm VIP.'],
  agent: ['Đại lý', 'Hiện chưa thể đăng ký đại lý.'],
  share: ['Giới thiệu', 'Tài khoản mẫu không có liên kết giới thiệu.'],
  live: ['Xem trực tiếp', 'Kênh phát trực tiếp hiện chưa kết nối.'],
}

document.addEventListener('click', event => {
  const button = event.target.closest('button')
  if (!button) return
  const { group, preview: id, topic, action } = button.dataset
  if (group) navigate(group)
  else if (id) preview(button)
  else if (topic != null && helpTopics[topic]) {
    const { title, text } = helpTopics[topic]
    openPanel(title, `<p>${text}</p>`)
  } else if (actions[action]) actions[action]()
  else if (serviceMessages[action]) {
    const [title, message] = serviceMessages[action]
    openPanel(title, `<p>${message}</p>`)
  } else if (action === 'info') {
    openPanel(button.textContent.trim(), '<p>Dịch vụ này hiện chưa kết nối.</p>')
  }
})

details.addEventListener('click', event => {
  if (event.target === details) details.close()
})
details.addEventListener('close', () => {
  stopPromo?.()
  stopPromo = undefined
})
async function start() {
  history.scrollRestoration = 'manual'
  if (document.querySelector('script[src="wifi-account.js"]')) {
    dock.hidden = true
    if (!wifi || typeof BaccaratWallet === 'undefined' || typeof BaccaratWagers === 'undefined') {
      page.textContent = 'Chưa tải được trang chủ. Hãy kiểm tra Wi-Fi và tải lại trang.'
      return
    }
    // Show the publisher's profile on the first render, including direct links.
    if (!wifi.connected) page.textContent = 'Đang kết nối với máy phát…'
    await wifi.ready
  }
  page.addEventListener('banneropen', showPromotions)
  window.addEventListener('hashchange', route)
  window.addEventListener('baccarat-wallet-change', refreshProfile)
  window.addEventListener('pageshow', refreshProfile)
  route()
}
start()
