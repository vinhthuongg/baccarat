"use strict";

// Each window owns its video clone and buffer. The tool owns the capture and DOM reader.
function createStudioPlayer({video, output, mediaChanged, refresh, onStop, initialDelay = 0}) {
  const delay = new StudioDelay(video, output);
  let requestedDelay = initialDelay, source = null, visible = false;
  let feedback = "";
  delay.onPresentation = () => studioDom.sync(requestedDelay, delay.frameTime);
  let fps = null;
  let statsTimer = 0;
  let callback = null;
  let trackReader = null;
  let processorUnavailable = false;
  let presented = 0;
  let bufferFailed = false;

  function stopTrackReader() {
    const reader = trackReader;
    trackReader = null;
    if (reader) reader.cancel().catch(() => {});
  }

  function sampleImage(now, image) {
    try { delay.capture(now, image); }
    catch {
      bufferFailed = true;
      stopTrackReader();
      delay.clear();
      delay.output.hidden = false;
      feedback = "Không thể phát trễ video này. Đưa độ trễ về 0 để xem trực tiếp.";
      refresh();
    }
  }

  // A covered <video> can receive as few as one presentation callback per
  // second. Read the shared track directly while the delay canvas is on top.
  async function sampleTrack() {
    const track = source?.stream?.getVideoTracks()[0];
    if (!visible || !delay.ms || !track || bufferFailed) {
      stopTrackReader();
      return;
    }
    if (trackReader || processorUnavailable || typeof MediaStreamTrackProcessor !== "function") return;
    let reader;
    try {
      reader = new MediaStreamTrackProcessor({track, maxBufferSize:1}).readable.getReader();
      trackReader = reader;
      while (trackReader === reader) {
        const {value:frame, done} = await reader.read();
        if (done) break;
        try {
          if (trackReader === reader) sampleImage(performance.now(), frame);
        } finally { frame.close(); }
      }
    } catch {
      if (!reader || trackReader === reader) processorUnavailable = true;
    } finally {
      if (trackReader === reader) {
        trackReader = null;
        processorUnavailable = true;
      }
      reader?.releaseLock();
    }
  }

  function stopSampling() {
    stopTrackReader();
    clearInterval(statsTimer);
    if (callback !== null) {
      if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(callback);
      else cancelAnimationFrame(callback);
    }
    callback = null;
    delay.clear();
    fps = null;
  }

  function sizeBuffer() {
    const sourceRate = source?.stream?.getVideoTracks()[0]?.getSettings().frameRate;
    delay.configure(sourceRate || 60);
    if (visible) delay.set(requestedDelay);
    studioDom.sync(delay.ms, delay.frameTime);
    sampleTrack();
    refresh();
  }

  function startSampling() {
    stopSampling();
    sizeBuffer();
    let lastMediaTime = -1;
    function sample(now, meta) {
      if (meta) presented = meta.presentedFrames;
      const mediaTime = meta?.mediaTime ?? video.currentTime;
      if (delay.ms && !trackReader && !bufferFailed && mediaTime !== lastMediaTime && video.readyState >= 2) {
        sampleImage(now, video);
      }
      lastMediaTime = mediaTime;
      callback = video.requestVideoFrameCallback ? video.requestVideoFrameCallback(sample) : requestAnimationFrame(sample);
    }
    callback = video.requestVideoFrameCallback ? video.requestVideoFrameCallback(sample) : requestAnimationFrame(sample);
    const frameCount = () => {
      if (video.requestVideoFrameCallback) return presented;
      const q = video.getVideoPlaybackQuality?.();
      return q ? q.totalVideoFrames - q.droppedVideoFrames : null;
    };
    let lastTime = performance.now(), previous = null, previousDrawn = delay.drawn, wasDelayed = false;
    statsTimer = setInterval(() => {
      const now = performance.now(), count = frameCount(), delayed = Boolean(delay.ms);
      if (delayed && source?.stream) studioDom.refreshLiveClock();
      if (previous !== null && count !== null && delayed === wasDelayed) {
        const frames = delayed ? delay.drawn - previousDrawn : count - previous;
        fps = Math.max(0, Math.round(frames * 1000 / (now - lastTime)));
      } else fps = null;
      lastTime = now;
      previous = count;
      previousDrawn = delay.drawn;
      wasDelayed = delayed;
      refresh();
    }, 1000);
  }

  function stop() {
    onStop?.();
    studioDom.attach(null);
    stopSampling();
    delay.ms = 0;
    video.onresize = video.onloadedmetadata = video.onerror = null;
    video.pause();
    video.srcObject = null;
    video.removeAttribute("src");
    video.load();
    source?.stream?.getTracks().forEach(track => track.stop());
    if (source?.url) URL.revokeObjectURL(source.url);
    source = null;
    mediaChanged(false);
    refresh();
  }

  function resume() {
    if (!source || !visible) return;
    const playing = source;
    video.play().then(() => {
      if (source !== playing || !visible) return;
      startSampling();
    }).catch(error => {
      if (source !== playing || error.name === "AbortError") return;
      feedback = "Trình duyệt chưa phát được nguồn video này.";
      stop();
    });
  }

  function install(next) {
    stop();
    source = next;
    processorUnavailable = false;
    feedback = "";
    bufferFailed = false;
    video.loop = !next.stream;
    video.onresize = video.onloadedmetadata = sizeBuffer;
    video.onerror = () => {
      if (source !== next) return;
      feedback = "Không đọc được nguồn video. Hãy chọn tab hoặc tệp khác.";
      stop();
    };
    if (next.stream) {
      const track = next.stream.getVideoTracks()[0];
      studioDom.sync(requestedDelay, null);
      studioDom.attach(next.feed || track);
      track.addEventListener("ended", () => {
        if (source !== next) return;
        feedback = "Đã kết thúc chia sẻ tab.";
        stop();
      }, {once:true});
      video.srcObject = next.stream;
    } else video.src = next.url;
    mediaChanged(true);
    resume();
    refresh();
  }

  function setDelay(ms) {
    if (!Number.isFinite(ms)) return;
    requestedDelay = Math.max(0, Math.min(maxStudioDelay, ms));
    bufferFailed = false;
    feedback = "";
    delay.set(requestedDelay);
    studioDom.sync(delay.ms, delay.frameTime);
    sampleTrack();
    refresh();
  }

  function setDeskVisible(next) {
    if (visible === next) return;
    visible = next;
    if (next) resume();
    else {
      video.pause();
      stopSampling();
    }
    refresh();
  }

  function setSource(next) {
    if (next?.stream) install({stream:next.stream.clone(), feed:next.feed});
    else if (next?.file) install({url:URL.createObjectURL(next.file), fileName:next.file.name});
    else stop();
  }

  return {
    stop, install, resume, setDeskVisible, setDelay, setSource,
    get status() { return {source, visible, fps, requestedDelay, delay, bufferFailed}; },
    get feedback() { return feedback; },
    set feedback(value) { feedback = value; },
    get hasSource() { return Boolean(source); },
    get domConnected() { return studioDom.active && Boolean(studioDom.state?.found); }
  };
}
