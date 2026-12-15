import '../../../dom-bridge/roads-wire.js'
import '../../../dom-bridge/result-wire.js'
import '../../../dom-bridge/statistics-wire.js'

const { BaccaratWire: roads, BaccaratResult: hands, BaccaratStatistics: counts } = globalThis
const maxAge = { 'baccarat-mobile/1': 8000, 'baccarat-dom/8': 25000, 'baccarat-dom/7': 25000, 'baccarat-dom/6': 25000 }
const phases = ['open', 'closed', 'shuffle', 'reveal']
const number = (n, max) => Number.isInteger(n) && n >= 0 && n <= max
const matches = (s, re) => typeof s === 'string' && re.test(s)
const isMetric = row => row === null || (Array.isArray(row) && row.length === 3 &&
  row.every(value => matches(value, /^(?:\d[\d.,]{0,10}[KMB%]?)?$/i)))

function desktop(record) {
  const [version, , , found, seconds, finalAt] = record
  const withPools = version === 'baccarat-dom/8'
  if (found !== true || record.length !== (withPools ? 21 : version === 'baccarat-dom/7' ? 20 : 19)) return null
  const pools = withPools ? counts.decodePools(record[20]) : null
  if (withPools && !pools) return null
  // Stop at the public round label. Never resolve the desktop notice field.
  const [result, counters, won, shown, open, shuffle, name, label] = record.slice(11, 19)
  if (typeof name !== 'string' || typeof label !== 'string' || typeof shuffle !== 'boolean' ||
      !counts.valid(counters) || !(seconds === null || number(seconds, 999))) return null
  const boards = {}
  for (const [i, board] of roads.boards.entries()) {
    const data = roads.unpack(board, record[i + 6])
    if (!roads.valid(board, data)) return null
    boards[board.kind] = roads.decode(board, data)
  }
  if (seconds === 1 && (!Number.isSafeInteger(finalAt) || finalAt > record[2] || finalAt < 0)) return null
  return desktopFields({name, label, counters, shuffle, seconds, result, shown, won, open, boards, finalAt, pools})
}

