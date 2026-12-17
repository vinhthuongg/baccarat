"use strict";

// The desktop broker carries the opt-in directory and WebRTC descriptions.
// Video and the selected tab's public board travel over one local peer.
function connectTabSources(start, ended) {
  if (location.hostname !== "127.0.0.1" || !["8176","8177","18176"].includes(location.port)) return null;
  let pending, active, loading = false, lastList;
  const ui = createTabList({onChoose:choose,onRefresh:refresh,onCancel:cancel,onAccept:accept});
  async function post(action,body={}) {
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(),4000);
    try {
      const response = await fetch("/tabs/"+action,{
        method:"POST",headers:{"Content-Type":"application/json","X-Baccarat-Tabs":"1"},
        cache:"no-store",redirect:"error",signal:controller.signal,body:JSON.stringify(body),
        keepalive:action==="cancel"
      });
      const value = await response.json();
      if (!response.ok || !value.ok) throw Error();
      return value;
    } finally { clearTimeout(timer); }
  }
  async function refresh() {
    if (loading) return;
    loading = true;
    try {
      const {profiles} = await post("list");
      const serialized = JSON.stringify(profiles);
      if (lastList !== serialized) ui.render(profiles);
      lastList = serialized;
    } catch {
      if (lastList !== null) ui.render([]);
      lastList = null;
    } finally { loading = false; }
  }
  function dispose(item) {
    if (item.closed) return;
    item.closed = true;
    clearTimeout(item.timer);
    clearTimeout(item.recovery);
    if (item.channel.readyState === "open") item.channel.send("stop");
    item.channel.close();
    item.peer.close();
    item.stream?.getTracks().forEach(track=>track.stop());
    post("cancel",{id:item.id}).catch(()=>{});
    if (active === item) {
      active = null;
      ui.playing(null,null);
    }
  }
  function cancel(message="") {
    const item = pending;
    pending = null;
    if (item) dispose(item);
    ui.reset(typeof message === "string" ? message : "");
  }
  function lost(item) {
    if (item.closed) return;
    if (pending === item) cancel("Tab đã ngừng chia sẻ. Hãy chọn lại tab nguồn.");
    else if (active === item) ended(item.stream);
  }
  function accept() {
    const item = pending;
    if (!item?.shown || item.track.readyState !== "live" || item.channel.readyState !== "open") return;
    clearTimeout(item.timer);
    pending = null;
    ui.reset();
    start({stream:item.stream,board:item.board,disconnect:()=>dispose(item)});
    active = item;
    ui.playing(item.profile,item.tab);
  }
  function preview(item) {
    if (pending !== item || item.shown || !item.track || item.track.muted ||
        item.channel.readyState !== "open") return;
    item.shown = true;
    clearTimeout(item.timer);
    item.timer = setTimeout(()=>{ if (pending === item) cancel("Đã hết thời gian xem trước. Hãy chọn lại tab."); },120000);
    ui.preview(item.stream,item.table);
  }
  function receive(item,raw) {
    if (item.closed || typeof raw !== "string" || raw.length > 8192) return;
    let table = "", handle = "";
    try {
      let data = JSON.parse(raw);
      if (data[0] === "baccarat-mobile/1" && data[3]) {
        // The mobile reader has no road grids. Keep them empty and retain
        // the same validation and clock handling as a native capture.
        const [,id,time,frame] = data;
        const seconds = frame.phase === "open" ? frame.seconds : frame.phase === "reveal" ? 0 : null;
        const stats = frame.stats.map((n,i)=>"abcdef"[i]+(n??"?")).join(".");
        const pools = [frame.limit,...frame.metrics.slice(0,3).map(row=>row?.join(";")||"")].join("|");
        data = ["baccarat-dom/8",id,time,true,seconds,seconds===1?time:null,"","","","","",frame.result,
          stats,frame.won,frame.shown,frame.open,frame.phase==="shuffle",frame.table,
          [frame.shoe,frame.round].filter(Boolean).join(" / "),0,BaccaratStatistics.decodePools(pools)?pools:"|||"];
      }
      if (Array.isArray(data) && /^baccarat-dom\/[678]$/.test(data[0])) {
        if (data[3] && typeof data[17] === "string") table = data[17].slice(0,96);
        handle = JSON.stringify(data);
      }
    } catch { /* An empty handle detaches the old board without dropping video. */ }
    item.handle = handle;
    item.board.dispatchEvent(new Event("capturehandlechange"));
    if (table !== item.table && pending === item && item.shown) ui.setTable(table);
    item.table = table;
  }
  async function choose(profile,tab) {
    if (pending || !tab.shareable) return;
    const peer = new RTCPeerConnection({iceServers:[]});
    const id = crypto.randomUUID();
    const channel = peer.createDataChannel("board");
    const item = pending = {id,profile,tab,peer,channel,board:new EventTarget(),handle:"",table:""};
    item.board.getCaptureHandle = () => ({handle:item.handle});
    ui.waiting(profile,tab);
    channel.onmessage = event => receive(item,event.data);
    channel.onopen = () => preview(item);
    channel.onclose = () => lost(item);
    peer.ontrack = ({track}) => {
      if (track.kind !== "video" || item.track || item.closed) return track.stop();
      item.track = track;
      item.stream = new MediaStream([track]);
      track.onended = () => lost(item);
      track.onunmute = () => preview(item);
      preview(item);
    };
    peer.onconnectionstatechange = () => {
      clearTimeout(item.recovery);
      if (peer.connectionState === "failed") lost(item);
      if (peer.connectionState === "disconnected") item.recovery = setTimeout(()=>lost(item),8000);
    };
    item.timer = setTimeout(()=>{ if (pending === item) cancel("Hết thời gian chờ chia sẻ. Hãy chọn lại tab."); },95000);
    try {
      peer.addTransceiver("video",{direction:"recvonly"});
      await peer.setLocalDescription(await peer.createOffer());
      if (peer.iceGatheringState !== "complete") await new Promise(resolve=>{
        const timer = setTimeout(resolve,3500);
        peer.onicegatheringstatechange = () => {
          if (peer.iceGatheringState === "complete") { clearTimeout(timer); resolve(); }
        };
      });
      if (pending !== item) return;
      await post("request",{id,profile:profile.id,tabId:tab.id,document:tab.document,offer:peer.localDescription.sdp});
      if (item.closed) return await post("cancel",{id});
      while (pending === item) {
        const result = await post("poll",{id});
        if (pending !== item) return;
        if (result.state === "failed") return cancel(result.error || "Tab đã từ chối chia sẻ.");
        if (result.state === "ready") {
          await peer.setRemoteDescription({type:"answer",sdp:result.answer});
          return;
        }
        await new Promise(resolve=>setTimeout(resolve,550));
      }
    } catch {
      if (pending === item) cancel("Không kết nối được với tab. Kiểm tra tiện ích rồi chọn lại.");
    }
  }
  const mode = document.getElementById("mode");
  mode.addEventListener("change",()=>{ if (pending) cancel(); });
  window.addEventListener("pagehide",()=>{ if (pending) cancel(); });
  document.addEventListener("visibilitychange",()=>{ if (!document.hidden) refresh(); });
  setInterval(()=>{ if (!document.hidden && mode.value === "live") refresh(); },2000);
  refresh();
  return {cancel};
}
