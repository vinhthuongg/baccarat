// Draw each suit in the same square, independent of the system's symbol fonts.
const suits = {
  '♠': 'M16 0C13 5 1 11 1 19a8 8 0 0 0 13.8 5.5C14.1 28 12 30 10 32h12c-2-2-4.1-4-4.8-7.5A8 8 0 0 0 31 19C31 11 19 5 16 0Z',
  '♥': 'M16 31C13 26 0 18 0 9.6 0 .3 11-2.3 16 6.4 21-2.3 32 .3 32 9.6 32 18 19 26 16 31Z',
  '♣': 'M16 0a8 8 0 0 0-5.2 14.1A7.8 7.8 0 1 0 14.7 25c-.5 3.1-2.6 5.5-5 7h12.6c-2.4-1.5-4.5-3.9-5-7a7.8 7.8 0 1 0 3.9-10.9A8 8 0 0 0 16 0Z',
  '♦': 'M16 0Q22 9 30 16 22 23 16 32 10 23 2 16 10 9 16 0Z',
}

export const turnMs = 520

function card(code, slot, delay) {
  const node = document.createElement('span')
  node.className = 'mt-card'
  node.dataset.slot = slot
  node.dataset.code = code
  node.setAttribute('role', 'img')
  const rotor = document.createElement('span')
  rotor.className = 'mt-card-rotor'
  rotor.setAttribute('aria-hidden', 'true')
  const back = document.createElement('span')
  back.className = 'mt-card-back'
  rotor.append(back)
  node.append(rotor)
  if (code === '?') {
    node.classList.add('back')
    node.setAttribute('aria-label', 'Bài úp')
    return node
  }
  const suit = code.at(-1)
  node.setAttribute('aria-label', code)
  node.classList.toggle('red', '♦♥'.includes(suit))
  node.classList.add('turn')
  rotor.style.setProperty('--turn-ms', turnMs + 'ms')
  rotor.style.setProperty('--turn-delay', delay + 'ms')
  const face = document.createElement('span')
  face.className = 'mt-card-face'
  const rank = document.createElement('span')
  rank.textContent = code.slice(0,-1)
  const symbol = document.createElement('span')
  symbol.innerHTML = `<svg viewBox="0 0 32 32" aria-hidden="true"><title>${suit}</title><path d="${suits[suit]}"/></svg>`
  face.append(rank, symbol)
  rotor.append(face)
  return node
}

// A score, a new card and the winner can arrive in separate packets.
// Keep every unchanged card and the medal in place while painting the rest.
function paintCards(row, cards) {
  let delay = 0
  for (let i = 0; i < 3; i++) {
    const old = row.querySelector(`[data-slot="${i}"]`)
    const code = cards?.[i]
    if (!code) {
      old?.remove()
    } else if (old?.dataset.code !== code) {
      // Some DOM frames skip the back or reveal several ranks together.
      // Stagger only those new faces. The score and wallet never wait on CSS.
      const next = card(code, i, delay)
      if (code !== '?') delay += 100
      if (old) old.replaceWith(next)
      else row.insertBefore(next, [...row.children].find(el => Number(el.dataset.slot) > i) ?? null)
    }
  }
}

export function paintHands(panel, result) {
  const winner = result?.winner
  panel.hidden = !result
  panel.dataset.winner = winner ?? ''
  panel.querySelector('.mt-win').hidden = winner !== 'P' && winner !== 'B'
  panel.querySelector('.mt-tie').hidden = winner !== 'T'
  panel.querySelectorAll('.mt-hand').forEach((box, i) => {
    const hand = result?.hands[i]
    box.classList.toggle('winner', winner === 'PB'[i])
    box.querySelector('strong').textContent = hand?.score ?? ''
    paintCards(box.querySelector('.mt-cards'), hand?.cards)
  })
}
