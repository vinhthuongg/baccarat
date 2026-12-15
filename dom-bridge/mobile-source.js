"use strict";

// Installed in the chosen game frame only. Throttle rapid crowd totals, keep a heartbeat
// when the clock is stationary, and never send a backlog after a slow worker response.
(() => {
  globalThis.stopBaccaratReader?.();
  const id = chrome.runtime.id + "." + crypto.randomUUID();
  let stopped = false, busy = false, timer, last, sent = 0;

  function stop() {
    stopped = true;
    clearInterval(timer);
    removeEventListener("pagehide", end);
    if (globalThis.stopBaccaratReader === stop) delete globalThis.stopBaccaratReader;
  }
  function publish(data, now) {
    const handle = JSON.stringify(["baccarat-mobile/1", id, now, data]);
    return chrome.runtime.sendMessage({type:"dom-snapshot", handle});
  }
  function end() {
    stop();
    publish(null, Date.now()).catch(() => {});
  }
  async function update() {
    if (busy || stopped) return;
    busy = true;
    try {
      const data = readMobileBaccarat(document);
      const now = Date.now(), signature = JSON.stringify(data);
      if (last === signature && now - sent < 2000) return true;
      last = signature;
      sent = now;
      if (await publish(data, now)) return true;
    } catch { /* The source navigated or the extension was reloaded. */ }
    finally { busy = false; }
    stop();
    return false;
  }
  globalThis.stopBaccaratReader = stop;
  addEventListener("pagehide", end, {once:true});
  timer = setInterval(update, 200);
  return update();
})();
