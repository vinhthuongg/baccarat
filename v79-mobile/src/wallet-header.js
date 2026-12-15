export function walletHeader(screen) {
  const report = screen === 'withdrawReport'
  return `<header class="wd-header">
    <button data-action="${report ? 'leaveWithdrawReport' : 'leaveWithdraw'}" aria-label="Quay lại">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>
    </button>
    <h1 id="wd-heading" class="wd-heading">${report ? 'Lịch sử rút tiền' : 'Rút tiền'}</h1>
    <button class="wd-history" data-action="${report ? 'depositReport' : 'withdrawReport'}"
        aria-label="${report ? 'Lịch sử nạp tiền' : 'Lịch sử rút tiền'}">
      <svg viewBox="0 0 30 30" aria-hidden="true">
        <path d="M13 26H4q-3 0-3-3V6q0-2 3-2h2m11 0h2q2 0 2 2v5M7 3h2a2.5 2.5 0 0 1 5 0h3v4H6V3h1ZM5 11h12M5 15h8M5 19h6"/>
        <circle cx="22" cy="21.5" r="7.4"/>
        <path d="${report ? 'M22 26v-9m-4 4 4-4 4 4' : 'M22 17v9m-4-4 4 4 4-4'}"/>
      </svg>
    </button>
  </header>`
}
