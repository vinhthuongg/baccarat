"use strict";

// Only the opt-in profile publishes a list. Capture starts separately, from
// the action popup on the exact tab and document requested by the controller.
const tabRegistry = (() => {
  const browser = /Edg\//.test(navigator.userAgent) ||
    navigator.userAgentData?.brands?.some(entry=>entry.brand==="Microsoft Edge") ? "Edge" : "Chrome";
  const ports = [8176,8177];
  const permissions = {permissions:["tabs","tabCapture"],origins:["http://127.0.0.1/*"]};
  const alarm = "tab-directory";
  const pending = new Map(), active = new Map(), snapshots = new Map();
  // A tab ID survives navigation. Give every top-level document an opaque
  // version so an old row cannot silently request a different page.
  const versions = new Map();
  const fallback = "Hồ sơ " + crypto.randomUUID().slice(0,4).toUpperCase();
  const uuid = value => typeof value === "string" && /^[0-9a-f-]{36}$/.test(value);
  const clean = (value,limit) => String(value || "").replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g," ").trim().slice(0,limit);
  const send = (type,data) => chrome.runtime.sendMessage({target:"offscreen",type,...data});
  const stop = data => send("stop",data).catch(()=>{});
  let profile, server, timer, running, creating, lastSync = 0;

  async function post(port,action,body) {
    const response = await fetch("http://127.0.0.1:"+port+"/tabs/"+action,{
      method:"POST",redirect:"error",credentials:"omit",cache:"no-store",
      headers:{"X-Baccarat-Tabs":"1","Content-Type":"application/json"},
      body:JSON.stringify(body),signal:AbortSignal.timeout(3500)
    });
    if (!response.ok) throw Error();
    const result = await response.json();
    if (!result?.ok) throw Error();
    return result;
  }

  async function discover() {
    for (const port of ports) {
      try {
        const {service,instance} = await post(port,"hello",{});
        if (service === "baccarat-tabs/1" && uuid(instance)) return {port,instance};
      } catch { /* A running controller may use the fallback port. */ }
    }
    return null;
  }
  const call = (target,action,body) => post(target.port,action,{
    instance:target.instance,secret:target.secret,...body
  });
  const sharing = tabId => [...active.values()].includes(tabId);
  function status(tabId) {
    const item = pending.get(tabId);
    return {browser,enabled:!!profile,connected:!!server && Date.now()-lastSync < 15000,
      label:profile?.label || fallback,sharing:sharing(tabId),pending:item?.documentId && !item.busy ? item.id : null,
      title:item?.title || ""};
  }
  function mark(tabId) {
    const flag = pending.has(tabId) ? ["?","Mở tiện ích để xác nhận chia sẻ tab"] :
      sharing(tabId) ? ["●","Đang chia sẻ tab"] :
      snapshots.has(tabId) ? ["✓","Đã kết nối với bàn"] : ["","Đồng bộ bàn Baccarat"];
    badge(tabId,...flag).catch(()=>{});
  }
  function reject(item,error) {
    if (pending.get(item.tabId) !== item) return;
    pending.delete(item.tabId);
    if (item.busy) stop({id:item.id});
    mark(item.tabId);
    if (error) call(item.server,"answer",{id:item.id,error}).catch(()=>{});
  }
  function closeTab(tabId) {
    versions.delete(tabId);
    snapshots.delete(tabId);
    const item = pending.get(tabId);
    if (item) reject(item,"Tab nguồn đã thay đổi. Hãy chọn lại tab.");
    // The offscreen document can outlive a sleeping service worker.
    stop({tabId});
  }
  function describe(tab) {
    let host = "", shareable = false;
    try {
      const url = new URL(tab.url);
      if (["https:","http:"].includes(url.protocol)) {
        host = url.hostname.slice(0,255);
        shareable = !tab.pendingUrl && !(host === "127.0.0.1" && ports.includes(Number(url.port)) &&
          (url.pathname === "/" || url.pathname === "/tool.html"));
      }
    } catch { /* Internal tabs can have an empty URL. */ }
    const title = clean(tab.title,240).replace(/(?:[a-z][\w+.-]*:\/\/|data:|[a-z]:\\|\\\\)\S+/gi,"").trim();
    if (!versions.has(tab.id)) versions.set(tab.id,crypto.randomUUID());
    return {id:tab.id,document:versions.get(tab.id),windowId:tab.windowId,index:tab.index,title:title || host || "Tab nội bộ",
      host,shareable,table:snapshots.get(tab.id)?.table || ""};
  }
  async function documentId(tabId) {
    const top = await chrome.webNavigation.getFrame({tabId,frameId:0});
    return top?.documentId;
  }

  async function suggest(target,request,list) {
    const {id,tabId,offer} = request;
    if (!uuid(id) || typeof offer !== "string" || !Number.isInteger(tabId)) return;
    const item = pending.get(tabId);
    if (item?.id === id) return;
    const info = list.find(tab=>tab.id===tabId);
    if (item || !info?.shareable || sharing(tabId) || info.document!==request.document ||
        versions.get(tabId)!==request.document) {
      return call(target,"answer",{id,error:"Tab đã thay đổi hoặc đang được chia sẻ."}).catch(()=>{});
    }
    const next = {id,tabId,offer,server:target,title:info.title,document:request.document};
    pending.set(tabId,next);
    try {
      const tab = await chrome.tabs.get(tabId);
      const now = describe(tab);
      if (tab.incognito || !now.shareable || now.host !== info.host || now.document!==request.document) throw Error();
      if (pending.get(tabId)!==next) return;
      await chrome.tabs.update(tabId,{active:true});
      await chrome.windows.update(tab.windowId,{focused:true});
      next.documentId = await documentId(tabId);
      if (!next.documentId || pending.get(tabId)!==next) throw Error();
      mark(tabId);
    } catch { reject(next,"Không mở được tab đã chọn. Hãy quay lại bảng điều khiển."); }
  }

  async function sync() {
    const current = profile;
    if (!current) return;
    if (!await chrome.permissions.contains(permissions)) return disconnect();
    const target = server || await discover();
    if (!target || current !== profile) return;
    target.secret = current.secret;
    const tabs = (await chrome.tabs.query({})).filter(tab=>!tab.incognito && tab.id>=0 && tab.windowId>=0 && tab.index>=0)
      .slice(0,4096).map(describe);
    if (profile!==current) return;
    const result = await call(target,"sync",{browser,label:current.label,tabs});
    if (profile!==current) {
      await call(target,"leave",{}).catch(()=>{});
      return;
    }
    lastSync = Date.now();
    server = target;
    for (const item of pending.values()) {
      if (!item.answering && !result.requests.some(r=>r.id===item.id && r.tabId===item.tabId)) reject(item);
    }
    for (const request of result.requests) {
      if (profile!==current || server!==target) break;
      await suggest(target,request,tabs);
    }
  }
  function schedule(delay) {
    if (!profile || running) return;
    clearTimeout(timer);
    timer = setTimeout(refresh, server && Date.now()-lastSync>=1500 ? 0 : delay);
  }
  function refresh() {
    if (!profile || running) return;
    running = sync().catch(()=>{
      server = null;
      for (const item of pending.values()) reject(item);
    }).finally(()=>{
      running = null;
      schedule(server ? 1500 : 5000);
    });
  }
  async function disconnect() {
    const old = server;
    server = profile = null;
    clearTimeout(timer);
    for (const item of pending.values()) reject(item);
    await stop({});
    await chrome.storage.local.remove("tabRegistry");
    await chrome.alarms.clear(alarm);
    if (old) await call(old,"leave",{}).catch(()=>{});
  }
  async function prepare() {
    if (creating) return creating;
    creating = (async()=>{
      const contexts = await chrome.runtime.getContexts({contextTypes:["OFFSCREEN_DOCUMENT"]});
      if (!contexts.length) await chrome.offscreen.createDocument({
        url:"offscreen.html",reasons:["USER_MEDIA","WEB_RTC"],
        justification:"Chia sẻ hình ảnh và dữ liệu bàn từ tab bạn đã chọn với bảng điều khiển trên máy này."
      });
    })().finally(()=>{ creating = null; });
    return creating;
  }

  async function approve(item) {
    const {id,tabId,offer} = item;
    item.busy = true;
    const valid = () => pending.get(tabId)===item && server===item.server;
    try {
      const tab = await chrome.tabs.get(tabId);
      if (!tab.active || tab.incognito || !describe(tab).shareable || !item.documentId ||
          await documentId(tabId)!==item.documentId || !valid()) throw Error();
      await prepare();
      if (!valid()) throw Error();
      const streamId = await chrome.tabCapture.getMediaStreamId({targetTabId:tabId});
      if (!valid() || !streamId) throw Error();
      const result = await send("share",{id,tabId,streamId,offer,documentId:item.documentId,handle:snapshots.get(tabId)?.handle || ""});
      if (!result?.ok || !valid() || await documentId(tabId)!==item.documentId) throw Error();
      item.answering = true;
      await call(item.server,"answer",{id,document:item.document,answer:result.answer});
      if (!valid()) throw Error();
      pending.delete(tabId);
      active.set(id,tabId);
      mark(tabId);
      push(tabId);
    } catch {
      const text = "Không thể chia sẻ. Hãy chọn lại tab và mở tiện ích trên tab đó.";
      reject(item,text);
      throw Error(text);
    }
  }

  function push(tabId) {
    if (sharing(tabId)) send("snapshot",{tabId,handle:snapshots.get(tabId)?.handle || ""}).catch(()=>{});
  }
  function clear(tabId) {
    snapshots.delete(tabId);
    push(tabId);
  }
  function snapshot(tabId,handle) {
    const data = JSON.parse(handle);
    const [version,source] = data;
    if (!["baccarat-mobile/1","baccarat-dom/7","baccarat-dom/8"].includes(version) ||
        typeof source !== "string" || !source.startsWith(chrome.runtime.id+".")) return;
    const name = version==="baccarat-mobile/1" ? data[3]?.table : data[3] && data[17];
    const table = String(name || "").trim().match(/^(?:Baccarat\s+)?(C?\d{1,3})$/i)?.[1].toUpperCase() || "";
    const ref = data[19];
    if (Array.isArray(ref) && isSourceWagerNotice(ref[2],ref[1])) data[19] = 0;
    // Oversize notices use an IndexedDB reference on native captures. A
    // receiving browser profile cannot look them up in this profile's log.
    const previous = snapshots.get(tabId);
    const longNotice = Number.isSafeInteger(ref) && ref > 0;
    if (longNotice) data[19] = previous?.source === source && previous.notice?.[0] === ref ? previous.notice : 0;
    const current = {source,table,notice:data[19],handle:JSON.stringify(data)};
    snapshots.set(tabId,current);
    if (longNotice && !current.notice) messageLog.get(source,ref).then(row=>{
      if (snapshots.get(tabId)!==current || !row?.visible || isSourceWagerNotice(row.text,row.classes || row.kind)) return;
      data[19] = current.notice = [ref,row.kind,row.text.slice(0,1024)];
      current.handle = JSON.stringify(data);
      push(tabId);
    }).catch(()=>{});
    push(tabId);
  }

  async function popup({type,tabId,id,label}) {
    await ready;
    if (!chrome.runtime.getContexts || !chrome.offscreen) return null;
    if (type==="profile-status") return status(tabId);
    if (type==="profile-connect") {
      if (!await chrome.permissions.contains(permissions)) throw Error("Chưa cấp quyền xem danh sách tab.");
      if (!profile) {
        profile = {secret:crypto.randomUUID(),label:clean(label,60) || fallback};
        await chrome.storage.local.set({tabRegistry:profile});
        start();
      }
    } else if (type==="profile-disconnect") {
      await disconnect();
    } else if (type==="profile-stop") {
      await stop({tabId});
    } else {
      const item = pending.get(tabId);
      if (!item || item.busy || item.id!==id) throw Error("Yêu cầu đã hết hạn. Hãy chọn lại tab.");
      if (type==="profile-share") await approve(item);
      else if (type==="profile-decline") reject(item,"Bạn đã từ chối chia sẻ tab.");
    }
  }
  chrome.runtime.onMessage.addListener((message,sender,reply)=>{
    if (sender.url === chrome.runtime.getURL("offscreen.html") && message?.target==="registry" && message.type==="ended") {
      if (active.delete(message.id)) mark(message.tabId);
      const item = pending.get(message.tabId);
      if (item?.id === message.id) reject(item,"Đã dừng chia sẻ tab.");
      return;
    }
    if (sender.url !== chrome.runtime.getURL("popup.html") || !Number.isInteger(message.tabId) ||
        !message.type?.startsWith("profile-")) return;
    popup(message).then(result=>reply({ok:true,result}),error=>reply({ok:false,error:error.message}));
    return true;
  });
  chrome.tabs.onRemoved.addListener(tabId=>{closeTab(tabId);schedule(250);});
  chrome.tabs.onCreated.addListener(()=>schedule(250));
  chrome.tabs.onUpdated.addListener((tabId,change)=>{
    if (change.status==="complete") schedule(250);
  });
  chrome.webNavigation.onCommitted.addListener(({tabId,frameId})=>{
    if (frameId===0) closeTab(tabId);
  });
  chrome.alarms.onAlarm.addListener(event=>{ if (event.name===alarm) refresh(); });
  chrome.permissions.onRemoved.addListener(()=>{ if (profile) refresh(); });
  function start() {
    chrome.alarms.create(alarm,{periodInMinutes:1});
    refresh();
  }
  const ready = chrome.storage.local.get("tabRegistry").then(async saved=>{
    if (uuid(saved.tabRegistry?.secret) && chrome.runtime.getContexts && chrome.offscreen) {
      profile = saved.tabRegistry;
      const sessions = await send("sessions",{}).catch(()=>null);
      for (const {id,tabId,documentId:doc} of sessions?.peers || []) {
        active.set(id,tabId);
        if (await documentId(tabId).catch(()=>null)!==doc) {
          active.delete(id);
          await stop({id});
        } else mark(tabId);
      }
      start();
    }
  });
  return {snapshot,clear};
})();
