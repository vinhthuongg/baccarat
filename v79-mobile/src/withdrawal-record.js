import {withdrawalMethods} from './data.js'

export const validCents = n => Number.isSafeInteger(n) && n >= 0
const withdrawalPrefix = '512238'
const suffixCount = 1_000_000

export function validWithdrawalCode(code) {
  return typeof code === 'string' && code.startsWith(withdrawalPrefix) && /^\d{12}$/.test(code)
}

// References are unique within this wallet. A collision must not change an older code.
export function nextWithdrawalCode(used) {
  const start = Math.floor(Math.random() * suffixCount)
  for (let offset = 0; offset < suffixCount; offset++) {
    const suffix = (start + offset) % suffixCount
    const code = withdrawalPrefix + String(suffix).padStart(6, '0')
    if (!used.has(code)) return code
  }
  return null
}

export function validWithdrawal(record) {
  const method = withdrawalMethods.find(item => item.icon === record?.method)
  return Boolean(method) && Number.isInteger(record.account) && record.account >= 0 && record.account < method.limit &&
    Number.isInteger(record.amount) && record.amount >= method.min && record.amount <= method.max &&
    validCents(record.afterCents) && Number.isSafeInteger(record.at) && Number.isFinite(new Date(record.at).getTime())
}

export function withdrawal(cents, amount, method, account, used) {
  const record = { at: Date.now(), amount, method, account, afterCents: cents - amount * 100 }
  if (!validWithdrawal(record)) return null
  record.code = nextWithdrawalCode(used)
  return record.code ? record : null
}

// Both desktop and Wi-Fi withdrawals run inside the publisher's wallet lock.
// Only the publisher assigns the time, unique reference and remaining balance.
export function debitWithdrawal(profile, amount, method, account, fallback = []) {
  if (profile.balance === null) return false
  const records = Array.isArray(profile.withdrawals) ? profile.withdrawals.filter(validWithdrawal) : fallback
  const used = new Set(records.map(row => row.code))
  const row = withdrawal(Math.round(profile.balance * 100), amount, method, account, used)
  if (!row) return false
  profile.balance = row.afterCents / 100
  profile.withdrawals = [row, ...records]
  return true
}
