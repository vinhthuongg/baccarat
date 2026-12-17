// Stop accepting live bets promptly even when a slow connection is still
// delivering bytes. Empty packets are valid while the host buffers a delay.
const frameLimit = 2500;
const idleLimit = 12000;

// Each binary record has a big-endian size, a line of JSON and one JPEG.
// Empty records keep the connection alive while the delay buffer fills.
async function readPackets(response, connection, receive) {
  const reader = response.body.getReader();
  const {signal} = connection.controller;
  let pending = new Uint8Array(0);
  let started;
  try {
    while (!signal.aborted) {
      const {done,value} = await reader.read();
      if (done || signal.aborted) break;
      if (!value.length) continue;
      connection.lastByte = performance.now();
      if (!pending.length) started = connection.lastByte;
      const bytes = new Uint8Array(pending.length + value.length);
      bytes.set(pending);
      bytes.set(value,pending.length);
      const view = new DataView(bytes.buffer);
      let offset = 0;
      while (offset+4 <= bytes.length) {
        const size = view.getUint32(offset);
        if (size > 1024*1024) throw Error("Invalid packet size");
        if (offset+4+size > bytes.length) break;
        offset += 4;
        if (size) receive(bytes.subarray(offset,offset+size),started);
        started = connection.lastByte;
        offset += size;
      }
      pending = bytes.slice(offset);
    }
  } finally { await reader.cancel().catch(()=>{}); }
}

async function decode(jpeg) {
  if (typeof createImageBitmap === "function") {
    try { return await createImageBitmap(jpeg); }
    catch { /* Some phones can decode this JPEG only through an image element. */ }
  }
  const image = new Image();
  image.src = URL.createObjectURL(jpeg);
  try { await image.decode(); return image; }
  finally { URL.revokeObjectURL(image.src); }
}

export function mountWifiStudio(stage, {onFrame,onMode,onProfile}) {
  const canvas = document.createElement("canvas");
  stage.classList.add("with-stream");
  canvas.width = 860;
  canvas.height = 596;
  stage.prepend(canvas);
  const ctx = canvas.getContext("2d",{alpha:false});
  const decoder = new TextDecoder();
  let current, lastVideo, deadline, mode, active, closed = false;
  let retry, hiddenAt, errorCount = 0;
  const profile = () => onProfile(BaccaratWallet.state.name || "Khách",BaccaratWallet.state.balance);
  function show(board, reason, started) {
    current = board;
    deadline = board?.seconds > 0 ? started + board.remaining : Infinity;
    onFrame(board,reason,BaccaratWagers.source(board));
  }
  function refreshClock() {
    if (closed) return;
    const now = performance.now();
    if (active && (now-active.lastByte > idleLimit ||
        (active.decodingSince != null && now-active.decodingSince > idleLimit))) {
      disconnected(active);
    }
    if (lastVideo != null && now-lastVideo > frameLimit) {
      lastVideo = undefined;
      ctx.clearRect(0,0,canvas.width,canvas.height);
      if (mode === "live") show(null,"Chờ hình từ máy phát…");
      else {
        // The file playback's practice round is independent of the video.
        ctx.fillStyle = "#fff";
        ctx.textAlign = "center";
        ctx.font = "28px sans-serif";
        ctx.fillText("Chờ hình từ máy phát…",canvas.width/2,canvas.height/2);
      }
    }
    if (mode !== "live" || !current) return;
    if (now >= deadline) show({...current,seconds:0,result:null,winningZones:0});
  }
  function switchMode(next) {
    if (mode === next) return;
    mode = next;
    onMode(mode,{wallet:BaccaratWallet,wagers:BaccaratWagers,refreshClock});
    profile();
  }
  async function paint(connection) {
    if (connection.painting) return;
    connection.painting = true;
    try {
      while (active === connection && connection.pending) {
        const {packet,started} = connection.pending;
        connection.pending = null;
        let image, metadata;
        try {
          const split = packet.indexOf(10);
          if (split <= 0) continue;
          metadata = JSON.parse(decoder.decode(packet.subarray(0,split)));
          if (!metadata) continue;
          connection.decodingSince = performance.now();
          image = await decode(new Blob([packet.subarray(split+1)],{type:"image/jpeg"}));
          if (active !== connection || performance.now()-started > frameLimit) continue;
          ctx.drawImage(image,0,0,canvas.width,canvas.height);
        } catch {
          // A bad record does not invalidate the stream's next frame.
          continue;
        } finally {
          connection.decodingSince = undefined;
          image?.close?.();
        }
        const {file,edge,board} = metadata;
        stage.style.setProperty("--felt-end",Math.floor(edge*100)+"%");
        lastVideo = started;
        errorCount = 0;
        switchMode(file ? "file" : "live");
        if (!file) {
          // Time spent receiving and decoding the image is not extra betting time.
          const next = board?.seconds > 0 && !(started+board.remaining > performance.now())
            ? {...board,seconds:0,result:null,winningZones:0} : board;
          if (!current || !next || current.time !== next.time ||
              current.sourceId !== next.sourceId || current.seconds !== next.seconds) {
            show(next,"Đang chờ dữ liệu bàn",started);
          }
        }
        refreshClock();
      }
    } finally { connection.painting = false; }
  }
  function stopReading() {
    const previous = active;
    active = null;
    if (previous) {
      previous.pending = null;
      previous.controller.abort();
    }
  }
  function disconnected(connection) {
    if (closed || active !== connection) return;
    stopReading();
    if (mode === "live") show(null,"Đang kết nối lại…");
    errorCount++;
    retry = setTimeout(connect,Math.min(5000,500*errorCount));
  }
  async function connect() {
    if (closed) return;
    clearTimeout(retry);
    stopReading();
    const connection = active = {controller:new AbortController(),lastByte:performance.now()};
    const {signal} = connection.controller;
    try {
      const response = await fetch("watch",{signal,cache:"no-store"});
      if (!response.ok) throw Error("Offline");
      await readPackets(response,connection,(packet,started) => {
        if (active !== connection) return;
        connection.pending = {packet,started};
        paint(connection);
      });
    } catch { /* Keep the table locked while reconnecting. */ }
    disconnected(connection);
  }
  const timer = setInterval(refreshClock,250);
  function resume(event) {
    if (document.hidden) {
      hiddenAt ??= Date.now();
      return;
    }
    const slept = hiddenAt != null && Date.now()-hiddenAt > frameLimit;
    hiddenAt = undefined;
    if (event.type === "online" || event.persisted || slept || !active ||
        performance.now()-active.lastByte > frameLimit) {
      if (mode === "live") show(null,"Đang kết nối lại…");
      connect();
    }
  }
  document.addEventListener("visibilitychange",resume);
  window.addEventListener("pageshow",resume);
  window.addEventListener("online",resume);
  window.addEventListener("baccarat-wallet-change",profile);
  switchMode("live");
  show(null,"Đang chờ hình từ máy phát…");
  connect();
  return () => {
    closed = true;
    clearInterval(timer);
    clearTimeout(retry);
    stopReading();
    window.removeEventListener("baccarat-wallet-change",profile);
    window.removeEventListener("online",resume);
    window.removeEventListener("pageshow",resume);
    document.removeEventListener("visibilitychange",resume);
    canvas.remove();
    stage.classList.remove("with-stream");
    stage.style.removeProperty("--felt-end");
  };
}
