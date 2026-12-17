export function carousel(root, images, label) {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)')
  const track = document.createElement('div')
  const dots = document.createElement('div')
  track.className = 'carousel-track'
  dots.className = 'carousel-dots'
  root.setAttribute('aria-label', label)
  root.replaceChildren(track, dots)

  let active = 0
  let touchStart
  let interval

  function select(index) {
    active = (index + images.length) % images.length
    track.style.transform = `translateX(${-active * 100}%)`
    for (const [i, dot] of [...dots.children].entries()) {
      dot.setAttribute('aria-pressed', String(active === i))
      track.children[i].inert = active !== i
    }
  }

  function restart() {
    clearInterval(interval)
    if (!reduceMotion.matches) {
      interval = setInterval(() => {
        if (!document.hidden && touchStart == null && !root.matches(':focus-within')) select(active + 1)
      }, 4500)
    }
  }

  images.forEach(({ src, alt }, index) => {
    const img = new Image()
    img.alt = alt
    let slide = img
    if (src.endsWith('.avif')) {
      slide = document.createElement('picture')
      const source = document.createElement('source')
      source.type = 'image/avif'
      source.srcset = src
      slide.append(source, img)
    }
    img.src = src.replace(/\.avif$/, '.webp')
    img.draggable = false
    const dot = document.createElement('button')
    dot.ariaLabel = `Ảnh ${index + 1} trên ${images.length}`
    dot.onclick = () => select(index)
    track.append(slide)
    dots.append(dot)
  })

  root.onpointerdown = event => {
    if (event.target.closest('button')) return
    touchStart = event.clientX
    root.setPointerCapture(event.pointerId)
  }
  root.onpointerup = event => {
    if (touchStart == null) return
    const distance = event.clientX - touchStart
    touchStart = null
    if (Math.abs(distance) > 26) select(active - Math.sign(distance))
    else if (root.dataset.open) root.dispatchEvent(new CustomEvent('banneropen', { bubbles: true }))
    restart()
  }
  root.onpointercancel = () => { touchStart = null }
  select(0)
  restart()
  return () => clearInterval(interval)
}
