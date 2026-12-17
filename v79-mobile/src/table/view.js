import {formatBalance, practiceWallet} from '../wallet.js'
import {chipDefinitions, chipRack, initialChip} from './chip-rack.js?v=16'
import {drawRoads, observeRoads} from './roads.js?v=16'
import {paintHands} from './hands.js?v=17'

const media = 'media/table/'
const tableAlias = 'PlayerV79'
const accountLabel = (value, alias = tableAlias) => `Tài khoản mô phỏng ${alias}, số dư ${value}`
const zones = [
  ['Tay con','1:1'], ['Nhà Cái','1:0.95'], ['Hòa','1:8'],
  ['Tiểu Long','1:15','smallDragon'], ['Đại Long','1:30','bigDragon'],
  ['Long Hổ\nđấu','MAX 1:100','side-bets'], ['Đại Hổ','1:50','bigTiger'], ['Tiểu Hổ','1:22','smallTiger'],
]
const animalCounters = [['tiger','Hổ'], ['dragon','Long']]
const counters = [
  ['B','Nhà cái'], ['P','Tay con'], ['T','Hòa'], ['Total','Tổng số ván'],
  ...animalCounters,
]
const pairCounters = [['BP','Đôi Nhà cái'], ['PP','Đôi Tay con']]
const money = new Intl.NumberFormat('en-US')
const payoutMoney = new Intl.NumberFormat('en-US', {
  signDisplay:'always', minimumFractionDigits:2, maximumFractionDigits:2,
})

// The upper label is the increment only. The lower label stays until settlement.
export function paintPile(pile, confirmed, pending = 0, chip) {
  const [added, stake, disc] = pile.children
  const delta = pending ? money.format(pending) : ''
  const saved = confirmed ? money.format(confirmed) : ''
  const changed = added.textContent !== delta || stake.textContent !== saved
  if (changed) {
    // Settlement clones keep the face of the chip that was actually placed.
    if (chip) disc.firstElementChild.setAttribute('href', '#mt-disc-' + chip)
    else if (!delta && !saved) disc.firstElementChild.removeAttribute('href')
    added.textContent = delta
    stake.textContent = saved
    const largest = Math.max(confirmed,pending)
    pile.dataset.size = largest >= 100_000 ? 'compact' : largest >= 10_000 ? 'wide' : 'normal'
    pile.hidden = !confirmed && !pending
  }
  return changed
}

function zone(i) {
  const [name,pay,art] = zones[i]
  const label = name.replace('\n',' ')
  return `<button class="mt-zone" data-zone="${i}" aria-label="${label} ${pay}" disabled>
    ${art ? `<img src="${media}${art}.png" alt="">` : ''}
    <strong>${name}</strong><small>${pay}</small>
    <span class="mt-share"></span><span class="mt-bar"></span>
    <span class="mt-totals"><i></i><i></i></span>
    <span class="mt-pile" hidden>
      <span class="mt-added"></span><span class="mt-stake"></span>
      <svg class="mt-bet-chip" viewBox="-30 -30 60 60" aria-hidden="true"><use/></svg>
    </span>
  </button>`
}

