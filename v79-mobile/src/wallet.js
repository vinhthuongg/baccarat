import {demoProfile, withdrawalMethods} from './data.js'
import {sessionEntry} from './session.js'

const key = 'v79.practice.wallet.v2'
const money = new Intl.NumberFormat('en-US', {minimumFractionDigits:2, maximumFractionDigits:2})
export const formatBalance = amount => money.format(amount)

const validCents = n => Number.isSafeInteger(n) && n >= 0
const withdrawalPrefix = '512238'
const suffixCount = 1_000_000

export function validWithdrawalCode(code) {
  return typeof code === 'string' && code.startsWith(withdrawalPrefix) && /^\d{12}$/.test(code)
}

// References are unique within this wallet. A collision must not change an older code.
function nextWithdrawalCode(used) {
  const start = Math.floor(Math.random() * suffixCount)
  for (let offset = 0; offset < suffixCount; offset++) {
    const suffix = (start + offset) % suffixCount
    const code = withdrawalPrefix + String(suffix).padStart(6, '0')
    if (!used.has(code)) return code
  }
  return null
}

function validWithdrawal(record) {
  const method = withdrawalMethods.find(item => item.icon === record?.method)
  return Boolean(method) && Number.isInteger(record.account) && record.account >= 0 && record.account < method.limit &&
    Number.isInteger(record.amount) && record.amount >= method.min && record.amount <= method.max &&
    validCents(record.afterCents) && Number.isSafeInteger(record.at) && Number.isFinite(new Date(record.at).getTime())
}

function withdrawal(cents, amount, method, account, used) {
  const record = { at: Date.now(), amount, method, account, afterCents: cents - amount * 100 }
  if (!validWithdrawal(record)) return null
  record.code = nextWithdrawalCode(used)
  return record.code ? record : null
}

// Commit the balance and its demo history together. Older builds saved just the balance.
export function createWallet(initial, storage) {
  const entry = sessionEntry(key, storage)
  const legacy = entry.value == null ? sessionEntry('v79.practice.balanceCents', storage).value : null
  let cents = /^\d+$/.test(legacy) && validCents(Number(legacy)) ? Number(legacy) : Math.round(initial * 100)
  let withdrawals = []
  let holds = []
  try {
    const saved = JSON.parse(entry.value)
    if (validCents(saved?.cents)) {
      cents = saved.cents
      if (Array.isArray(saved.withdrawals)) withdrawals = saved.withdrawals.filter(validWithdrawal)
      if (Array.isArray(saved.holds)) holds = saved.holds
    }
  } catch { /* Ignore a damaged session. */ }

  function commit(next, records) {
    if (!validCents(next)) throw RangeError('Số dư mô phỏng không hợp lệ')
    entry.value = JSON.stringify({ cents: next, withdrawals: records, holds })
    cents = next
    withdrawals = records
  }

  // Reserve all existing codes before assigning any to records saved by v1.1.9.
  const used = new Set()
  const missing = []
  for (const row of withdrawals) {
    if (validWithdrawalCode(row.code) && !used.has(row.code)) used.add(row.code)
    else missing.push(row)
  }
  for (const row of missing) {
    row.code = nextWithdrawalCode(used)
    if (row.code) used.add(row.code)
  }
  if (missing.length) commit(cents, withdrawals)

  return {
    get balance() { return cents / 100 },
    get text() { return formatBalance(cents / 100) },
    get withdrawals() { return withdrawals.map(record => ({ ...record })) },
    get holds() { return holds.map(item => ({ ...item })) },
    apply(net) {
      const next = cents + Math.round(net * 100)
      if (next !== cents) commit(next, withdrawals)
    },
    withdraw(amount, method, account) {
      const record = withdrawal(cents, amount, method, account, used)
      if (!record) return false
      commit(record.afterCents, [record, ...withdrawals])
      used.add(record.code)
      return true
    },
  }
}

const initial = Number(demoProfile.balance.replaceAll(',', ''))
const legacy = createWallet(initial)