function desktopFields({name, label, counters, shuffle, seconds, result, shown, won, open, boards, finalAt, pools}) {
  const table = name.trim().match(/^(?:Baccarat\s+)?(C?\d{1,3})$/i)?.[1].toUpperCase()
  const round = label.normalize('NFC').trim()
    .replace(/^(?:Trò\s+chơi|Game)(?:\s*:\s*|\s+)/iu, '')
    .match(/^#?(\d{1,12})(?:\s*[/#-]\s*(\d{1,5}))?$/)
  const stats = Object.fromEntries(counts.counters(counters))
  const value = key => /^\d{1,4}$/.test(stats[key]) ? Number(stats[key]) : null
  const animalCount = type => {
    const small = value('small-' + type), big = value('big-' + type)
    return small !== null && big !== null && small + big <= 9999 ? small + big : null
  }
  // Some desks hide both pair counters and report the two sizes of each animal.
  // Long Hổ đấu has its own counter and can overlap a dragon result.
  const pairs = Object.hasOwn(stats,'BP') || Object.hasOwn(stats,'PP')
  const sides = pairs ? [value('BP'),value('PP')] : [animalCount('tiger'),animalCount('dragon')]
  const phase = shuffle ? 'shuffle' : seconds > 0 ? 'open' : result || won || seconds === 0 ? 'reveal' : 'closed'
  return {
    table, shoe: round?.[1] ?? '', round: round?.[2] ?? '', limit: pools?.limit || '10-1M', phase, shown, won, open,
    seconds: phase === 'open' ? seconds : null, result, boards, finalAt: seconds === 1 ? finalAt : null,
    metrics: pools?.metrics ?? Array(8).fill(null),
    pairs, stats: [...['B','P','T','Total'].map(value), ...sides],
  }
}

// Tool frames are validated once at capture and scheduled against the video
// clock. Keep only public fields and use the same mapping as a standalone tab.
export function studioFrame(frame, display) {
  if (!frame?.found || !frame.tableName?.trim() || frame.visibleZones == null) return null
  const boards = {}
  for (const [i, board] of roads.boards.entries()) {
    boards[board.kind] = roads.decode(board, frame.roads[i])
  }
  const data = desktopFields({
    name:frame.tableName, label:frame.shoeRound, counters:frame.statistics,
    seconds:frame.seconds, shuffle:frame.waiting, result:display.result, boards, pools:frame.pools,
    shown:frame.visibleZones, won:display.winningZones, open:display.mask, finalAt:frame.finalSecond,
  })
  data.table ||= frame.tableName.trim()
  data.phase = display.phase
  if (data.phase === 'reveal') {
    const winner = {1:'P',2:'B',4:'T'}[data.won & 7]
    if (winner && data.result && !data.result.winner) data.result = {...data.result, winner}
    if (data.result?.winner) data.won |= {P:1,B:2,T:4}[data.result.winner]
  }
  return {...data, id:frame.sourceId, at:frame.time, ask:'', display, roundLabel:frame.shoeRound.trim()}
}

function validate(data) {
  if (!data || !matches(data.table, /^C?\d{1,3}$/) || !matches(data.shoe, /^\d{0,12}$/) ||
      !matches(data.round, /^\d{0,5}$/) || !matches(data.limit, /^[\d.,KM~–-]{0,24}$/i)) return false
  const {phase, seconds, shown, open, won, metrics, stats, result} = data
  if (!phases.includes(phase) || (phase === 'open' ? !number(seconds,999) || seconds < 1 : seconds !== null)) return false
  if (![shown,open,won].every(mask => number(mask,255)) || (open & won) || ((open | won) & ~shown)) return false
  return hands.valid(result) && Array.isArray(metrics) && metrics.length === 8 && metrics.every(isMetric) &&
    Array.isArray(stats) && stats.length === 6 && stats.every(n => n === null || number(n,9999))
}

export function parseHandle(raw, expected, now = Date.now()) {
  if (typeof raw !== 'string' || raw.length > 1024) return null
  let record
  try { record = JSON.parse(raw) } catch { return null }
  if (!Array.isArray(record)) return null
  const [version, id, at] = record
  if (!matches(id, /^[a-p]{32}\.[a-f0-9-]{36}$/) || typeof version !== 'string' || !Object.hasOwn(maxAge, version) ||
      !Number.isSafeInteger(at) || at > now + 1000 || now - at >= maxAge[version]) return null
  const mobile = version === 'baccarat-mobile/1'
  if (mobile && record.length !== 4) return null
  const data = mobile ? record[3] : desktop(record)
  if (!validate(data)) return null
  if (data.table !== expected) return { mismatch: data.table, at }
  const {table, shoe, round, limit, phase, shown, seconds} = data
  const shuffle = phase === 'shuffle'
  const result = phase === 'reveal' ? hands.decode(data.result) : null
  // Some frames announce the tie on the zone before marking either hand.
  // Matching scores alone are common during the deal and do not settle a round.
  if (result && !result.winner && (data.won & 7) === 4) result.winner = 'T'
  const winner = {P:1,B:2,T:4}[result?.winner] ?? 0
  return {
    id, at, expires: at + maxAge[version], table, shoe, round, limit, phase, shown, seconds,
    open: phase === 'open' ? data.open : 0, won: phase === 'reveal' ? data.won | winner : 0,
    pairs: !mobile && data.pairs, stats: shuffle ? Array(6).fill(null) : data.stats, metrics: shuffle ? [] : data.metrics, result,
    ask: !shuffle && matches(data.ask, /^[BP.]{6}$/) ? data.ask : '',
    boards: mobile || shuffle ? null : data.boards, finalAt: mobile ? null : data.finalAt,
  }
}

// One listener per chosen tab. Only an explicit share can supply a capture handle.
export function watchTrack(track, table, onChange, onEnd) {
  let last = 0, current, stopped = false, finalAt, locked
  function clear(reason) {
    current = null
    finalAt = null
    onChange(null, reason)
  }
  function read() {
    if (stopped) return
    let handle
    try { handle = track.getCaptureHandle()?.handle } catch { /* Missing permission */ }
    const next = parseHandle(handle, table)
    if (!next) return clear('Chờ dữ liệu bàn ' + table)
    if (next.at <= last) return
    last = next.at
    if (next.mismatch) return clear('Đang xem ' + next.mismatch + ' · Chọn ' + table)
    const sameRound = current && next.id === current.id && next.shoe === current.shoe && next.round === current.round
    finalAt = next.seconds === 1 ? next.finalAt ?? (sameRound && current.seconds === 1 ? finalAt : next.at) : null
    current = next
    locked = finalAt !== null && Date.now() >= finalAt + 1000
    onChange(locked ? {...next, phase:'closed', open:0, seconds:null} : next)
  }
  function check() {
    if (!current) return
    const now = Date.now()
    if (now >= current.expires) return clear('Mất tín hiệu bàn')
    if (!locked && finalAt && now >= finalAt + 1000) {
      locked = true
      onChange({...current, phase:'closed', open:0, seconds:null})
    }
  }
  function stop() {
    if (stopped) return
    stopped = true
    clearInterval(timer)
    track.removeEventListener('capturehandlechange', read)
    track.removeEventListener('ended', ended)
    track.stop()
  }
  function ended() {
    stop()
    onEnd()
  }
  const timer = setInterval(check, 250)
  track.addEventListener('capturehandlechange', read)
  track.addEventListener('ended', ended, {once:true})
  read()
  return stop
}

export async function chooseTrack() {
  if (!['http://127.0.0.1:8179', 'http://localhost:8179'].includes(location.origin)) {
    throw Error('Để đồng bộ dữ liệu bàn, hãy mở V79 Mobile tại http://127.0.0.1:8179 trên máy phát.')
  }
  if (!navigator.mediaDevices?.getDisplayMedia) throw Error('Trình duyệt chưa hỗ trợ chia sẻ tab. Hãy mở bằng Chrome hoặc Edge trên máy tính.')
  let stream
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video:{displaySurface:'browser', frameRate:1}, audio:false, selfBrowserSurface:'exclude',
      monitorTypeSurfaces:'exclude', surfaceSwitching:'exclude',
    })
  } catch {
    throw Error('Chưa chia sẻ tab. Mở menu bàn và chọn lại tab nguồn để thử lại.')
  }
  const [track] = stream.getVideoTracks()
  if (!track?.getCaptureHandle || track.readyState === 'ended' || track.getSettings().displaySurface !== 'browser') {
    stream.getTracks().forEach(item => item.stop())
    throw Error('Chọn tab Chrome hoặc Edge đã kết nối với tiện ích đồng bộ bàn.')
  }
  return track
}
