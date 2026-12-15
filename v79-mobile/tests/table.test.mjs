import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {groups,tables} from '../src/sexy-data.js'
import {tableForRoute} from '../src/table/table.js'
import {tableView, paintPile} from '../src/table/view.js'
import {chips, chipLabel, chipRack, initialChip} from '../src/table/chip-rack.js'
import {parseHandle,watchTrack} from '../src/table/feed.js'
import {sampleTable, revealFrames, outcome, liveOutcome} from '../src/table/sample.js'
import {liveTable} from '../src/table/live.js'
import {createSlip, runPractice, settlePractice} from '../src/table/practice.js'
import {createWallet} from '../src/wallet.js'
import {analyze, observeRoads, roadOffset, roadResult} from '../src/table/roads.js'

const id = 'a'.repeat(32) + '.a6b8d10e-b9fd-4fd0-9014-4fe111111111'
const mobile = {
  table:'C05', round:'67', shoe:'28676', limit:'10-1M', phase:'open', seconds:8, shown:255,
  open:255, won:0, metrics:Array(8).fill(['123.4K','123','10%']), stats:[33,28,5,66,3,4], result:null,
}
const packet = (changes = {}, at = Date.now()) => JSON.stringify(['baccarat-mobile/1',id,at,{...mobile,...changes}])
const read = changes => parseHandle(packet(changes),'C05')
const result = ['P',[9,'s08','d01',null],[4,'c04','h12',null]]

test('Desktop pools v8 carry totals without a notice or any source balance', () => {
  const record = ['baccarat-dom/8',id,Date.now(),true,15,null,'','','','','',null,
    'a23.b17.c1.d41',0,255,255,false,'Baccarat C05','Trò chơi 26322 / 41',[4,'message_win','PRIVATE'],
    '10-1M|2.2M;2149;82%|498.3K;754;18%|61.7K;274;']
  const data = () => parseHandle(JSON.stringify(record),'C05')
  assert.equal(data().limit,'10-1M')
  assert.deepEqual(data().metrics.slice(0,3),[['2.2M','2149','82%'],['498.3K','754','18%'],['61.7K','274','']])
  assert.doesNotMatch(JSON.stringify(data()),/PRIVATE|message_win/)
  for (const bad of ['10-1M|2K;0;5%|x|','10-1M|2K;0;110%||','|||extra|', {}, null]) {
    record[20] = bad
    assert.equal(data(),null)
  }
})

test('Live side wagers wait for a complete hand and a consistent winner', () => {
  const frame = {phase:'reveal', won:1, result:{winner:'P',hands:[
    {score:7,cards:['4♠','3♥',null]},{score:6,cards:['4♦','?',null]}]}}
  assert.equal(liveOutcome(frame,true),null)
  assert.equal(liveOutcome({...frame,won:2},false),null)
  frame.result.hands[1].cards[1]='2♣'
  assert.equal(liveOutcome(frame,true).win['dragon-tiger'],3000)
  assert.equal(liveOutcome({...frame,phase:'open'},true),null)
})

test('Live wagers handle round changes, pending cancellation, ties, repetition and duplicate results', async () => {
  const wallet = createWallet(20000)
  const receipts = []
  const game = liveTable(null,wallet,{refresh(){},success(){},notify:assert.fail,payout:r=>receipts.push(r)})
  const state = {...mobile,id}
  assert.equal(game.update({...state, phase:'closed', seconds:null,open:0}),0)
  assert.equal(game.update(state),255)
  game.slip.place(0,5000)
  game.slip.place(2,2000)
  await game.confirm()
  game.slip.place(3,500)
  game.update({...state,open:7})
  assert.equal(game.slip.available,13000)
  const tie = {...state,phase:'reveal',open:0,seconds:null,won:4}
  game.update(tie)
  game.update(tie)
  assert.equal(wallet.balance,36000)
  assert.equal(receipts.length,1)
  assert.equal(game.update(state),0)
  assert.equal(game.update({...state,round:'68'}),255)
  assert.equal(game.slip.doubleOrRepeat(1),false)
  assert.equal(game.slip.doubleOrRepeat(7),true)
  assert.equal(game.slip.available,29000)
  game.update(null)
  assert.equal(game.slip.available,36000)
  assert.equal(game.update({...state,table:'C03'}),255)
  assert.equal(game.slip.canRepeat,false)
  game.stop()
})

