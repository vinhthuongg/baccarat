import { banners, categories, helpTopics, popular, titleById } from './data.js'
import { carousel } from './carousel.js'
import { memberBar } from './member.js?v=29'

function header() {
  return `
    <header class="header">
      <button data-action="menu" aria-label="Mở menu"><img src="media/ui/icon-header-quick-actions.png" alt=""></button>
      <button class="brand" data-action="home"><img src="media/ui/logo.png" alt="V79"></button>
      <button data-action="vip" aria-label="VIP"><img src="media/ui/icon-vip.png" alt=""></button>
    </header>
    <section class="carousel hero" data-open="promo"></section>`
}

function categoryButtons(current) {
  return categories.map(({ id, name }) => `
    <button data-group="${id}" aria-pressed="${id === current}">
      <img src="media/ui/nav-${id}.png" alt=""><span>${name}</span>
    </button>`).join('')
}

function cardAction(code) {
  if (code === 'SEX055' || code === 'live-1') return 'data-action="sexy" aria-label="Casino Sexy"'
  return `data-preview="${code}"`
}

export function cards({ id, name, rows }) {
  if (id === 'hot') {
    return popular.map((code, i) => `
      <button ${cardAction(code)}>
        <img width="184" height="223" ${i > 14 ? 'loading="lazy"' : ''}
          src="media/popular/${code}.png" alt="${titleById.get(code) || 'Trò chơi nổi bật ' + (i + 1)}">
      </button>`).join('')
  }
  return Array.from({ length: rows }, (_, index) => `
    <button ${cardAction(id + '-' + (index + 1))}>
      <img width="1148" height="460" src="media/vendors/${id}-${index + 1}.png" alt="${name} ${index + 1}">
    </button>`).join('')
}

function highlights() {
  const slides = Array.from({ length: 14 }, (_, i) =>
    `<button data-preview="highlight-${i + 1}"><img loading="lazy" src="media/highlights/${i + 1}.png" alt="Đề xuất ${i + 1}"></button>`
  ).join('')
  return `
    <section class="highlights">
      <h2>Đề xuất nổi bật</h2>
      <div class="rail"><div><div>${slides}</div><div aria-hidden="true" inert>${slides}</div></div></div>
    </section>`
}

function footer() {
  return `
    <footer class="info">
      <h3>Tải ứng dụng</h3>
      <div class="downloads">
        <button class="primary" data-action="app">iOS</button>
        <button class="primary" data-action="app">Android</button>
        <img src="media/ui/footer-v79-badge.png" alt="V79">
      </div>
      <nav class="links" aria-label="Cẩm nang">${helpTopics.map(({ title }, i) => `<button data-topic="${i}">${title}</button>`).join('<i></i>')}</nav>
      <div class="marks" aria-label="Chơi có trách nhiệm">
        <b class="age">18+</b><span>Chơi có trách nhiệm</span>
      </div>
    </footer>`
}

export function renderHome(page, group, session) {
  page.innerHTML = `
    ${header()}
    ${memberBar(session)}
    <section class="lobby">
      <nav class="categories" aria-label="Danh mục">${categoryButtons(group.id)}</nav>
      <div class="games ${group.id === 'hot' ? 'popular' : 'vendors'}">${cards(group)}</div>
    </section>
    ${highlights()}
    ${footer()}`

  return carousel(page.querySelector('.hero'), banners.map((alt, i) => ({
    src: `media/banners/${i + 1}.avif`, alt,
  })), 'Thông tin nổi bật')
}
