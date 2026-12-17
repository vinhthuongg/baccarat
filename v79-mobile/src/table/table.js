import {tables} from '../sexy-data.js'
import {practiceWallet} from '../wallet.js'
import {chooseTrack, studioFrame, watchTrack} from './feed.js?v=30'
import {createView, tableView, paintPile} from './view.js?v=29'
import {chips, chipLabel, chipRack, initialChip} from './chip-rack.js?v=16'
import {createSlip, runPractice} from './practice.js?v=17'
import {liveTable} from './live.js?v=17'
import {sampleTable} from './sample.js?v=17'
import {drawRoads} from './roads.js?v=16'
import {mountWifiStudio} from './wifi-stream.js'

export function tableForRoute(id) {
  const key = id.match(/^sexy\/(baccarat-c?\d+)$/)?.[1]
  return key && Object.hasOwn(tables,key) ? tables[key] : null
}

function fly(root, pile, down, amount) {
  const target = root.querySelector(down ? '.mt-chip[aria-pressed=true]' : '.mt-studio')
  const from = pile.getBoundingClientRect()
  const to = target.getBoundingClientRect()
  const base = root.getBoundingClientRect()
  const scale = base.width / root.offsetWidth
  const token = pile.cloneNode(true)
  paintPile(token, amount)
  token.classList.add('moving')
  token.style.left = (from.left + from.width/2 - base.left) / scale + 'px'
  token.style.top = (from.top + from.height/2 - base.top) / scale + 'px'
  root.append(token)
  const x = (to.left - from.left + (to.width - from.width)/2) / scale
  const destY = down ? to.top + to.height/2 : to.bottom - 52 * scale
  const y = (destY - from.top - from.height/2) / scale
  const animation = token.animate([
    { transform:'translate(0,0)', opacity:1 },
    { transform:`translate(${x*.6}px,${y*.6}px)`, opacity:.85, offset:.6 },
    { transform:`translate(${x}px,${y}px)`, opacity:0 },
  ], {duration:matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 1150, easing:'ease-in-out'})
  animation.onfinish = () => token.remove()
}