// Standalone files have no tool host. Keep the previous on-disk format and seed
// the shared store from the current tab when upgrading from session storage.
function browserWallet(storage) {
  function read() {
    const wallet = storage.getItem(key) == null ? legacy : createWallet(initial, storage)
    return { balance: wallet.balance, withdrawals: wallet.withdrawals, holds: wallet.holds }
  }
  let state = read()
  function publish(next) {
    state = next
    window.dispatchEvent(new Event('baccarat-wallet-change'))
  }
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) publish(read())
  })
  return {
    get state() { return state },
    change(action) {
      const run = () => {
        const next = read()
        const changed = action(next)
        if (changed) storage.setItem(key, JSON.stringify({
          cents: Math.round(next.balance * 100), withdrawals: next.withdrawals, holds: next.holds,
        }))
        publish(next)
        return changed
      }
      return navigator.locks ? navigator.locks.request(key, run) : run()
    },
  }
}

function sharedStore() {
  if (typeof BaccaratWallet !== 'undefined') return BaccaratWallet
  try {
    if (globalThis.window?.localStorage) return browserWallet(window.localStorage)
  } catch { /* Private browsing can restrict access to storage. */ }
}

// File playback and standalone practice have no live round ticket. Reserve
// confirmed chips in the same atomic write as the debit, then close it once.
function releaseHolds(profile, matches, net = 0) {
  const holds = profile.holds || []
  const due = holds.filter(matches)
  if (!due.length) return false
  if (profile.balance !== null) {
    const cents = Math.round(profile.balance * 100) + Math.round(net * 100) +
      due.reduce((total, item) => total + item.cents, 0)
    if (!validCents(cents)) return false
    profile.balance = cents / 100
  }
  profile.holds = holds.filter(item => !due.includes(item))
  return true
}

function linkedWallet(store) {
  const expired = item => item?.until <= Date.now() && validCents(item.cents)
  async function recover() {
    if (!Array.isArray(store.state.holds) || !store.state.holds.some(expired)) return
    try { await store.change(profile => releaseHolds(profile, expired)) }
    catch { /* Retry on the next recovery interval. */ }
  }
  recover()
  window.setInterval(recover, 30000)
  function historyOf(profile) {
    return Array.isArray(profile.withdrawals) ? profile.withdrawals.filter(validWithdrawal) : legacy.withdrawals
  }
  return {
    get balance() { return store.state.balance },
    get text() { return this.balance === null ? '∞' : formatBalance(this.balance) },
    get withdrawals() { return historyOf(store.state).map(row => ({ ...row })) },
    get homeName() { return typeof store.state.homeName === 'string' ? store.state.homeName.slice(0, 40) : '' },
    get sexyName() { return typeof store.state.name === 'string' ? store.state.name.slice(0, 40) || 'Khách' : '' },
    beginRound() {
      const id = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
      const same = item => item.id === id
      return {
        async reserve(amount, stillOpen, bets) {
          return store.change(profile => {
            if (!stillOpen()) return false
            if (profile.balance === null) return true
            const remaining = Math.round(profile.balance * 100) - amount * 100
            if (!validCents(remaining)) return false
            const holds = profile.holds ??= []
            const hold = holds.find(same) || { id, cents: 0 }
            if (!hold.cents) holds.push(hold)
            hold.cents += amount * 100
            hold.until = Date.now() + 600000
            profile.balance = remaining / 100
            return true
          }, {kind:'bet', round:id, bets})
        },
        async close(net = 0, result) {
          return store.change(profile => releaseHolds(profile, same, net),
            {kind:'settle', round:id, result, refund:!result})
        },
      }
    },
    apply(net) {
      return store.change(profile => {
        if (profile.balance === null || !net) return false
        const cents = Math.round(profile.balance * 100) + Math.round(net * 100)
        if (!validCents(cents)) return false
        profile.balance = cents / 100
        return true
      })
    },
    withdraw(amount, method, account) {
      // Lock and re-read the same record used to confirm and settle table bets.
      return store.change(profile => {
        if (profile.balance === null) return false
        const records = historyOf(profile)
        const used = new Set(records.map(row => row.code))
        const row = withdrawal(Math.round(profile.balance * 100), amount, method, account, used)
        if (!row) return false
        profile.balance = row.afterCents / 100
        profile.withdrawals = [row, ...records]
        return true
      }, {kind:'withdraw', amount})
    },
  }
}

const shared = sharedStore()
export const practiceWallet = shared ? linkedWallet(shared) : legacy