test('Only the 29 listed Baccarat routes open a table and all assets exist', () => {
  for (const key of groups[1].tables) assert.equal(tableForRoute('sexy/' + key),tables[key])
  for (const bad of ['sexy/xoc-dia-c151','sexy/baccarat-c99','sexy/baccarat-c05/foo','sexy/__proto__']) {
    assert.equal(tableForRoute(bad),null)
  }
  const view = tableView('C05')
  assert.equal(view.match(/data-zone=/g).length,8)
  assert.equal(view.match(/data-chip=/g).length,5)
  assert.equal(view.match(/data-road=/g).length,5)
  const css = readFileSync(new URL('../styles/table.css',import.meta.url),'utf8')
  for (const [,path] of (view + css).matchAll(/(?:src="|url\('..\/)(media\/[^'"]+)/g)) {
    assert.ok(existsSync(new URL('../'+path,import.meta.url)),path)
  }
})

test('Mobile snapshots keep only public fields and strip concealed hands', () => {
  const data = read({result,notice:'Đặt cược thành công',message:'LOSE -500',balance:'111.00',account:'member'})
  assert.equal(data.table,'C05')
  assert.equal(data.result,null)
  assert.deepEqual(data.stats,mobile.stats)
  assert.deepEqual(data.metrics,mobile.metrics)
  assert.doesNotMatch(JSON.stringify(data),/notice|LOSE|Đặt cược|111\.00|member/)
  const reveal = read({phase:'reveal',seconds:null,result,open:0})
  assert.deepEqual(reveal.result.hands[0],{score:9,cards:['8♠','A♦',null]})
  assert.equal(reveal.won,1)
  const shuffle = read({phase:'shuffle',seconds:null,result,open:0})
  assert.equal(shuffle.result,null)
  assert.equal(shuffle.won,0)
  assert.deepEqual(shuffle.stats,Array(6).fill(null))
})

test('Stale, future, damaged and wrong-table snapshots cannot be rendered', () => {
  const now = Date.now()
  for (const bad of [null,'{','[]',packet({},now-8000),packet({},now+2000),'a'.repeat(1025)]) {
    assert.equal(parseHandle(bad,'C05',now),null)
  }
  for (const changes of [
    {table:'C05 C06'}, {round:'<img>'}, {metrics:Array(8).fill(['x','d','1'])},
    {seconds:1.1},{stats:[]},{shown:2},{open:256},{won:1},{phase:'unknown'},
    {result:['P',[9,'s88',null,null],[1,null,null,null]]},
  ]) assert.equal(read(changes),null)
  assert.equal(read({table:'C06'}).mismatch,'C06')
  assert.equal(read({table:'C06'}).result,undefined)
})

test('Desktop v7 and v6 decode five roads, counters and cards, ignoring all notices', () => {
  const record = ['baccarat-dom/7',id,Date.now(),true,0,null,'90','00','00','PP..........',
    'P0...' + '.'.repeat(25),result,'a2.b3.c1.d6.e0.f0',1,255,0,false,'Baccarat C05','28676 / 67',[1,'message_lose','LOSE -100']]
  const readDesktop = () => parseHandle(JSON.stringify(record),'C05')
  const state = readDesktop()
  assert.equal(state.round,'67')
  assert.equal(state.shoe,'28676')
  assert.deepEqual(state.stats,[2,3,1,6,0,0])
  assert.equal(state.boards.beads[0].label,'P')
  assert.equal(state.boards.big[0].color,'P')
  assert.equal(state.boards.eye[0].color,'B')
  assert.equal(state.result.winner,'P')
  assert.equal(state.pairs,true)
  assert.doesNotMatch(JSON.stringify(state),/LOSE|message_lose/)
  record[0] = 'baccarat-dom/6'
  record.pop()
  assert.equal(readDesktop().table,'C05')
  record[6] = 'xx'
  assert.equal(readDesktop(),null)
})

