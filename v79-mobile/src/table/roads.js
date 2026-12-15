// Adapted from the desktop roads.js renderer, with no desktop state or listeners.
const svgNS = "http://www.w3.org/2000/svg";
const colors = {B:"#b70a0a", P:"#216bb0", T:"#80b632"};
const derivedColors = {B:"#af171d", P:"#1453a4"};
const kinds = ["eye", "small", "cockroach"];
const roadIcons = {
  "small-tiger":{beads:"smallTiger.png", big:"st.png"},
  "big-tiger":{beads:"bigTiger.png", big:"bt.png"},
  "dragon-tiger":{beads:"dt.png", big:"dt.png", good:"dt_good.png"},
  "small-dragon":{beads:"smallDragon.png", big:"sd.png"},
  "big-dragon":{beads:"bigDragon.png", big:"bd.png"}
};
const specials = Object.keys(roadIcons);

export const zoneKeys = ['player','banker','tie','small-dragon','big-dragon','dragon-tiger','big-tiger','small-tiger']

// The combined marker replaces its dragon in the same cell. Reject
// incompatible side flags instead of guessing which marker to draw.
export function roadResult(winner, won) {
  const main = {P:1, B:2, T:4}
  if ((won & 7) !== main[winner] || winner === 'T') return {winner}
  const marks = zoneKeys.filter((key,i) => i >= 3 && (won & (1 << i)))
  const combined = marks.includes('dragon-tiger')
  const single = marks.filter(key => key !== 'dragon-tiger')
  if (single.length > 1 || (combined && winner !== 'P')) return {winner}
  if (single.length && !single[0].endsWith(winner === 'P' ? '-dragon' : '-tiger')) return {winner}
  return marks.length ? {winner, special:combined ? 'dragon-tiger' : single[0]} : {winner}
}

function svg(tag, attrs, value) {
  const node = document.createElementNS(svgNS, tag);
  for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
  if (value !== undefined) node.textContent = value;
  return node;
}
function place(values) {
  const used = new Set(), cells = [];
  let previous, start = -1, x, y, tail;
  for (const v of values) {
    if (v.color !== previous) {
      do { start++; } while (used.has(start+",0"));
      x=start; y=0; tail=false;
    } else if (!tail && y<5 && !used.has(x+","+(y+1))) {
      y++;
    } else {
      tail=true;
      do { x++; } while (used.has(x+","+y));
    }
    used.add(x+","+y);
    cells.push({...v,x,y});
    previous=v.color;
  }
  return cells;
}

export function analyze(results) {
  const beads=[], big=[], lengths=[], derived=[[],[],[]];
  const totals={B:0,P:0,T:0}, specialCounts=Object.fromEntries(specials.map(s=>[s,0]));
  let pendingTies=0;
  for (const [index,r] of results.entries()) {
    const color=r.winner;
    totals[color]++;
    if (r.special) specialCounts[r.special]++;
    beads.push({...r,color,x:Math.floor(index/6),y:index%6});
    if (color==="T") {
      if (big.length) big[big.length-1].ties++;
      else pendingTies++;
      continue;
    }
    if (big.at(-1)?.color!==color) lengths.push(0);
    const col=lengths.length-1, depth=++lengths[col];
    big.push({...r,color,ties:pendingTies});
    pendingTies=0;
    for(let gap=1;gap<=3;gap++) {
      if(col<gap || (col===gap && depth===1)) continue;
      const reference=lengths[col-gap];
      const regular=depth===1 ? lengths[col-1]===lengths[col-1-gap] : depth!==reference+1;
      derived[gap-1].push({color:regular?"B":"P"});
    }
  }
  const result={beads,big:place(big),totals,specialCounts};
  if (pendingTies) result.big.push({x:0,y:0,color:"T",ties:pendingTies});
  kinds.forEach((kind,i)=>result[kind]=place(derived[i]));
  return result;
}
function glyph(cell,kind) {
  const g=svg("g",{});
  const bigRoad = kind === "big";
  const primary = kind === "beads" || bigRoad;
  const palette = primary ? colors : derivedColors;
  // Desktop special symbols use their own letter instead of a B or P.
  const side = cell.special === 'small-tiger' || cell.special === 'big-tiger' ? 'B' : 'P';
  const fill = palette[cell.color] || palette[side];
  const highlighted = bigRoad && cell.good;
  if (highlighted) g.append(svg("rect",{width:1,height:1,fill}));
  const icons = roadIcons[cell.special];
  const icon = kind === "beads" ? icons?.beads : (cell.good && icons?.good) || icons?.big;
  if (icon) {
    const size = kind === "beads" ? .87 : .89;
    const inset = (1 - size) / 2;
    const image = svg("image",{href:"media/table/roads/" + icon,x:inset,y:inset,width:size,height:size});
    if (highlighted) {
      image.style.clipPath = "circle(50%) fill-box";
      g.append(svg("circle",{cx:.5,cy:.5,r:.44,fill:"white"}));
    }
    g.append(image);
  } else if (kind==="beads" || kind==="small") {
    g.append(svg("circle",{cx:.5,cy:.5,r:kind === "beads" ? .43 : .418,fill}));
  } else if(kind==="cockroach") {
    g.append(svg("line",{x1:.15,y1:.85,x2:.85,y2:.15,stroke:fill,"stroke-width":.195}));
  } else {
    g.append(svg("circle",{
      cx:.5, cy:.5, r:bigRoad ? .41 : .35, fill:highlighted || cell.solid ? fill : "white",
      stroke:highlighted ? "white" : fill, "stroke-width":bigRoad ? .083 : .175
    }));
  }
  if(cell.ties === 1) g.append(svg("line",{x1:.19,y1:.81,x2:.81,y2:.19,stroke:colors.T,"stroke-width":.1}));
  const label = cell.label ?? (icon ? "" : cell.color);
  if (kind === "beads" && label) g.append(svg("text",{x:.5,y:.71,fill:"white","font-size":.59},label));
  if (cell.tieMarks) {
    const lines = ["M.16 .84L.84 .16","M.59 .41L.87 .13","M.13 .87L.41 .59"];
    lines.forEach((d,i) => {
      if (cell.tieMarks & (1 << i)) g.append(svg("path",{d,stroke:palette.T,"stroke-width":.09}));
    });
  }
  const tieLabel = cell.tieLabel || (cell.ties > 1 ? String(cell.ties) : '')
  if (tieLabel) g.append(svg("text",{x:.5,y:.7,fill:colors.T,"font-size":.59 / Math.sqrt(tieLabel.length)},tieLabel));
  if(cell.bankerPair) g.append(svg("circle",{cx:.18,cy:.18,r:.14,fill:palette.B,stroke:"white","stroke-width":.05}));
  if(cell.playerPair) g.append(svg("circle",{cx:.82,cy:.82,r:.14,fill:palette.P,stroke:"white","stroke-width":.05}));
  return g;
}
// Roll by a whole column. Keep one empty column beyond the newest mark.
export function roadOffset(cells, type) {
  const capacity = columns[type] - 1
  return cells.reduce((offset,cell) => Math.max(offset, cell.x + 1 - capacity), 0)
}

