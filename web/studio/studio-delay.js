"use strict";

const maxStudioDelay = 30_000;
const maxPacketBytes = 256 * 1024 ** 2;

// Storage is only a launch preference. Never subscribe to changes from
// unrelated windows or old builds. A linked PC reports edits to its own Tool.
function createDelayControl(apply, {preference, onEdit} = {}) {
  const key = "baccarat.delay.v2." + preference;
  const normalize = n => Number.isFinite(n) ? Math.round(Math.max(0, Math.min(maxStudioDelay,n))/10)*10 : 0;
  let value = 0, drag = null, render = () => {};
  if (preference) {
    let saved = null;
    try { saved = sessionStorage.getItem(key); } catch { /* Tab storage unavailable. */ }
    try { saved ??= localStorage.getItem(key); } catch { /* Persistent storage unavailable. */ }
    value = normalize(Number(saved));
    try { sessionStorage.setItem(key,String(value)); } catch { /* Keep the in-memory value. */ }
  }

  function receive(ms, force = false) {
    const next = normalize(ms);
    if (drag) { drag.pending = next; return; }
    if (value === next && !force) return;
    value = next;
    if (preference) {
      try { sessionStorage.setItem(key,String(value)); } catch { /* Keep the in-memory value. */ }
      try { localStorage.setItem(key,String(value)); } catch { /* Session only. */ }
    }
    render();
    apply(next);
  }
  function commit(ms, force = false) {
    receive(ms, force);
    onEdit?.(value);
  }
  function bind(range, output, format) {
    const label = () => { output.value = format(range.valueAsNumber); };
    render = () => {
      if (range.valueAsNumber !== value) range.value = String(value);
      label();
    };
    range.max = String(maxStudioDelay);
    render();

    // Follow the pointer immediately, but reconfigure all video buffers just
    // once on release. Keyboard steps remain immediate.
    function finish(event) {
      if (!drag || (event.pointerId != null && event.pointerId !== drag.id)) return;
      const {edited,pending} = drag;
      drag = null;
      window.removeEventListener("pointerup",finish,true);
      window.removeEventListener("pointercancel",finish,true);
      window.removeEventListener("blur",finish);
      if (edited) commit(range.valueAsNumber,pending != null);
      else if (pending != null) receive(pending);
    }
    range.onpointerdown = event => {
      if (drag || !event.isPrimary || event.button !== 0) return;
      drag = {id:event.pointerId,edited:false};
      window.addEventListener("pointerup",finish,true);
      window.addEventListener("pointercancel",finish,true);
      window.addEventListener("blur",finish);
    };
    range.oninput = () => {
      label();
      if (drag) drag.edited = true;
      else commit(range.valueAsNumber);
    };
    range.onchange = finish;
  }
  return {bind,receive,get value(){ return value; }};
}

// Keep long delays as encoded packets in memory. Decode just before the
// presentation deadline so full-resolution decoded surfaces stay short-lived.
class StudioPacketBuffer {
  constructor(onFrame, onPacket, onError) {
    this.onFrame = onFrame;
    this.onPacket = onPacket;
    this.onError = onError;
    this.packets = [];
    this.bytes = 0;
    this.lastKey = -Infinity;
    this.closed = false;
  }

  async start(width, height, fps) {
    // Reserve space for keyframe spikes throughout a full 30-second history.
    const sustainedBitrate = maxPacketBytes * 8 * 0.8 / (maxStudioDelay / 1000);
    const base = {width, height, framerate:fps, latencyMode:"realtime",
      bitrate:Math.round(Math.min(sustainedBitrate, Math.max(6e6, width * height * fps * 0.24)))};
    for (const codec of ["avc1.420034", "vp8"]) {
      const config = {...base, codec};
      if (codec.startsWith("avc1")) config.avc = {format:"annexb"};
      const decoderConfig = {codec, codedWidth:width, codedHeight:height, optimizeForLatency:true};
      try {
        const [enc, dec] = await Promise.all([VideoEncoder.isConfigSupported(config), VideoDecoder.isConfigSupported(decoderConfig)]);
        if (this.closed) return;
        if (!enc.supported || !dec.supported) continue;
        this.decoder = new VideoDecoder({output:frame => {
          if (this.closed) frame.close();
          else this.onFrame(frame);
        }, error:this.onError});
        this.decoder.ondequeue = this.onPacket;
        this.decoder.configure(decoderConfig);
        this.encoder = new VideoEncoder({
          output:packet => {
            if (this.closed) return;
            this.packets.push(packet);
            this.bytes += packet.byteLength;
            if (this.bytes > maxPacketBytes) this.onError();
            else this.onPacket();
          }, error:this.onError
        });
        this.encoder.configure(config);
        return;
      } catch {
        this.closeCodecs();
        if (this.closed) return;
      }
    }
    this.onError();
  }

  capture(video, now) {
    if (!this.encoder || this.encoder.encodeQueueSize > 2) return;
    const frame = new VideoFrame(video, {timestamp:Math.round(now * 1000)});
    const keyFrame = now - this.lastKey >= 500;
    try {
      this.encoder.encode(frame, {keyFrame});
      if (keyFrame) this.lastKey = now;
    } finally { frame.close(); }
  }

  decode(due) {
    if (!this.decoder) return;
    // After a large downward seek, restart at the nearest preceding keyframe.
    if (this.packets.length && this.packets[0].timestamp / 1000 < due - 250) {
      const key = this.packets.findLastIndex(p => p.type === "key" && p.timestamp / 1000 <= due);
      if (key > 0) {
        for (const p of this.packets.splice(0, key)) this.bytes -= p.byteLength;
      }
    }
    while (this.packets.length && this.packets[0].timestamp / 1000 <= due + 30 && this.decoder.decodeQueueSize < 4) {
      const packet = this.packets.shift();
      this.bytes -= packet.byteLength;
      this.decoder.decode(packet);
    }
  }

