import { demoProfile } from './data.js'
import { practiceWallet } from './wallet.js'
import { groups, tables } from './sexy-data.js'

const media = 'media/sexy/'
const symbols = { D: 'bd.png', H: 'st.png', X: 'dt.png' }
const defaultGroup = 1

// R/U are open rings, B/P filled squares, b/p ties. A dot leaves the cell blank.
function marker(code, column, row) {
  if (code === '.') return ''
  const x = 9 + column * 18
  const y = 9 + row * 18
  if (symbols[code]) {
    return `<image href="${media}${symbols[code]}" x="${x - 8}" y="${y - 8}" width="16" height="16"/>`
  }
  const color = 'UpP'.includes(code) ? '#216bb0' : '#b70a0a'
  const mark = 'BP'.includes(code)
    ? `<rect x="${x - 8}" y="${y - 8}" width="16" height="16" fill="${color}"/><circle cx="${x}" cy="${y}" r="7" stroke="white" stroke-width="1.25" fill="none"/>`
    : `<circle cx="${x}" cy="${y}" r="7" stroke="${color}" stroke-width="1.5" fill="white"/>`
  if (!'bp2'.includes(code)) return mark
  const slash = `<path d="M${x - 6} ${y + 6}l12 -12" stroke="#80b632" stroke-width="2"/>`
  return mark + slash + (code === '2' ? `<text x="${x}" y="${y + 4}" text-anchor="middle" fill="#568900" font-size="11">2</text>` : '')
}

function chart({ rows, tag, road }) {
  if (road) return `<img src="${media}${road}" alt="">`
  const marks = rows.map((line, y) => [...line].map((code, x) => marker(code, x, y)).join('')).join('')
  return `
    <svg viewBox="0 0 216 108" preserveAspectRatio="none" aria-hidden="true">${marks}</svg>
    ${tag ? `<span class="sexy-trend">${tag}</span>` : ''}
    ${rows.length ? '' : '<span class="sexy-shuffle">xào bài</span>'}`
}

function statusLabel(status) {
  if (!/^\d+$/.test(status)) return status
  return `<span class="sexy-clock${Number(status) <= 5 ? ' urgent' : ''}">${status}</span>`
}

function counts(stats) {
  return stats.map(([letter, value]) => `<span><i>${letter}</i>${value}</span>`).join('')
}

function tableCard(key, index) {
  const table = tables[key]
  const { name, dealer, portrait, badge, status, stats, players, amount } = table
  return `
    <button class="sexy-card" data-table="${key}" aria-label="${name} · ${dealer}" ${key.startsWith('baccarat-') ? '' : 'aria-haspopup="dialog"'}>
      <span class="sexy-title"><span>${name}</span><span>${statusLabel(status)}</span></span>
      <span class="sexy-portrait">
        <img class="sexy-person" src="${media}${portrait}" ${index > 5 ? 'loading="lazy"' : ''} alt="">
        ${badge ? `<img class="sexy-flag" src="${media}${badge}" alt="">` : ''}
        <span>${dealer}</span>
      </span>
      <span class="sexy-chart">${chart(table)}</span>
      <span class="sexy-stats">
        <span class="sexy-counts">${counts(stats)}</span>
        <span class="sexy-totals"><span>${players}</span><span>${amount}</span></span>
      </span>
    </button>`
}

export function tableList(index) {
  return groups[index].tables.map(tableCard).join('')
}

function tableDetails(table) {
  return `
    <p>${table.dealer} · ${statusLabel(table.status || 'Xào bài')}</p>
    <div class="sexy-chart">${chart(table)}</div>
    <div class="sexy-counts">${counts(table.stats)}</div>
    <p>Người chơi <b>${table.players}</b> · Tổng cược <b>${table.amount}</b></p>
    <small>Số liệu mô phỏng, không cập nhật trực tiếp.</small>`
}

export function lobbyView(active, current = defaultGroup) {
  const name = active ? demoProfile.name : 'Khách'
  const tabs = groups.map((group, index) => `
    <button data-category="${index}" aria-pressed="${index === current}" aria-controls="sexy-tables">
      <img src="${media}category-${index}.png" alt="">${group.name}
    </button>`).join('')
  return `
    <section class="sexy-lobby" aria-label="Casino Sexy">
      <header class="sexy-top">
        <button data-action="leaveSexy" aria-label="Về V79"><img src="${media}logo.png" alt="Sexy"></button>
        <span class="sexy-user">${name}</span>
        <button class="sexy-return" data-action="leaveSexy" aria-label="Quay lại"></button>
        <span class="sexy-balance" aria-label="Số dư mô phỏng ${practiceWallet.text}">${practiceWallet.text}</span>
      </header>
      <nav class="sexy-groups" aria-label="Nhóm trò chơi">${tabs}</nav>
      <section id="sexy-tables" aria-label="${groups[current].name}">${tableList(current)}</section>
      <footer class="sexy-footer">
        <button data-action="tables" aria-current="page">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <rect x="8" y="4" width="11" height="15" rx="1.5" transform="rotate(14 8 4)"/>
            <path d="M8 6 3 8a2 2 0 0 0-1 2l4 10m13-13 3 2-4 10"/>
            <path fill="currentColor" stroke="none" d="m11 8 2.3 4.6-4 3-2-4.5Z"/>
          </svg>Trò chơi
        </button>
        <button data-action="${active ? 'member' : 'login'}">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="8" r="3.3"/><path d="M5.5 19a6.5 6 0 0 1 13 0Z"/>
          </svg>Thành viên
        </button>
      </footer>
    </section>`
}

export function renderSexy(page, demo, openPanel, openScreen) {
  const current = history.state?.category ?? defaultGroup
  page.innerHTML = lobbyView(demo.active, current)
  const nav = page.querySelector('.sexy-groups')
  const list = page.querySelector('#sexy-tables')
  const reveal = button => button.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  reveal(nav.querySelector('[aria-pressed=true]'))
  list.scrollTop = history.state?.tableOffset ?? 0
  if (history.state?.navOffset != null) nav.scrollLeft = history.state.navOffset

  nav.onclick = event => {
    const button = event.target.closest('button')
    if (!button) return
    const index = Number(button.dataset.category)
    nav.querySelector('[aria-pressed=true]').setAttribute('aria-pressed', 'false')
    button.setAttribute('aria-pressed', 'true')
    reveal(button)
    list.innerHTML = tableList(index)
    list.setAttribute('aria-label', groups[index].name)
    list.scrollTop = 0
    history.replaceState({ ...history.state, category: index, tableOffset: 0, navOffset: nav.scrollLeft }, '')
  }
  list.onclick = event => {
    const button = event.target.closest('[data-table]')
    if (!button) return
    const table = tables[button.dataset.table]
    if (button.dataset.table.startsWith('baccarat-')) {
      history.replaceState({ ...history.state, tableOffset: list.scrollTop, navOffset: nav.scrollLeft }, '')
      openScreen('sexy/' + button.dataset.table)
      return
    }
    openPanel(table.name, tableDetails(table), 'sexy-detail')
  }
  page.querySelector('[data-action=tables]').onclick = () => { list.scrollTop = 0 }
}