test('Desktop C06 accepts localized labels and visible side totals without reusing hidden pairs', () => {
  const now = Date.now()
  const base = ['baccarat-dom/7',id,now,true,0,null,'','','','','',result,
    'a23.b17.c1.d41.e-.f-.g2.h1.i1.j2.k2',1,255,0,false,'Baccarat C06','Trò chơi 26322 / 41',0]
  const get = (changes = {}) => parseHandle(JSON.stringify(Object.assign([...base],changes)),'C06',now)
  for (const label of [base[18],base[18].normalize('NFD'),'Game #26322 / 41','26322-41','#26322#41']) {
    const state = get({18:label})
    assert.deepEqual([state.table,state.shoe,state.round],['C06','26322','41'])
    assert.deepEqual(state.stats,[23,17,1,41,3,4])
    assert.equal(state.pairs,false)
  }
  assert.equal(get({18:'X 26322 / 41'}).round,'')
  assert.equal(get({18:'Trò chơi 26322 / 410000'}).shoe,'')
  assert.deepEqual(get({12:'a23.b17.c1.d41.e-.f-.g2.h-.j2'}).stats.slice(-2),[null,null])
  assert.equal(get({2:now-25000}),null)
  assert.equal(get({2:now-24999}).round,'41')
  assert.equal(get({4:15,13:0,15:255}).result,null)
  assert.equal(get({17:'Baccarat C08'}).mismatch,'C08')
})

test('One track discards retries, clears on table change and recovers after a new frame', t => {
  const now = Date.now()
  t.mock.timers.enable({apis:['Date','setInterval'],now})
  const track = new EventTarget()
  let raw = packet({},now-200), stopped = 0, ended = 0
  track.stop = () => stopped++
  track.getCaptureHandle = () => ({handle:raw})
  const updates = []
  const send = value => { raw = value; track.dispatchEvent(new Event('capturehandlechange')) }
  const detach = watchTrack(track,'C05',(state,reason) => updates.push(state || reason),() => ended++)
  send(raw)
  send(packet({seconds:9},now-300))
  assert.equal(updates.length,1)
  send(packet({table:'C06'},now-120))
  assert.match(updates.at(-1),/Đang xem C06/)
  send(packet({seconds:1}))
  assert.equal(updates.at(-1).seconds,1)
  t.mock.timers.tick(1200)
  assert.equal(updates.at(-1).phase,'closed')
  send(packet({seconds:1}))
  assert.equal(updates.at(-1).phase,'closed')
  t.mock.timers.tick(8500)
  assert.match(updates.at(-1),/Mất tín hiệu/)
  send(packet({round:'68'}))
  assert.equal(updates.at(-1).round,'68')
  send('')
  assert.match(updates.at(-1),/Chờ dữ liệu bàn/)
  track.dispatchEvent(new Event('ended'))
  detach()
  send(packet({round:'69'}))
  assert.equal(ended,1)
  assert.equal(stopped,1)
  assert.match(updates.at(-1),/Chờ dữ liệu bàn/)
})

test('Canvas history begins at connection, uses single counter increments and resets on gaps or shuffle', () => {
  const observe = observeRoads()
  function feed(stats, overrides={}) { return observe(read({stats:[...stats,0,0],...overrides})).beads.map(r=>r.color).join('') }
  assert.equal(feed([2,1,0,3]),'')
  assert.equal(feed([2,2,0,4]),'P')
  assert.equal(feed([2,2,0,4]),'P')
  assert.equal(feed([2,2,1,5]),'PT')
  assert.equal(feed([2,2,1,6]),'PT')
  assert.equal(feed([4,2,1,7]),'')
  assert.equal(feed([5,2,1,8]),'B')
  assert.equal(feed([5,2,1,8],{shoe:'555'}),'')
  assert.equal(feed([6,2,1,9],{shoe:'555'}),'B')
  assert.equal(feed([6,2,1,9],{phase:'shuffle',seconds:null,open:0,shoe:'555'}),'')
  assert.equal(observe(null).beads.length,0)
})

test('Rack starts at 2K and keeps compact denominations when small chips are selected', () => {
  assert.equal(initialChip,2000)
  for (const amount of chips) {
    const rack = chipRack(amount)
    assert.equal(rack.match(/data-chip=/g).length,5)
    assert.equal(rack.match(/aria-pressed="true"/g).length,1)
    assert.ok(rack.includes(`data-chip="${amount}" aria-pressed="true"`))
    assert.ok(rack.includes(`<b>${chipLabel(amount)}</b>`))
  }
})

