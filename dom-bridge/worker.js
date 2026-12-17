"use strict";
importScripts("message-log.js","notice-wire.js","video-only.js","source-chrome.js");

// Store only the chosen frame and document ID, across service-worker sleeps.
const frameKey = tab => "frame-" + tab;
const menu = "sync-baccarat-frame";
const disconnectMenu = "stop-baccarat-frame";
chrome.runtime.onInstalled.addListener(() => {
  const scope = {contexts:["all"],documentUrlPatterns:["https://*/*","http://*/*"]};
  chrome.contextMenus.create({...scope,id:menu,title:"Đồng bộ dữ liệu bàn với tab phát"});
  chrome.contextMenus.create({...scope,id:disconnectMenu,title:"Ngắt đồng bộ bàn trên tab này"});
});

function badge(tabId, text, title) {
  return Promise.all([chrome.action.setBadgeText({tabId,text}), chrome.action.setTitle({tabId,title})]);
}

function connectionMessage(error) {
  const message = error?.message || "";
  if (/Cannot access|permission|not allowed/i.test(message)) {
    return "Không có quyền đọc dữ liệu bàn. Hãy kiểm tra quyền của tiện ích trên tab nguồn.";
  }
  if (/No tab|No frame|document.*not found|frame.*removed|context invalidated/i.test(message)) {
    return "Tab nguồn đã thay đổi. Hãy mở lại bàn và nhấn Tìm lại.";
  }
  return message && /[À-ỹ]/.test(message) ? message : "Không thể đồng bộ bàn. Hãy mở lại tiện ích trên tab nguồn.";
}

// The popup and the context menu can both change the same tab's reader.
const pendingChanges = new Map();
function changeReader(tabId, action) {
  const previous = pendingChanges.get(tabId) || Promise.resolve();
  const change = previous.catch(() => {}).then(action);
  pendingChanges.set(tabId,change);
  return change.finally(() => {
    if (pendingChanges.get(tabId) === change) pendingChanges.delete(tabId);
  });
}

// This function is injected only into the chosen tab's top document.
const desktopOrigins = ["http://127.0.0.1:8176","http://localhost:8176","http://127.0.0.1:8177"];
const mobileOrigins = ["http://127.0.0.1:8179","http://localhost:8179"];
const playbackOrigins = [...desktopOrigins, ...mobileOrigins];
function publish(handle, permittedOrigins) {
  if (!navigator.mediaDevices?.setCaptureHandleConfig) return false;
  navigator.mediaDevices.setCaptureHandleConfig({handle, exposeOrigin:false,
    permittedOrigins});
  return true;
}

function probe() {
  const mobileTable = [...document.querySelectorAll(".number-table")].some(el => el.getClientRects().length);
  if (mobileTable && document.querySelector(".gaming_zone .zone_bet_player")) {
    return {mobile:true,clock:Boolean(document.querySelector(".progress")),hands:Boolean(document.querySelector(".zone_result")),
      stats:Boolean(document.querySelector(".zone_statistics")),messages:false,roads:0,visible:1,
      reading:typeof globalThis.stopBaccaratReader === "function"};
  }
  const clock = document.getElementById("countdownTime"), stats = document.getElementById("infoStatistics1");
  const hands = document.querySelector("#gameWinnerPlayer,#gameWinnerBanker,#gameInfoCard");
  const messages = document.getElementById("gameMessage");
  const roads = ["bigEyeRoad","smallRoad","cockrochRoad","beadBPRoad","bigRoad"].map(id => document.getElementById(id));
  const nodes = [clock,hands,stats,messages,...roads];
  return {clock:Boolean(clock), hands:Boolean(hands), stats:Boolean(stats),messages:Boolean(messages), roads:roads.filter(Boolean).length,
    visible:nodes.filter(el => el?.getClientRects().length && getComputedStyle(el).visibility === "visible").length,
    reading:typeof globalThis.stopBaccaratReader === "function"};
}

function hostPattern(url) {
  try {
    const {protocol,hostname} = new URL(url);
    return ["https:","http:"].includes(protocol) ? protocol + "//" + hostname + "/*" : null;
  } catch { return null; }
}

async function findFrames(tabId) {
  const frames = await chrome.webNavigation.getAllFrames({tabId});
  const main = frames?.find(frame => frame.frameId === 0);
  if (!hostPattern(main?.url)) throw Error("Hãy mở tiện ích trên tab nguồn có bàn cược.");
  const grants = new Map();
  const blocked = new Set();
  const candidates = await Promise.all(frames.map(async frame => {
    if (frame.documentLifecycle && frame.documentLifecycle !== "active") return null;
    const pattern = hostPattern(frame.url);
    if (pattern && pattern !== hostPattern(main.url)) {
      if (!grants.has(pattern)) grants.set(pattern, chrome.permissions.contains({origins:[pattern]}));
      if (!await grants.get(pattern)) { blocked.add(pattern); return null; }
    }
    try {
      const [doc] = await chrome.scripting.executeScript({target:{tabId,documentIds:[frame.documentId]},func:probe});
      const result = doc?.result;
      if (!result || !(result.clock || result.roads || result.hands || result.stats || result.messages)) return null;
      return {documentId:doc.documentId,frameId:doc.frameId,host:pattern ? new URL(pattern).host : "Khung nhúng",
        mobile:result.mobile,clock:result.clock,hands:result.hands,stats:result.stats,messages:result.messages,roads:result.roads,visible:result.visible};
    } catch {
      // A navigating subframe can disappear between enumeration and probing.
      if (frame.frameId === 0) throw Error("Chrome chưa cho đọc tab nguồn. Hãy mở tiện ích trực tiếp trên tab đang hiển thị bàn.");
      return null;
    }
  }));
  return {candidates:candidates.filter(Boolean),blocked:[...blocked].sort()};
}

