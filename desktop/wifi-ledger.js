"use strict";

// The Tool owns the simulated wallet. Guests can request specific operations,
// never an absolute balance, a name change or a credit amount.
function createWifiLedger(session, post, source, failed) {
  const prefix = "wifi:" + session.id + ":";
  let closed = false, version = 0, sending = Promise.resolve(), board, expires = 0;
  const results = new Map();
  const seen = new Map();
  const isToken = value => typeof value === "string" && /^[a-f0-9]{32}$/.test(value);
  let history = 0, lastRecords = "[]";
  function snapshot() {
    const {name,homeName,balance} = BaccaratWallet.state;
    return {name:name.slice(0,40),homeName:typeof homeName === "string" ? homeName.slice(0,40) : "",
      balance,version,history,streaming:Boolean(source())};
  }
  function publish() {
    version++;
    const records = BaccaratWallet.state.withdrawals;
    const serialized = JSON.stringify(Array.isArray(records) ? records : []);
    if (lastRecords !== serialized) {
      lastRecords = serialized;
      history = serialized === "[]" ? 0 : version;
    }
    const body = JSON.stringify(snapshot());
    sending = sending.then(async () => {
      if (!closed && !(await post(session,"profile",body)).ok) throw Error();
    }).catch(() => { if (!closed) failed(); });
    return sending;
  }
  // The regular profile poll and each wallet reply must stay under 2048 bytes.
  // A concurrent withdrawal invalidates earlier pages, so a reader never
  // splices together two revisions of the simulated account history.
  function historyPage(op, rules) {
    const offset = op.offset;
    const records = BaccaratWallet.state.withdrawals;
    if (!Array.isArray(records) || op.history !== history ||
        !Number.isSafeInteger(offset) || offset < 0 || offset >= records.length) return {ok:false};
    const end = offset + 12;
    const rows = records.slice(offset,end).filter(rules.validWithdrawal)
      .map(({at,amount,method,account,afterCents,code}) => ({
        at,amount,method,account,afterCents,code:rules.validWithdrawalCode(code) ? code : ""
      }));
    return {ok:true,rows,next:end < records.length ? end : null};
  }
  function roundId(frame) {
    const code = frame.tableName?.trim().match(/^(?:Baccarat\s+)?(C?\d{1,3})$/i)?.[1].toUpperCase();
    const label = frame.shoeRound?.trim() || "";
    const match = label.normalize("NFC").replace(/^(?:Trò\s+chơi|Game)(?:\s*:\s*|\s+)/iu,"")
      .match(/^#?(\d{1,12})\s*[/#-]\s*(\d{1,5})$/);
    return JSON.stringify(["mobile",frame.sourceId,code,...(match ? match.slice(1) : [label])]);
  }
  function frame(next) {
    board = next;
    if (!next) return;
    expires = performance.now() + next.remaining;
    const display = BaccaratWagers.source(next);
    if (display.phase !== "reveal") return;
    const key = roundId(next);
    results.set(key,display);
    if (results.size > 20) results.delete(results.keys().next().value);
    if (BaccaratWallet.state.tickets.some(t => t.group === prefix && t.round === key && !t.receipt)) {
      BaccaratWallet.change(account => {
        let changed = false;
        for (const t of account.tickets) {
          if (t.group !== prefix || t.round !== key || t.receipt) continue;
          const result = BaccaratWagers.sourceOutcome(display,t.bets);
          if (result) changed = BaccaratWallet.settle(account,t,result) || changed;
        }
        return changed;
      }).catch(failed);
    }
  }
  function change(account, op, rules) {
    if (closed || !isToken(op.client)) return false;
    if (op.kind === "withdraw") {
      return rules.debitWithdrawal(account,op.amount,op.method,op.account);
    }
    // A local practice hand can run independently of any shared live table.
    // Its token cannot match a live round ID, which is a serialized array.
    const practice = op.practice === true;
    if (practice ? !isToken(op.round) : !source()?.stream ||
        typeof op.round !== "string" || !op.round || op.round.length > 240) return false;
    const id = prefix + op.client + ":" + op.round;
    const ticket = account.tickets.find(t => t.id === id);
    if (op.kind === "bet") {
      const mask = practice ? BaccaratWagers.all : BaccaratWagers.source(board).mask;
      if (!practice && (!board || roundId(board) !== op.round || performance.now() >= expires)) return false;
      const entries = Object.entries(op.bets || {});
      if (!entries.length || entries.some(([zone,n]) => !(mask & BaccaratWagers.bits.get(zone)) ||
          !Number.isSafeInteger(n) || n < 1 || n > 1000000)) return false;
      BaccaratWallet.place(account,{id,mode:"wifi",practice,group:prefix,round:op.round,expiresAt:Date.now()+600000},op.bets);
      return true;
    }
    if (op.kind !== "settle" || !ticket) return false;
    if (ticket.receipt) return true;
    const display = results.get(op.round);
    let outcome = display && BaccaratWagers.sourceOutcome(display,ticket.bets);
    if (practice && op.result) {
      const {hands} = op.result;
      if (!Array.isArray(hands) || hands.length !== 2 || hands.some(hand =>
          !Array.isArray(hand?.cards) || hand.cards.some(card => typeof card !== "string" ||
            !/^(?:[A2-9JQK]|10)[♣♦♥♠]$/.test(card)))) return false;
      outcome = BaccaratSettlement.finalHands(op.result);
    }
    if (!outcome && op.refund && (practice || !board || roundId(board) !== op.round)) {
      outcome = {winner:null,win:{},refund:Object.keys(ticket.bets)};
    }
    return !!outcome && BaccaratWallet.settle(account,ticket,outcome);
  }
  async function handle(raw) {
    let op;
    try {
      op = JSON.parse(raw);
      if (!isToken(op.request) || !isToken(op.client)) return {ok:false};
      const key = op.client + ":" + op.request;
      if (seen.has(key)) return {ok:seen.get(key),profile:snapshot()};
      const rules = op.kind === "withdraw" || op.kind === "history" ?
        await import("/mobile/src/withdrawal-record.js") : null;
      if (op.kind === "history") return historyPage(op,rules);
      const ok = await BaccaratWallet.change(account => change(account,op,rules));
      const answer = {ok,profile:snapshot()};
      seen.set(key,ok);
      if (seen.size > 256) seen.delete(seen.keys().next().value);
      return answer;
    } catch { return {ok:false,profile:snapshot()}; }
  }
  async function serve() {
    try {
      while (!closed) {
        const response = await post(session,"next");
        if (!response.ok) throw Error();
        const message = response.value;
        if (!message || closed) continue;
        const reply = await handle(message.slice(33));
        if (!closed && !(await post(session,"reply/"+message.slice(0,32),JSON.stringify(reply))).ok) throw Error();
      }
    } catch { if (!closed) failed(); }
  }
  window.addEventListener("baccarat-wallet-change",publish);
  serve();
  return {
    frame, publish,
    close() {
      closed = true;
      window.removeEventListener("baccarat-wallet-change",publish);
      BaccaratWallet.change(account => {
        const pending = account.tickets.filter(t => t.group === prefix && !t.receipt);
        for (const t of pending) BaccaratWallet.settle(account,t,{winner:null,win:{},refund:Object.keys(t.bets)});
        return pending.length > 0;
      }).catch(()=>{});
    }
  };
}
