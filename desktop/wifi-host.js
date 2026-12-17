"use strict";

function wifiQr(canvas, url) {
  const code = new WifiQRCode(0, 0); // medium error correction
  code.addData(url);
  code.make();
  const n = code.getModuleCount(), scale = 6;
  canvas.width = canvas.height = (n+8)*scale;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle = "#102238";
  for (let row=0; row<n; ++row) for (let col=0; col<n; ++col) {
    if (code.isDark(row,col)) ctx.fillRect((col+4)*scale,(row+4)*scale,scale,scale);
  }
}

// Only publish the framed Mobile video and public table fields. The extension
// handle, notices, profile, tickets and file name stay inside the Tool.
function wifiEncoder(source, delay, framing, publish, failed) {
  const canvas = document.createElement("canvas");
  canvas.width = 860;
  canvas.height = 596;
  const ctx = canvas.getContext("2d", {alpha:false});
  const cropFor = createMobileCrop();
  const video = document.createElement("video");
  video.muted = video.playsInline = true;
  const track = source.stream?.getVideoTracks()[0].clone();
  const url = source.file && URL.createObjectURL(source.file);
  if (track) video.srcObject = new MediaStream([track]);
  else { video.src = url; video.loop = true; }
  const queue = [];
  let closed = false, encoding = false, sending = false, reader, bytes = 0;
  let sampled = -Infinity, measured = -Infinity, preview, frame, lastSource, publicId;
  function publicBoard(now) {
    const state = studioDom.state;
    if (!track || !state?.found) return null;
    const {sourceId,time,seconds,finalSecond,found,roads,statistics,result,winningZones,
      visibleZones,openZones,waiting,tableName,shoeRound,pools} = state;
    if (lastSource !== sourceId) {
      lastSource = sourceId;
      publicId = crypto.randomUUID();
    }
    const remaining = seconds > 0 ? Math.max(0,
      (finalSecond == null ? time + seconds*1000 : finalSecond + 1000) - (performance.timeOrigin + now)) : 0;
    return {sourceId:publicId,time,seconds,remaining,found,roads,statistics,result,winningZones,
      visibleZones,openZones,waiting,tableName,shoeRound,pools};
  }

  async function flush() {
    if (sending || closed) return;
    const due = performance.now() - delay();
    let latest;
    while (queue.length && queue[0].at <= due) {
      latest = queue.shift();
      bytes -= latest.jpeg.size;
    }
    if (!latest) return;
    sending = true;
    try {
      const {jpeg, board, crop} = latest;
      const meta = JSON.stringify({file:!!url, edge:crop.edge, board});
      await publish(new Blob([meta,"\n",jpeg],{type:"application/octet-stream"}),board);
      if (closed) return;
      if (delay()) {
        // A local preview decode failure must not stop the published stream.
        let image;
        try { image = await createImageBitmap(jpeg); }
        catch { return; }
        if (closed) return image.close();
        preview?.close();
        preview = image;
      } else {
        preview?.close();
        preview = null;
      }
      frame = crop;
    } catch { if (!closed) failed(); }
    finally { sending = false; }
  }

  function sample(image, w, h) {
    const now = performance.now();
    if (closed || encoding || !w || !h || now-sampled < 49) return;
    sampled = now;
    const resample = now-measured >= 1200;
    if (resample) measured = now;
    const crop = cropFor(image,w,h,430/298,framing(),!!track,video,resample);
    const {left,top,width,height} = crop;
    ctx.drawImage(image,left*canvas.width,top*canvas.height,width*canvas.width,height*canvas.height);
    const board = publicBoard(now);
    encoding = true;
    canvas.toBlob(jpeg => {
      encoding = false;
      if (closed || !jpeg) return;
      queue.push({jpeg,board,crop,at:now});
      bytes += jpeg.size;
      while (bytes > 96*1024*1024 && queue.length > 1) bytes -= queue.shift().jpeg.size;
      flush();
    },"image/jpeg",.8);
  }

  // Read the clone directly so the Tool can stay behind the PC window.
  async function readTrack() {
    if (!track || typeof MediaStreamTrackProcessor !== "function") return;
    try {
      reader = new MediaStreamTrackProcessor({track,maxBufferSize:1}).readable.getReader();
      while (!closed) {
        const {done,value} = await reader.read();
        if (done) break;
        try { sample(value,value.displayWidth,value.displayHeight); }
        finally { value.close(); }
      }
    } catch { /* Use the video element instead. */ }
    finally { reader?.releaseLock(); reader = null; }
  }
  readTrack();
  video.play().catch(() => { if (!closed && !reader) failed(); });
  const timer = setInterval(() => {
    if (video.readyState >= 2 && (!reader || performance.now()-sampled > 150)) {
      sample(video,video.videoWidth,video.videoHeight);
    }
    flush();
  },50);
  return {
    drawPreview(context) {
      if (!frame || closed || (delay() && !preview)) return null;
      context.drawImage(preview || canvas,0,0,context.canvas.width,context.canvas.height);
      return frame;
    },
    close() {
      closed = true;
      clearInterval(timer);
      reader?.cancel().catch(()=>{});
      track?.stop();
      video.pause();
      video.srcObject = null;
      video.removeAttribute("src");
      video.load();
      if (url) URL.revokeObjectURL(url);
      preview?.close();
      queue.length = 0;
    }
  };
}

