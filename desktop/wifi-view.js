import {mountTable,tableForRoute} from "./src/table/table.js?v=30";

const dialog = document.getElementById("details");
dialog.querySelector("button").onclick = () => dialog.close();
function panel(title,html) {
  dialog.className = "mt-panel";
  document.getElementById("detail-title").textContent = title;
  document.getElementById("detail-content").innerHTML = html;
  dialog.showModal();
}

// Each binary record has a big-endian size, a line of JSON and one JPEG.
// Empty records keep the connection alive while the delay buffer fills.
async function readPackets(response, receive, signal) {
  const reader = response.body.getReader();
  let pending = new Uint8Array(0);
  try {
    while (!signal.aborted) {
      const {done,value} = await reader.read();
      if (done) break;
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
        receive(bytes.subarray(offset,offset+size));
        offset += size;
      }
      pending = bytes.slice(offset);
    }
  } finally { await reader.cancel().catch(()=>{}); }
}

async function decode(jpeg) {
  if (typeof createImageBitmap === "function") return createImageBitmap(jpeg);
  const image = new Image();
  image.src = URL.createObjectURL(jpeg);
  try { await image.decode(); return image; }
  finally { URL.revokeObjectURL(image.src); }
}

window.mountMobileStudio = (stage, {onFrame,onMode,onProfile}) => {
  const canvas = document.createElement("canvas");
  stage.classList.add("with-stream");
  canvas.width = 860;
  canvas.height = 596;
  stage.prepend(canvas);
  const ctx = canvas.getContext("2d",{alpha:false});
  const decoder = new TextDecoder();
  let current, lastPacket, lastVideo, deadline, mode, fetching, closed = false;
  let pending, painting = false, retry, errorCount = 0;
  const profile = () => onProfile(BaccaratWallet.state.name || "Khách",BaccaratWallet.state.balance);
  function show(board, reason) {
    current = board;
    deadline = board?.seconds > 0 ? performance.now()+board.remaining : Infinity;
    onFrame(board,reason,BaccaratWagers.source(board));
  }
  function refreshClock() {
    if (closed) return;
    const now = performance.now();
    if (now-lastPacket > 4500) fetching?.abort();
    if (mode !== "live" || !current) return;
    if (now-lastVideo > 2500) show(null,"Chờ hình từ máy phát…");
    else if (now >= deadline) show({...current,seconds:0,result:null,winningZones:0});
  }
  function switchMode(next) {
    if (mode === next) return;
    mode = next;
    onMode(mode,{wallet:BaccaratWallet,wagers:BaccaratWagers,refreshClock});
    profile();
  }
  function waiting(reason) {
    current = pending = null;
    ctx.clearRect(0,0,canvas.width,canvas.height);
    if (mode === "file") switchMode("stopped");
    if (mode !== "live") switchMode("live");
    show(null,reason);
  }
  async function paint() {
    if (painting) return;
    painting = true;
    try {
      while (pending && !closed) {
        const {packet,connection} = pending;
        pending = null;
        const split = packet.indexOf(10);
        if (split <= 0) throw Error("Missing frame metadata");
        const {file,edge,board} = JSON.parse(decoder.decode(packet.subarray(0,split)));
        const image = await decode(new Blob([packet.subarray(split+1)],{type:"image/jpeg"}));
        try {
          if (closed || fetching !== connection || connection.signal.aborted) continue;
          ctx.drawImage(image,0,0,canvas.width,canvas.height);
          stage.style.setProperty("--felt-end",Math.floor(edge*100)+"%");
          lastVideo = performance.now();
          errorCount = 0;
          switchMode(file ? "file" : "live");
          if (!file && (!current || !board || current.time !== board.time ||
              current.sourceId !== board.sourceId || current.seconds !== board.seconds)) {
            show(board,"Đang chờ dữ liệu bàn");
          }
          refreshClock();
        } finally { image.close?.(); }
      }
    } catch { fetching?.abort(); }
    finally { painting = false; }
  }
  async function connect() {
    clearTimeout(retry);
    fetching?.abort();
    const connection = fetching = new AbortController();
    const {signal} = connection;
    lastPacket = performance.now();
    try {
      const response = await fetch("watch",{signal,cache:"no-store"});
      if (!response.ok) throw Error("Offline");
      await readPackets(response,packet => {
        if (closed || signal.aborted) return;
        lastPacket = performance.now();
        if (!packet.length) return;
        pending = {packet,connection};
        paint();
      },signal);
    } catch { /* Keep the table locked while reconnecting. */ }
    if (closed || fetching !== connection) return;
    connection.abort();
    errorCount++;
    waiting(errorCount > 2 ? "Luồng đã ngắt. Hãy quét lại mã QR." : "Đang kết nối lại…");
    retry = setTimeout(connect,Math.min(10000,1000*errorCount));
  }
  const timer = setInterval(refreshClock,250);
  const resume = () => { if (!document.hidden && performance.now()-lastPacket > 2500) connect(); };
  document.addEventListener("visibilitychange",resume);
  window.addEventListener("baccarat-wallet-change",profile);
  waiting("Đang chờ hình từ máy phát…");
  connect();
  return () => {
    closed = true;
    clearInterval(timer);
    clearTimeout(retry);
    fetching?.abort();
    pending = null;
    window.removeEventListener("baccarat-wallet-change",profile);
    document.removeEventListener("visibilitychange",resume);
  };
};

const page = document.getElementById("page");
const unmount = mountTable(page,tableForRoute("sexy/baccarat-c06"),panel);
for (const button of page.querySelectorAll("[data-action=leaveTable]")) button.hidden = true;
page.querySelector("[data-cmd=menu]").onclick = event => {
  event.stopPropagation();
  panel("Bàn qua Wi-Fi",`<p>Video do máy tính cùng mạng phát. Chip mô phỏng dùng chung ví với máy phát. Nếu liên kết thay đổi, hãy quét mã QR mới.</p>
    <nav class="wifi-wallet"><a href="mobile#hot">Trang chủ V79</a><a href="mobile#withdraw">Rút tiền</a></nav>`);
};
window.addEventListener("pagehide",event => { if (!event.persisted) unmount(); });
