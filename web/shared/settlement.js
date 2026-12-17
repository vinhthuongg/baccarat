"use strict";

const BaccaratSettlement = (() => {
  const rates = {player:100, banker:95, tie:800, "small-dragon":1500, "big-dragon":3000, "small-tiger":2200, "big-tiger":5000};
  const mainZone = {P:"player", B:"banker", T:"tie"};
  const ranks = ["A","2","3","4","5","6","7","8","9","10","J","Q","K"];
  const point = card => card.startsWith("A") ? 1 : (parseInt(card,10) || 0) % 10;
  const score = cards => cards.reduce((sum,card) => sum + point(card), 0) % 10;

  function draws(player, banker, third) {
    if (Math.max(player,banker) >= 8) return [false,false];
    if (player >= 6) return [false,banker <= 5];
    const n = third == null ? -1 : point(third);
    return [true,banker <= 2 || banker === 3 && n !== 8 || banker === 4 && n >= 2 && n <= 7 ||
      banker === 5 && n >= 4 && n <= 7 || banker === 6 && (n === 6 || n === 7)];
  }

  function deal() {
    const shoe = Array.from({length:416}, (_,i) => ranks[i % 13] + "♣♦♥♠"[Math.floor(i / 13) % 4]);
    const take = () => shoe.splice(Math.floor(Math.random() * shoe.length),1)[0];
    const p = [take()], b = [take()];
    p.push(take()); b.push(take());
    const a = score(p), c = score(b);
    if (draws(a,c)[0]) p.push(take());
    if (draws(a,c,p[2])[1]) b.push(take());
    return [p,b];
  }

  function outcome(hands) {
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
    return {winner,win};
  }

  // A winner marker can arrive before the last card's flip has finished.
  function finalHands(result) {
    if (!result?.winner) return null;
    const hands = result.hands.map(hand => hand.cards.filter(card => card != null));
    if (hands.some(cards => cards.length < 2 || cards.includes("?"))) return null;
    const [p,b] = hands.map(cards => score(cards.slice(0,2)));
    const third = draws(p,b,hands[0][2]);
    if (hands.some((cards,i) => cards.length !== 2 + Number(third[i]) || score(cards) !== result.hands[i].score)) return null;
    const final = outcome(hands);
    return final.winner === result.winner ? final : null;
  }

  function returns(bets, result) {
    let cents = 0;
    for (const [zone,amount] of Object.entries(bets)) {
      if (Object.hasOwn(result.win,zone)) cents += amount * (100 + result.win[zone]);
      else if (result.refund?.includes(zone) || result.winner === "T" && (zone === "player" || zone === "banker")) cents += amount * 100;
    }
    return cents;
  }
  return {deal,score,outcome,finalHands,returns,rates,mainZone};
})();

const BaccaratWallet = (() => {
  const remote = typeof WifiAccount !== "undefined" ? WifiAccount : null;
  const key = remote ? remote.key : "baccarat.display-profile.v1";
  const freshWallet = () => ({name:"",balance:10000,tickets:[]});
  let state = freshWallet();
  let storage;
  try { storage = window.localStorage; } catch { /* In-memory practice session. */ }
  function read() {
    const raw = storage?.getItem(key);
    if (remote) {
      const local = raw ? JSON.parse(raw) : storage ? {} : structuredClone(state);
      return {tickets:local.tickets ?? [],...remote.profile};
    }
    if (!raw) return storage ? freshWallet() : structuredClone(state);
    const profile = JSON.parse(raw);
    if (typeof profile.name !== "string" || !(profile.balance === null ||
        Number.isSafeInteger(Math.round(profile.balance * 100)) && typeof profile.balance === "number" && profile.balance >= 0)) {
      throw new Error("Hồ sơ chip không hợp lệ");
    }
    return {...profile,tickets:profile.tickets ?? []};
  }
  function publish(next) {
    state = next;
    window.dispatchEvent(new Event("baccarat-wallet-change"));
  }
  let pending = Promise.resolve();
  function change(action, operation) {
    const run = async () => {
      const next = read();
      if (!action(next)) return false;
      if (remote) {
        await remote.commit(operation);
        // The publisher owns both practice reservations and withdrawal history.
        // Only live table tickets have a per-device copy.
        if (operation.kind === "withdraw" || operation.practice) return true;
        Object.assign(next,remote.profile);
      }
      const complete = next.tickets.filter(ticket => ticket.receipt).slice(-128);
      next.tickets = next.tickets.filter(ticket => !ticket.receipt || complete.includes(ticket));
      const local = remote ? {tickets:next.tickets} : next;
      storage?.setItem(key,JSON.stringify(local));
      publish(next);
      return true;
    };
    if (navigator.locks) return navigator.locks.request(key,run);
    const result = pending.then(run);
    pending = result.catch(()=>{});
    return result;
  }
  try { state = read(); } catch { /* Keep the display usable when storage cannot be read. */ }
  if (remote) addEventListener("wifi-profile-change",()=>publish({...state,...remote.profile}));
  addEventListener("storage",event => {
    if (event.key === key || event.key === null) publish(read());
  });

  const total = bets => Object.values(bets).reduce((a,b) => a+b,0);
  function opposingBetMessage(added, existing = {}) {
    if (added.player > 0 && (existing.banker > 0 || added.banker > 0) ||
        added.banker > 0 && existing.player > 0) {
      return "Không thể cược hai cửa đối nghịch";
    }
    return "";
  }

  function place(account, round, bets) {
    const stake = total(bets);
    let ticket = account.tickets.find(t => t.id === round.id);
    if (ticket?.receipt) throw new Error("Ván này đã được quyết toán");
    const conflict = opposingBetMessage(bets, ticket?.bets);
    if (conflict) throw new Error(conflict);
    // The mobile practice board caps each zone, live tables cap the whole slip.
    if (round.practice) {
      if (Object.entries(bets).some(([zone,n]) => n + (ticket?.bets[zone] ?? 0) > 1000000)) {
        throw new Error("Vượt giới hạn của ô");
      }
    } else if (stake + total(ticket?.bets ?? {}) > 1000000) throw new Error("Giới hạn 1,000,000 chip");
    const finite = account.balance !== null;
    if (finite) {
      const cents = Math.round(account.balance * 100);
      if (stake * 100 > cents) throw new Error("Số dư không đủ để xác nhận cược");
      account.balance = (cents - stake * 100) / 100;
    }
    if (!ticket) {
      ticket = {...round,bets:{},funded:{}};
      account.tickets.push(ticket);
    }
    for (const [zone,n] of Object.entries(bets)) {
      ticket.bets[zone] = (ticket.bets[zone] || 0) + n;
      if (finite) ticket.funded[zone] = (ticket.funded[zone] || 0) + n;
    }
    return ticket;
  }

  function settle(account, ticket, result) {
    if (ticket.receipt) return false;
    const finite = account.balance !== null;
    const paid = BaccaratSettlement.returns(finite ? ticket.funded : ticket.bets,result);
    if (finite) account.balance = (Math.round(account.balance * 100) + paid) / 100;
    ticket.receipt = {paid:paid / 100,winner:result.winner,refunded:Boolean(result.refund?.length)};
    return true;
  }
  return {get state(){return state;},change,place,settle,opposingBetMessage};
})();
