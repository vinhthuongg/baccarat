"use strict";

(() => {
  const view = byId("table-view");
  const desk = byId("desk");
  const consoleBox = desk.querySelector(".bet-console");
  const side = [
    ["small-dragon", "Tiểu Long", "1:15"], ["big-dragon", "Đại Long", "1:30"],
    ["dragon-tiger", "Long Hổ đấu", "MAX 1:100"], ["big-tiger", "Đại Hổ", "1:50"],
    ["small-tiger", "Tiểu Hổ", "1:22"],
  ];
  const main = [["player", "Tay con", "1:1"], ["tie", "Hòa", "1:8"], ["banker", "Nhà Cái", "1:0.95"]];
  const chips = [1000, 2000, 5000, 10000, 50000];
  const chipLabel = value => value / 1000 + "K";
  const format = new Intl.NumberFormat("en-US");
  const handsView = createHandsView(desk, consoleBox);
  const chipAnimation = createChipAnimation(desk, consoleBox, format);
  const payoutFormat = new Intl.NumberFormat("en-US", {
    minimumFractionDigits:2, maximumFractionDigits:2, signDisplay:"always"
  });
  const sessions = new Map();
  const uniqueId = () => Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16).padStart(8,"0")).join("");
  let viewId = uniqueId();
  try {
    viewId = sessionStorage.getItem("baccarat.wager-view") || viewId;
    sessionStorage.setItem("baccarat.wager-view",viewId);
  } catch { /* Use this page's playback identity for the session. */ }
  let key = null;
  let session;
  let timer;
  let selectedChip = 2000;
  let sound = false;
  let audio;
  let phase;
  let until;
  let messageUntil = 0;
  const revealDuration = 9000;
  const faceDownDuration = 3200;
  const flipInterval = 750;
  let visibleCards = -1;
  let domMode = false;
  let sourceState = null;
  const gameMessage = byId("gameMessage");
  const tieLabel = element("span");
  let hideMessageTimer, sourceNoticeKey;
  let showingPayout = false;
  function drawMessage(text="", classes="", duration=0) {
    clearTimeout(hideMessageTimer);
    showingPayout = classes === "message_win" || classes === "message_lose" || classes === "message_refund";
    gameMessage.hidden = true;
    gameMessage.className = "";
    tieLabel.remove();
    gameMessage.firstElementChild.textContent = text;
    if (!text) return;
    gameMessage.className = classes.split(/\s+/).find(c=>/^message_(gray|red|success|fail|win|lose|refund)$/.test(c)) || "message_gray";
    if (classes === "message_refund") {
      gameMessage.classList.add("message_win");
      tieLabel.textContent = t("HÒA","TIE");
      gameMessage.prepend(tieLabel);
    }
    void gameMessage.offsetWidth;
    gameMessage.hidden = false;
    if (duration) hideMessageTimer = setTimeout(() => {
      const resumeSource = showingPayout && studioDom.active;
      drawMessage();
      if (resumeSource) {
        sourceNoticeKey = undefined;
        showSourceNotice(studioDom.state);
      }
    },duration);
  }
  function showSourceNotice(state) {
    if (showingPayout) return;
    const item = state?.notice;
    const value = item?.value;
    const show = value && !isSourceWagerNotice(value.text,value.kind);
    const next = show ? item.key : "";
    if (next === sourceNoticeKey) return;
    sourceNoticeKey = next;
    if (show) drawMessage(value.text,value.kind);
    else drawMessage();
  }
  function showLocalPayout(ticket) {
    // Match the stakes used for the receipt, independently of the chip animation.
    const stakes = BaccaratWallet.state.balance === null ? ticket.bets : ticket.funded;
    const net = Math.round((ticket.receipt.paid - total(stakes)) * 100) / 100;
    const tie = ticket.receipt.winner === "T";
    if (net !== 0 || (tie && stakes.tie)) {
      drawMessage(payoutFormat.format(net),net < 0 ? "message_lose" : "message_win",2500);
    } else if (tie && (stakes.player || stakes.banker)) {
      drawMessage(payoutFormat.format(0),"message_refund",2500);
    }
  }
  const autoBet = element("input");
  autoBet.type = "checkbox";
  autoBet.id = "auto-dom-bet";
  const autoBetOption = element("label",undefined,"panel-choice");
  autoBetOption.append(autoBet, " Tự đặt 1 chip mô phỏng mỗi ván theo bàn nguồn");
  let autoBetRevision = 0;
  autoBet.onchange = () => {
    autoBetRevision++;
    if (autoBet.checked) tryAutoBet();
  };
  const {bits:zoneBits,total} = BaccaratWagers;
  let sourceMask = 0;
  let drawnDomRoads = [];
  let drawnStatistics;
  const assetPath = name => asset("table/" + name);
  const {score,mainZone,rates} = BaccaratSettlement;
  const wagers = BaccaratWagers.create({
    wallet:BaccaratWallet, session:() => session, reserve:true,
    round:() => key ? activeRound() : null,
    mask:() => !key || phase !== "open" ? 0 : studioDom.active ? sourceMask : BaccaratWagers.all,
    refreshClock:accepting
  });
  const {ticketFor,zoneOpen,repeatAmounts} = wagers;

  function sourceRound(state) {
    if (!state?.tableName || !state.shoeRound) return null;
    return {id:JSON.stringify(["dom",viewId,state.tableName,state.shoeRound]),mode:"dom",table:state.tableName,expiresAt:Date.now()+600000};
  }
  function activeRound() {
    return studioDom.active ? sourceRound(sourceState) : session?.roundInfo;
  }
  function syncBooked() {
    if (!key || !session) return;
    wagers.sync();
    refreshSlip();
  }
  window.addEventListener("baccarat-wallet-change",syncBooked);

  function settle(id,result) {
    const pending = ticketFor(id);
    if (!pending || pending.receipt) return;
    const liveDesk = pending.mode === "dom" && activeRound()?.id === id ? key : null;
    wagers.settle(id,result).then(ticket => {
      if (!ticket || !key) return;
      // The source can advance while the wallet is saving this round.
      const sameDesk = liveDesk === key && studioDom.active && (!sourceState?.tableName || sourceState.tableName === pending.table);
      if (activeRound()?.id !== id && !sameDesk) return;
      showLocalPayout(ticket);
      chipAnimation.play(ticket,result);
    }).catch(() => notice("Chưa cập nhật được số chip hoàn trả"));
  }
  function recoverTickets() {
    const now = Date.now();
    for (const ticket of BaccaratWallet.state.tickets) {
      if (ticket.receipt) continue;
      if (ticket.mode === "local") {
        if (now >= ticket.resultAt && !(key && !studioDom.active && session.roundInfo?.id === ticket.id)) {
          settle(ticket.id,BaccaratSettlement.outcome(ticket.hands));
        }
      } else if (now >= ticket.expiresAt) {
        settle(ticket.id,{win:{},winner:null,refund:Object.keys(ticket.bets)});
      }
    }
  }

  function resize() {
    desk.style.setProperty("--desk-scale", Math.min(innerWidth / 1440, innerHeight / 900));
    chipAnimation.reposition();
  }

  function beep() {
    if (!sound || !audio || audio.state !== "running") return;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.04, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.1);
    osc.frequency.value = 660;
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + 0.1);
  }

  function notice(text) {
    messageUntil = Date.now() + 2200;
    byId("bet-status").textContent = text;
  }

  function chipRack() {
    byId("chip-rack").replaceChildren(...chips.map(n => {
      const chip = element("button", undefined, "desk-chip");
      chip.setAttribute("aria-label", "Chip " + chipLabel(n));
      chip.setAttribute("aria-pressed", String(selectedChip === n));
      chip.append(picture("table/ui/chip-" + n + ".svg", ""),element("b",chipLabel(n)));
      chip.onclick = () => {
        selectedChip = n;
        for (const item of byId("chip-rack").children) item.setAttribute("aria-pressed", String(item === chip));
        chipAnimation.reposition();
      };
      return chip;
    }));
    chipAnimation.reposition();
  }

  const samplePools = {player:["568.7K","1376","73%"], tie:["8.2K","201"], banker:["213.5K","485","27%"]};
  function renderPool(button, values = []) {
    const [money = "", people = "", share = ""] = values;
    const meta = button.querySelector(".zone-meta");
    meta.firstElementChild.textContent = money;
    meta.lastElementChild.textContent = people;
    const bar = button.querySelector(".zone-share");
    if (!bar) return;
    bar.hidden = !share;
    bar.style.setProperty("--share-fraction", Math.min(100,parseFloat(share.replace(",", ".")) || 0)/100);
    bar.firstElementChild.textContent = share;
  }

  function renderPools(state) {
    for (const [i,[key]] of BaccaratResult.zones.slice(0,3).entries()) {
      const button = byId("main-bets").querySelector("." + key);
      if (button) renderPool(button, studioDom.active ? state?.pools?.metrics[i] ?? [] : samplePools[key]);
    }
  }

  function zone([id, label, odds], index, sideBet) {
    const button = element("button", undefined, "bet-zone " + id);
    button.dataset.zone = id;
    button.setAttribute("aria-label", label + " " + odds);
    if (sideBet) button.append(element("span",undefined,"side-art"));
    button.append(element("strong", id==="dragon-tiger"?"Long Hổ\nđấu":label), element("small", odds));
    if (!sideBet) {
      const meta = element("span", undefined, "zone-meta");
      meta.append(element("span"), element("span"));
      button.append(meta);
      if(id!=="tie"){
        const bar=element("span",undefined,"zone-share");
        bar.append(element("small"));
        button.append(bar);
      }
      renderPool(button,samplePools[id]);
    }
    const placed = element("span", "", "wager");
    const amounts = element("span", undefined, "wager-amounts");
    amounts.append(element("span", undefined, "wager-sum"), element("span", undefined, "wager-add"));
    placed.append(element("span", undefined, "wager-face"), amounts);
    placed.hidden = true;
    button.append(placed);
    button.onclick = () => {
      if (!accepting() || !zoneOpen(id)) return;
      draftChanged(wagers.add({[id]: selectedChip}));
    };
    return button;
  }

  function refreshSlip() {
    wagers.trim();
    for (const button of desk.querySelectorAll(".bet-zone")) {
      const id = button.dataset.zone;
      button.disabled = !zoneOpen(id);
      button.classList.toggle("source-absent", sourceState?.visibleZones != null && !(sourceState.visibleZones & zoneBits.get(id)));
      const pending = session.draft[id] || 0, booked = session.booked[id] || 0;
      const tag = button.querySelector(".wager");
      tag.hidden = !pending && !booked;
      tag.classList.toggle("booked", Boolean(booked));
      tag.querySelector(".wager-sum").textContent = format.format(booked || pending);
      const addition = tag.querySelector(".wager-add");
      addition.hidden = !booked || !pending;
      addition.textContent = addition.hidden ? "" : "+" + format.format(pending);
    }
    const amount = total(session.draft);
    byId("desk-confirm").disabled = byId("desk-cancel").disabled = wagers.busy || phase !== "open" || !amount;
    byId("desk-repeat").textContent = amount || total(session.booked) ? "X2" : "Lặp lại";
    byId("desk-repeat").disabled = !total(repeatAmounts());
  }

  function tryAutoBet() {
    if (!autoBet.checked || wagers.busy || !key || !studioDom.active || phase !== "open" ||
        sourceState?.openZones == null || total(session.draft)) return;
    const round = sourceRound(sourceState);
    if (!round || ticketFor(round.id)) return;
    const sides = ["player","banker"].filter(zoneOpen);
    if (sides.length) confirmSlip(sides[Math.floor(Math.random() * sides.length)]);
  }

  let queuedDraft;
  async function confirmSlip(autoZone) {
    if (!key || wagers.busy || !accepting() || (!autoZone && !total(session.draft))) return;
    if (!activeRound()) {
      wagers.cancel();
      refreshSlip();
      return notice("Chờ tên bàn và mã ván để xác nhận");
    }
    const draft = session.draft;
    const revision = autoBetRevision, chip = selectedChip;
    try {
      const saved = wagers.confirm(autoZone ? {zone:autoZone,chip,
        enabled:() => autoBet.checked && autoBetRevision === revision} : null);
      refreshSlip();
      if (!await saved) return;
      const message = autoZone ? "Tự cược mô phỏng · " + (autoZone === "player" ? "Tay con" : "Nhà cái") +
        " · " + format.format(chip) + " chip" : "Đặt cược thành công";
      drawMessage(message,"message_success",2000);
      beep();
    } catch (error) {
      if (!key || session.draft !== draft) return;
      if (autoZone) autoBet.checked = false;
      else wagers.cancel();
      const message = (autoZone ? "Đã tắt tự cược · " : "") + (error.message || "Chưa lưu được cược");
      notice(message);
      drawMessage(message,"message_fail",2000);
    } finally {
      // confirm() removes only the amounts it saved. A new round or a
      // cancellation replaces the draft, invalidating any queued clicks.
      const next = queuedDraft;
      queuedDraft = null;
      if (key) {
        refreshSlip();
        if (next === session.draft) confirmSlip();
      }
    }
  }

  function draftChanged(error) {
    if (error) {
      notice(error);
      return drawMessage(error,"message_fail",2000);
    }
    if (wagers.busy) {
      queuedDraft = session.draft;
      refreshSlip();
    } else confirmSlip();
  }

  function repeatSlip() {
    if (accepting()) draftChanged(wagers.repeat());
  }

  function dealHands() {
    return session.roundInfo?.hands || [[],[]];
  }

  function updateDeal(now) {
    if (session.roundInfo?.mode !== "local") return;
    const hand = dealHands();
    const cardCount = hand[0].length + hand[1].length;
    const elapsed = now - (until - revealDuration);
    const count = Math.min(cardCount, Math.max(0, 1 + Math.floor((elapsed - faceDownDuration) / flipInterval)));
    if (count === visibleCards) return;
    visibleCards = count;
    handsView.reveal(hand, count);
    const final = count === cardCount && BaccaratSettlement.outcome(hand);
    const winners = Object.keys(final?.win || {});
    handsView.highlight(final?.winner,winners.reduce((bits,z) => bits | zoneBits.get(z),0));
    if (final) {
      settle(session.roundInfo.id,final);
      if (key.startsWith("baccarat-")) {
        const special = winners.includes("dragon-tiger") ? "dragon-tiger" : winners.find(z => !["player","banker","tie"].includes(z));
        BaccaratRoads.addDemo(key,{id:session.roundInfo.id,winner:final.winner,special});
      }
    }
  }

  function feedRound() {
    const after = BaccaratRoads.results(key).at(-1)?.id ?? null;
    return {id:JSON.stringify(["feed",key,after]),mode:"feed",table:key,after,expiresAt:Date.now()+600000};
  }
  function setPhase(next, resume) {
    handsView.resetSource();
    phase = next;
    const open = next === "open";
    messageUntil = 0;
    const now = Date.now();
    until = now + (open ? 24000 : revealDuration);
    visibleCards = -1;
    wagers.cancel();
    if (open) {
      handsView.highlight(null);
      session.round = resume?.round ?? session.round + 1;
      if (BaccaratRoads.fromFeed(key)) session.roundInfo = feedRound();
      else {
        const hands = resume?.hands || BaccaratSettlement.deal();
        until = resume?.closeAt ?? until;
        session.roundInfo = {mode:"local",id:resume?.id || "local-"+uniqueId(),viewId,table:key,round:session.round,
          hands,closeAt:until,resultAt:until + faceDownDuration + (hands.flat().length-1) * flipInterval};
      }
      wagers.sync();
    } else {
      if (session.roundInfo.mode === "local") until = session.roundInfo.closeAt + revealDuration;
      handsView.prepare(session.roundInfo.hands || [[null,null],[null,null]]);
      updateDeal(now);
    }
    byId("shoe-label").textContent = "Ván mô phỏng " + session.round;
    byId("hands").hidden = open;
    desk.querySelector(".road-right").classList.toggle("dealing",!open);
    desk.querySelector('[data-do="commission"]').disabled = !open;
    consoleBox.classList.toggle("closed", !open);
    drawMessage(open ? "Bắt đầu đặt cược" : "Tạm ngừng đặt cược","message_gray",2000);
    refreshSlip();
  }

  function accepting() {
    if (studioDom.active) studioDom.refreshLiveClock();
    else if (Date.now() >= until) tick();
    return phase === "open";
  }

  function tick() {
    if (studioDom.active) return;
    const now = Date.now();
    if (phase === "reveal") updateDeal(now);
    if (now >= until) setPhase(phase === "open" ? "reveal" : "open");
    const seconds = Math.max(0, Math.ceil((until - Date.now()) / 1000));
    const open = phase === "open";
    const urgent = open && seconds <= 5;
    const clock = byId("desk-clock");
    clock.textContent = open ? String(seconds) : "Mở\nbài";
    clock.style.setProperty("--time", (seconds / 24 * 100) + "%");
    clock.classList.toggle("closed", !open);
    clock.classList.toggle("urgent", urgent);
    consoleBox.classList.toggle("urgent", urgent);
    if (!open || now > messageUntil) byId("bet-status").textContent = open
      ? (urgent ? "Sắp hết giờ đặt cược" : "Chúc may mắn") : "Đang mở bài";
  }

  function forecast(history, winner) {
    const before=BaccaratRoads.analyze(history);
    const after=BaccaratRoads.analyze([...history,{winner}]);
    return BaccaratRoads.kinds.map(kind=>after[kind].length>before[kind].length?after[kind].at(-1).color:null);
  }

  function askMarks(history,winner) {
    return forecast(history,winner).map((color,index)=>{
      const mark=element("i",undefined,"ask-"+BaccaratRoads.kinds[index]);
      mark.style.color = BaccaratRoads.colors[color] || "#a9a9a9";
      return mark;
    });
  }

  function renderCounts(counters) {
    const host = byId("desk-counts");
    host.classList.toggle("compact",counters.length > 9);
    host.replaceChildren(...counters.map(([type,n,label=type])=>{
      const pill=element("span",undefined,"counter");
      pill.dataset.type=type;
      pill.title = label + " · " + n;
      pill.setAttribute("aria-label",label+" "+n);
      if(["B","P","T","Total","BP","PP"].includes(type))pill.append(element("i",type));
      pill.append(element("b",String(n)));
      return pill;
    }));
  }

  function updateRoads() {
    const history=BaccaratRoads.results(key);
    if (!studioDom.active) {
      const model=BaccaratRoads.analyze(history);
      for(const [id,kind] of [["bead","beads"],["big","big"],...BaccaratRoads.kinds.map(k=>[k,k])]){
        BaccaratRoads.render(byId(id+"-grid"),key,kind,model);
      }
      renderCounts([...Object.entries(model.totals),["Total",history.length],...Object.entries(model.specialCounts)]);
    }
    desk.querySelector('[data-do="banker-ask"] .ask-marks').replaceChildren(...askMarks(history,"B"));
    desk.querySelector('[data-do="player-ask"] .ask-marks').replaceChildren(...askMarks(history,"P"));
  }
  function settleFeed(table,appendedId) {
    const history = BaccaratRoads.results(table);
    for (const ticket of BaccaratWallet.state.tickets) {
      if (ticket.mode !== "feed" || ticket.table !== table || ticket.receipt) continue;
      const anchor = ticket.after === null ? -1 : history.findIndex(r => r.id === ticket.after);
      if (ticket.after !== null && anchor < 0) continue;
      if (ticket.after === null && history.length && (history.length !== 1 || history[0].id !== appendedId)) {
        // The first full snapshot can be an old shoe. There is no matching round to grade.
        settle(ticket.id,{win:{},winner:null,refund:Object.keys(ticket.bets)});
        continue;
      }
      const record = history[anchor+1];
      if (!record) continue;
      const zone = mainZone[record.winner], win = {[zone]:rates[zone]};
      let refund = [];
      const final = record.hands && BaccaratSettlement.finalHands({winner:record.winner,
        hands:record.hands.map(cards => ({score:score(cards),cards}))});
      if (final) { settle(ticket.id,final); continue; }
      if (rates[record.special]) win[record.special] = rates[record.special];
      // Older feeds may report only the main result or a single roadmap icon.
      if (record.winner !== "T") refund = Object.keys(ticket.bets).filter(z => {
        if (Object.hasOwn(win,z) || !z.includes("-")) return false;
        if (record.winner === "B") return z.endsWith("-tiger") && z !== "dragon-tiger" && record.special === undefined;
        if (z === "dragon-tiger") return record.special === undefined || record.special === z || record.special?.endsWith("-dragon");
        return z.endsWith("-dragon") && (record.special === undefined || record.special === "dragon-tiger");
      });
      settle(ticket.id,{winner:record.winner,win,refund});
    }
  }
  window.addEventListener("roads-updated",({detail})=>{
    const external = BaccaratRoads.fromFeed(detail.key);
    if (external) settleFeed(detail.key,detail.appendedId);
    if(detail.key===key) {
      updateRoads();
      if (!studioDom.active && external) {
        if (session.roundInfo?.mode !== "feed") setPhase("open");
        else if (phase === "open" && feedRound().id !== session.roundInfo.id) setPhase("reveal");
      }
    }
  });

  function setDeskName(name) {
    byId("desk-name").textContent = name;
    document.title = name + " · Sexy";
  }

  function settleSource(state, display) {
    const id = sourceRound(state)?.id;
    const ticket = ticketFor(id);
    if (!ticket || ticket.receipt) return;
    const result = BaccaratWagers.sourceOutcome(display,ticket.bets);
    if (result) settle(id,result);
  }
  function resumeLocal() {
    const saved = BaccaratWallet.state.tickets.findLast(t => t.mode === "local" && t.viewId === viewId && t.table === key &&
      t.closeAt + revealDuration > Date.now());
    setPhase("open",saved);
    tick();
  }
  function renderSourceDom() {
    const state = studioDom.state;
    const display = BaccaratWagers.source(state);
    if (studioDom.active && state?.found) settleSource(state,display);
    if (!key) return;
    if (!studioDom.active) {
      if (domMode) {
        chipAnimation.clear();
        sourceNoticeKey = undefined;
        drawMessage();
        domMode = false;
        sourceState = null;
        session.previous = {};
        setDeskName(tables[key].name);
        renderPools(null);
        drawnDomRoads = [];
        updateRoads();
        resumeLocal();
      }
      return;
    }
    const seconds = state?.seconds;
    const waiting = display.phase === "shuffle";
    const open = display.phase === "open";
    const reveal = display.phase === "reveal";
    const {result,winningZones} = display;
    sourceMask = display.mask;
    const nextPhase = open ? "open" : reveal ? "source-reveal" : "source-waiting";
    const current = state?.found ? state : null;
    const changedTable = current?.sourceId !== sourceState?.sourceId || current?.tableName !== sourceState?.tableName;
    const changedRound = changedTable || current?.shoeRound !== sourceState?.shoeRound;
    const changedZones = current?.openZones !== sourceState?.openZones || current?.visibleZones !== sourceState?.visibleZones;
    if (!domMode || current?.pools !== sourceState?.pools) renderPools(current);
    if (!domMode || (changedTable && sourceState?.tableName && current?.tableName)) chipAnimation.clear();
    sourceState = current;
    if (!domMode || changedTable) {
      session.previous = {};
      sourceNoticeKey = undefined;
      drawMessage();
    }
    showSourceNotice(state);
    if (!domMode || changedRound || phase !== nextPhase) {
      wagers.cancel();
      wagers.sync();
      phase = nextPhase;
      refreshSlip();
      messageUntil = 0;
    } else if (changedZones) refreshSlip();
    const statistics = state?.statistics ?? null;
    if (!domMode || drawnStatistics !== statistics) {
      renderCounts(BaccaratStatistics.counters(statistics));
      drawnStatistics = statistics;
    }
    domMode = true;
    handsView.renderSource(result);
    handsView.highlight(result?.winner, winningZones, state?.visibleZones != null);
    desk.querySelector('[data-do="commission"]').disabled = !open;
    const urgent = open && seconds <= 5;
    consoleBox.classList.toggle("closed", !open);
    consoleBox.classList.toggle("urgent", urgent);
    const clock = byId("desk-clock");
    clock.textContent = open ? String(seconds) : waiting ? "Vui lòng\nđợi" : reveal ? "Mở\nbài" : "—";
    clock.style.setProperty("--time", Math.min(100, (seconds || 0) / 24 * 100) + "%");
    clock.classList.toggle("urgent", urgent);
    clock.classList.toggle("closed", !open);
    const hasTableInfo = state?.found && state.visibleZones != null;
    const name = hasTableInfo ? state.tableName || "—" : state?.found ? tables[key].name : "—";
    if (byId("desk-name").textContent !== name) setDeskName(name);
    byId("shoe-label").textContent = hasTableInfo ? state.shoeRound || "—" : state?.found ? "Dữ liệu bàn nguồn" : "Chờ dữ liệu bàn";
    if (!open || Date.now() > messageUntil) byId("bet-status").textContent = open
      ? (urgent ? "Sắp hết giờ đặt cược" : "Chúc may mắn")
      : waiting ? "Vui lòng đợi!" : reveal ? "Đang mở bài" : "Chờ bộ đếm của bàn nguồn";
    BaccaratWire.boards.forEach((board,i) => {
      const wire = state?.roads[i] || "";
      if (drawnDomRoads[i] === wire) return;
      drawnDomRoads[i] = wire;
      const kind = board.kind;
      const host = byId((kind === "beads" ? "bead" : kind) + "-grid");
      BaccaratRoads.render(host, key, kind, {[kind]:BaccaratWire.decode(board,wire)});
    });
    tryAutoBet();
  }
  window.addEventListener("studio-dom-change", renderSourceDom);

  function showDesk(next) {
    sourceNoticeKey = undefined;
    drawMessage();
    key = next;
    domMode = false;
    sourceState = null;
    handsView.resetSource();
    drawnDomRoads = [];
    const data = tables[key];
    if (!sessions.has(key)) sessions.set(key, {round:0, draft:{}, booked:{}, previous:{}});
    session = sessions.get(key);
    byId("lobby").hidden = true;
    view.hidden = false;
    setDeskName(data.name);
    byId("studio-image").src = assetPath("studio-c06.jpg");
    updateRoads();
    byId("side-bets").replaceChildren(...side.map((z,i)=>zone(z,i,true)));
    byId("main-bets").replaceChildren(...main.map((z,i)=>zone(z,i,false)));
    byId("chat-messages").replaceChildren();
    byId("chat-form").reset();
    chipRack(); studioSettings.setDeskVisible(true); resize();
    if (studioDom.active) renderSourceDom();
    else resumeLocal();
    clearInterval(timer);
    timer = setInterval(tick, 200);
  }

  function route() {
    chipAnimation.clear();
    const next = location.hash.match(/^#ban\/([a-z0-9-]+)$/)?.[1];
    if (next !== key) { autoBet.checked = false; autoBetRevision++; }
    if (next && Object.hasOwn(tables, next)) { showDesk(next); return; }
    clearInterval(timer);
    const previous = key;
    drawMessage();
    key = null;
    studioSettings.setDeskVisible(false);
    view.hidden = true; byId("lobby").hidden = false;
    if (panel.open) panel.close();
    document.title = t("Sexy · Sảnh trò chơi", "Sexy · Game lobby");
    if (previous) Array.from(byId("tables").children).find(el => el.getAttribute("aria-label")?.startsWith(tables[previous].name + " ·"))?.focus({preventScroll:true});
  }

  function ask(winner) {
    const marks=element("span",undefined,"ask-marks forecast");
    marks.append(...askMarks(BaccaratRoads.results(key),winner));
    showPanel(winner+" Ask",element("p",winner==="P"?"Cầu phụ nếu Tay con thắng ván tiếp theo.":"Cầu phụ nếu Nhà cái thắng ván tiếp theo."),marks);
  }
  const controls = {
    home() { location.hash = ""; },
    confirm: confirmSlip, repeat: repeatSlip,
    cancel() { if (accepting()) {wagers.cancel(); refreshSlip();} },
    chat() {
      const form = byId("chat-form");
      form.hidden = !form.hidden; byId("chat-messages").hidden = form.hidden;
      desk.querySelector('[data-do="chat"]').setAttribute("aria-expanded", String(!form.hidden));
    },
    sound() {
      sound = !sound;
      if (sound && window.AudioContext) { audio ??= new AudioContext(); audio.resume().then(beep).catch(()=>{}); }
      desk.querySelector('[data-do="sound"]').setAttribute("aria-pressed", String(sound));
      notice(sound ? "Đã bật âm báo" : "Đã tắt âm báo");
    },
    menu() { showPanel("Tùy chọn bàn", choice("Tài khoản và luồng video",studioSettings.open), choice("Chọn chip",controls["chip-settings"]), autoBetOption, choice("Về sảnh",controls.home)); },
    account: studioSettings.open,
    source: studioSettings.open,
    refresh() { studioSettings.resume(); notice("Đã làm mới video"); },
    limits() { showPanel("Giới hạn bàn",element("p","Mỗi ván dùng từ 10 đến 1.000.000 chip mô phỏng."),
      element("p","Cược đã xác nhận được trừ ngay. Ván hòa hoàn cược Tay con và Nhà cái. Nếu sau 10 phút vẫn thiếu kết quả của ván nguồn, bàn hoàn chip đã giữ.")); },
    commission() { showPanel("No Comm", element("p","Tỷ lệ trả thưởng trên bàn mô phỏng"), ...main.map(z=>element("p",z[1]+" · "+z[2]))); },
    mode() { showPanel("Lối chơi Long Hổ",...side.map(z=>element("p",z[1]+" · "+z[2])),
      element("p","Long Hổ đấu trên bàn mô phỏng thắng khi Tay con 7 điểm và Nhà cái 6 điểm. Tổng 4, 5 hoặc 6 lá lần lượt trả 30, 40 hoặc 100 lần tiền lời, cộng lại chip gốc.")); },
    "chip-settings"() { showPanel("Chọn chip", ...chips.map(n=>choice(chipLabel(n),()=>{ selectedChip=n; chipRack(); panel.close(); },n===selectedChip))); },
    "banker-ask"() { ask("B"); }, "player-ask"() { ask("P"); },
    "road-info"() { showPanel("Bảng cầu",element("p","B · Nhà cái    P · Tay con    T · Hòa"),element("p","Vạch xanh trên cầu lớn ghi nhận ván hòa. Cầu hạt ghi từng ván theo cột từ trên xuống.")); },
  };
  desk.addEventListener("click", e=>{ const action=e.target.closest("[data-do]")?.dataset.do; if (action) controls[action](); });
  byId("chat-form").onsubmit = event => {
    event.preventDefault();
    const input = event.currentTarget.querySelector("input");
    if (input.value.trim()) {
      const messages=byId("chat-messages");
      messages.append(element("span",byId("desk-user").textContent+" · "+input.value.trim()));
      if (messages.children.length>4) messages.firstElementChild.remove();
      input.value="";
    }
  };
  addEventListener("hashchange",route);
  addEventListener("resize",resize);
  route();
  recoverTickets();
  setInterval(recoverTickets,1000);
})();