  closeCodecs() {
    for (const codec of [this.encoder, this.decoder]) {
      if (codec && codec.state !== "closed") codec.close();
    }
    this.encoder = this.decoder = null;
  }

  close() {
    this.closed = true;
    this.closeCodecs();
    this.packets.length = this.bytes = 0;
  }
}

class StudioDelay {
  constructor(video, output) {
    this.video = video;
    this.output = output;
    this.ctx = output.getContext("2d", {alpha:false});
    this.frames = [];
    this.pool = [];
    this.drawn = this.age = this.ms = 0;
    this.width = this.height = 0;
    this.lastRaw = -Infinity;
  }

  configure(fps) {
    const {videoWidth:w, videoHeight:h} = this.video;
    if (this.width !== w || this.height !== h) {
      this.clear();
      this.codecFailed = false;
    }
    this.width = w;
    this.height = h;
    this.fps = Math.min(240, Math.max(1, fps || 60));
    this.capacity = w && h ? Math.max(1, Math.min(180, Math.floor(256 * 1024 ** 2 / (w * h * 4)) - 2)) : 0;
    this.set(this.ms);
  }

  set(ms) {
    if (this.ms !== ms) this.age = 0;
    this.ms = Math.max(0, Math.min(maxStudioDelay, ms));
    if (!this.ms) {
      this.clear();
      return;
    }
    // Cover the undelayed video immediately, including while the buffer fills.
    this.output.hidden = false;
    if (!this.width || !this.height) return;
    if (this.output.width !== this.width || this.output.height !== this.height) {
      this.output.width = this.width;
      this.output.height = this.height;
    }
    const neededFrames = Math.ceil(this.ms * this.fps / 1000) + 3;
    if (neededFrames <= this.capacity && this.packets) this.dropPackets();
    if (neededFrames > this.capacity && !this.packets && !this.codecFailed &&
        typeof VideoEncoder === "function" && typeof VideoDecoder === "function" && typeof VideoFrame === "function") {
      const buffer = new StudioPacketBuffer(frame => {
        this.frames.push({time:frame.timestamp / 1000, image:frame});
        this.schedule();
      }, () => this.schedule(), () => {
        if (this.packets !== buffer) return;
        this.codecFailed = true;
        this.dropPackets();
      });
      this.packets = buffer;
      buffer.start(this.width, this.height, this.fps);
    }
    this.schedule();
  }

  dropPackets() {
    this.packets?.close();
    this.packets = null;
  }

  release(frame, recycle) {
    if (!frame.surface) frame.image.close();
    else if (recycle) this.pool.push(frame.surface);
    else frame.image.width = 0;
  }

  clear() {
    this.frameTime = null;
    this.onPresentation?.();
    this.dropPackets();
    clearTimeout(this.paintId);
    this.paintId = 0;
    for (const frame of this.frames) this.release(frame, false);
    for (const surface of this.pool) surface.canvas.width = 0;
    this.frames.length = this.pool.length = 0;
    this.age = 0;
    this.lastRaw = -Infinity;
    this.output.width = this.output.height = 1;
    this.output.hidden = true;
  }

  capture(now, image = this.video) {
    if (!this.ms || !this.width || !this.height) return;
    if (this.packets?.encoder) {
      try { this.packets.capture(image, now); }
      catch { this.packets.onError(); }
    } else {
      // Without WebCodecs, keep the requested timestamps and dimensions. Space
      // out the copies when the entire history would exceed the memory budget.
      const interval = this.ms / Math.max(1, this.capacity - 2);
      if (now - this.lastRaw < interval - 1 || this.frames.length >= this.capacity) return;
      let surface = this.pool.pop();
      if (!surface) {
        const canvas = document.createElement("canvas");
        canvas.width = this.width;
        canvas.height = this.height;
        surface = {canvas, ctx:canvas.getContext("2d", {alpha:false})};
      }
      surface.ctx.drawImage(image, 0, 0, this.width, this.height);
      this.frames.push({time:now, image:surface.canvas, surface});
      this.lastRaw = now;
    }
    this.schedule();
  }

  schedule() {
    if (!this.ms) return;
    // Drive playback by frame deadlines. Browsers may throttle animation
    // callbacks even while the shared video track delivers full-rate frames.
    let due = this.frames.length ? this.frames[0].time + this.ms : Infinity;
    const queue = this.packets;
    if (queue?.packets.length && queue.decoder?.decodeQueueSize < 4) {
      due = Math.min(due, queue.packets[0].timestamp / 1000 + this.ms - 30);
    }
    if (!Number.isFinite(due) || (this.paintId && this.paintAt <= due)) return;
    clearTimeout(this.paintId);
    this.paintAt = due;
    this.paintId = setTimeout(this.paint, Math.max(0, Math.ceil(due - performance.now())));
  }

  paint = () => {
    this.paintId = 0;
    const now = performance.now();
    const due = now - this.ms;
    try { this.packets?.decode(due); }
    catch { this.packets?.onError(); }
    let latest;
    while (this.frames.length && this.frames[0].time <= due + 1) {
      if (latest) this.release(latest, !this.packets?.encoder);
      latest = this.frames.shift();
    }
    if (latest) {
      this.ctx.drawImage(latest.image, 0, 0, this.width, this.height);
      this.frameTime = latest.time;
      this.onPresentation?.();
      this.age = Math.round(now - latest.time);
      this.drawn++;
      this.release(latest, !this.packets?.encoder);
    }
    if (this.frames.length || this.packets?.packets.length) this.schedule();
  };
}
