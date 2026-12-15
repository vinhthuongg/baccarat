// Local practice only. Dealing and scoring adapted from the supplied settlement.js.
import {analyze, roadResult, zoneKeys} from './roads.js?v=16'
import {tables} from '../sexy-data.js'
import {turnMs} from './hands.js?v=17'

export {zoneKeys}

const rates = {player:100, banker:95, tie:800, "small-dragon":1500, "big-dragon":3000, "small-tiger":2200, "big-tiger":5000};
const mainZone = {P:"player", B:"banker", T:"tie"};
const ranks = ["A","2","3","4","5","6","7","8","9","10","J","Q","K"];
const point = card => card.startsWith("A") ? 1 : (parseInt(card,10) || 0) % 10;
const score = cards => cards.reduce((sum,card) => sum + point(card), 0) % 10;

// Only the local practice deal is timed. Scores follow the turn, while the
// winner and road history remain private to the final frame.
export function revealFrames(open, final) {
  const hands = final.result.hands
  const frames = []
  const covered = hands.map(() => ({score:0, cards:['?','?']}))
  const dealing = {...open, phase:'reveal', open:0, seconds:null, won:0}
  function show(partial, hold) {
    frames.push({state:{...dealing, result:{winner:null,hands:partial}}, hold})
  }
  let visible = covered
  function turn(slot, pause) {
    visible = visible.map((hand, side) => {
      if (hand.cards[slot] !== '?') return hand
      const cards = hand.cards.slice()
      cards[slot] = hands[side].cards[slot]
      return {...hand, cards}
    })
    show(visible, turnMs)
    visible = visible.map(hand => ({...hand, score:score(hand.cards.slice(0,slot+1))}))
    show(visible, pause - turnMs)
  }
  show(covered, 4200)
  turn(0, 2100)
  turn(1, hands.some(hand => hand.cards.length === 3) ? 1100 : 1900)
  for (const [side,hand] of hands.entries()) {
    if (hand.cards.length !== 3) continue
    visible = visible.map((item,i) => i === side ? {...item,cards:[...item.cards,'?']} : item)
    show(visible, 900)
    turn(2, side === 0 && hands[1].cards.length === 3 ? 1100 : 1900)
  }
  frames.push({state:final, hold:0})
  return frames
}

function draws(player, banker, third) {
  if (Math.max(player,banker) >= 8) return [false,false];
  if (player >= 6) return [false,banker <= 5];
  const n = third == null ? -1 : point(third);
  return [true,banker <= 2 || banker === 3 && n !== 8 || banker === 4 && n >= 2 && n <= 7 ||
    banker === 5 && n >= 4 && n <= 7 || banker === 6 && (n === 6 || n === 7)];
}

const deck = Array.from({length:416}, (_,i) => ranks[i % 13] + "♣♦♥♠"[Math.floor(i / 13) % 4]);
function deal(random = Math.random) {
  const shoe = deck.slice();
  const take = () => shoe.splice(Math.floor(random() * shoe.length),1)[0];
  const p = [take()], b = [take()];
  p.push(take()); b.push(take());
  const a = score(p), c = score(b);
  if (draws(a,c)[0]) p.push(take());
  if (draws(a,c,p[2])[1]) b.push(take());
  return [p,b];
}

// Require complete, face-up hands before pricing a side wager. Some sources
// highlight the winning side while the third card is still turning.
export function liveOutcome(state, needsSides) {
  if (state?.phase !== 'reveal') return null
  const marked = state.won & 7
  const winner = state.result?.winner || {1:'P',2:'B',4:'T'}[marked]
  if (!winner || (marked && marked !== {P:1,B:2,T:4}[winner])) return null
  const zone = mainZone[winner]
  if (!needsSides || winner === 'T') return {winner, win:{[zone]:rates[zone]}}
  if (!state.result) return null
  const hands = state.result.hands.map(hand => hand.cards.filter(Boolean))
  if (hands.some(cards => cards.length < 2 || cards.includes('?'))) return null
  const [p,b] = hands.map(cards => score(cards.slice(0,2)))
  const third = draws(p,b,hands[0][2])
  if (hands.some((cards,i) => cards.length !== 2 + Number(third[i]) || score(cards) !== state.result.hands[i].score)) return null
  const final = outcome(hands)
  return final.winner === winner ? final : null
}

