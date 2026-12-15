import { sessionEntry } from './session.js'

const offers = [
  { id: 'weekly', label: 'Ưu đãi tuần', image: 'weekly.gif' },
  { id: 'gifts', label: 'Trung tâm khuyến mãi', image: 'gifts.gif' },
  { id: 'featured', label: 'Đề xuất nổi bật', image: 'featured.png' },
].map(offer => ({ ...offer, hidden: sessionEntry('v79.hide.' + offer.id) }))

export function renderFloatingLinks(page, { featuredOnly }) {
  const footer = page.querySelector('footer.info')
  const group = footer && document.createElement('div')
  const target = group || page
  for (const { id, label, image, hidden } of offers) {
    const featured = id === 'featured'
    if ((featuredOnly && !featured) || hidden.value) continue
    const link = document.createElement('aside')
    link.className = 'floating ' + id
    const action = featured && !featuredOnly ? 'highlights' : 'promo'
    link.innerHTML = `
      <button class="dismiss" aria-label="Đóng ${label}">×</button>
      <button class="${featured ? 'feature-link' : ''}" data-action="${action}">
        <img src="media/ui/${image}" alt="${label}">
      </button>`

    link.querySelector('.dismiss').onclick = () => {
      link.remove()
      if (group && !group.childElementCount) group.remove()
      hidden.value = '1'
    }
    if (featured) {
      const toggle = document.createElement('button')
      toggle.className = 'expand'
      toggle.ariaLabel = 'Mở rộng đề xuất'
      toggle.ariaExpanded = 'false'
      toggle.innerHTML = '<img src="media/ui/arrow.png" alt="">'
      toggle.onclick = () => {
        const expanded = link.classList.toggle('expanded')
        toggle.ariaExpanded = String(expanded)
        toggle.ariaLabel = expanded ? 'Thu gọn đề xuất' : 'Mở rộng đề xuất'
      }
      link.append(toggle)
    }
    target.append(link)
  }
  if (group?.childElementCount) {
    group.className = 'offer-links'
    footer.before(group)
  }
}