test('A 5–5 score needs a result marker before TIE can appear', () => {
  const frame = {phase:'reveal',seconds:null,open:0,result:[null,[5,'s11','s05','d13'],[5,'d05','s10',null]]}
  assert.equal(read(frame).result.winner,null)
  assert.equal(read({...frame,won:4}).result.winner,'T')
  assert.equal(read({...frame,won:5}).result.winner,null)
})

test('Chip labels have no prefix and separate pending chips from confirmed ones', () => {
  const face = {
    setAttribute(key,value) { this[key] = value },
    removeAttribute(key) { delete this[key] },
  }
  const labelsOnly = [{textContent:''},{textContent:''}]
  const pile = {children:[...labelsOnly,{firstElementChild:face}],dataset:{},hidden:true}
  const slip = createSlip(createWallet(1_000_000))
  function labels(added, saved) {
    const args = [pile,slip.confirmed(0),slip.pending(0),slip.chip(0)]
    assert.equal(paintPile(...args),true)
    assert.deepEqual(labelsOnly.map(el => el.textContent),[added,saved])
    assert.equal(face.href, slip.chip(0) ? '#mt-disc-' + slip.chip(0) : undefined)
    assert.equal(pile.hidden,!added && !saved)
    assert.equal(paintPile(...args),false)
  }
  slip.place(0,2000)
  labels('2,000','')
  slip.confirm()
  labels('','2,000')
  slip.doubleOrRepeat()
  labels('2,000','2,000')
  slip.cancel()
  labels('','2,000')
  slip.place(0,500)
  labels('500','2,000')
  slip.confirm()
  labels('','2,500')
  assert.deepEqual(slip.finish(),{0:2500})
  labels('','')
  slip.doubleOrRepeat()
  labels('2,500','')
  slip.cancel()
  slip.place(0,1_000_000)
  labels('1,000,000','')
  assert.equal(pile.dataset.size,'compact')
  slip.cancel()
  slip.place(0,2000)
  labels('2,000','')
  assert.equal(pile.dataset.size,'normal')
})

test('Pending amounts reserve chips once, including repeat, and cancel releases only pending amounts', () => {
  const wallet = createWallet(10_000)
  const slip = createSlip(wallet)
  assert.ok(slip.place(0,5000))
  assert.equal(slip.available,5000)
  slip.confirm()
  slip.confirm()
  assert.equal(slip.available,5000)
  assert.ok(slip.doubleOrRepeat())
  assert.equal(slip.available,0)
  assert.equal(slip.place(2,500),false)
  assert.equal(slip.error,'Số dư không đủ')
  slip.cancel()
  assert.equal(slip.available,5000)
  const win = outcome([['9♠','Q♣'], ['6♦','K♠']])
  assert.equal(slip.settle(win).net,5000)
  assert.equal(slip.available,15000)
  assert.equal(slip.settle(win).net,0)
  assert.equal(wallet.text,'15,000.00')
  assert.ok(slip.doubleOrRepeat())
  assert.equal(slip.available,10000)
  slip.cancel()
  assert.equal(slip.available,15000)
})

test('Insufficient funds reject the entire multi-zone X2 and repeat after a loss', () => {
  const slip = createSlip(createWallet(10000))
  slip.place(0,5000)
  slip.place(3,1000)
  slip.confirm()
  assert.equal(slip.doubleOrRepeat(),false)
  assert.deepEqual([slip.total(0),slip.total(3),slip.available],[5000,1000,4000])
  slip.settle(outcome([['3♦','K♠'], ['9♠','Q♣']]))
  assert.equal(slip.available,4000)
  assert.equal(slip.doubleOrRepeat(),false)
  assert.equal(slip.canConfirm,false)
  assert.equal(slip.available,4000)
  for (const bad of [0,-1,NaN,Infinity,0.5,50000]) assert.equal(slip.place(1,bad),false)
  assert.equal(slip.available,4000)
})

