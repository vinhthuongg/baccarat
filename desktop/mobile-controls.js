"use strict";

// Runs in the Tool. Only the Mobile viewer receives framing changes.
function createMobileControls(withMobile, fallbackPreview) {
  const get = id => document.getElementById(id);
  const panel = get("mobile-framing"), preview = get("mobile-preview");
  const hint = get("preview-hint"), mode = get("framing-mode");
  const center = get("mobile-center"), auto = get("mobile-auto");
  const ctx = preview.getContext("2d", {alpha:false});
  const key = "baccarat.mobile-framing.v1";
  const inputs = {zoom:get("mobile-zoom"), x:get("mobile-x"), y:get("mobile-y")};
  const clamp = n => Math.min(100, Math.max(-100, n));
  let manual = null, shown = null, drag = null, timer;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved && [saved.zoom,saved.x,saved.y].every(Number.isFinite) &&
        saved.zoom >= 100 && saved.zoom <= 400) {
      manual = {zoom:saved.zoom, x:clamp(saved.x), y:clamp(saved.y)};
    }
  } catch { /* Use automatic framing when storage is unavailable. */ }

  function render(frame) {
    shown = frame;
    preview.hidden = !frame;
    hint.hidden = !!frame;
    if (!frame) {
      drag = null;
      ctx.clearRect(0, 0, preview.width, preview.height);
    }
    const values = frame || manual || {zoom:100, x:0, y:0};
    for (const [axis, input] of Object.entries(inputs)) {
      const n = Math.round(values[axis]);
      if (input.valueAsNumber !== n) input.value = n;
      const label = (axis !== "zoom" && n > 0 ? "+" : "") + n + "%";
      const output = get(input.id + "-value");
      if (output.value !== label) output.value = label;
      input.disabled = !frame || (axis === "x" && frame.width <= 1.00001) ||
        (axis === "y" && frame.height <= 1.00001);
    }
    center.disabled = !frame;
    auto.disabled = !manual;
    mode.classList.toggle("manual", !!manual);
    const label = manual ? "Thủ công" : "Tự động";
    if (mode.textContent !== label) mode.textContent = label;
  }
  function repaint(force = false) {
    let frame = null;
    withMobile(player => { frame = player.drawPreview(ctx); });
    if (!frame) frame = fallbackPreview?.(ctx) || null;
    if (force || frame !== shown) {
      if (frame) preview.parentElement.style.setProperty("--felt-end", Math.floor(frame.edge*100)+"%");
      render(frame);
    }
  }
  function sync(player) {
    player.setFraming(manual);
  }
  function apply(next) {
    manual = next;
    try {
      if (manual) localStorage.setItem(key, JSON.stringify(manual));
      else localStorage.removeItem(key);
    } catch { /* Keep settings for this session. */ }
    withMobile(sync);
    repaint(true);
  }

  // Keep the point in the middle of the preview fixed while zooming.
  // Pan values express a fraction of the spare room on each axis.
  function rescale(position, size, ratio) {
    return size*ratio > 1.00001 ? clamp(position*(size-1)*ratio/(size*ratio-1)) : 0;
  }
  for (const [axis, input] of Object.entries(inputs)) {
    input.oninput = () => {
      if (!shown) return;
      const {zoom, x, y, width, height} = shown;
      const value = input.valueAsNumber;
      if (axis !== "zoom") return apply({zoom, x, y, [axis]:value});
      const ratio = value/zoom;
      apply({zoom:value, x:rescale(x,width,ratio), y:rescale(y,height,ratio)});
    };
  }
  center.onclick = () => { if (shown) apply({zoom:shown.zoom, x:0, y:0}); };
  auto.onclick = () => apply(null);
  preview.onpointerdown = event => {
    if (!shown || !event.isPrimary || event.button !== 0) return;
    preview.setPointerCapture(event.pointerId);
    drag = {id:event.pointerId, startX:event.clientX, startY:event.clientY,
      rect:preview.getBoundingClientRect(), frame:shown};
  };
  preview.onpointermove = event => {
    if (drag?.id !== event.pointerId) return;
    const {zoom,x,y,width,height} = drag.frame;
    const dx = event.clientX - drag.startX, dy = event.clientY - drag.startY;
    apply({zoom,
      x:width > 1.00001 ? clamp(x + 200*dx/drag.rect.width/(width-1)) : 0,
      y:height > 1.00001 ? clamp(y + 200*dy/drag.rect.height/(height-1)) : 0});
  };
  preview.onlostpointercapture = () => { drag = null; };

  function display(active) {
    if (panel.hidden === !active) return;
    panel.hidden = !active;
    clearInterval(timer);
    render(null);
    if (active) timer = setInterval(() => {
      if (!document.hidden) repaint();
    }, 100);
  }
  return {display, sync, get manual() { return manual; }};
}