export function tableView(code) {
  return `<section class="mt-screen" aria-label="Baccarat ${code}">
    <div class="mt-board">
      ${chipDefinitions()}
      <div class="mt-studio">
        <header>
          <button class="mt-return" data-action="leaveTable" aria-label="Về sảnh Casino Sexy">
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m6.5 4.5-3.5 3.5 3.5 3.5M3 8h12.5a5.25 5.25 0 0 1 0 10.5H9"/>
            </svg>
          </button>
          <button class="mt-account" data-cmd="account" aria-expanded="true"
            aria-label="${accountLabel(practiceWallet.text)}">
            <span class="mt-name">
              <svg viewBox="0 0 18 18" aria-hidden="true">
                <circle cx="9" cy="5.6" r="4"/>
                <path d="M1.5 16c0-5.7 15-5.7 15 0"/>
              </svg>${tableAlias}
            </span>
            <span class="mt-wallet">
              <svg viewBox="0 0 18 18" aria-hidden="true">
                <circle cx="9" cy="9" r="8" fill="#211b12"/>
                <path d="M9 3.5v11m2.7-8.4C10.9 4.4 6.4 4.6 6.4 7c0 2.8 5.3 1.1 5.3 4 0 2.3-4.4 2.7-5.6.7"/>
              </svg><span aria-live="polite">${practiceWallet.text}</span>
            </span>
          </button>
          <span class="mt-mode" hidden></span>
          <button class="mt-down" data-action="leaveTable" aria-label="Quay lại sảnh"></button>
          <button data-cmd="menu" aria-label="Tùy chọn bàn"><svg viewBox="0 0 24 24"><path d="M3 5h18M3 12h18M3 19h18"/></svg></button>
        </header>
        <div class="mt-clock"><svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="25" pathLength="100"/></svg><strong></strong></div>
        <div class="mt-info"><b>${code}</b><span></span><span></span></div>
        <button data-cmd="display" aria-label="Thu gọn số liệu" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 12V5h14v14h-5M17 10l5-3v10l-5-3"/><circle cx="6" cy="17" r="3"/><path d="M6 12v2m0 6v2m-5-5h2m6 0h2"/>
        </svg></button>
      </div>
      <span class="mt-notice" role="status" aria-live="polite" hidden><img src="${media}baccarat-notice-win.png" alt="" hidden><span></span><span class="mt-notice-amount"></span></span>
      <div class="mt-zone-grid">
        <div class="mt-side">${[3,4,5,6,7].map(zone).join('')}</div>
        <div class="mt-main">
          <button class="mt-toggle" data-cmd="switch" aria-label="Đổi cách xem bàn" aria-pressed="false"><span>Switch</span></button>
          ${[0,2,1].map(zone).join('')}
          <button class="mt-toggle" data-cmd="comm" aria-label="Thông tin hoa hồng"><span>Comm</span></button>
        </div>
      </div>
      <section class="mt-controls">
        <div class="mt-rack">${chipRack(initialChip)}</div>
        <div class="mt-actions">
          ${[['confirm','Xác nhận'],['repeat','Lặp lại'],['cancel','Hủy']].map(([op,text]) =>
            `<button data-cmd="${op}" disabled><img src="${media}btn_${op}_gray.svg" alt=""><span>${text}</span></button>`).join('')}
        </div>
        <div class="mt-stats">
          ${counters.map(([key,label]) => `<span data-counter="${key}"><b aria-label="${label}">${key}</b><i>—</i></span>`).join('')}
          ${['B','P'].map(side => `<button data-cmd="ask-${side.toLowerCase()}">${side} Ask
            <span aria-hidden="true"><em></em><em></em><em></em></span></button>`).join('')}
        </div>
        <div class="mt-result" hidden>
          ${['Tay con','Nhà cái'].map(name => `<div class="mt-hand">
            <div><span>${name}</span><strong></strong></div>
            <div class="mt-cards"></div>
          </div>`).join('')}
          <b class="mt-medal mt-win" hidden><span>WIN</span></b>
          <b class="mt-medal mt-tie" hidden><span>TIE</span></b>
        </div>
      </section>
      <div class="mt-roads" role="group" aria-label="Bảng cầu">
        ${['beads','big','eye','small','cockroach'].map(key => `<div data-road="${key}"></div>`).join('')}
        <button data-cmd="roads" aria-label="Giải thích bảng cầu">?</button>
      </div>
      <footer class="mt-chat">
        <button data-cmd="chat">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h14a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3h-8l-5 4v-4H5a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3Z"/>
            <path d="M7 9h10M7 13h6"/></svg>
          <span>Trò chuyện chưa khả dụng</span><img src="${media}chat_bar__sticker.png" alt="">
        </button>
      </footer>
    </div>
  </section>`
}

const labels = {closed:'Mở\nbài', shuffle:'xào\nbài', reveal:'Mở\nbài', waiting:'Đang\nchờ'}

// Only announce phase edges. Repeated clock frames and card flips must not
// redisplay an old banner or import a message from the shared account.
function tableNotices(node) {
  const [coins, label, amount] = node.children
  let timer, last
  function flash(text = '', duration = 2000, kind = '', value = '') {
    clearTimeout(timer)
    node.className = kind ? 'mt-notice ' + kind : 'mt-notice'
    coins.hidden = kind !== 'win'
    label.textContent = text
    amount.textContent = value
    node.hidden = !text
    if (text && duration) timer = setTimeout(() => flash(), duration)
  }
  function payout(net, zeroResult) {
    if (!Number.isFinite(net) || (net === 0 && !zeroResult)) return
    const label = net < 0 ? 'Thua' : zeroResult === 'tie' ? 'Hòa' : 'Thắng'
    flash(label, 2500, net < 0 ? 'loss' : 'win', payoutMoney.format(net))
  }
  function opposite() {
    flash('Không thể cược hai cửa đối nghịch', 2000, 'opposite')
  }
  function success() {
    flash('Đặt cược thành công', 1400, 'success')
  }
  function update(next) {
    const before = last
    last = next
    if (!next) return flash()
    const sameSource = before && before.id === next.id && before.table === next.table
    const same = sameSource && before.shoe === next.shoe && before.round === next.round
    if (same && before.phase === next.phase) return
    if (next.phase === 'shuffle') return flash('xào bài', 0)
    if (next.phase === 'open') {
      // Connecting during a round or recovering a late clock tick is not a new round.
      const newRound = sameSource && (before.phase === 'reveal' || before.phase === 'shuffle' || !same)
      return flash(newRound || next.demo || next.seconds >= 14 ? 'Bắt đầu đặt cược' : '')
    }
    if (same && before.phase === 'open') return flash('Tạm ngừng đặt cược')
    if (!same || before.phase !== 'closed') flash()
  }
  return {update,flash,payout,opposite,success}
}