test('A tie returns main stakes and pays 1:8 on tie. Banker profit is 95% even though the token doubles', () => {
  const slip = createSlip(createWallet(10000))
  const tie = outcome([['6♠','Q♣'], ['6♦','K♠']])
  slip.place(0,2000)
  slip.confirm()
  slip.settle(tie)
  assert.equal(slip.available,10000)
  slip.place(1,5000)
  slip.place(2,500)
  slip.confirm()
  assert.equal(slip.available,4500)
  slip.settle(tie)
  assert.equal(slip.available,14000)
  slip.place(1,5000)
  slip.confirm()
  slip.settle(outcome([['5♠','K♠'], ['8♦','Q♦']]))
  assert.equal(slip.available,18750)
})

test('Only completed practice rounds affect the next table and survive a reload, including zero', () => {
  const memory = new Map()
  const store = {getItem:k => memory.get(k), setItem:(k,v) => memory.set(k,v)}
  const wallet = createWallet(10000,store)
  const slip = createSlip(wallet)
  slip.place(0,5000)
  slip.confirm()
  slip.place(2,500)
  assert.equal(slip.available,4500)
  assert.equal(createSlip(wallet).available,10000)
  assert.equal(createWallet(10000,store).balance,10000)
  slip.cancel()
  slip.place(0,5000)
  slip.confirm()
  slip.settle(outcome([['3♦','K♠'], ['9♠','Q♣']]))
  assert.equal(createWallet(10000,store).text,'0.00')
  assert.equal(createSlip(wallet).place(0,500),false)
  for (const value of ['junk','-1','9007199254740992']) {
    assert.equal(createWallet(10000,{getItem:()=>value}).text,'10,000.00')
  }
})

test('Blocked session storage still permits debits, winnings and refunds in this page', () => {
  const blocked = () => { throw new Error('Storage unavailable') }
  const wallet = createWallet(10000, {getItem:blocked, setItem:blocked})
  const slip = createSlip(wallet)
  slip.place(0,5000)
  slip.confirm()
  assert.equal(slip.available,5000)
  slip.settle(outcome([['9♠','Q♣'],['6♦','K♠']]))
  assert.equal(wallet.text,'15,000.00')
  const next = createSlip(wallet)
  next.place(1,10000)
  next.cancel()
  assert.equal(next.available,15000)
})

test('Each zone remembers its own chip across cancellation, settlement and repeat', () => {
  const slip = createSlip(createWallet(1_000_000))
  const faces = () => [slip.chip(2),slip.chip(5)]
  slip.place(2,50000)
  slip.place(5,500)
  slip.confirm()
  slip.place(2,2000)
  slip.doubleOrRepeat()
  assert.deepEqual(faces(),[2000,500])
  slip.cancel()
  assert.deepEqual(faces(),[50000,500])
  slip.place(5,5000)
  slip.confirm()
  assert.deepEqual(slip.finish(),{2:50000,5:5500})
  assert.deepEqual(faces(),[undefined,undefined])
  slip.doubleOrRepeat()
  assert.deepEqual(faces(),[50000,5000])
  assert.equal(slip.pending(5),5500)
})

test('X2 stages the full visible amount and cancel preserves every confirmed zone', () => {
  const slip = createSlip(createWallet(1_000_000))
  assert.equal(slip.canRepeat || slip.canConfirm || slip.canDouble,false)
  slip.place(0,5000)
  slip.place(3,2000)
  slip.confirm()
  slip.place(0,10000)
  slip.doubleOrRepeat()
  assert.deepEqual([slip.total(0),slip.total(3)],[30000,4000])
  slip.cancel()
  assert.equal(slip.canConfirm,false)
  assert.equal(slip.canDouble,true)
  assert.deepEqual(slip.finish(),{0:5000,3:2000})
  assert.equal(slip.canRepeat,true)
  slip.doubleOrRepeat()
  assert.ok(slip.isPending(0) && slip.isPending(3))
  assert.deepEqual(slip.finish(),{})
  slip.doubleOrRepeat()
  slip.doubleOrRepeat()
  slip.confirm()
  assert.deepEqual(slip.finish(),{0:10000,3:4000})
})

