"use strict";

// Find the upper edge of the felt in a small sample of the displayed video.
// A contiguous band avoids locking on a green button, chip or percentage bar.
function tableBand(ctx, image) {
  const w = 96, h = 90;
  ctx.drawImage(image, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  let start = -1, end = -1, best = null;
  for (let row = 0; row < h; row++) {
    let count = 0;
    for (let x = 15; x < w-15; x++) {
      const i = (row*w+x)*4;
      const r = pixels[i], g = pixels[i+1], b = pixels[i+2];
      if (g > 38 && g > r*1.35 && g >= b*.93 && b > g*.48) count++;
    }
    if (count < 26) continue;
    if (start < 0 || row-end > 3) start = row;
    end = row;
    if (start > h*.2 && end > h*.45 && end-start >= 6 && (!best || end-start > best.span)) {
      best = {start:start/h, end:(end+1)/h, span:end-start};
    }
  }
  return best;
}

// The LAN encoder and the local viewer both crop the same Mobile viewport.
function createMobileCrop() {
  const sample = document.createElement("canvas");
  sample.width = 96;
  sample.height = 90;
  const context = sample.getContext("2d", {willReadFrequently:true});
  let automatic;

  // Keep the detected rail separate from manual panning. A small change
  // in the sampled color boundary must not move the rail when resetting.
  function measure(image, w, h, cover, live, surface) {
    const previous = automatic;
    const same = previous?.w === w && previous.h === h && previous.surface === surface && previous.cover === cover;
    const fallback = {w,h,cover,surface,zoom:100,y:0,end:1};
    if (!live || w/h <= 1.22) return fallback;
    let band;
    try { band = tableBand(context, image); } catch { /* Fall back to the lower center. */ }
    const crop = Math.min(cover, w * .295);
    const framed = band && (band.end-band.start)*h > crop*.29;
    const top = framed ? Math.min(h-crop, Math.max(0, band.start*h - .44*crop)) : h-crop;
    if (same && (!framed || (previous.framed && Math.abs(previous.top-top) < crop*.055 &&
        Math.abs(previous.end-band.end)*h < crop*.065))) return previous;
    return {...fallback, framed, top, end:framed ? band.end : 1,
      zoom:cover/crop*100, y:h > crop ? 100-200*top/(h-crop) : 0};
  }

  // At 100% the source covers the viewport without distortion. Only
  // excess pixels can be panned, keeping both edges inside the video.
  return function cropFor(image, w, h, aspect, manual, live, surface, resample) {
    const cover = Math.min(h, w / aspect);
    if (resample || !automatic || automatic.surface !== surface || automatic.w !== w || automatic.h !== h ||
        automatic.cover !== cover) automatic = measure(image, w, h, cover, live, surface);
    const {zoom, x=0, y} = manual || automatic;
    const crop = cover * 100 / zoom;
    const width = Math.max(1, w/crop/aspect), height = Math.max(1, h/crop);
    const left = (1-width)*(1-x/100)/2, top = (1-height)*(1-y/100)/2;
    // Preserve the green transition when the bottom of the felt is visible.
    const end = top + automatic.end*height;
    const edge = manual && end < .5 ? 1 : Math.min(1, end);
    return {zoom,x,y,width,height,left,top,edge};
  };
}

function mobileFraming(stage, video, output) {
  let sampler, frame, manual, cropFor;
  function fit(resample = true) {
    const image = output.hidden ? video : output;
    const w = image === video ? video.videoWidth : output.width;
    const h = image === video ? video.videoHeight : output.height;
    if (!w || h < 2 || video.readyState < 2 || !stage.clientHeight || !stage.clientWidth) return;
    const next = cropFor(image,w,h,stage.clientWidth/stage.clientHeight,manual,!!video.srcObject,image,resample);
    const {zoom,x,y,width,height,left,top,edge} = next;
    if (frame && frame.zoom === zoom && frame.x === x && frame.y === y &&
        frame.width === width && frame.height === height && frame.edge === edge) return;
    frame = next;
    stage.style.setProperty("--stream-width", width*100+"%");
    stage.style.setProperty("--stream-height", height*100+"%");
    // The existing mobile stylesheet centers both media elements using translateX(-50%).
    video.style.left = output.style.left = (left + width/2)*100+"%";
    stage.style.setProperty("--stream-top", top*100+"%");
    stage.style.setProperty("--felt-end", Math.floor(edge*100)+"%");
  }
  function activate(active) {
    clearInterval(sampler);
    cropFor = createMobileCrop();
    frame = null;
    for (const event of ["loadeddata","resize","playing"]) {
      if (active) video.addEventListener(event,fit);
      else video.removeEventListener(event,fit);
    }
    if (active) {
      fit();
      sampler = setInterval(fit, 1200);
    } else {
      video.style.left = output.style.left = "";
      for (const name of ["stream-width","stream-height","stream-top","felt-end"]) stage.style.removeProperty("--"+name);
    }
  }
  function setFraming(next) {
    manual = next ? {...next} : null;
    if (!video.hidden) fit(false);
  }
  // Preview the presented surface, including the delay buffer. Never create
  // a second capture or show an undelayed frame while the buffer fills.
  function drawPreview(ctx) {
    if (!frame || video.hidden || video.readyState < 2) return null;
    const image = output.hidden ? video : output;
    const {width:w,height:h} = ctx.canvas;
    const {left,top,width,height} = frame;
    ctx.drawImage(image, left*w, top*h, width*w, height*h);
    return frame;
  }
  return {activate, setFraming, drawPreview};
}

// Only the mobile page embedded in Baccarat.exe loads this adapter.
if (window.opener && new URLSearchParams(location.search).get("tool") === "1") {
  window.mountMobileStudio = (stage, {onMode, onFrame, onProfile}) => {
    const video = document.createElement("video");
    const output = document.createElement("canvas");
    video.muted = true;
    video.playsInline = true;
    video.disablePictureInPicture = true;
    video.setAttribute("aria-hidden", "true");
    video.hidden = output.hidden = true;
    stage.prepend(video, output);
    const framing = mobileFraming(stage, video, output);
    const player = createStudioPlayer({
      video, output,
      mediaChanged(active) {
        video.hidden = !active;
        stage.classList.toggle("with-stream", active);
        framing.activate(active);
      },
      refresh() {
        if (player.feedback) onFrame(null, player.feedback);
      }
    });
    player.setDeskVisible(true);
    const render = () => {
      if (!studioDom.active) return;
      const frame = studioDom.state;
      const waiting = !frame && player.status.requestedDelay ? "Chờ hình từ máy phát" : "Chờ dữ liệu bàn";
      onFrame(frame, waiting, BaccaratWagers.source(frame));
    };
    const profile = () => {
      const {name, balance} = BaccaratWallet.state;
      onProfile(name || "Khách", balance);
    };
    addEventListener("studio-dom-change", render);
    addEventListener("baccarat-wallet-change", profile);
    const playback = {
      setSource(next) {
        player.feedback = "";
        onMode(next?.stream ? "live" : next?.file ? "file" : "stopped", {
          wallet:BaccaratWallet, wagers:BaccaratWagers, refreshClock:studioDom.refreshLiveClock
        });
        player.setSource(next);
        profile();
      },
      setDelay:player.setDelay,
      setFraming:framing.setFraming,
      drawPreview:framing.drawPreview,
      get hasSource() { return player.hasSource; },
      get domConnected() { return player.domConnected; }
    };
    window.baccaratPlayback = playback;
    function ready() {
      window.opener?.postMessage({type:"baccarat-desk-ready"}, location.origin);
    }
    function close() {
      removeEventListener("studio-dom-change", render);
      removeEventListener("baccarat-wallet-change", profile);
      removeEventListener("pagehide", leave);
      removeEventListener("pageshow", resume);
      if (window.baccaratPlayback === playback) delete window.baccaratPlayback;
      player.stop();
      video.remove();
      output.remove();
    }
    function resume(event) { if (event.persisted) ready(); }
    function leave(event) {
      if (event.persisted) playback.setSource(null);
      else close();
    }
    addEventListener("pagehide", leave);
    addEventListener("pageshow", resume);
    profile();
    ready();
    return close;
  };
}