export function mountTable(page, table, openPanel, studio = window.mountMobileStudio) {
  const code = table.name.split(' ').at(-1)
  const title = document.title
  const wifi = typeof WifiAccount === 'undefined' ? null : WifiAccount
  let online = !wifi || wifi.connected
  page.innerHTML = tableView(code)
  const root = page.querySelector('.mt-board')
  const screen = root.parentElement
  function fit() {
    const ratio = Math.min(screen.clientWidth / 430, screen.clientHeight / 842, 480 / 430)
    root.style.transform = 'scale(' + ratio + ')'
  }
  const resize = new ResizeObserver(fit)
  resize.observe(screen)
  fit()
  const find = selector => root.querySelector(selector)
  const command = name => find(`[data-cmd="${name}"]`)
  const paint = createView(root, code)
  const sample = sampleTable(code)
  const dialog = document.querySelector('#details')
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
  const middle = command('repeat')
  const account = command('account')
  const zones = [...root.querySelectorAll('[data-zone]')]
  let closed = false, choosing = false, detach, state, stopPractice, askTimer
  let selected = initialChip, slip = createSlip(practiceWallet, paint.notify)
  let accountTimer
  let closeStudio, toolMode, toolProfile, live
  const taps = []
  let confirming = false

  function showAccount() {
    clearTimeout(accountTimer)
    account.setAttribute('aria-expanded', 'true')
    accountTimer = setTimeout(() => account.setAttribute('aria-expanded', 'false'), 5000)
  }

  function stopSampleEffects() {
    taps.length = 0
    if (!live) slip.finish()
    live?.stop()
    live = null
    stopPractice?.()
    stopPractice = null
    clearTimeout(askTimer)
    root.querySelectorAll('.moving').forEach(el => el.remove())
    slip = createSlip(practiceWallet, paint.notify)
  }

  function controls() {
    if (closed) return
    if (toolMode === 'live' && toolProfile) paint.balance(live ? slip.available : toolProfile.balance, toolProfile.name)
    else paint.balance(slip.available, toolProfile?.name || practiceWallet.sexyName || undefined)
    const open = online && state?.phase === 'open' && state.open
    command('confirm').disabled = command('cancel').disabled = !open || confirming || !slip.canConfirm
    const double = open && slip.canDouble
    middle.disabled = !double && !(open && slip.canRepeat)
    middle.querySelector('span').textContent = double ? 'X2' : 'Lặp lại'
    for (const button of zones) {
      const i = button.dataset.zone
      const pile = button.querySelector('.mt-pile')
      const changed = state ? paintPile(pile, slip.confirmed(i), slip.pending(i), slip.chip(i)) : paintPile(pile,0)
      if (changed && !pile.hidden && !reducedMotion()) {
        pile.getAnimations().forEach(a => a.cancel())
        pile.animate([{transform:'translateY(5px) scale(.85)'}, {transform:'translateY(-1px) scale(1.04)'},
          {transform:'none'}], {duration:200, easing:'ease-out'})
      }
    }
  }

  async function showResult({net, moves, saved}, winner) {
    const current = slip
    for (const {zone, down, amount} of moves) {
      fly(root, find(`[data-zone="${zone}"] .mt-pile`), down, amount)
    }
    // A practice round can still be waiting on the Wi-Fi wallet. A live
    // ticket is already settled, but the reveal frame must paint first.
    const posted = await saved
    if (closed || current !== slip || posted === false || state?.phase !== 'reveal') return
    // A winning tie bet takes priority over a returned Player or Banker stake.
    let zeroResult
    if (winner === 'T' && net === 0) {
      if (moves.some(move => move.zone === '2')) zeroResult = 'win'
      else if (moves.some(move => move.zone === '0' || move.zone === '1')) zeroResult = 'tie'
    }
    paint.payout(net, zeroResult)
  }

  function useLive(tool) {
    live = liveTable(tool, practiceWallet, {
      refresh:controls, success:paint.success, notify:paint.notify, payout:showResult,
    })
    slip = live.slip
  }

  function display(next, reason) {
    if (taps.length && (next?.phase !== 'open' || !next.open || next.id !== state?.id || next.table !== state?.table ||
        next.shoe !== state?.shoe || next.round !== state?.round || next.roundLabel !== state?.roundLabel)) {
      taps.length = 0
    }
    if (next?.demo && next.phase === 'closed') {
      slip.cancel()
      clearTimeout(askTimer)
      drawRoads(root, next.boards)
    }
    const mask = live?.update(next)
    if (live) slip = live.slip
    state = live && next ? {...next,open:mask} : next
    paint(state && !online ? {...state, open:0} : state, reason)
    if (next?.demo && next.result?.winner) {
      showResult(slip.settle(next.result), next.result.winner)
    }
    controls()
  }

  function disconnect() {
    detach?.()
    detach = null
    stopSampleEffects()
    display(null, 'Đã ngắt kết nối bàn')
  }

  async function connect() {
    if (choosing || detach || closed) return
    // The LAN page receives the PC's published feed without capturing another tab.
    if (wifi) {
      if (!online) return panel('Nguồn dữ liệu', 'Hãy kiểm tra kết nối Wi-Fi và thử lại.')
      if (!wifi.profile.streaming) return panel('Nguồn dữ liệu', 'Chọn Phát luồng trên máy tính rồi thử lại.')
      return startStudio(mountWifiStudio)
    }
    choosing = true
    try {
      const track = await chooseTrack()
      if (closed) return track.stop()
      stopSampleEffects()
      useLive()
      detach = watchTrack(track, code, display, disconnect)
    } catch (error) {
      if (!closed) {
        openPanel('Nguồn dữ liệu', '<p></p>', 'mt-panel')
        dialog.querySelector('p').textContent = error.message
      }
    } finally {
      choosing = false
    }
  }

  function startPractice() {
    if (detach) disconnect()
    stopSampleEffects()
    stopPractice = runPractice(sample, display, reducedMotion)
  }

  function menu() {
    if (closeStudio) {
      const message = toolMode === 'file' ? 'Video trên máy phát độc lập với ván mô phỏng.'
        : toolMode === 'live' ? 'Chip mô phỏng dùng chung số dư với bảng điều khiển. Kết quả dựa trên bàn đang phát. Cược không được gửi đến bàn nguồn.'
        : 'Đang chờ máy phát.'
      if (!studio) {
        openPanel('Bàn đang phát', `<p>${message}</p>
          <button class="mt-source" data-source="local">Về bàn mô phỏng ${code}</button>`, 'mt-panel')
        dialog.querySelector('[data-source=local]').onclick = () => {
          dialog.close()
          closeStudio()
          closeStudio = toolMode = toolProfile = null
          document.title = title
          startPractice()
        }
        return
      }
      return panel(table.name, message + ' Bạn có thể đổi nguồn, chỉnh độ trễ hoặc dừng phát trong bảng điều khiển.')
    }
    const info = state?.demo
      ? 'Bàn mô phỏng dùng chung ví với trang chủ. Mỗi lần đặt chip, bàn tự xác nhận và trừ chip trong ví. Rời bàn trước khi có kết quả sẽ hoàn cả ván.'
      : 'Bạn có thể đặt chip mô phỏng khi bàn nguồn mở cược. Chip chỉ được ghi nhận trong ví trên thiết bị này.'
    const source = detach ? 'Ngắt chia sẻ' : wifi?.profile.streaming ? 'Xem bàn đang phát' : 'Chọn tab nguồn'
    openPanel(table.name, `<p>${info}</p>
      <button class="mt-source" data-source="tab">${source}</button>
      ${state?.demo ? '' : '<button class="mt-source" data-source="local">Về bàn mô phỏng</button>'}`, 'mt-panel')
    for (const button of dialog.querySelectorAll('[data-source]')) {
      button.onclick = () => {
        dialog.close()
        if (button.dataset.source === 'local') startPractice()
        else if (detach) disconnect()
        else connect()
      }
    }
  }

  function selectChip(amount) {
    selected = amount
    if (!find(`.mt-chip[data-chip="${amount}"]`)) find('.mt-rack').innerHTML = chipRack(amount)
    for (const el of root.querySelectorAll('.mt-chip')) {
      el.setAttribute('aria-pressed', String(Number(el.dataset.chip) === amount))
    }
  }

  function panel(title, text) { openPanel(title, `<p>${text}</p>`, 'mt-panel') }

  function ask(winner) {
    if (!state?.demo) return panel('Bảng cầu', 'Khi đang kết nối, bảng cầu chỉ hiển thị kết quả từ bàn nguồn.')
    if (state.phase !== 'open') return
    clearTimeout(askTimer)
    drawRoads(root, sample.ask(winner))
    askTimer = setTimeout(() => drawRoads(root, state.boards), 1800)
  }

  const commands = {
    menu,
    account:showAccount,
    display:() => {
      const compact = root.classList.toggle('compact')
      command('display').setAttribute('aria-pressed', String(compact))
      command('switch').setAttribute('aria-pressed', String(compact))
    },
    roads:() => panel('Bảng cầu', 'B là Nhà cái, P là Tay con, T là Hòa. Bảng bên trái ghi từng ván từ trên xuống. Cầu lớn bên phải dùng gạch xanh lá cho một ván hòa và ghi số khi hòa liên tiếp. Ba cầu phụ bên dưới lần lượt dùng vòng tròn, chấm đặc và gạch chéo. Trên thiết bị di động, lịch sử được ghi từ khi kết nối với bàn nguồn.'),
    settings:() => {
      openPanel('Chọn chip', chips.map(n => `<button data-value="${n}" aria-pressed="${n === selected}">${chipLabel(n)}</button>`).join(''), 'mt-panel')
      for (const button of dialog.querySelectorAll('[data-value]')) {
        button.onclick = () => { selectChip(Number(button.dataset.value)); dialog.close() }
      }
    },
    switch:() => commands.display(),
    comm:() => panel('Hoa hồng', 'Tỷ lệ trả thưởng của Nhà cái trên bàn mô phỏng là 1:0,95.'),
    chat:() => panel('Trò chuyện', 'Bàn này chưa hỗ trợ trò chuyện.'),
    'ask-b':() => ask('B'), 'ask-p':() => ask('P'),
    cancel:() => { slip.cancel(); paint.notify() },
    confirm:async () => {
      if (!slip.canConfirm) return
      if (live) return live.confirm()
      const current = slip
      if (await current.confirm() && current === slip && !closed && state?.phase === 'open') paint.success()
      controls()
    },
  }

  // Keep each tap's denomination while a previous chip is waiting for the
  // wallet. A repeat or X2 must use the chips actually booked by that point.
  async function place(zone) {
    taps.push({zone, chip:selected, double:zone === undefined && slip.canDouble})
    if (confirming) return
    confirming = true
    try {
      while (taps.length) {
        live?.refreshClock()
        if (!taps.length || closed || !online || state?.phase !== 'open' || !state.open) break
        const tap = taps.shift()
        const repeat = tap.zone === undefined
        if (repeat ? tap.double !== slip.canDouble : !(state.open & (1 << tap.zone))) continue
        if (repeat ? slip.doubleOrRepeat(state.open) : slip.place(tap.zone, tap.chip)) {
          paint.notify()
          const saved = commands.confirm()
          controls()
          await saved
        } else if (!repeat && (slip.opposes?.(tap.zone) || slip.error === 'Không thể cược hai cửa đối nghịch')) {
          paint.opposite()
        } else paint.notify(slip.error)
      }
    } finally {
      confirming = false
      taps.length = 0
      controls()
    }
  }

  root.onclick = event => {
    const button = event.target.closest('button')
    if (!button || button.disabled) return
    const {chip, zone, cmd} = button.dataset
    if (chip) return selectChip(Number(chip))
    if (zone !== undefined || ['confirm','cancel','repeat'].includes(cmd)) {
      live?.refreshClock()
      if (!online || state?.phase !== 'open' || !state.open) return
      if (zone !== undefined || cmd === 'repeat') return place(zone)
      if (confirming) return
    }
    if (cmd) commands[cmd]?.()
    controls()
  }
  function startStudio(mount) {
    display(null, 'Chờ máy phát')
    closeStudio = mount(find('.mt-studio'), {
      onMode(mode, tool) {
        toolMode = mode
        if (mode === 'file') return startPractice()
        stopSampleEffects()
        if (mode === 'live') useLive(tool)
        display(null, mode === 'live' ? 'Chờ dữ liệu bàn' : 'Đã dừng luồng')
      },
      onFrame(frame, reason, displayState) {
        if (toolMode !== 'live') return
        const next = studioFrame(frame, displayState)
        if (next) document.title = 'Baccarat ' + next.table + ' · V79 Mobile'
        display(next, reason)
      },
      onProfile(name, balance) {
        toolProfile = {name, balance}
        if (toolMode !== 'live' && !slip.busy) controls()
        if (toolMode === 'live' && !live?.busy) {
          live?.syncBalance()
          controls()
        }
      }
    })
  }
  showAccount()
  if (studio) startStudio(studio)
  else startPractice()
  const leave = event => {
    taps.length = 0
    if (detach) disconnect()
    else if (!live && !event.persisted) slip.finish()
  }
  const syncWallet = () => {
    if (wifi && online !== wifi.connected) {
      online = wifi.connected
      if (!online) taps.length = 0
      if (state) paint(online ? state : {...state, open:0})
      controls()
    }
    if (toolMode === 'live' || slip.busy) return
    if (slip.available !== null && slip.available < 0) slip.cancel()
    controls()
  }
  window.addEventListener('baccarat-wallet-change', syncWallet)
  window.addEventListener('pagehide', leave)
  return () => {
    closed = true
    clearTimeout(accountTimer)
    resize.disconnect()
    paint.notify()
    stopSampleEffects()
    closeStudio?.()
    detach?.()
    root.onclick = null
    window.removeEventListener('pagehide', leave)
    window.removeEventListener('baccarat-wallet-change', syncWallet)
    for (const button of dialog.querySelectorAll('[data-value],[data-source]')) button.onclick = null
  }
}