test('An over-limit double leaves the other zones unchanged', () => {
  const slip = createSlip(createWallet(1_000_000))
  slip.place(1,5000)
  slip.place(2,550000)
  assert.equal(slip.doubleOrRepeat(),false)
  assert.equal(slip.total(1),5000)
  assert.equal(slip.total(2),550000)
  assert.equal(slip.place(2,500000),false)
})

test('Opposite main bets are rejected for pending, confirmed and repeated chips only', () => {
  for (const [side, other] of [['0','1'], ['1','0']]) {
    const slip = createSlip(createWallet(1_000_000))
    assert.ok(slip.place(side,2000))
    assert.equal(slip.place(other,1000),false)
    assert.equal(slip.total(other),0)
    slip.cancel()
    assert.ok(slip.place(other,1000))
    slip.confirm()
    assert.equal(slip.place(side,2000),false)
    assert.ok(slip.place(2,500))
    assert.ok(slip.place(5,500))
    assert.deepEqual(slip.finish(),{[other]:1000})
    assert.ok(slip.doubleOrRepeat())
    assert.equal(slip.place(side,2000),false)
    assert.equal(slip.total(other),1000)
  }
})

test('Notices use net confirmed amounts while moving chips preserve their display values', () => {
  const banker = outcome([['3♣','2♠'],['4♦','5♥']])
  assert.deepEqual(settlePractice({1:1000},banker),{net:950,moves:[{zone:'1',amount:2000,down:true}]})
  assert.deepEqual(settlePractice({0:1000},banker),{net:-1000,moves:[{zone:'0',amount:1000,down:false}]})
  assert.equal(settlePractice({1:1000,2:500},banker).net,450)
  assert.equal(settlePractice({1:20000,2:19000},banker).net,0)
  const slip = createSlip(createWallet(1_000_000))
  slip.place(0,1000)
  assert.deepEqual(settlePractice(slip.finish(),banker),{net:0,moves:[]})
  const tie = outcome([['K♦','6♠'],['6♠','Q♦']])
  assert.deepEqual(settlePractice({0:5000},tie),{net:0,moves:[{zone:'0',amount:5000,down:true}]})
  assert.equal(settlePractice({1:5000,2:500,3:1000},tie).net,3000)
})

test('Side notices use the winning animal and Long Hổ đấu rate for the final card count', () => {
  const player = ['4♣','3♠'], banker = ['2♦','4♥']
  for (const [p,b,rate] of [[player,banker,30],[[...player,'K♠'],banker,40],
    [[...player,'K♠'],[...banker,'Q♦'],100]]) {
    const final = outcome([p,b])
    assert.equal(settlePractice({0:2000,3:500,4:500,5:500},final).net,
      2000 + 500 * ((p.length === 2 ? 15 : 30) - 1 + rate))
  }
  assert.equal(settlePractice({7:500},outcome([['A♠','2♣'],banker])).net,11000)
  assert.equal(settlePractice({6:500},outcome([['A♠','2♣'],[...banker,'J♠']])).net,25000)
})

test('Practice locks, turns cards, advances and stops cleanly for a DOM connection', t => {
  t.mock.timers.enable({apis:['Date','setTimeout'],now:1000})
  const states = []
  const stop = runPractice(sampleTable('C08'),s=>states.push(s),()=>false)
  const last = () => states.at(-1)
  assert.equal(last().seconds,15)
  t.mock.timers.tick(10000)
  assert.equal(last().seconds,5)
  t.mock.timers.tick(4000)
  assert.equal(last().seconds,1)
  assert.equal(last().phase,'open')
  t.mock.timers.tick(1000)
  assert.equal(last().phase,'closed')
  assert.equal(last().seconds,null)
  assert.ok(states.every(s => s.seconds !== 0))
  assert.equal(last().open,0)
  t.mock.timers.tick(1000)
  assert.equal(last().phase,'reveal')
  assert.equal(last().won,0)
  // A one-second tick rounds each chained flip up to a second.
  // Advance in 20 ms steps so a six-card hand fits the same 15 s deadline.
  for (let ms=0;ms<15000 && !last().won;ms+=20) t.mock.timers.tick(20)
  assert.ok(last().result.winner)
  t.mock.timers.tick(7000)
  assert.equal(last().round,'62')
  assert.equal(last().phase,'open')
  stop()
  const count = states.length
  t.mock.timers.tick(60000)
  assert.equal(states.length,count)
})

