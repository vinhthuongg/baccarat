import {createSlip, settlePractice} from './practice.js?v=17'
import {liveOutcome, zoneKeys} from './sample.js?v=17'

// Mobile displays numeric zone indices and chip faces. All Tool transactions
// and eligibility checks go through the PC controller using wire zone names.
function mobileSlip(engine, session) {
  let error = ''
  const apply = message => { error = message; return !error }
  const has = amounts => Object.keys(amounts).length > 0
  return {
    get available() { return engine.available() },
    get error() { return error },
    get canConfirm() { return has(session.draft) },
    get canDouble() { return this.canConfirm || has(session.booked) },
    get canRepeat() { return !this.canDouble && has(engine.repeatAmounts()) },
    pending: i => session.draft[zoneKeys[i]] || 0,
    confirmed: i => session.booked[zoneKeys[i]] || 0,
    chip: i => session.draftChips?.[zoneKeys[i]] ?? session.chips?.[zoneKeys[i]],
    place: (i, chip) => apply(engine.add({[zoneKeys[i]]:chip}, {[zoneKeys[i]]:chip})),
    doubleOrRepeat: () => apply(engine.repeat()),
    cancel: engine.cancel,
  }
}

export function liveTable(tool, practice, {refresh, success, notify, payout}) {
  let current, disposed = false
  const session = {draft:{}, booked:{}, previous:{}}
  const engine = tool?.wagers.create({
    wallet:tool.wallet, session:() => session, reserve:true, refreshClock:tool.refreshClock,
    round:() => current && {id:current.id, mode:'mobile', table:current.table, expiresAt:Date.now()+600000},
    mask:() => current?.mask || 0,
  })
  let slip = engine ? mobileSlip(engine,session) : createSlip(practice,notify)
  const finished = new Set()
  const valid = round => !disposed && current === round
  function refund(round) {
    if (!engine || !round || round.settling || round.done) return
    const ticket = engine.ticketFor(round.id)
    if (!ticket || ticket.receipt) return
    engine.settle(round.id,{winner:null, win:{}, refund:Object.keys(ticket.bets)})
      .catch(() => { if (!disposed) notify('Chưa hoàn được chip của ván trước') })
  }
  function switchRound(next, id) {
    refund(current)
    const changed = current?.table !== next.table || current.source !== next.id
    const done = Boolean(engine?.ticketFor(id)?.receipt || finished.has(id))
    current = {table:next.table, source:next.id, id, done, mask:0}
    if (engine) {
      engine.cancel()
      if (changed) {
        session.previous = {}
        session.previousChips = {}
      }
      engine.sync()
    } else {
      slip.finish()
      if (changed) slip = createSlip(practice,notify)
    }
  }
  function finish(round, receipt, winner) {
    finished.add(round.id)
    if (finished.size > 150) finished.delete(finished.values().next().value)
    if (!valid(round)) return
    round.done = true
    round.mask = 0
    if (engine) {
      engine.cancel()
      engine.sync()
    }
    if (receipt) payout(receipt, winner)
    refresh()
  }
  async function settle(round, result) {
    if (round.settling || round.done) return
    round.settling = true
    try {
      if (!engine) return finish(round, slip.settle(result), result.winner)
      const ticket = await engine.settle(round.id,result)
      if (!ticket) return finish(round)
      const stakes = tool.wallet.state.balance === null ? ticket.bets : ticket.funded
      const bets = {}
      zoneKeys.forEach((key,i) => { if (stakes[key]) bets[i] = stakes[key] })
      const receipt = settlePractice(bets,result)
      receipt.net = Math.round((ticket.receipt.paid - tool.wagers.total(stakes)) * 100) / 100
      finish(round, receipt, result.winner)
    } catch {
      if (valid(round)) notify('Chưa lưu được kết quả ván')
    } finally { round.settling = false }
  }
  function settleIfReady() {
    // The reveal may arrive while the host is acknowledging the last bet.
    // Wait for all booked chips, even if this is the only result frame.
    const next = current?.reveal
    if (!next || current.done || current.settling || engine?.busy || slip.busy ||
        !slip.canDouble || slip.canConfirm) return
    const result = engine ? tool.wagers.sourceOutcome(next.display,session.booked)
      : liveOutcome(next,zoneKeys.some((_,i) => i >= 3 && slip.confirmed(i)))
    if (result) settle(current,result)
  }
  function update(next) {
    const parsed = next?.shoe && next.round
    if (!next?.table || !(parsed || next.roundLabel) || next.phase === 'shuffle') {
      slip.cancel()
      if (current) current.mask = 0
      if (next?.phase === 'shuffle') {
        refund(current)
        current = null
        if (engine) engine.sync()
        else slip.finish()
      }
      return 0
    }
    // Retain the existing Mobile ticket key across reloads. If a localized
    // label cannot be split, the PC round label still identifies the round.
    const id = JSON.stringify(['mobile',next.id,next.table,...(parsed ? [next.shoe,next.round] : [next.roundLabel])])
    if (current?.id !== id) switchRound(next,id)
    const open = engine ? next.display.mask : next.phase === 'open' && next.seconds > 0 ? next.open & next.shown : 0
    current.mask = current.done || current.settling ? 0 : open
    if (engine) current.mask = engine.trim()
    else slip.unstageClosed(current.mask)
    current.reveal = next.phase === 'reveal' ? next : null
    settleIfReady()
    return current.mask
  }
  async function confirm() {
    const round = current
    if (!round?.mask || engine?.busy || !slip.canConfirm || disposed) return
    if (!engine) {
      if (await slip.confirm() && valid(round) && !round.reveal) success()
      if (valid(round)) settleIfReady()
      if (!disposed) refresh()
      return
    }
    try {
      const saved = engine.confirm()
      refresh()
      const booked = await saved
      if (valid(round) && !booked) {
        // A stream interruption can clear the draft before the wallet reply.
        // Keep only bets the wallet actually accepted for the current round.
        engine.cancel()
        engine.sync()
      } else if (valid(round) && round.mask) success()
    } catch (error) {
      if (valid(round)) {
        slip.cancel()
        notify(error.message)
      }
    } finally {
      if (valid(round)) settleIfReady()
      if (!disposed) refresh()
    }
  }
  return {
    update, confirm,
    refreshClock() { tool?.refreshClock() },
    syncBalance() {
      if (!engine || engine.busy || disposed || current?.settling) return
      if (current && !current.done && engine.ticketFor(current.id)?.receipt) return finish(current)
      engine.sync()
      settleIfReady()
      if (slip.available !== null && slip.available < 0) {
        slip.cancel()
        notify('Số dư không đủ')
      }
    },
    get slip() { return slip },
    get busy() { return engine?.busy || false },
    stop() {
      disposed = true
      if (!engine) slip.finish()
      refund(current)
      current = null
    },
  }
}