async function connect(tabId, target) {
  const [doc] = await chrome.scripting.executeScript({target:{tabId,...target},func:probe});
  if (!doc?.result || !(doc.result.clock || doc.result.roads || doc.result.hands || doc.result.stats || doc.result.messages))
    throw Error("Khung này chưa có bộ đếm, bảng cầu, kết quả hoặc thống kê. Mở bàn rồi bấm biểu tượng tiện ích để tìm lại.");
  const key = frameKey(tabId);
  const old = (await chrome.storage.session.get(key))[key];
  if (old?.documentId === doc.documentId && doc.result.reading) {
    await badge(tabId,"✓","Đã kết nối với bàn");
    return;
  }
  await restoreVideo(tabId);
  await restoreSourceChrome(tabId);
  const [top] = await chrome.scripting.executeScript({target:{tabId,frameIds:[0]},func:publish,args:["",playbackOrigins]});
  if (!top?.result) throw Error("Chưa thể đồng bộ dữ liệu bàn. Hãy mở tab nguồn qua HTTPS trong Chrome hoặc Edge.");
  if (old) await stopReader(tabId, old.documentId);
  const logKey = "recording-"+tabId;
  const recording = (await chrome.storage.session.get(logKey))[logKey] || crypto.randomUUID();
  const mobile = Boolean(doc.result.mobile);
  await chrome.storage.session.set({[key]:{documentId:doc.documentId,top:top.documentId,recording,mobile},[logKey]:recording});
  try {
    const target = {tabId,documentIds:[doc.documentId]};
    if (!mobile) await chrome.scripting.insertCSS({target,files:["source-view.css"],origin:"USER"});
    const files = mobile ? ["mobile-reader.js","mobile-source.js"] :
      ["roads-wire.js","result-wire.js","statistics-wire.js","notice-wire.js","source-view.js","source-bet.js","source.js"];
    const [reader] = await chrome.scripting.executeScript({target,files});
    if (reader?.result !== true) throw Error("Chưa gửi được dữ liệu từ khung này. Hãy bấm Tìm lại.");
  } catch (error) {
    await disconnect(tabId);
    throw error;
  }
  await badge(tabId,"✓","Đã kết nối với bàn");
}

async function connectFromMenu(info,tab) {
  try {
    const pattern = hostPattern(info.frameUrl);
    if (info.frameId && pattern && pattern !== hostPattern(tab.url) &&
        !await chrome.permissions.request({origins:[pattern]})) throw Error("Chưa cấp quyền đọc khung đã chọn.");
    await changeReader(tab.id, () => connect(tab.id,{frameIds:[info.frameId || 0]}));
  } catch (error) { await badge(tab.id,"!",connectionMessage(error)); }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === menu) connectFromMenu(info,tab);
  if (info.menuItemId === disconnectMenu) changeReader(tab.id, () => disconnect(tab.id))
    .catch(error => badge(tab.id,"!",connectionMessage(error)));
});
async function stopReader(tabId, documentId) {
  const target = {tabId,documentIds:[documentId]};
  await chrome.scripting.executeScript({target,func:() => globalThis.stopBaccaratReader?.()}).catch(() => {});
  await chrome.scripting.removeCSS({target,files:["source-view.css"],origin:"USER"}).catch(() => {});
}

async function disconnect(tabId) {
  await restoreVideo(tabId);
  await restoreSourceChrome(tabId);
  const key = frameKey(tabId);
  const frame = (await chrome.storage.session.get(key))[key];
  if (!frame) return;
  await chrome.storage.session.remove(key);
  tabRegistry.clear(tabId);
  await stopReader(tabId, frame.documentId);
  await chrome.scripting.executeScript({target:{tabId,documentIds:[frame.top]},func:publish,args:["",playbackOrigins]}).catch(() => {});
  await badge(tabId,"","Đã ngắt đồng bộ bàn");
}

async function sourceControls(tabId, action = "status", value = null) {
  const key = frameKey(tabId);
  const frame = (await chrome.storage.session.get(key))[key];
  const frames = frame && await chrome.webNavigation.getAllFrames({tabId});
  if (!frames?.some(doc => doc.documentId === frame.documentId &&
      (!doc.documentLifecycle || doc.documentLifecycle === "active"))) return null;

  const [run] = await chrome.scripting.executeScript({target:{tabId,documentIds:[frame.documentId]},
    func:(action, value) => {
      const controls = globalThis.baccaratSourceControls;
      if (!controls) return null;
      try {
        if (action === "setBet") controls.setBet(value);
        if (action === "setView") controls.setView(value);
        return controls.status();
      }
      catch (error) { return {error:error.message}; }
    },args:[action,value]});
  if (run?.result?.error) throw Error(run.result.error);
  return run?.result ?? null;
}