test('Local shoe transition clears roads and shows shuffle before a fresh round', t => {
  t.mock.timers.enable({apis:['Date','setTimeout'],now:1000})
  const table = sampleTable('C08')
  for (let i=61;i<72;i++) table.next()
  let state
  const stop = runPractice(table,s=>state=s,()=>true)
  for (const ms of [15000,1000,7000]) t.mock.timers.tick(ms)
  assert.equal(state.phase,'shuffle')
  assert.equal(state.boards.beads.length,0)
  t.mock.timers.tick(5000)
  assert.deepEqual([state.phase,state.round,state.shoe],['open','1','28677'])
  stop()
})

test('A practice reveal has two hands and never modifies other tables', () => {
  const publicView = sampleTable('C07').open()
  assert.deepEqual(publicView.stats.slice(0,4),[22,21,5,48])
  assert.equal(publicView.boards.beads.length,48)
  assert.equal(observeRoads()(read({table:'C05'})).beads.length,0)
  const demo = sampleTable('C05'), other = sampleTable('C06')
  const initial = other.open()
  assert.deepEqual(demo.open().stats.slice(0,4),[1,4,0,5])
  const hand = demo.reveal()
  assert.equal(hand.open,0)
  assert.equal(hand.result.hands.length,2)
  assert.ok(hand.won & 7)
  demo.next()
  assert.equal(demo.open().round,'7')
  assert.deepEqual(other.open(),initial)
})

test('Practice opens with zeroes, turns paired cards before scores and waits for the last card before WIN', () => {
  const open = sampleTable('C08').open()
  for (const [player, banker] of [[2,2],[3,2],[2,3],[3,3]]) {
    const hands = [
      {cards:['A♠','10♥','3♦'].slice(0,player), score:player === 2 ? 1 : 4},
      {cards:['2♣','4♥','8♦'].slice(0,banker), score:banker === 2 ? 6 : 4},
    ]
    const final = {...open, phase:'reveal', open:0, seconds:null, result:{winner:'B',hands}, won:2}
    const frames = revealFrames(open,final)
    const shown = i => frames.at(i).state.result.hands
    assert.equal(frames.length,6 + 3*(player+banker-4))
    assert.equal(frames.at(-1).state,final)
    assert.deepEqual(shown(0).map(h=>h.cards),[['?','?'],['?','?']])
    assert.deepEqual(shown(0).map(h=>h.score),[0,0])
    assert.deepEqual(shown(1).map(h=>h.cards),[['A♠','?'],['2♣','?']])
    assert.deepEqual(shown(1).map(h=>h.score),[0,0])
    assert.deepEqual(shown(2).map(h=>h.score),[1,2])
    assert.deepEqual(shown(3).map(h=>h.score),[1,2])
    assert.deepEqual(shown(4).map(h=>h.score),[1,6])
    if (player + banker > 4) assert.equal(shown(5)[player === 3 ? 0 : 1].cards[2],'?')
    if (player + banker === 6) assert.deepEqual(shown(8).map(h=>h.cards[2]),['3♦','?'])
    assert.deepEqual(shown(-2),hands)
    assert.equal(frames[1].hold+frames[2].hold,2100)
    assert.equal(frames.at(-3).hold+frames.at(-2).hold,1900)
    frames.slice(0,-1).forEach(({state:frame,hold}) => {
      assert.equal(frame.phase,'reveal')
      assert.equal(frame.open,0)
      assert.equal(frame.won,0)
      assert.equal(frame.result.winner,null)
      assert.equal(frame.boards,open.boards)
      assert.ok(hold > 0)
    })
  }
})

test('Full roads retain the newest column including long tails and keep space for the help button', () => {
  const boards = analyze(Array.from({length:88},()=>({winner:'P'})))
  for (const [kind,capacity] of Object.entries({big:17,beads:4,eye:11,small:11,cockroach:11})) {
    assert.equal(roadOffset([],kind),0)
    assert.equal(roadOffset([{x:capacity-1}],kind),0)
    const cells = kind === 'beads' ? boards.beads : boards.big
    const offset = roadOffset(cells,kind)
    assert.equal(cells.at(-1).x-offset,capacity-1)
    assert.equal(roadOffset(cells.toReversed(),kind),offset)
  }
  assert.equal(roadOffset(boards.beads.slice(0,36),'beads'),2)
  assert.equal(roadOffset(boards.beads.slice(0,37),'beads'),3)
})

