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
      message.textContent = "Mất kết nối ví chung. Hãy kiểm tra Wi-Fi hoặc quét lại mã.";
      document.body.append(message);
    }
    if (update) window.dispatchEvent(new Event("wifi-profile-change"));
  }
  let profile = {balance:0, name:"", homeName:"", version:-1, streaming:false};
  try {
    client = localStorage.getItem(key+".client") || client;
    localStorage.setItem(key+".client",client);
  } catch { /* Ephemeral client for restricted browsers. */ }
  function receive(next) {
    if (!next || !Number.isSafeInteger(next.version)) return;
    const changed = next.version > profile.version;
    if (changed) profile = next;
    connection(true,changed);
  }
  async function refresh() {
    if (loading) return;
    loading = true;
    try {
      const result = await fetch("profile",{cache:"no-store",signal:AbortSignal.timeout?.(4000)});
      if (!result.ok) throw Error();
      receive(await result.json());
    } catch {
      connection(false);
    } finally { loading = false; }
  }
  async function commit(operation) {
    if (!operation || !connected) throw Error("Chưa kết nối với ví trên máy phát.");
    const body = JSON.stringify({...operation,client,request:token()});
    let reply;
    // A lost reply must not turn a retry into a second charge.
    for (let attempt=0; attempt<2; attempt++) {
      try {
        const result = await fetch("wallet",{method:"POST",headers:{"X-Baccarat-Wallet":"1"},
          cache:"no-store",body,keepalive:true,signal:AbortSignal.timeout?.(8500)});
        if (result.ok) { reply = await result.json(); break; }
      } catch { /* Retry with the original request id. */ }
    }
    if (!reply) {
      connection(false);
      throw Error("Chưa nhận được xác nhận từ máy phát.");
    }
    receive(reply.profile);
    if (!reply.ok) throw Error("Số dư không đủ hoặc thao tác không còn hợp lệ.");
  }
  refresh();
  setInterval(refresh,800);
  window.addEventListener("pageshow",refresh);
  document.addEventListener("visibilitychange",refresh);
  return {key,commit,get profile(){return profile;},get connected(){return connected;}};
})();
