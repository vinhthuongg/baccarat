"use strict";

const studioDom = (() => {
  const now = () => performance.timeOrigin + performance.now();
  let unsubscribe;
  let track = null, session = null, entries = [], current = null, showingReveal = false;
  let enabled = true, direct = true, cursor = null, delayMs = 0;
  let timer, scheduled = null;
  const notices = new Map();
  function noticeFor(source,ref) {
    if (!ref) return null;
    const sequence = Array.isArray(ref) ? ref[0] : ref;
    const key = source + "/" + sequence;
    let item = notices.get(key);
    if (!item) {
      item = {key,value:null};
      notices.set(key,item);
      if (notices.size > 256) notices.delete(notices.keys().next().value);
    }
    if (Array.isArray(ref)) item.value = {kind:ref[1],text:ref[2]};
    else if (!item.value && !item.loading && globalThis.chrome?.runtime?.sendMessage) {
      item.loading = true;
      chrome.runtime.sendMessage(source.split(".")[0],{type:"game-message",source,sequence},value => {
        item.loading = false;
        if (chrome.runtime.lastError || typeof value?.text !== "string" || typeof value.kind !== "string") return;
        item.value = value;
        if (active() && current?.notice === item) notify();
      });
    }
    return item;
  }
  const active = () => Boolean(enabled && track);
  const notify = () => window.dispatchEvent(new Event("studio-dom-change"));

  function schedule(deadline) {
    if (deadline === scheduled) return;
    clearTimeout(timer);
    scheduled = deadline;
    if (deadline !== null) timer = setTimeout(() => {
      scheduled = null;
      if (active() && direct) showAt(Infinity);
    }, Math.max(0, Math.ceil(deadline - now())));
  }

  function showAt(time) {
    cursor = time;
    if (!active()) { schedule(null); return; }
    let lo = 0, hi = entries.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (time !== null && entries[mid].time <= time) lo = mid + 1;
      else hi = mid;
    }
    const next = entries[lo - 1] || null;
    // If capture stalls before the last tick, expire the open phase at the
    // latest possible end of this countdown, on the displayed video clock.
    const deadline = next?.seconds > 0
      ? (next.finalSecond == null ? next.time + next.seconds * 1000 : next.finalSecond + 1000) : null;
    const expired = deadline !== null && (direct ? now() : time) >= deadline;
    // Delayed mode advances only when the corresponding video frame is drawn.
    schedule(direct && !expired ? deadline : null);
    if (next !== current || expired !== showingReveal) {
      current = next;
      showingReveal = expired;
      notify();
    }
  }

  function parse(data) {
    const {boards, valid} = BaccaratWire;
    if (!Array.isArray(data)) return null;
    const [version,id,observed,found,seconds] = data;
    const legacy = version === "baccarat-dom/1";
    const withPools = version === "baccarat-dom/8";
    const withMessages = withPools || version === "baccarat-dom/7";
    const withTable = withMessages || version === "baccarat-dom/6";
    const withZones = withTable || version === "baccarat-dom/5";
    const withStatistics = withZones || version === "baccarat-dom/4";
    const withResult = withStatistics || version === "baccarat-dom/3";
    const lengths = {"baccarat-dom/1":8, "baccarat-dom/2":11, "baccarat-dom/3":12, "baccarat-dom/4":13, "baccarat-dom/5":14, "baccarat-dom/6":19, "baccarat-dom/7":20, "baccarat-dom/8":21};
    if (!Object.hasOwn(lengths,version) || data.length !== lengths[version]) return null;
    if (typeof id !== "string" || !Number.isSafeInteger(observed) || typeof found !== "boolean" ||
        !(seconds === null || Number.isInteger(seconds) && seconds >= 0 && seconds <= 999)) return null;
    const roads = data.slice(legacy ? 5 : 6, legacy ? 8 : 11)
      .map((wire,i) => withStatistics ? BaccaratWire.unpack(boards[i],wire) : wire);
    if (!roads.every((wire,i) => valid(boards[i],wire))) return null;
    const result = withResult ? data[11] : null;
    if (!BaccaratResult.valid(result)) return null;
    const statistics = withStatistics ? data[12] : null;
    if (!BaccaratStatistics.valid(statistics)) return null;
    const winningZones = withZones ? data[13] : 0;
    const validMask = mask => Number.isInteger(mask) && mask >= 0 && mask < 2 ** BaccaratResult.zones.length;
    if (!validMask(winningZones)) return null;
    const [visibleZones,openZones,waiting,tableName,shoeRound] = withTable ? data.slice(14) : [null,null,false,"",""];
    if (withTable && (!validMask(visibleZones) || !validMask(openZones) || (openZones & winningZones) ||
        ((openZones | winningZones) & ~visibleZones) || typeof waiting !== "boolean" ||
        typeof tableName !== "string" || typeof shoeRound !== "string")) return null;
    const last = session === id ? entries.at(-1) : null;
    let finalSecond = null;
    if (seconds === 1) {
      finalSecond = legacy ? last?.finalSecond ?? observed : data[5];
      if (!Number.isSafeInteger(finalSecond) || finalSecond < 0 || finalSecond > observed) return null;
    }
    const hiddenLegacyClock = legacy && seconds === null && last?.seconds != null;
    const ref = withMessages ? data[19] : 0;
    if (withMessages && (!/^[a-p]{32}\.[a-f0-9-]{36}$/.test(id) || !(Number.isSafeInteger(ref) && ref >= 0 ||
        Array.isArray(ref) && ref.length === 3 && Number.isSafeInteger(ref[0]) && ref[0]>0 &&
        typeof ref[1] === "string" && typeof ref[2] === "string"))) return null;
    const pools = withPools ? BaccaratStatistics.decodePools(data[20]) : null;
    if (withPools && !pools) return null;
    return {id,observed,found,pools,seconds:found ? (hiddenLegacyClock ? 0 : seconds) : null,finalSecond,roads,
      result:found ? BaccaratResult.decode(result) : null, statistics:found ? statistics : null, winningZones:found ? winningZones : 0,
      openZones,visibleZones,waiting,tableName,shoeRound,notice:found ? noticeFor(id,ref) : null};
  }

  function read() {
    const received = Math.round(now());
    let snapshot;
    try { snapshot = parse(JSON.parse(track?.getCaptureHandle?.()?.handle || "null")); } catch { /* Unbound tab. */ }
    if (!snapshot && session === null) return;
    const {id,observed,...state} = snapshot || {id:null,observed:received,found:false,seconds:null,finalSecond:null,roads:[]};
    const time = entries.length && session !== id ? received : Math.min(observed, received);
    enqueue({time,sourceId:id,...state});
  }

  // Shared frames already passed the tool's parser. Each viewer chooses the
  // snapshot for its own displayed video timestamp, including after a seek.
  function enqueue(frame) {
    const {time,sourceId} = frame;
    const last = entries.at(-1);
    session = sourceId;
    if (!last || time >= last.time) {
      if (last?.time === time) entries.pop();
      entries.push(frame);
    }
    const cutoff = time - maxStudioDelay - 5000;
    while (entries.length > 1 && entries[1].time < cutoff) entries.shift();
    showAt(direct ? Infinity : cursor);
  }

  function attach(next) {
    schedule(null);
    unsubscribe?.();
    unsubscribe = null;
    track = next;
    notices.clear();
    entries = []; session = current = cursor = null;
    showingReveal = false;
    if (track?.subscribe) {
      unsubscribe = track.subscribe(enqueue);
    } else if (track) {
      track.addEventListener("capturehandlechange",read);
      unsubscribe = () => track.removeEventListener("capturehandlechange",read);
      read();
    }
    notify();
  }
  return {
    attach, get active() { return active(); },
    get frame() { return current; },
    // A synthetic end of countdown is not a result. A previous winner may
    // still be present in the first open snapshot of the next round.
    get state() { return showingReveal ? {...current,seconds:0,winningZones:0,result:null} : current; },
    refreshLiveClock() {
      if (direct && scheduled !== null) showAt(Infinity);
      // If delayed playback freezes, suspend the displayed DOM until another
      // frame arrives. Never advance a stalled viewer to the live source.
      if (!direct && cursor != null && now() - cursor > delayMs + 3000) showAt(null);
    },
    get enabled() { return enabled; },
    setEnabled(value) { enabled = value; showAt(direct ? Infinity : cursor); notify(); },
    sync(ms, frameTime) {
      delayMs = ms;
      direct = !ms;
      showAt(direct ? Infinity : frameTime == null ? null : performance.timeOrigin + frameTime);
    }
  };
})();