test('Side markers stay in their original cell and ties overlay the last big-road result', () => {
  const history = [
    roadResult('B',2 | 128), roadResult('B',2 | 64), roadResult('P',1 | 8),
    roadResult('P',1 | 16), roadResult('P',1 | 32 | 8), roadResult('T',4), roadResult('T',4),
  ]
  const roads = analyze(history)
  assert.deepEqual(roads.big.map(r=>r.special), ['small-tiger','big-tiger','small-dragon','big-dragon','dragon-tiger'])
  assert.deepEqual(roads.big.map(r=>[r.x,r.y]), [[0,0],[0,1],[1,0],[1,1],[1,2]])
  assert.equal(roads.big.at(-1).ties,2)
  assert.equal(roads.beads[6].x,1)
  assert.equal(roads.beads[6].y,0)
  assert.deepEqual(Object.values(roads.specialCounts),[1,1,1,1,1])
  for (const flags of [2 | 8, 1 | 64, 1 | 8 | 16, 1 | 2 | 32]) {
    assert.deepEqual(roadResult('P',flags),{winner:'P'})
  }
})

test('The same observed mobile round can acquire a marker, never an old or conflicting one', () => {
  const observe = observeRoads()
  const final = {phase:'reveal',seconds:null,open:0,won:8,result:['P',[7,'s07','d10',null],[4,'c04','h12',null]]}
  assert.equal(observe(read({...final,round:'66'})).beads.length,0)
  const stats = [33,29,5,67,3,5]
  const bead = changes => observe(read({...final,stats,...changes})).beads.at(-1)
  assert.equal(bead({round:'66'}).special,undefined)
  assert.equal(bead({result:null}).special,undefined)
  assert.equal(bead({won:64}).special,undefined)
  assert.equal(bead({}).special,'small-dragon')
  assert.equal(observe(read({...final,stats})).beads.length,1)
  assert.equal(bead({stats:[33,30,5,68,3,5]}).special,undefined)
  assert.equal(bead({stats:[33,32,5,70,3,5],round:'70'}),undefined)
  assert.equal(bead({shoe:'444'}),undefined)
})

test('C08 has stable sample markers, matching side totals and a fresh road on first connection', () => {
  const sample = sampleTable('C08')
  const before = sample.open()
  assert.deepEqual(before.stats.slice(0,4),[24,29,7,60])
  assert.deepEqual(before.boards,sampleTable('C08').open().boards)
  const after = sample.reveal()
  const last = after.boards.beads.at(-1)
  assert.equal(last.special,roadResult(after.result.winner, after.won).special)
  for (const frame of [before,after]) {
    const beads = frame.boards.beads
    assert.equal(frame.stats[4],beads.filter(r => r.winner === 'B' && r.special).length)
    assert.equal(frame.stats[5],beads.filter(r => r.winner === 'P' && r.special).length)
    assert.ok(frame.stats[4] && frame.stats[5])
  }
  const observe = observeRoads()
  assert.equal(observe(before).beads.length,60)
  assert.equal(observe(read({})).beads.length,0)
})

test('Early highlights must wait for a single matching increment and never cross shoes', () => {
  const observe = observeRoads()
  const reveal = {phase:'reveal',seconds:null,open:0,won:8,result:['P',[7,'s07','d10',null],[4,'c04','h12',null]]}
  const next = {round:'68',stats:[33,29,5,67,3,5]}
  assert.equal(observe(read(reveal)).beads.length,0)
  assert.equal(observe(read(next)).beads[0].special,'small-dragon')
  observe(read({...next,...reveal}))
  assert.equal(observe(read({round:'69',stats:[34,29,5,68,4,5]})).beads.at(-1).special,undefined)
  observe(read({...reveal,shoe:'111'}))
  assert.equal(observe(read({...next,shoe:'222'})).beads.length,0)
  assert.equal(observe(read({shoe:'222',round:'69',stats:[33,30,5,68,3,5]})).beads.at(-1).special,undefined)
})
