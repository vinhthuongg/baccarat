// Top, bottom, edge and inner ring of each chip on the mobile rack.
const palette = {
  500:   ['#08cb82','#05aa6c','#053925','#001e14'],
  1000:  ['#3762b4','#284280','#122142','#172549'],
  2000:  ['#fc4a13','#d13b0e','#721b00','#351904'],
  5000:  ['#7722a4','#5f1487','#29043d','#33052d'],
  10000: ['#ba1787','#920f6a','#4b0736','#25050f'],
  20000: ['#8c2e00','#5e1e00','#2f1000','#281e04'],
  50000: ['#776400','#594a00','#221c00','#282904'],
}

export const chips = Object.keys(palette).map(Number)
export const initialChip = 2000
export const chipLabel = n => n >= 1000 && !(n % 1000) ? n/1000 + 'K' : n.toLocaleString('en-US')

// All five buttons use the same perspective and rim markings. Keep the value
// as real text above the artwork so it remains legible at small sizes.
const marks = Array.from({length:6}, (_,i) => `
  <g transform="rotate(${i * 60})">
    <path fill="#fff" opacity=".9" d="M28-7Q29 0 28 7L23.5 6Q22.8 5.8 22.8 5V-5Q22.8-5.8 23.5-6Z"/>
    <path fill="#fff" opacity=".48" d="M0-27.8l.7 1.3 1.5.2-1.1 1 .3 1.5L0-24.5l-1.4.7.3-1.5-1.1-1 1.5-.2Z"/>
    <circle cx="19.8" cy="0" r=".8" fill="white" opacity=".55"/>
  </g>`).join('')

// Keep all denominations mounted even when the rack switches to the smaller chips.
export function chipDefinitions() {
  const faces = chips.map(n => {
    const [top,bottom,,ring] = palette[n]
    // The supplied 5,000 table token has an olive rim, while its selector is purple.
    const rim = n === 5000 ? '#777533' : `url(#mt-ink-${n})`
    return `<linearGradient id="mt-ink-${n}" x2="0" y2="1">
      <stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/>
    </linearGradient>
    <use id="mt-disc-${n}" href="#mt-chip-face" fill="${rim}" color="${n === 5000 ? '#424224' : ring}"/>`
  }).join('')
  return `<svg class="mt-chip-defs" width="0" height="0" aria-hidden="true">
    <defs>
      <linearGradient id="mt-chip-center" x2="0" y2="1">
        <stop stop-color="white"/><stop offset="1" stop-color="#e8e8e8"/>
      </linearGradient>
      <g id="mt-chip-face">
        <circle r="29.1"/>
        <circle r="22.3" fill="url(#mt-chip-center)"/>
        <circle r="19.8" stroke="currentColor" stroke-width="2.65" fill="none"/>
        ${marks}
      </g>
      ${faces}
    </defs>
  </svg>`
}

function chipButton(value, selected) {
  const [,,edge,ring] = palette[value]
  return `<button class="mt-chip" data-chip="${value}" aria-pressed="${value === selected}">
    <svg viewBox="0 0 61 61" aria-hidden="true">
      <ellipse cx="30.5" cy="29.5" rx="29" ry="24.7" fill="${edge}"/>
      <path fill="white" opacity=".4" d="M11 40h13v13.5Q16 52 11 47ZM37 40h13v7q-5 4.8-13 6.5Z"/>
      <use href="#mt-chip-face" transform="translate(30.5 25) scale(1 .853)" fill="url(#mt-ink-${value})" color="${ring}"/>
    </svg>
    <b>${chipLabel(value)}</b>
  </button>`
}

export function chipRack(selected) {
  const values = selected < 2000 ? chips.slice(0,5) : chips.slice(-5)
  return values.map(value => chipButton(value,selected)).join('') +
    '<button data-cmd="settings" aria-label="Chọn chip mặc định"><img src="media/table/btn_set_chips.svg" alt=""></button>'
}
