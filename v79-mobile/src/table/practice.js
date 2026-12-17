import {revealFrames, zoneKeys} from './sample.js?v=17'

// Only the local table owns a chip slip. The public DOM feed never receives it.
export function createSlip(wallet, notify = () => {}) {
  let pending = {}, confirmed = {}, previous = {}
  let round, busy = false
  let error = ''
  const any = amounts => Object.keys(amounts).length > 0
  const sum = amounts => Object.values(amounts).reduce((n,item) => n + item.amount, 0)
  const available = () => wallet.balance === null ? null :
    (Math.round(wallet.balance * 100) - (round ? 0 : sum(confirmed)) * 100 - sum(pending) * 100) / 100
  const total = i => (confirmed[i]?.amount || 0) + (pending[i]?.amount || 0)
  const opposes = i => (Number(i) === 0 && total(1) > 0) || (Number(i) === 1 && total(0) > 0)
  // Each zone keeps its own top chip. Cancel exposes the last confirmed one.
  const chip = i => (pending[i] ?? confirmed[i])?.chip
  const combined = () => Object.fromEntries(Object.keys({...confirmed,...pending})
    .map(i => [i,{amount:total(i), chip:chip(i)}]))

  function add(extra) {
    const entries = Object.entries(extra)
    error = ''
    if (entries.some(([i,{amount}]) => !Number.isSafeInteger(amount) || amount <= 0 || total(i) + amount > 1_000_000)) {
      error = 'Vượt giới hạn của ô'
    } else if (available() !== null && sum(extra) > available()) {
      error = 'Số dư không đủ'
    }
    if (error) return false
    for (const [i,{amount,chip}] of entries) {
      pending[i] = {amount:(pending[i]?.amount || 0) + amount, chip}
    }
    return true
  }
  function finish(result) {
    const settled = Object.fromEntries(Object.entries(confirmed).map(([i,item]) => [i,item.amount]))
    const receipt = result && settlePractice(settled, result)
    pending = {}
    confirmed = {}
    if (round) {
      // Unlimited local play has no reserved balance to release.
      const saved = round.close(receipt?.net, result).then(changed => changed || wallet.balance === null, () => {
        notify('Chưa lưu được kết quả ván')
        return false
      })
      if (receipt) receipt.saved = saved
      round = undefined
    } else if (receipt?.net) wallet.apply(receipt.net)
    return receipt ?? settled
  }
  return {
    total, chip, opposes,
    get busy() { return busy },
    get available() { return available() },
    get error() { return error },
    pending: i => pending[i]?.amount || 0,
    confirmed: i => confirmed[i]?.amount || 0,
    isPending: i => Boolean(pending[i]),
    get canConfirm() { return any(pending) },
    get canDouble() { return any(pending) || any(confirmed) },
    get canRepeat() { return any(previous) && !this.canDouble },
    place: (i,value) => !opposes(i) && add({[i]:{amount:value, chip:value}}),
    doubleOrRepeat(mask = 255) {
      const extra = this.canDouble ? combined() : previous
      if (Object.keys(extra).some(i => !(mask & (1 << i)))) {
        error = 'Có ô cược đã đóng'
        return false
      }
      return add(extra)
    },
    unstageClosed(mask) {
      for (const i of Object.keys(pending)) if (!(mask & (1 << i))) delete pending[i]
    },
    cancel() { pending = {} },
    async confirm() {
      if (busy || !any(pending)) return false
      // Closing the board clears the visible draft. A debit already accepted
      // by the wallet still belongs to this hand, even if its reply is late.
      const booked = combined()
      if (wallet.beginRound) {
        const draft = pending
        const amount = sum(draft)
        busy = true
        try {
          round ??= wallet.beginRound()
          const target = round
          const bets = Object.fromEntries(Object.entries(draft).map(([i,item]) => [zoneKeys[i],item.amount]))
          const saved = await target.reserve(amount, () => draft === pending && sum(draft) === amount, bets)
          if (!saved || target !== round) {
            if (draft === pending) {
              pending = {}
              notify('Số dư không đủ hoặc ô cược đã đóng')
            }
            return false
          }
        } catch {
          // A later tap must never resubmit a failed or unacknowledged bet.
          if (draft === pending) pending = {}
          notify('Chưa lưu được phiếu trên thiết bị này')
          return false
        } finally { busy = false }
      }
      confirmed = booked
      previous = confirmed
      pending = {}
      return true
    },
    settle: result => finish(result),
    finish: () => finish(),
  }
}

// Sample rates are profit in hundredths. The ×2 on a flying chip is visual only.
export function settlePractice(bets, {winner, win}) {
  let cents = 0
  const moves = []
  for (const [i, amount] of Object.entries(bets)) {
    const key = zoneKeys[i]
    const refund = winner === 'T' && (key === 'player' || key === 'banker')
    const rate = win[key] ?? (refund ? 0 : -100)
    cents += amount * rate
    moves.push({zone:i, down:rate >= 0, amount:rate > 0 ? amount * 2 : amount})
  }
  return {net:cents / 100, moves}
}

// One timer per mounted practice table. Stop it before using an external clock.
export function runPractice(sample, display, reducedMotion) {
  let timer
  function begin() {
    const open = sample.open()
    const end = Date.now() + open.seconds * 1000
    function tick() {
      const left = end - Date.now()
      if (left <= 0) {
        display({...open, phase:'closed', seconds:null, open:0})
        timer = setTimeout(() => reveal(open), 1000)
        return
      }
      const seconds = Math.ceil(left / 1000)
      display({...open, seconds})
      timer = setTimeout(tick, left - (seconds-1)*1000)
    }
    tick()
  }
  function reveal(open) {
    const result = sample.reveal()
    const frames = reducedMotion() ? [{state:result}] : revealFrames(open, result)
    function advance() {
      const {state, hold} = frames.shift()
      display(state)
      timer = frames.length ? setTimeout(advance, hold) : setTimeout(next, 7000)
    }
    advance()
  }
  function next() {
    const shuffle = sample.next()
    if (!shuffle) return begin()
    display(shuffle)
    timer = setTimeout(begin, 5000)
  }
  begin()
  return () => clearTimeout(timer)
}
