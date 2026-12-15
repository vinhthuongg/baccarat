"use strict";

const studioSettings = (() => {
  const video = byId("studio-video");
  const fileInput = byId("local-video-file");
  const mediaSupported = Boolean(navigator.mediaDevices?.getDisplayMedia);
  let choosing = false, revision = 0;
  const linked = new URLSearchParams(location.search).has("tool") && Boolean(window.opener);
  const delayControl = createDelayControl(ms => player.setDelay(ms), {
    preference:linked ? null : "pc",
    onEdit:ms => window.baccaratPlayback?.onDelayEdit?.(ms)
  });
  const player = createStudioPlayer({
    video, output:byId("studio-delay"), initialDelay:delayControl.value, refresh,
    onStop() { revision++; choosing = false; },
    mediaChanged(active) {
      byId("desk").classList.toggle("has-media", active);
      byId("studio-image").hidden = active;
    }
  });
  const {stop, install, resume, setDeskVisible} = player;
  const formatDelay = n => n < 1000 ? n + " ms" : (n / 1000).toLocaleString("vi-VN") + " s";

  function refresh() {
    const ui = panelBody.querySelector(".studio-settings");
    if (!ui || !panel.open) return;
    const {source, visible, fps, delay, bufferFailed} = player.status;
    const title = source?.stream ? "Tab đang chia sẻ" : source ? source.fileName : "Chưa chọn video";
    const values = [title];
    if (source && video.videoWidth) values.push(video.videoWidth + " × " + video.videoHeight);
    if (source && visible && fps !== null) values.push(fps + " FPS");
    if (source && visible && delay.ms && !bufferFailed) {
      values.push(delay.age ? "Độ trễ thực tế " + formatDelay(delay.age) : "Đang đệm " + formatDelay(delay.ms));
    }
    if (source && !visible) values.push("Chờ vào bàn");
    ui.querySelector(".source-metrics").textContent = values.join(" · ");
    const choose = ui.querySelector('[data-source="tab"]');
    choose.disabled = choosing || !mediaSupported;
    choose.textContent = choosing ? "Đang chọn tab…" : source?.stream ? "Đổi tab phát" : "Chọn tab phát";
    ui.querySelector('[data-source="stop"]').hidden = !source && !choosing;
    const hint = !mediaSupported ? "Để chia sẻ tab, hãy mở bàn từ bảng điều khiển trong Chrome hoặc Edge trên máy tính."
      : "";
    ui.querySelector(".source-feedback").textContent = player.feedback || hint;
    ui.querySelector('[data-dom="enabled"]').checked = studioDom.enabled;
    const track = source?.stream?.getVideoTracks()[0];
    const status = !studioDom.enabled ? "Đã tắt đồng bộ dữ liệu bàn." : !track ? "Chọn tab phát để đồng bộ dữ liệu bàn."
      : !track.getCaptureHandle ? "Để đồng bộ, hãy mở bàn và tab nguồn trong Chrome hoặc Edge."
      : studioDom.state?.found ? "Đã đồng bộ dữ liệu bàn với video."
      : "Đang chờ dữ liệu bàn khớp với video.";
    ui.querySelector(".dom-status").textContent = status;
  }

  async function pickTab() {
    if (choosing || !mediaSupported) return;
    const attempt = ++revision;
    choosing = true;
    player.feedback = "";
    refresh();
    let stream;
    try {
      stream = await chooseStudioTab();
      if (attempt !== revision) return;
      install({stream});
      stream = null;
    } catch (error) {
      if (attempt !== revision) return;
      player.feedback = error.message;
    } finally {
      stream?.getTracks().forEach(track => track.stop());
      if (attempt === revision) choosing = false;
      refresh();
    }
  }

  fileInput.onchange = () => {
    const file = fileInput.files[0];
    if (file) install({url:URL.createObjectURL(file), fileName:file.name});
    fileInput.value = "";
  };
  window.addEventListener("pagehide", stop);


  function open() {
    const ui = byId("studio-settings").content.firstElementChild.cloneNode(true);
    const form = ui.querySelector("form");
    const profile = BaccaratWallet.state;
    form.elements.displayName.value = profile.name;
    form.elements.balance.value = profile.balance ?? "";
    let initialBalance = form.elements.balance.value;
    form.onsubmit = async event => {
      event.preventDefault();
      const name = form.elements.displayName.value.trim();
      const input = form.elements.balance.value;
      try {
        await BaccaratWallet.change(account => {
          account.name = name;
          if (input !== initialBalance) account.balance = input === "" ? null : Number(input);
          return true;
        });
        form.elements.balance.value = BaccaratWallet.state.balance ?? "";
        initialBalance = form.elements.balance.value;
        ui.querySelector(".save-status").textContent = "Đã lưu";
      } catch { ui.querySelector(".save-status").textContent = "Không lưu được tài khoản"; }
    };
    ui.querySelector('[data-source="tab"]').onclick = pickTab;
    ui.querySelector('[data-dom="enabled"]').onchange = event => {
      studioDom.setEnabled(event.target.checked);
      refresh();
    };
    ui.querySelector('[data-source="file"]').onclick = () => fileInput.click();
    ui.querySelector('[data-source="stop"]').onclick = () => {
      player.feedback = "";
      stop();
    };
    delayControl.bind(ui.querySelector('input[type="range"]'),ui.querySelector("output"),formatDelay);
    ui.querySelector(".delay-limit").textContent = formatDelay(maxStudioDelay);
    showPanel("Tài khoản và luồng video", ui);
    refresh();
  }

  if (linked) {
    window.baccaratPlayback = {
      setSource:player.setSource, setDelay:delayControl.receive, onDelayEdit:null,
      get hasSource() { return player.hasSource; },
      get domConnected() { return player.domConnected; }
    };
    window.addEventListener("load", () => window.opener?.postMessage({type:"baccarat-desk-ready"}, location.origin), {once:true});
  }
  return {open, resume, setDeskVisible};
})();
