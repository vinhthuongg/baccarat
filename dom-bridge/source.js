"use strict";

// Runs in the extension's isolated world, in the frame chosen by the user.
(() => {
  globalThis.stopBaccaratReader?.();
  const {boards, encode} = BaccaratWire;
  const sourceView = createSourceView();
  const sourceBet = createSourceBet(sourceView);
  globalThis.baccaratSourceControls = {
    status:() => ({...sourceBet.status(),view:sourceView.status()}),
    setBet:sourceBet.configure,
    setView:sourceView.configure
  };
  const session = chrome.runtime.id + "." + crypto.randomUUID();
  // Observe hand changes, leaving the decorative win animation out of the reader.
  const zoneIds = BaccaratResult.zones.map(([,id]) => id);
  const dataSelector = ["gameMessage","countdownTime","processBar","currentGameTable","currentShoeRound","gameWinnerPlayer","gameWinnerBanker","infoStatistics1",
    ...boards.map(board => board.id)].map(id => "#" + id).join(",");
  const poolSelector = "#betLimitBtn,.info_money,.info_people,.info_bar_number";
  const selector = [dataSelector,poolSelector,"#countdown",...zoneIds.map(id => "#" + id)].join(",");
  let poolTimer;
  let finalSecond = null, hadClock = false;
  let prior, watched = [], stopped = false;
  let sending = Promise.resolve();
  let lastMessage = "", sequence = 0, messageRef = 0;
  const styleKeys = ["position","display","top","bottom","left","right","width","height","min-width","padding","margin",
    "border","border-radius","background-color","background-image","background-size","background-clip","color",
    "font-family","font-size","font-weight","line-height","text-align","align-items","justify-content","filter","animation","z-index"];
  function readMessage(el,at) {
    const p = el?.querySelector("p");
    const text = p && BaccaratResult.visible(el) && BaccaratResult.visible(p) ? p.innerText : "";
    const visible = Boolean(text.trim());
    const kind = [...(el?.classList || [])].find(c => /^message_(gray|red|fail|success|win|lose|refund)$/.test(c)) || "";
    const signature = visible ? JSON.stringify([el.className,text]) : "";
    if (lastMessage === signature) return null;
    lastMessage = signature;
    sequence++;
    messageRef = visible && !isSourceWagerNotice(text, el.className) ? sequence : 0;
    if (!visible) return {sequence,at,visible:false};
    const style = n => {
      const css = getComputedStyle(n);
      return Object.fromEntries(styleKeys.map(key => [key,css.getPropertyValue(key)]));
    };
    return {sequence,at,visible:true,kind,text,classes:el.className,box:style(el),paragraph:style(p)};
  }

  function fitLabel(text, budget) {
    let fitted = "";
    for (const char of text) {
      budget -= JSON.stringify(char).length - 2;
      if (budget < 0) break;
      fitted += char;
    }
    return fitted;
  }

  function send(data, now, notice) {
    const record = [data.length === 18 ? "baccarat-dom/8" : "baccarat-dom/7", session, now, ...data];
    if (messageRef && lastMessage) {
      const [classes,text] = JSON.parse(lastMessage);
      record[19] = [messageRef,classes,text];
    }
    // Large roads and statistics take priority over unusually long source labels.
    // Count escaped UTF-16 units, as setCaptureHandleConfig does.
    let handle = JSON.stringify(record);
    if (handle.length > 1024 && Array.isArray(record[19])) {
      record[19] = messageRef;
      handle = JSON.stringify(record);
    }
    if (handle.length > 1024 && record.length === 21) {
      record.pop();
      record[0] = "baccarat-dom/7";
      handle = JSON.stringify(record);
    }
    if (handle.length > 1024) {
      const nameSize = JSON.stringify(record[17]).length - 2, roundSize = JSON.stringify(record[18]).length - 2;
      const budget = 1024 - handle.length + nameSize + roundSize;
      record[17] = fitLabel(record[17], Math.max(Math.floor(budget / 2), budget - roundSize));
      record[18] = fitLabel(record[18], budget - (JSON.stringify(record[17]).length - 2));
      handle = JSON.stringify(record);
    }
    sending = sending.then(async () => {
      const published = await chrome.runtime.sendMessage({type:"dom-snapshot", handle,notice});
      if (!published) stop();
      return Boolean(published);
    }).catch(() => { stop(); return false; });
  }

  function read() {
    if (stopped) return;
    clearTimeout(poolTimer);
    poolTimer = null;
    sourceView.update();
    const now = Math.round(performance.timeOrigin + performance.now());
    const container = document.getElementById("countdownTime");
    const clock = container?.querySelector("p");
    const value = clock?.getClientRects().length && getComputedStyle(clock).visibility === "visible"
      ? clock.textContent.trim() : "";
    const roots = boards.map(board => document.getElementById(board.id));
    const statistics = document.getElementById("infoStatistics1");
    const messageBox = document.getElementById("gameMessage");
    const notice = readMessage(messageBox,now);
    const zoneBoxes = zoneIds.map(id => document.getElementById(id));
    const table = document.getElementById("currentGameTable"), shoe = document.getElementById("currentShoeRound");
    const countdown = document.getElementById("countdown"), status = document.getElementById("processBar");
    const label = el => BaccaratResult.visible(el) ? el.innerText.trim().replace(/\s+/g," ").slice(0,256) : "";
    watched = [container, statistics, table, shoe, countdown, status, messageBox, document.getElementById("gameInfoCard"),
      document.getElementById("gameWinnerPlayer"), document.getElementById("gameWinnerBanker"), ...roots, ...zoneBoxes].filter(Boolean);
    const found = watched.length > 0;
    hadClock = Boolean(container || (found && hadClock));
    const seconds = /^\d{1,3}$/.test(value) ? Number(value) : hadClock ? 0 : null;
    finalSecond = seconds === 1 ? finalSecond ?? now : null;
    const roads = boards.map((board,i) => BaccaratWire.pack(board,encode(board,roots[i])));
    let visibleZones = 0, openZones = 0, winningZones = 0;
    zoneBoxes.forEach((box,i) => {
      if (!BaccaratResult.visible(box)) return;
      const bit = 1 << i;
      visibleZones |= bit;
      if (box.classList.contains("mode_open")) winningZones |= bit;
      else if (!box.classList.contains("mode_none") && !box.matches(":disabled,[disabled],[aria-disabled=true]")) openZones |= bit;
    });
    const waiting = /xào\s*bài|vui lòng đợi|shuffl/i.test(label(countdown) + " " + label(status));
    const counts = BaccaratStatistics.read(statistics);
    sourceBet.update();
    const data = [found, seconds, finalSecond, ...roads, BaccaratResult.read(document), BaccaratStatistics.valid(counts) ? counts : null,
      winningZones, visibleZones, openZones, waiting, label(table), label(shoe),messageRef,
      BaccaratStatistics.pools(document,zoneBoxes)];
    const signature = JSON.stringify(data);
    if (signature === prior && !notice) return;
    prior = signature;
    send(data, now,notice);
  }

  const observer = new MutationObserver(changes => {
    let poolsChanged = false;
    const relevant = changes.some(change => {
      const el = change.target.nodeType === 1 ? change.target : change.target.parentElement;
      if (el?.closest(dataSelector)) return true;
      // Coalesce fast changes to public totals without delaying cards or the clock.
      if (el?.closest(poolSelector)) { poolsChanged = true; return false; }
      if (change.type === "attributes") return el?.matches(selector) || watched.some(root => el?.contains(root));
      return [...change.addedNodes,...change.removedNodes].some(node => node.nodeType === 1 &&
        (node.matches(selector) || node.querySelector(selector)));
    });
    if (relevant) read();
    else if (poolsChanged && !poolTimer) poolTimer = setTimeout(read, 180);
  });
  // A CSS fade can finish after the mutation that made the hand panel visible.
  function onVisibilityChange(event) {
    const el = event.target;
    if (el.closest?.("#gameMessage,#gameWinnerPlayer,#gameWinnerBanker,#infoStatistics1") ||
        watched.some(root => el.contains?.(root))) read();
  }
  function stop() {
    stopped = true;
    clearTimeout(poolTimer);
    sourceBet.stop();
    sourceView.stop();
    observer.disconnect();
    document.removeEventListener("transitionend", onVisibilityChange, true);
    document.removeEventListener("animationend", onVisibilityChange, true);
    removeEventListener("pagehide", end);
    if (globalThis.stopBaccaratReader === stop) {
      delete globalThis.stopBaccaratReader;
      delete globalThis.baccaratSourceControls;
    }
  }
  function end() {
    const at = Date.now();
    send([false,null,null,...boards.map(() => ""),null,null,0,0,0,false,"","",0], at, readMessage(null,at));
    stop();
  }
  addEventListener("pagehide", end, {once:true});
  globalThis.stopBaccaratReader = stop;
  document.addEventListener("transitionend", onVisibilityChange, true);
  document.addEventListener("animationend", onVisibilityChange, true);
  observer.observe(document.documentElement, {subtree:true, childList:true, characterData:true,
    attributes:true, attributeFilter:["id", "class", "style", "hidden", "disabled", "aria-disabled"]});
  read();
  return sending;
})();
