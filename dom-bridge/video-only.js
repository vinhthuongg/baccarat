"use strict";

// Runs in the isolated world of the table and each enclosing frame.
function presentVideoLayer(childIndex) {
  function visible(el) {
    const box = el.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && getComputedStyle(el).visibility === "visible";
  }
  let target;
  if (childIndex === null) {
    const players = [...document.querySelectorAll("video")].filter(el =>
      visible(el) && el.readyState >= 2 && el.videoWidth && !el.paused && !el.ended);
    const area = el => el.clientWidth * el.clientHeight;
    target = players.sort((a,b) => area(b) - area(a))[0];
    if (!target) return "Chưa thấy video đang phát trong khung bàn. Chờ có hình rồi thử lại.";
  } else {
    target = [...document.querySelectorAll("iframe,frame")].find(el =>
      el.contentWindow && el.contentWindow === window.frames[childIndex] && visible(el));
    if (!target) return "Bàn đã thay đổi hoặc bị ẩn. Hãy kết nối lại.";
  }
  if (!target.showPopover || target.hasAttribute("popover"))
    return "Trình duyệt hoặc bộ phát này chưa hỗ trợ chế độ chỉ hiện video.";

  const marker = "data-baccarat-video-only";
  function restore() {
    document.removeEventListener("keydown", escape, true);
    window.removeEventListener("pagehide", leave);
    target.removeEventListener("emptied", leave);
    target.removeEventListener("ended", leave);
    observer.disconnect();
    if (target.matches(":popover-open")) target.hidePopover();
    target.removeAttribute("popover");
    target.removeAttribute(marker);
    delete globalThis.restoreBaccaratVideoLayer;
  }
  function leave() {
    restore();
    try { chrome.runtime.sendMessage({type:"video-layer-ended"}).catch(() => {}); } catch {}
  }
  function escape(event) {
    if (event.key === "Escape") leave();
  }
  const observer = new MutationObserver(() => {
    if (!target.isConnected || !target.matches(":popover-open")) leave();
  });
  let parentIndex = null;
  if (parent !== window) {
    // WindowProxy identity and indexed child windows are available across origins.
    for (let i = 0; i < parent.length; i++) {
      if (parent.frames[i] === window) { parentIndex = i; break; }
    }
    if (parentIndex === null) return "Không xác định được khung đang chứa bàn.";
  }
  target.setAttribute(marker,"");
  target.setAttribute("popover","manual");
  try { target.showPopover(); }
  catch { restore(); return "Không thể đưa bộ phát lên trên giao diện bàn."; }
  globalThis.restoreBaccaratVideoLayer = restore;
  document.addEventListener("keydown",escape,true);
  window.addEventListener("pagehide",leave,{once:true});
  target.addEventListener("emptied",leave,{once:true});
  target.addEventListener("ended",leave,{once:true});
  // A player or iframe can be replaced without navigating the table document.
  for (let node = target; node.parentNode; node = node.parentNode)
    observer.observe(node.parentNode,{childList:true});
  return {parentIndex};
}

const videoKey = tabId => "video-only-" + tabId;
async function restoreVideo(tabId) {
  const key = videoKey(tabId);
  const documents = (await chrome.storage.session.get(key))[key] || [];
  await Promise.all(documents.map(async documentId => {
    const target = {tabId,documentIds:[documentId]};
    await chrome.scripting.executeScript({target,func:() => globalThis.restoreBaccaratVideoLayer?.()}).catch(() => {});
    await chrome.scripting.removeCSS({target,files:["video-only.css"],origin:"USER"}).catch(() => {});
  }));
  await chrome.storage.session.remove(key);
}

async function showVideo(tabId) {
  const saved = (await chrome.storage.session.get(frameKey(tabId)))[frameKey(tabId)];
  const frames = await chrome.webNavigation.getAllFrames({tabId});
  let frame = frames?.find(f => f.documentId === saved?.documentId);
  if (!frame) throw Error("Hãy kết nối với bàn đang phát trước.");
  await restoreVideo(tabId);
  let childIndex = null;
  const documents = [];
  try {
    for (;;) {
      const target = {tabId,documentIds:[frame.documentId]};
      documents.push(frame.documentId);
      await chrome.storage.session.set({[videoKey(tabId)]:documents});
      await chrome.scripting.insertCSS({target,files:["video-only.css"],origin:"USER"});
      const [result] = await chrome.scripting.executeScript({target,func:presentVideoLayer,args:[childIndex]});
      if (!result?.result || typeof result.result === "string") throw Error(result?.result || "Khung bàn đã đổi.");
      if (frame.frameId === 0) break;
      childIndex = result.result.parentIndex;
      frame = frames.find(f => f.frameId === frame.parentFrameId);
      if (!frame) throw Error("Trang nguồn đã chuyển sang khung khác.");
    }
  } catch (error) {
    await restoreVideo(tabId);
    throw error;
  }
}
