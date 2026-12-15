"use strict";

const sourceChromeKey = tabId => "source-chrome-" + tabId;

// This runs in the documents that enclose the selected table frame.
function maskSourceChrome(enabled) {
  if (!enabled) {
    globalThis.restoreBaccaratSourceChrome?.();
    return;
  }
  if (globalThis.restoreBaccaratSourceChrome) return;
  const root = document.documentElement;
  const marker = "data-dom-bridge-chrome-hidden";
  const scrollbarMarker = "data-dom-bridge-scrollbar-hidden";
  const blur = event => {
    if (event.target?.closest?.(".menu-top,#goHome2,.chat")) event.target.blur?.();
  };
  function restore() {
    root.removeAttribute(marker);
    root.removeAttribute(scrollbarMarker);
    document.removeEventListener("focusin",blur,true);
    document.removeEventListener("keydown",leave,true);
    window.removeEventListener("pagehide",leave);
    delete globalThis.restoreBaccaratSourceChrome;
  }
  function leave(event) {
    if (event.type === "keydown" && event.key !== "Escape") return;
    restore();
    try { chrome.runtime.sendMessage({type:"source-view-ended"}).catch(() => {}); } catch {}
  }
  root.setAttribute(marker,"");
  root.setAttribute(scrollbarMarker,"");
  blur({target:document.activeElement});
  document.addEventListener("focusin",blur,true);
  document.addEventListener("keydown",leave,true);
  window.addEventListener("pagehide",leave,{once:true});
  globalThis.restoreBaccaratSourceChrome = restore;
}

async function restoreSourceChrome(tabId) {
  const key = sourceChromeKey(tabId);
  const { [key]: documents = [] } = await chrome.storage.session.get(key);
  await Promise.all(documents.map(async documentId => {
    const target = {tabId, documentIds:[documentId]};
    await chrome.scripting.executeScript({target,func:maskSourceChrome,args:[false]}).catch(() => {});
    await chrome.scripting.removeCSS({target,files:["source-view.css"],origin:"USER"}).catch(() => {});
  }));
  await chrome.storage.session.remove(key);
}

async function hideSourceChrome(tabId) {
  const key = frameKey(tabId);
  const { [key]: source } = await chrome.storage.session.get(key);
  const frames = await chrome.webNavigation.getAllFrames({tabId});
  const table = frames?.find(frame => frame.documentId === source?.documentId);
  if (!table) return false;

  const outer = [];
  let parent = table.parentFrameId;
  while (parent >= 0) {
    const frame = frames.find(frame => frame.frameId === parent);
    if (!frame) break;
    outer.push(frame.documentId);
    parent = frame.parentFrameId;
  }
  const storageKey = sourceChromeKey(tabId);
  const { [storageKey]: documents = [] } = await chrome.storage.session.get(storageKey);
  for (const documentId of outer) {
    if (documents.includes(documentId)) continue;
    const target = {tabId, documentIds:[documentId]};
    try {
      await chrome.scripting.insertCSS({target,files:["source-view.css"],origin:"USER"});
      await chrome.scripting.executeScript({target,func:maskSourceChrome,args:[true]});
      await chrome.storage.session.set({[storageKey]:[...documents,documentId]});
      documents.push(documentId);
    } catch {
      await chrome.scripting.executeScript({target,func:maskSourceChrome,args:[false]}).catch(() => {});
      await chrome.scripting.removeCSS({target,files:["source-view.css"],origin:"USER"}).catch(() => {});
    }
  }
  return parent < 0 && outer.every(documentId => documents.includes(documentId));
}