export function outcome(hands) {
  const [p,b] = hands.map(score);
  const winner = p === b ? "T" : p > b ? "P" : "B";
  const win = {[mainZone[winner]]:rates[mainZone[winner]]};
  if (winner === "B" && b === 6) {
    const zone = hands[1].length === 2 ? "small-tiger" : "big-tiger";
    win[zone] = rates[zone];
  }
  if (winner === "P" && p === 7) {
    const zone = hands[0].length === 2 ? "small-dragon" : "big-dragon";
    win[zone] = rates[zone];
    if (b === 6) win["dragon-tiger"] = [3000,4000,10000][hands[0].length + hands[1].length - 4];
  }
  const mask = zoneKeys.reduce((mask,key,i) => win[key] ? mask | (1 << i) : mask, 0)
  return {winner, mask, win};
}

// Practice roads use a repeatable arrangement of the lobby's sample counters.
// They are discarded on connection and never combined with observed rounds.
function practiceHistory(code) {
  const short = {C05:'PBPPP', C06:'BTPPPBPT'}[code]
  if (short) return [...short].map(winner => ({winner}))
  const entry = tables['baccarat-' + code.toLowerCase()]
  const rounds = (entry?.stats ?? []).flatMap(([key,n]) =>
    ['B','P','T'].includes(key) && /^\d{1,3}$/.test(n) ? Array(Number(n)).fill(key) : [])
  let seed = Number(code.replace(/^C/, '')) || 1
  function random() {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  for (let i = rounds.length - 1; i > 0; i--) {
    random()
    const j = seed % (i + 1)
    const current = rounds[i]
    rounds[i] = rounds[j]
    rounds[j] = current
  }
  // Pick matching practice hands for the side markers, keeping the original
  // order and totals. Ties never have a side marker.
  return rounds.map(winner => {
    if (winner === 'T') return {winner}
    for (let i = 0; i < 16; i++) {
      const hand = outcome(deal(random))
      if (hand.winner === winner) return roadResult(winner, hand.mask)
    }
    return {winner}
  })
}

export function sampleTable(code) {
  const history = practiceHistory(code)
  let round = history.length + 1, shoe = 28676
  const ask = winner => analyze([...history, {winner}])
  function snapshot(phase, result, won) {
    const boards = analyze(history)
    const {B,P,T} = boards.totals
    const counts = boards.specialCounts
    const tiger = counts['small-tiger'] + counts['big-tiger']
    const dragon = counts['small-dragon'] + counts['big-dragon'] + counts['dragon-tiger']
    return {
      id:'sample', demo:true, table:code, round:String(round), shoe:String(shoe), limit:'10-1M',
      phase, seconds:phase === 'open' ? 15 : null, shown:255, open:phase === 'open' ? 255 : 0,
      won, boards, stats:[B,P,T,B+P+T,tiger,dragon], result,
      ask:['B','P'].map(side => {
        const next = ask(side)
        return ['eye','small','cockroach'].map(k => next[k].length > boards[k].length ? next[k].at(-1).color : '.').join('')
      }).join(''),
      metrics:[['123.4K','138','46%'],['136.7K','160','54%'],['8.3K','27']],
    }
  }
  function reveal() {
    const cards = deal()
    const {winner,mask,win} = outcome(cards)
    history.push(roadResult(winner, mask))
    return snapshot('reveal', {winner,win,hands:cards.map(hand => ({score:score(hand),cards:hand}))}, mask)
  }
  return {
    open: () => snapshot('open', null, 0), reveal,
    next() {
      if (++round <= 72) return
      history.length = 0
      round = 1
      shoe++
      return snapshot('shuffle', null, 0)
    },
    ask,
  }
}
