"use strict";

function createSourceView() {
  const marker = "data-dom-bridge-table-hidden";
  const chromeMarker = "data-dom-bridge-chrome-hidden";
  const root = document.documentElement;
  let hidden = false, panel = null;

  function findPanel() {
    const root = document.getElementById("currentGameTable")?.closest(".game_main");
    return root?.querySelector("#betBoxPlayer") && root.querySelector("#betBoxBanker") ? root : null;
  }

  function blurHiddenControl(event) {
    const el = event.target;
    if (hidden && (panel?.contains(el) || el?.closest?.(".menu-top,#goHome2,.chat"))) el.blur?.();
  }

  function update() {
    const next = hidden ? findPanel() : null;
    if (panel === next) return;
    panel?.removeAttribute(marker);
    panel = next;
    panel?.setAttribute(marker, "");
    blurHiddenControl({target:document.activeElement});
  }

  function configure(enabled) {
    if (enabled && !findPanel()) throw Error("Chưa tìm thấy giao diện bàn chứa cửa Tay con và Nhà cái.");
    hidden = enabled;
    root.toggleAttribute(chromeMarker, enabled);
    root.toggleAttribute("data-dom-bridge-scrollbar-hidden", enabled);
    update();
  }

  function escape(event) {
    if (!hidden || event.key !== "Escape") return;
    configure(false);
    notifyOuterView();
  }

  function notifyOuterView() {
    try { chrome.runtime.sendMessage({type:"source-view-ended"}).catch(() => {}); } catch {}
  }

  function hits(box) {
    const masked = panel?.contains(box) && panel.hasAttribute(marker) ? panel : null;
    const chromeMasked = root.hasAttribute(chromeMarker);
    // Test the original hit target with our styling suspended for this task.
    masked?.removeAttribute(marker);
    if (chromeMasked) root.removeAttribute(chromeMarker);
    try {
      const {left, top, width, height} = box.getBoundingClientRect();
      return box.contains(document.elementFromPoint(left + width / 2, top + height / 2));
    } finally {
      masked?.setAttribute(marker, "");
      if (chromeMasked) root.setAttribute(chromeMarker, "");
    }
  }

  document.addEventListener("focusin", blurHiddenControl, true);
  document.addEventListener("keydown", escape, true);
  return {
    configure, update, hits,
    status:() => ({available:Boolean(findPanel()),hidden}),
    stop() {
      if (hidden) notifyOuterView();
      configure(false);
      document.removeEventListener("focusin", blurHiddenControl, true);
      document.removeEventListener("keydown", escape, true);
    }
  };
}