export function createView(root, code) {
  const find = selector => root.querySelector(selector)
  const clock = find('.mt-clock')
  const mode = find('.mt-mode')
  const account = find('.mt-account')
  const amount = find('.mt-wallet span')
  const aliasNode = find('.mt-name').lastChild
  function balance(value, alias = tableAlias) {
    const text = value === null ? '∞' : formatBalance(value)
    if (amount.textContent === text && aliasNode.textContent.trim() === alias) return
    aliasNode.textContent = alias
    amount.textContent = text
    account.setAttribute('aria-label', accountLabel(text, alias))
  }
  const [name,shoe,limit] = find('.mt-info').children
  const numbers = [...root.querySelectorAll('.mt-stats i')]
  const marks = [...root.querySelectorAll('.mt-stats em')]
  const bets = [...root.querySelectorAll('[data-zone]')]
  const result = find('.mt-result')
  const notices = tableNotices(find('.mt-notice'))
  const observe = observeRoads()
  let lastHands, lastRoads, lastRound
  function paint(state, reason) {
    const phase = state?.phase ?? 'waiting'
    root.dataset.phase = phase
    const open = phase === 'open' && state.seconds > 0 ? state.open & state.shown : 0
    find('.mt-stats').inert = Boolean(state?.result)
    name.textContent = (state?.table || code) + (state?.round ? '  #' + state.round : '')
    shoe.textContent = state?.shoe || state?.roundLabel || '—'
    limit.textContent = state ? state.limit || '10-1M' : '—'
    clock.classList.toggle('urgent', phase === 'open' && state.seconds <= 5)
    clock.querySelector('strong').textContent = phase === 'open' ? state.seconds : labels[phase]
    const progress = phase === 'open' ? Math.min(100, state.seconds * 5) : 100
    clock.querySelector('circle').setAttribute('stroke-dasharray', progress + ' 100')
    mode.textContent = state ? '' : reason || ''
    mode.hidden = !mode.textContent
    notices.update(state)
    for (const button of bets) {
      const index = Number(button.dataset.zone)
      const [money,people,share] = state?.metrics[index] ?? []
      const fields = button.querySelectorAll('i')
      fields[0].textContent = money || ''
      fields[1].textContent = people || ''
      const bar = button.querySelector('.mt-bar')
      const percent = /^(?:100|\d{1,2})(?:[.,]\d+)?%$/.test(share) ? parseFloat(share.replace(',','.')) : null
      button.querySelector('.mt-share').textContent = share || ''
      bar.hidden = percent === null || index > 1
      bar.style.setProperty('--share', Math.min(100,percent ?? 0) + '%')
      button.classList.toggle('winner', Boolean(state?.won & (1 << index)))
      button.disabled = !(open & (1 << index))
      button.classList.toggle('closed', button.disabled)
    }
    numbers.forEach((item,i) => { item.textContent = state?.stats[i] ?? '—' })
    const sideCounters = state?.pairs ? pairCounters : animalCounters
    sideCounters.forEach(([key,label],i) => {
      const box = numbers[i+4].parentElement
      if (box.dataset.counter === key) return
      box.dataset.counter = key
      box.firstElementChild.textContent = key
      box.firstElementChild.setAttribute('aria-label', label)
    })
    marks.forEach((item,i) => { item.dataset.mark = state?.ask?.[i] ?? '.' })
    const round = JSON.stringify([state?.id,state?.table,state?.shoe,state?.round,state?.roundLabel])
    if (lastRound !== round && state?.result) {
      for (const row of result.querySelectorAll('.mt-cards')) row.replaceChildren()
      lastHands = undefined
    }
    lastRound = round
    const signature = JSON.stringify(state?.result)
    if (lastHands !== signature) {
      paintHands(result, state?.result)
      lastHands = signature
    }
    const boards = observe(state)
    const boardKey = JSON.stringify(boards)
    if (lastRoads !== boardKey) {
      drawRoads(root, boards)
      lastRoads = boardKey
    }
  }
  return Object.assign(paint, {balance, notify:notices.flash, payout:notices.payout, opposite:notices.opposite, success:notices.success})
}
