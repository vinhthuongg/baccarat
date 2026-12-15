const services = [
  ['gifts', 'Quà tặng', 'promo'],
  ['charity', 'Quỹ thiện nguyện'],
  ['live', 'Xem trực tiếp', 'live'],
  ['support', 'Hỗ trợ trực tuyến', 'service'],
  ['promo-code', 'Nhập mã ưu đãi'],
  ['promotion-center', 'Trung tâm khuyến mãi', 'promo'],
  ['guide', 'Cẩm nang', 'guide'],
  ['affiliate', 'Đăng ký đại lý', 'agent'],
]

const community = [
  ['facebook', 'Kênh Facebook V79'],
  ['telegram-support', 'Nhận khuyến mãi', 'promo'],
  ['telegram-channel', 'Kênh thông báo Telegram'],
  ['gift-center', 'Điểm danh'],
]

function section(title, items) {
  const buttons = items.map(([icon, label, action]) => `
    <button data-action="${action ?? 'info'}">
      <img src="media/menu/${icon}.png" alt=""><span>${label}</span>
    </button>`)
  return `<h3 class="blue-text">${title}</h3><div class="drawer-grid">${buttons.join('')}</div>`
}

export function drawer(isDemo = false) {
  return `
    <header>
      <img src="media/ui/logo.png" alt="V79">
      <strong class="blue-text">Vươn tầm chiến thắng</strong>
      <span aria-hidden="true">★</span>
    </header>
    <div class="drawer-links">
      ${section('Trung tâm dịch vụ', services)}
      ${section('Hỗ trợ và cộng đồng', community)}
    </div>
    <button class="primary" data-action="${isDemo ? 'exitDemo' : 'login'}">${isDemo ? 'Đăng xuất' : 'Đăng nhập'}</button>`
}
