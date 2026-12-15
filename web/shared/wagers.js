"use strict";

// Both viewers use the presented frame, never the Tool's undelayed capture.
// The zone order is the DOM wire order, independent of each layout.
const BaccaratWagers = (() => {
  const bits = new Map(BaccaratResult.zones.map(([zone],i) => [zone,1 << i]));
  const all = (1 << bits.size) - 1;
  const total = bets => Object.values(bets).reduce((sum, n) => sum + n, 0);
  const {mainZone,rates,finalHands} = BaccaratSettlement;

  function source(frame) {
    const open = frame?.found && !frame.waiting && frame.seconds > 0;
    const reveal = frame?.found && !frame.waiting && !open &&
      (frame.seconds === 0 || frame.result || frame.winningZones);
    return {
      phase:open ? "open" : reveal ? "reveal" : frame?.waiting ? "shuffle" : "closed",
      mask:open ? (frame.openZones ?? all) & (frame.visibleZones ?? all) : 0,
      result:reveal ? frame.result : null,
      winningZones:reveal ? frame.winningZones || 0 : 0
    };
  }

  function sourceOutcome({phase,result,winningZones:mask}, bets) {
    if (phase !== "reveal") return null;
    const marked = Object.keys(mainZone).filter(w => mask & bits.get(mainZone[w]));
    const winner = result?.winner || (marked.length === 1 && marked[0]);
    if (!winner || marked.some(w => w !== winner)) return null;
    const final = result && finalHands({...result,winner});
    if (final) return final;
    const zone = mainZone[winner], win = {[zone]:rates[zone]};
    for (const z of Object.keys(bets)) {
      if (!z.includes("-") || winner === "T") continue;
      if (winner === "B" && (z.endsWith("-dragon") || z === "dragon-tiger") ||
          winner === "P" && (z === "big-tiger" || z === "small-tiger")) continue;
      if (z === "dragon-tiger" || !(mask & bits.get(z))) return null;
      win[z] = rates[z];
    }
    return {winner,win};
  }

  // A controller owns one view's draft. Only confirmed tickets enter the
  // wallet, which serializes changes across windows and survives reloads.
  function create({wallet, session, round, mask, refreshClock, reserve = false}) {
    const settling = new Set();
    let busy = false;
    const ticketFor = id => wallet.state.tickets.find(ticket => ticket.id === id);
    const openMask = () => ticketFor(round()?.id)?.receipt ? 0 : mask();
    const zoneOpen = zone => Boolean(openMask() & bits.get(zone));
    function sync() {
      const s = session(), ticket = ticketFor(round()?.id);
      const active = ticket && !ticket.receipt ? ticket : null;
      s.booked = {...active?.bets};
      s.chips = {...active?.chips};
      if (active) {
        s.previous = {...s.booked};
        s.previousChips = {...s.chips};
      }
    }
    function cancel() {
      const s = session();
      s.draft = {};
      s.draftChips = {};
    }
    function trim() {
      const s = session(), allowed = openMask();
      for (const zone of Object.keys(s.draft)) {
        if (allowed & bits.get(zone)) continue;
        delete s.draft[zone];
        if (s.draftChips) delete s.draftChips[zone];
      }
      return allowed;
    }
    function available() {
      const balance = wallet.state.balance;
      return balance === null ? null : (Math.round(balance * 100) - total(session().draft) * 100) / 100;
    }
    function repeatAmounts() {
      const s = session(), current = total(s.draft) + total(s.booked) > 0;
      const amounts = {}, allowed = openMask();
      for (const [zone, bit] of bits) {
        const n = current ? (s.booked[zone] || 0) + (s.draft[zone] || 0) : s.previous[zone];
        if (n && (allowed & bit)) amounts[zone] = n;
      }
      return amounts;
    }
    function add(bets, chips = {}) {
      const s = session(), allowed = openMask();
      if (!total(bets) || Object.keys(bets).some(z => !(allowed & bits.get(z)))) return "Có ô cược đã đóng";
      const conflict = wallet.opposingBetMessage(bets, {...s.booked,...s.draft});
      if (conflict) return conflict;
      if (total(s.draft) + total(s.booked) + total(bets) > 1000000) return "Giới hạn 1,000,000 chip";
      if (reserve && available() !== null && total(bets) > available()) return "Số dư không đủ";
      s.draftChips ??= {};
      for (const [zone,n] of Object.entries(bets)) {
        s.draft[zone] = (s.draft[zone] || 0) + n;
        if (chips[zone]) s.draftChips[zone] = chips[zone];
      }
      return "";
    }
    function repeat() {
      const s = session();
      return add(repeatAmounts(), {...s.previousChips,...s.chips,...s.draftChips});
    }
    async function confirm(auto) {
      if (busy) return false;
      refreshClock();
      const target = round(), s = session(), draft = s.draft;
      const bets = auto ? {[auto.zone]:auto.chip} : {...draft};
      if (!target || !total(bets) || !openMask()) return false;
      let placed = false;
      busy = true;
      try {
        await wallet.change(account => {
          // The last second or even the whole round can pass in the lock queue.
          refreshClock();
          if (round()?.id !== target.id || s !== session() || s.draft !== draft ||
              Object.keys(bets).some(zone => !zoneOpen(zone))) return false;
          if (auto) {
            if (!auto.enabled() || target.mode !== "dom" || total(draft) ||
                account.tickets.some(t => t.id === target.id)) return false;
          } else if (Object.entries(bets).some(([zone,n]) => !(draft[zone] >= n))) return false;
          const ticket = wallet.place(account,target,bets);
          for (const zone of Object.keys(bets)) {
            if (!s.draftChips?.[zone]) continue;
            ticket.chips ??= {};
            ticket.chips[zone] = s.draftChips[zone];
          }
          placed = true;
          return true;
        },{kind:"bet",round:target.id,bets});
        if (!placed || round()?.id !== target.id || s !== session() || s.draft !== draft) return false;
        if (!auto) {
          for (const [zone,n] of Object.entries(bets)) {
            draft[zone] -= n;
            if (!draft[zone]) {
              delete draft[zone];
              if (s.draftChips) delete s.draftChips[zone];
            }
          }
        }
        sync();
        return true;
      } finally { busy = false; }
    }
    async function settle(id, result) {
      const pending = ticketFor(id);
      if (!pending || pending.receipt || settling.has(id)) return null;
      settling.add(id);
      let settled = false;
      try {
        await wallet.change(account => {
          const ticket = account.tickets.find(t => t.id === id);
          settled = ticket && wallet.settle(account,ticket,result);
          return settled;
        },{kind:"settle",round:id,refund:!!result.refund?.length});
        return settled ? ticketFor(id) : null;
      } finally { settling.delete(id); }
    }
    return {ticketFor,zoneOpen,sync,trim,available,repeatAmounts,add,repeat,cancel,confirm,settle,
      get busy() { return busy; }};
  }
  return {create,source,sourceOutcome,bits,total,all};
})();
