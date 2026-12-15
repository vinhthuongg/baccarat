"use strict";

// One shoe per table. An external snapshot (including []) takes ownership of its
// table until the page is reloaded. Stable IDs make delivery retries idempotent.
// BaccaratRoads.setResults('baccarat-c06', [{id:'1', winner:'P'}, {id:'2', winner:'T'}]);
// BaccaratRoads.appendResult('baccarat-c06', {id:'3', winner:'B', bankerPair:true});
// Other games use six display rows, with space-separated cells and "." for a gap.
// BaccaratRoads.setPreview('roulette-71', ['6 5 29', '. 30', '', '', '', '']);
(() => {
  const shoes = new Map();
  const previews = new Map(Object.entries(window.ROAD_PREVIEWS));
  const external = new Set();
  const svgNS = "http://www.w3.org/2000/svg";
  const colors = Object.freeze({B:"#af171d", P:"#1453a4", T:"#377b24"});
  const primaryColors = {B:"#b70a0a", P:"#216bb0", T:"#80b632"};
  const kinds = ["eye", "small", "cockroach"];
  const roadIcons = {
    "small-tiger":{beads:"smallTiger.png", big:"st.png"},
    "big-tiger":{beads:"bigTiger.png", big:"bt.png"},
    "dragon-tiger":{beads:"dt.png", big:"dt.png", good:"dt_good.png"},
    "small-dragon":{beads:"smallDragon.png", big:"sd.png"},
    "big-dragon":{beads:"bigDragon.png", big:"bd.png"}
  };
  const specials = Object.keys(roadIcons);
  // Contiguous, visible C06 results following the last special symbol in the capture.
  shoes.set("baccarat-c06", [..."BTPPPBPT"].map((winner,i)=>({id:"capture-"+i,winner})));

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

  function analyze(results) {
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
    const g=svg("g",{transform:"translate("+cell.x+" "+cell.y+")"});
    const bigRoad = kind === "big";
    const primary = kind === "beads" || bigRoad;
    const palette = primary ? primaryColors : colors;
    const side = cell.special === "small-tiger" || cell.special === "big-tiger" ? "B" : "P";
    const fill=palette[cell.color] || (cell.special ? palette[side] : cell.color);
    const highlighted = bigRoad && cell.good;
    if (highlighted) g.append(svg("rect",{width:1,height:1,fill}));
    const icons = roadIcons[cell.special];
    const icon = kind === "beads" ? icons?.beads : (cell.good && icons?.good) || icons?.big;
    if (icon) {
      // Source markers occupy 44 (bead) or 46 (big road) of the cell's 48 units.
      const size = kind === "beads" ? 44/48 : 46/48;
      const inset = (1 - size) / 2;
      const image = svg("image",{href:"assets/table/roads/" + icon,x:inset,y:inset,width:size,height:size});
      if (highlighted) {
        image.style.clipPath = "circle(50%) fill-box";
        g.append(svg("circle",{cx:.5,cy:.5,r:.48,fill:"white"}));
      }
      g.append(image);
    } else if (kind==="beads" || kind==="small") {
      g.append(svg("circle",{cx:.5,cy:.5,r:.46,fill}));
    } else if(kind==="cockroach") {
      g.append(svg("line",{x1:.17,y1:.83,x2:.83,y2:.17,stroke:fill,"stroke-width":.21}));
    } else {
      g.append(svg("circle",{
        cx:.5, cy:.5, r:bigRoad ? .435 : .40, fill:highlighted || cell.solid ? fill : "white",
        stroke:highlighted ? "white" : fill, "stroke-width":bigRoad ? .08 : .13
      }));
    }
    if(cell.ties) g.append(svg("line",{x1:.17,y1:.83,x2:.83,y2:.17,stroke:palette.T,"stroke-width":primary ? .09 : .14}));
    if(cell.ties>1) g.append(svg("text",{x:.5,y:.69,fill:primary ? palette.T : "#236700","font-size":.58},cell.ties));
    const label = cell.label ?? (icon ? "" : cell.color);
    if (kind === "beads" && label) g.append(svg("text",{x:.5,y:.72,fill:"white","font-size":.65},label));
    if (cell.tieMarks) {
      const lines = ["M.16 .84L.84 .16","M.59 .41L.87 .13","M.13 .87L.41 .59"];
      lines.forEach((d,i) => {
        if (cell.tieMarks & (1 << i)) g.append(svg("path",{d,stroke:palette.T,"stroke-width":.09}));
      });
    }
    if (cell.tieLabel) g.append(svg("text",{x:.5,y:.7,fill:palette.T,"font-size":.56},cell.tieLabel));
    if(cell.bankerPair) g.append(svg("circle",{cx:.18,cy:.18,r:.14,fill:palette.B,stroke:"white","stroke-width":.05}));
    if(cell.playerPair) g.append(svg("circle",{cx:.82,cy:.82,r:.14,fill:palette.P,stroke:"white","stroke-width":.05}));
    return g;
  }
  function previewGlyph(v,x,y,type) {
    if (!type) return glyph({x,y,color:/[BbR]/.test(v)?"B":"P",solid:v==="R"||v==="U",ties:v==="b"||v==="p"},"preview");
    const g=svg("g",{transform:"translate("+x+" "+y+")"});
    let ink=(v==="O"||v==="S"||type==="extra"&&y===5&&Number(v)<=10)?"#25678a":"#b7282e";
    if(type==="roulette"){
      const red=[1,3,5,7,9,12,14,16,18,19,21,23,25,27,30,32,34,36].includes(Number(v));
      g.append(svg("rect",{x:.02,y:.02,width:.96,height:.96,fill:v==="0"?"#80ae37":red?"#b71a1a":"#363636"}));
      ink="white";
    } else if(type==="extra"&&y<3) {
      const dots=[[],[[2,2]],[[1,1],[3,3]],[[1,1],[2,2],[3,3]],[[1,1],[3,1],[1,3],[3,3]],[[1,1],[3,1],[2,2],[1,3],[3,3]],[[1,1],[1,2],[1,3],[3,1],[3,2],[3,3]]];
      g.append(svg("rect",{x:.1,y:.1,width:.8,height:.8,rx:.1,fill:"#fafafa",stroke:"#bbb","stroke-width":.025}));
      for(const [cx,cy] of dots[Number(v)]||[]) g.append(svg("circle",{cx:cx*.2+.1,cy:cy*.2+.1,r:.065,fill:v==="1"||v==="4"?"#bc262a":"#222"}));
      return g;
    } else if(type==="xoc"&&v==="2") {
      g.append(svg("circle",{cx:.5,cy:.5,r:.43,fill:"#91bc40"})); ink="white";
    }
    g.append(svg("text",{x:.5,y:.67,fill:ink,"font-size":.52},v));
    return g;
  }
  function draw(host, cols, cells, type, preview) {
    const lines=svg("svg",{viewBox:"0 0 "+cols+" 6",preserveAspectRatio:"none","aria-hidden":"true"});
    const board = type === "preview" ? lines : svg("svg",{"aria-hidden":"true"});
    if (board !== lines) board.append(lines);
    let grid="";
    for(let x=0;x<=cols;x++)grid+="M"+x+" 0v6";
    for(let y=0;y<=6;y++)grid+="M0 "+y+"h"+cols;
    lines.append(svg("path",{d:grid,fill:"none",stroke:"#e5e5e5","vector-effect":"non-scaling-stroke","stroke-width":1}));
    const offset=cells.reduce((first,c)=>Math.max(first,c.x-cols+1),0);
    for (const c of cells) {
      if (c.x < offset) continue;
      if (type === "preview") {
        lines.append(glyph({...c,x:c.x-offset},type));
        continue;
      }
      // The responsive desk has rectangular grid cells. Fit symbols uniformly.
      const slot=svg("svg",{
        x:100*(c.x-offset)/cols+"%", y:100*c.y/6+"%",
        width:100/cols+"%", height:100/6+"%",
        viewBox:"0 0 1 1", preserveAspectRatio:"xMidYMid meet"
      });
      slot.append(glyph({...c,x:0,y:0},type));
      board.append(slot);
    }
    if(preview){
      preview.rows.forEach((row,y)=>{
        const tokens=preview.type?row.split(" "):[...row];
        tokens.forEach((v,x)=>{if(v&&v!==".")lines.append(previewGlyph(v,x,y,preview.type));});
      });
      if(preview.type==="xoc") lines.append(svg("path",{d:"M6 0v6",stroke:"#252525","vector-effect":"non-scaling-stroke","stroke-width":1}));
    }
    host.replaceChildren(board);
    if(preview?.tag||preview?.shuffle){
      const label=document.createElement("span");
      label.className=preview.shuffle?"shuffle-label":"pattern-label";
      label.textContent=preview.shuffle?"xào bài":preview.tag;
      host.append(label);
    }
  }
  function render(host,key,kind="preview",model) {
    host.dataset.roadKey=key; host.dataset.roadKind=kind;
    const counts={preview:12,beads:5,big:12,eye:34,small:17,cockroach:17};
    const preview=kind==="preview"&&!shoes.has(key)?previews.get(key):null;
    const roads=model||analyze(shoes.get(key)||[]);
    draw(host,counts[kind],preview?[]:roads[kind==="preview"?"big":kind],kind,preview);
  }
  function validate(key,records) {
    if(!Object.hasOwn(window.LOBBY_DATA.tables,key)||!key.startsWith("baccarat-")) throw new TypeError("Unknown Baccarat table");
    const unique=new Map();
    for(const r of records){
      if(!r||!Object.hasOwn(colors,r.winner)||!(typeof r.id==="string"&&r.id.length||Number.isSafeInteger(r.id))) throw new TypeError("A result requires an id and a B/P/T winner");
      if(r.special&&!specials.includes(r.special))throw new TypeError("Unknown side result");
      const id=String(r.id);
      if (r.hands != null && !(Array.isArray(r.hands) && r.hands.length === 2 && r.hands.every(hand =>
        Array.isArray(hand) && [2,3].includes(hand.length) && hand.every(c => typeof c === "string" && /^(?:[2-9]|10|[AJQK])[♣♦♥♠]$/.test(c))))) {
        throw new TypeError("Expected two Baccarat hands");
      }
      unique.set(id,{id,winner:r.winner,special:r.special,hands:r.hands?.map(hand => [...hand]),
        bankerPair:!!r.bankerPair,playerPair:!!r.playerPair});
    }
    return [...unique.values()];
  }
  function update(key,records,connected,appendedId) {
    const next=validate(key,records);
    shoes.set(key,next);
    if(connected)external.add(key);
    const model=analyze(next);
    for(const host of document.querySelectorAll('[data-road-kind="preview"]')) if(host.dataset.roadKey===key)render(host,key,"preview",model);
    window.dispatchEvent(new CustomEvent("roads-updated",{detail:{key,appendedId}}));
  }
  function setPreview(key,rows) {
    const previous=previews.get(key);
    if(!previous || key.startsWith("baccarat-"))throw new TypeError("Use setResults for Baccarat tables");
    if(!Array.isArray(rows)||rows.length!==6||rows.some(row=>typeof row!=="string"))throw new TypeError("Expected six display rows");
    const normalized=rows.map(row=>previous.type?row.trim().replace(/\s+/g," "):row.replace(/\s+/g,""));
    previews.set(key,{type:previous.type,rows:normalized});
    for(const host of document.querySelectorAll('[data-road-kind="preview"]')) if(host.dataset.roadKey===key)render(host,key);
  }
  window.BaccaratRoads=Object.freeze({
    render, analyze, setPreview, specials, kinds, colors,
    has:key=>shoes.has(key),
    results:key=>(shoes.get(key)||[]).map(r=>r.hands ? {...r,hands:r.hands.map(hand=>[...hand])} : {...r}),
    setResults:(key,records)=>update(key,records,true),
    appendResult(key,r){update(key,[...(external.has(key)?shoes.get(key):[]),r],true,String(r.id));},
    addDemo(key,r){if(!external.has(key))update(key,[...(shoes.get(key)||[]),r],false);},
    fromFeed:key=>external.has(key)
  });
})();
