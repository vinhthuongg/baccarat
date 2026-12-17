import { games, providers, providerNames } from './data.js'

const filters = ['Tất cả', 'Hot nhất', 'Gần đây', 'Yêu thích']
const normalize = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ', 'd')

function readList(key) {
  try {
    const ids = JSON.parse(localStorage.getItem('v79.' + key))
    return Array.isArray(ids) ? ids : []
  } catch {
    return []
  }
}

function saveList(key, items) {
  localStorage.setItem('v79.' + key, JSON.stringify([...items]))
}

function gameCard({ file, name, id }, favorite) {
  const src = 'media/catalog/' + file
  const art = src.endsWith('.avif')
    ? `<picture><source type="image/avif" srcset="${src}"><img src="${src.replace(/\.avif$/, '.webp')}" alt=""></picture>`
    : `<img src="${src}" alt="">`
  return `<article>
    <button data-preview="${id}">
      ${art}
      <span>${name}</span>
    </button>
    <button class="heart" aria-label="Yêu thích ${name}" aria-pressed="${favorite}" data-heart="${id}">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21 3 12C-3 5 6-1 12 6 18-1 27 5 21 12Z"/></svg>
    </button>
  </article>`
}

export function renderCatalog(page, group) {
  const entries = games[group.id].map(([file, name, provider]) => ({
    file, name, id: file.split('.')[0], provider: provider || file.match(/^[A-Z]+/)[0],
  }))
  const brands = providers[group.id].map(id => `
    <button data-provider="${id}" aria-pressed="false">
      <img src="media/providers/${id}.png" alt="">${providerNames[id] || id}
    </button>`).join('')
  page.innerHTML = `
    <section class="catalog">
      <header>
        <button data-action="back" aria-label="Quay lại">‹</button>
        <button data-action="home"><img src="media/ui/logo.png" alt="V79"></button>
        <button data-action="groups">${group.name} <span>▾</span></button>
      </header>
      <label class="search">
        <input type="search" aria-label="Tìm kiếm" placeholder="Tìm kiếm">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
      </label>
      <nav class="filters" aria-label="Bộ lọc">
        ${filters.map((label, i) => `<button data-filter="${i}" aria-pressed="${i === 0}">${label}</button>`).join('')}
      </nav>
      <div class="results">
        <nav class="providers" aria-label="Nhà cung cấp">
          <button data-provider="" aria-pressed="true">Tất cả</button>${brands}
        </nav>
        <div class="matches" aria-live="polite"></div>
      </div>
    </section>`

  const favorites = new Set(readList('favorites'))
  let recent = readList('recent')
  const list = page.querySelector('.matches')
  const search = page.querySelector('input')
  let filter = 0
  let provider = ''

  function render(resetScroll = true) {
    const query = normalize(search.value.trim())
    let shown = entries.filter(item =>
      (!provider || item.provider === provider) && normalize(item.name).includes(query)
    )
    if (filter === 1) shown = shown.slice(0, 9)
    if (filter === 2) shown = recent.map(id => shown.find(item => item.id === id)).filter(Boolean)
    if (filter === 3) shown = shown.filter(item => favorites.has(item.id))
    const empty = query || provider ? 'Không tìm thấy trò chơi phù hợp.'
      : filter === 2 ? 'Bạn chưa xem trò chơi nào.'
      : filter === 3 ? 'Nhấn vào trái tim để lưu trò chơi yêu thích.' : 'Chưa có trò chơi.'
    list.innerHTML = shown.map(item => gameCard(item, favorites.has(item.id))).join('')
      || `<p class="empty">${empty}</p>`
    if (resetScroll) list.scrollTop = 0
  }

  search.oninput = () => render()
  page.querySelector('.catalog').onclick = event => {
    const button = event.target.closest('button')
    if (!button) return
    const data = button.dataset
    if ('filter' in data || 'provider' in data) {
      for (const sibling of button.parentElement.children) sibling.ariaPressed = String(sibling === button)
      if ('filter' in data) filter = Number(data.filter)
      else provider = data.provider
      render()
    } else if (data.heart) {
      if (favorites.has(data.heart)) favorites.delete(data.heart)
      else favorites.add(data.heart)
      saveList('favorites', favorites)
      if (filter === 3) render(false)
      else button.ariaPressed = String(favorites.has(data.heart))
    } else if (data.preview) {
      recent = [data.preview, ...recent.filter(id => id !== data.preview)].slice(0, 32)
      saveList('recent', recent)
    }
  }
  render()
}