function draw(host, cols, cells, type) {
  const board = svg('svg', {'aria-hidden':'true'})
  const lines = svg('svg', {viewBox:'0 0 '+cols+' 6', preserveAspectRatio:'none'})
  let grid = ''
  for (let x=1; x<cols; x++) grid += 'M'+x+' 0v6'
  for (let y=1; y<6; y++) grid += 'M0 '+y+'h'+cols
  lines.append(svg('path',{d:grid, fill:'none', stroke:'#dedede', 'vector-effect':'non-scaling-stroke', 'stroke-width':.65}))
  board.append(lines)
  const offset = roadOffset(cells,type)
  // Only the grid stretches. Each mark gets a centered, square drawing area.
  for (const cell of cells) {
    if (cell.x < offset) continue
    const slot = svg('svg', {
      x:100 * (cell.x - offset) / cols + '%', y:100 * cell.y / 6 + '%',
      width:100 / cols + '%', height:100 / 6 + '%',
      viewBox:'0 0 1 1', preserveAspectRatio:'xMidYMid meet',
    })
    slot.append(glyph(cell,type))
    board.append(slot)
  }
  host.replaceChildren(board)
}

// Each road has six rows. Match column count to the aspect ratio of its grid.
const columns = {beads:5, big:18, eye:12, small:12, cockroach:12}

export function drawRoads(root, boards) {
  for (const host of root.querySelectorAll('[data-road]')) {
    const key = host.dataset.road
    draw(host, columns[key], boards?.[key] ?? [], key)
  }
}

function publicMarker(state) {
  const winner = state.result?.winner
  if (state.phase !== 'reveal' || !winner || !state.round) return null
  const {special} = roadResult(winner, state.won)
  return special ? {round:Number(state.round), winner, special} : null
}

// A mobile road is a canvas. Observe only unambiguous changes in public counters.
// Never infer the order of rounds before connection or across a gap.
export function observeRoads() {
  let identity, previous, pending, history = [], boards = analyze([])
  return state => {
    const key = state && state.id + '/' + state.table + '/' + state.shoe
    if (!state || identity !== key || state.phase === 'shuffle') {
      identity = key
      previous = null
      pending = null
      history = []
      boards = analyze([])
    }
    if (state?.boards) return state.boards
    if (!state || state.phase === 'shuffle') return boards
    const now = state.stats.slice(0,4)
    if (now.length !== 4 || !now.every(Number.isInteger) || now[0] + now[1] + now[2] !== now[3]) return boards
    const marker = publicMarker(state)
    const total = now[3]
    let changed = false
    if (previous) {
      const change = now.map((n,i) => n - previous[i])
      if (change[3] === 1 && change.every(n => n >= 0)) {
        const winner = 'BPT'[change.indexOf(1)]
        // Highlights can disappear just as the new counters become visible.
        const confirmed = pending?.round === total && pending.winner === winner
        history.push(confirmed ? {winner, special:pending.special} : {winner})
        if (history.length > 200) history.shift()
        changed = true
      } else if (change.some(Boolean)) {
        history = []
        changed = true
      }
    }
    if (changed || Number(state.round) > total + 1) pending = null
    if (marker?.round === total + 1) pending = marker
    // Late highlights can only change the last observed cell of that round.
    const last = history.at(-1)
    if (marker?.round === total && last?.winner === marker.winner &&
        (!last.special || (marker.special === 'dragon-tiger' && last.special !== marker.special))) {
      last.special = marker.special
      changed = true
    }
    if (changed) boards = analyze(history)
    previous = now
    return boards
  }
}