async function setSourceView(tabId, hidden) {
  if (!hidden) {
    try { return await sourceControls(tabId,"setView",false); }
    finally { await restoreSourceChrome(tabId); }
  }
  const state = await sourceControls(tabId,"setView",hidden);
  if (state?.view.hidden) state.view.outerComplete = await hideSourceChrome(tabId);
  return state;
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.url === chrome.runtime.getURL("popup.html") && Number.isInteger(message.tabId)) {
    const tabId = message.tabId;
    let operation;
    if (message.type === "find-frames") operation = findFrames(tabId);
    else if (message.type === "video-status")
      operation = chrome.storage.session.get(videoKey(tabId)).then(s => Boolean(s[videoKey(tabId)]?.length));
    else if (message.type === "set-video-only" && typeof message.enabled === "boolean")
      operation = changeReader(tabId, () => message.enabled ? showVideo(tabId) : restoreVideo(tabId));
    else if (message.type === "source-bet-status") operation = sourceControls(tabId);
    else if (message.type === "set-source-bet" && [null,"random","player","banker"].includes(message.mode))
      operation = changeReader(tabId, () => sourceControls(tabId,"setBet",message.mode));
    else if (message.type === "set-source-view" && typeof message.hidden === "boolean")
      operation = changeReader(tabId, () => setSourceView(tabId,message.hidden));
    else if (message.type === "export-messages") {
      const logKey = "recording-"+tabId;
      operation = chrome.storage.session.get(logKey).then(saved => saved[logKey] ? messageLog.all(saved[logKey]) : []);
    }
    else if (message.type === "connect-frame" && typeof message.documentId === "string")
      operation = changeReader(tabId, () => connect(tabId,{documentIds:[message.documentId]}));
    else return;
    operation.then(result => reply({ok:true,result}), error => {
      const text = connectionMessage(error);
      badge(message.tabId,"!",text).catch(() => {});
      reply({ok:false,error:text});
    });
    return true;
  }
  if (message.type === "video-layer-ended" && sender.tab) {
    const id = sender.tab.id;
    changeReader(id, async () => {
      const saved = await chrome.storage.session.get(videoKey(id));
      if (saved[videoKey(id)]?.includes(sender.documentId)) await restoreVideo(id);
    }).then(() => reply(true), () => reply(false));
    return true;
  }
  if (message.type === "source-view-ended" && sender.tab && sender.documentId) {
    const id = sender.tab.id, key = frameKey(id), outer = sourceChromeKey(id);
    changeReader(id, async () => {
      const saved = await chrome.storage.session.get([key,outer]);
      const fromOuter = saved[outer]?.includes(sender.documentId);
      if (fromOuter || saved[key]?.documentId === sender.documentId) await restoreSourceChrome(id);
      if (fromOuter) await sourceControls(id,"setView",false);
    }).then(() => reply(true), () => reply(false));
    return true;
  }
  if (message.type !== "dom-snapshot" || typeof message.handle !== "string" || message.handle.length > 1024 || !sender.tab) return;
  const tabId = sender.tab.id, key = frameKey(tabId);
  chrome.storage.session.get(key).then(async stored => {
    const frame = stored[key];
    if (frame?.documentId !== sender.documentId) return false;
    if (message.notice) {
      const [version,source] = JSON.parse(message.handle);
      if (!["baccarat-dom/7","baccarat-dom/8"].includes(version) || !source.startsWith(chrome.runtime.id+".")) return false;
      await messageLog.write({...message.notice,recording:frame.recording,source});
    }
    const origins = frame.mobile ? mobileOrigins : playbackOrigins;
    const [sent] = await chrome.scripting.executeScript({target:{tabId,documentIds:[frame.top]},func:publish,args:[message.handle,origins]});
    if (sent?.result) tabRegistry.snapshot(tabId, message.handle);
    return sent?.result === true;
  }).then(reply, () => reply(false));
  return true;
});

importScripts("registry.js");
chrome.tabs.onRemoved.addListener(tabId => chrome.storage.session.remove([frameKey(tabId),videoKey(tabId),sourceChromeKey(tabId),"recording-"+tabId]));

// The shared tab handle gives the desk an unguessable source ID. Only the
// local playback origins can resolve a notice; the full log stays in the popup.
chrome.runtime.onMessageExternal.addListener((message,sender,reply) => {
  if (!desktopOrigins.includes(sender.origin) ||
      message?.type !== "game-message" || typeof message.source !== "string" ||
      !message.source.startsWith(chrome.runtime.id+".") || !Number.isSafeInteger(message.sequence)) return;
  messageLog.get(message.source,message.sequence).then(row=>reply(row?.visible && !isSourceWagerNotice(row.text,row.classes || row.kind)
    ? {text:row.text,kind:row.kind} : null),()=>reply(null));
  return true;
});