function createWifiShare(delay, framing) {
  const el = id => document.getElementById("wifi-"+id);
  const status = el("status"), count = el("count");
  const link = el("link"), qr = el("qr"), copy = el("copy");
  const available = location.hostname === "127.0.0.1" && ["8176","8177","18176"].includes(location.port);
  let source, active, selected = "sexy", reveal = false;
  function select(id) {
    for (const name of ["home","sexy"]) {
      document.getElementById("open-"+name).setAttribute("aria-pressed",String(name===id));
    }
  }
  function drawCode() {
    if (!active?.url) return;
    const home = selected === "home";
    const url = new URL(home ? "mobile#hot" : source ? "./" : "mobile#sexy",active.url).href;
    select(selected);
    el("screen").textContent = home ? "Trang chủ V79" : source ? "Bàn Sexy" : "Sảnh Sexy";
    copy.textContent = "Sao chép liên kết";
    link.href = link.textContent = url;
    wifiQr(qr,url);
    el("address").hidden = qr.hidden = false;
    if (reveal) {
      el("panel").scrollIntoView({block:"nearest"});
      reveal = false;
    }
  }
  const readyText = "Quét mã QR hoặc mở liên kết trên thiết bị cùng mạng Wi-Fi";
  async function post(session, action, body = "") {
    const path = "/wifi/" + action;
    const options = {method:"POST",body,cache:"no-store",headers:{"X-Baccarat-Publisher":session.id}};
    if (action === "stop") return fetch(path,{...options,keepalive:true});
    const replaceable = action === "frame" || action === "ping";
    let pause = 250;
    while (session === active) {
      const controller = new AbortController();
      const timer = setTimeout(()=>controller.abort(),action === "frame" ? 3000 : 7000);
      try {
        const response = await fetch(path,{...options,signal:controller.signal});
        const value = await response.text();
        if (response.ok) {
          session.lastContact = Date.now();
          if (session === active && session.reconnecting) {
            session.reconnecting = false;
            status.textContent = readyText;
          }
          return {ok:true,value};
        }
        // Another controller now owns this port, or the session was revoked.
        if (action === "start" || (response.status < 500 && response.status !== 429)) return {ok:false,value};
      } catch { /* Retry temporary local transport failures with the same session. */ }
      finally { clearTimeout(timer); }
      if (active !== session) break;
      const silence = Date.now()-session.lastContact;
      if (action === "start" || silence > 90000) throw Error();
      if (silence > 3000) {
        session.reconnecting = true;
        status.textContent = "Đang kết nối lại với máy phát…";
      }
      // Never replay delayed frames. The encoder will send the newest one.
      if (replaceable) return null;
      await new Promise(resolve=>setTimeout(resolve,pause));
      pause = Math.min(2000,pause*2);
    }
    throw Error();
  }
  function reset(message) {
    const old = active;
    active = null;
    if (old) {
      clearInterval(old.timer);
      old.encoder?.close();
      old.ledger?.close();
      post(old,"stop").catch(()=>{});
    }
    select(null);
    el("address").hidden = count.hidden = qr.hidden = true;
    link.removeAttribute("href");
    link.textContent = "";
    status.textContent = message || "";
    el("retry").hidden = !message;
  }
  async function open() {
    reset();
    el("panel").hidden = false;
    status.textContent = "Đang bật chia sẻ qua Wi-Fi…";
    const session = active = {id:crypto.randomUUID(),lastContact:Date.now()};
    const failed = () => {
      if (active === session) reset("Đã ngắt chia sẻ Wi-Fi. Kiểm tra kết nối rồi bật lại.");
    };
    async function update(action, body) {
      const response = await post(session,action,body);
      if (!response) return;
      if (!response.ok) throw Error();
      const n = Number(response.value);
      if (session === active) count.textContent = n + " lượt xem trực tiếp";
      session.last = Date.now();
    }
    try {
      const res = await post(session,"start");
      const value = res.value;
      if (active !== session) { post(session,"stop").catch(()=>{}); return; }
      if (!res.ok) return reset(value || "Không thể chia sẻ qua Wi-Fi.");
      const url = new URL(value);
      if (url.protocol !== "http:" || !/^\/[a-f0-9]{32}\/$/.test(url.pathname)) throw Error();
      session.ledger = createWifiLedger(session,post,()=>source,failed);
      await session.ledger.publish();
      if (active !== session) return;
      session.url = url;
      drawCode();
      count.textContent = "0 lượt xem trực tiếp";
      status.textContent = readyText;
      session.startVideo = () => {
        session.ledger.publish();
        drawCode();
        count.hidden = false;
        session.encoder = wifiEncoder(source,delay,framing,(packet,board)=>{
          session.ledger.frame(board);
          return update("frame",packet);
        },failed);
      };
      if (source) session.startVideo();
      session.timer = setInterval(()=>{
        if (session.pinging || Date.now()-session.last < 1800) return;
        session.pinging = true;
        update("ping").catch(failed).finally(()=>{session.pinging=false;});
      },2500);
    } catch { failed(); }
  }
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(link.href);
      copy.textContent = "Đã sao chép";
      setTimeout(()=>{ copy.textContent = "Sao chép liên kết"; },2000);
    } catch {
      const range = document.createRange();
      range.selectNodeContents(link);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      copy.textContent = "Nhấn Ctrl + C";
    }
  };
  el("off").onclick = () => reset("Đã tắt chia sẻ Wi-Fi. Các cửa sổ trên máy vẫn hoạt động.");
  el("retry").onclick = open;
  return {
    show(id) {
      if (!available) return;
      selected = id;
      reveal = true;
      if (!active) open();
      else drawCode();
    },
    start(next) {
      source = next;
      if (active) {
        try { active.startVideo?.(); }
        catch { reset("Không thể chia sẻ video qua Wi-Fi. Hãy bật lại chia sẻ."); }
      } else if (available) open();
    },
    stop() {
      source = null;
      // Renew the session token without changing the screen the user chose.
      reveal = false;
      reset();
      el("panel").hidden = true;
    },
    drawPreview:ctx => active?.encoder?.drawPreview(ctx) || null
  };
}
