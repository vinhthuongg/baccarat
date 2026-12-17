"use strict";

// Only loaded by the two pages behind the random Wi-Fi session link.
const WifiAccount = (() => {
  const token = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,"0")).join("");
  const key = "baccarat.wifi." + location.pathname.split("/")[1];
  let client = token(), connected = false, loading = false;
  function connection(online, changed = false) {
    const update = connected !== online || changed;
    connected = online;
    const warning = document.getElementById("wifi-wallet-status");
    if (online) warning?.remove();
    else if (!warning && document.body) {
      const message = document.createElement("p");
      message.id = "wifi-wallet-status";
      message.setAttribute("role","status");
      message.textContent = "Đang kết nối lại với máy phát. Nếu phiên đã đổi, hãy quét mã mới.";
      document.body.append(message);
    }
    if (update) window.dispatchEvent(new Event("wifi-profile-change"));
  }
  let profile = {balance:0, name:"", homeName:"", version:-1, streaming:false, history:0, withdrawals:[]};
  let loadedHistory = 0, readingHistory = false;
  // Persist only final decisions for existing practice rounds. The original
  // request id survives reloads so a lost reply never pays the same ticket twice.
  const settlements = new Map();
  const settlementKey = key + ".settle.";
  function persistSettlement(op, save) {
    if (op.kind !== "settle" || !op.practice) return;
    try {
      if (save) localStorage.setItem(settlementKey+op.round,JSON.stringify({op,until:Date.now()+600000}));
      else localStorage.removeItem(settlementKey+op.round);
    } catch { /* The in-memory queue still covers a temporary outage. */ }
  }
  try {
    client = localStorage.getItem(key+".client") || client;
    localStorage.setItem(key+".client",client);
    for (const name of Object.keys(localStorage)) {
      if (!name.startsWith(settlementKey)) continue;
      const {op,until} = JSON.parse(localStorage.getItem(name));
      if (until > Date.now() && op?.kind === "settle" && op.practice === true &&
          name === settlementKey+op.round) settlements.set(op.round,op);
      else localStorage.removeItem(name);
    }
  } catch { /* Ephemeral client for restricted browsers. */ }
  function receive(next) {
    if (!next || !Number.isSafeInteger(next.version) || !Number.isSafeInteger(next.history)) throw Error();
    if (next.version < profile.version) return;
    const changed = next.version > profile.version;
    if (changed) profile = {...next,withdrawals:profile.withdrawals};
    connection(true,changed);
    readHistory();
  }
  // Only swap the list when all pages belong to the same revision. A dropped
  // page leaves the previous list intact and the next profile poll retries.
  async function readHistory() {
    const {history} = profile;
    if (readingHistory || history === loadedHistory) return;
    readingHistory = true;
    try {
      const withdrawals = [];
      let offset = 0;
      while (history && offset !== null) {
        const reply = await request({kind:"history",history,offset});
        if (history !== profile.history || !reply?.ok) return;
        withdrawals.push(...reply.rows);
        offset = reply.next;
      }
      loadedHistory = history;
      profile = {...profile,withdrawals};
      window.dispatchEvent(new Event("wifi-profile-change"));
    } finally {
      readingHistory = false;
      if (history !== profile.history) readHistory();
    }
  }
  async function fetchJson(path,options,timeout) {
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(),timeout);
    try {
      const response = await fetch(path,{...options,cache:"no-store",signal:controller.signal});
      if (!response.ok) throw Error();
      return await response.json();
    } finally { clearTimeout(timer); }
  }
  let retryAt = 0, failures = 0;
  async function refresh() {
    if (loading) return;
    loading = true;
    try {
      // A LAN can be reachable even if the phone reports no internet access.
      receive(await fetchJson("profile",{},4000));
      retryAt = failures = 0;
      // Finish only rounds already confirmed on the host. Never retry a new
      // withdrawal or a new wager just because the connection came back.
      for (const operation of settlements.values()) {
        const reply = await request(operation);
        if (!reply) break;
        settlements.delete(operation.round);
        persistSettlement(operation,false);
        if (reply.profile) receive(reply.profile);
      }
    } catch {
      retryAt = Date.now() + Math.min(5000,800 * ++failures);
      connection(false);
    } finally { loading = false; }
  }
  async function request(operation) {
    const body = JSON.stringify({request:token(),...operation,client});
    // A lost reply must not turn a retry into a second charge.
    for (let attempt=0; attempt<2; attempt++) {
      try {
        return await fetchJson("wallet",{method:"POST",headers:{"X-Baccarat-Wallet":"1"},body,keepalive:true},8500);
      } catch { /* Retry with the original request id. */ }
    }
  }
  async function commit(operation) {
    if (!operation) throw Error("Thao tác ví không hợp lệ.");
    const op = {...operation,request:token()};
    persistSettlement(op,true);
    const reply = connected && await request(op);
    if (!reply) {
      if (op.practice && op.kind === "settle") settlements.set(op.round,op);
      connection(false);
      throw Error("Chưa nhận được xác nhận từ máy phát.");
    }
    persistSettlement(op,false);
    receive(reply.profile);
    if (!reply.ok) throw Error("Số dư không đủ hoặc thao tác không còn hợp lệ.");
  }
  const ready = refresh();
  setInterval(()=>{ if (Date.now() >= retryAt) refresh(); },800);
  window.addEventListener("pageshow",refresh);
  window.addEventListener("online",refresh);
  window.addEventListener("offline",()=>{
    retryAt = Date.now()+1500;
    connection(false);
  });
  document.addEventListener("visibilitychange",()=>{ if (!document.hidden) refresh(); });
  return {key,ready,refresh,commit,
    get profile(){return profile;},get connected(){return connected;},
    get historyPending(){return loadedHistory !== profile.history;}};
})();
