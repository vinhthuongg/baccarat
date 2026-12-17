"use strict";

const statusText = document.getElementById("status");
const choices = document.getElementById("choices");
const retry = document.getElementById("retry");
const videoOnly = document.getElementById("video-only");
const sourceView = document.getElementById("source-view");
const sourceBetPanel = document.getElementById("source-bet");
const sourceBetMode = document.getElementById("source-bet-mode");
const sourceBetToggle = document.getElementById("source-bet-toggle");
const sourceBetStatus = document.getElementById("source-bet-status");
let sourceState = null, sourceRevision = 0;
let tabId;

async function request(type, fields = {}) {
  const response = await chrome.runtime.sendMessage({type,tabId,...fields}).catch(() => null);
  if (!response?.ok) throw Error(response?.error || "Không liên lạc được với tiện ích. Hãy tải lại tiện ích.");
  return response.result;
}

function setBusy(busy) {
  retry.disabled = busy;
  videoOnly.disabled = busy;
  for (const button of choices.children) button.disabled = busy;
  renderSourceControls();
}

function renderSourceControls() {
  const view = sourceState?.view;
  sourceView.hidden = !view?.available && !view?.hidden;
  sourceView.disabled = retry.disabled;
  sourceView.setAttribute("aria-pressed", String(Boolean(view?.hidden)));
  sourceView.textContent = view?.hidden ? "Hiện bố cục bàn nguồn" : "Ẩn bố cục bàn nguồn";
  sourceBetPanel.hidden = !sourceState;
  if (!sourceState) return;
  const {mode,ready,message} = sourceState;
  sourceBetToggle.disabled = retry.disabled || (!mode && !ready);
  sourceBetMode.disabled = retry.disabled || Boolean(mode);
  sourceBetToggle.setAttribute("aria-pressed", String(Boolean(mode)));
  sourceBetToggle.textContent = mode ? "Tắt tự bấm" : "Bật tự bấm";
  if (mode) sourceBetMode.value = mode;
  const note = message || (ready ? "Đang tắt." : "Đang chờ tên bàn và mã ván.");
  if (sourceBetStatus.textContent !== note) sourceBetStatus.textContent = note;
}

async function refreshSourceControls() {
  const revision = ++sourceRevision;
  const state = await request("source-bet-status").catch(() => null);
  if (revision !== sourceRevision) return;
  sourceState = state;
  renderSourceControls();
}

async function changeSource(type, fields) {
  sourceRevision++;
  setBusy(true);
  try {
    sourceState = await request(type,fields);
    if (!sourceState) statusText.textContent = "Bàn đã thay đổi. Nhấn Tìm lại để kết nối.";
  } catch (error) {
    statusText.textContent = error.message;
  } finally { setBusy(false); }
  return sourceState;
}

sourceBetToggle.onclick = () => changeSource("set-source-bet",{mode:sourceState.mode ? null : sourceBetMode.value});
sourceView.onclick = async () => {
  const hidden = !sourceState.view.hidden;
  const state = await changeSource("set-source-view",{hidden});
  if (state?.view.hidden !== hidden) return;
  if (!hidden) statusText.textContent = "Đã hiện bố cục bàn nguồn.";
  else if (!state.view.outerComplete) statusText.textContent = "Đã ẩn bàn. Một số phần của trang vẫn hiển thị do giới hạn của trình duyệt.";
  else statusText.textContent = "Đã ẩn bàn, thanh công cụ, tin nhắn và cửa sổ thông báo. Nhấn Esc trên tab nguồn để hiện lại.";
};

function addChoice(label, action) {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.onclick = async () => {
    setBusy(true);
    try { await action(); }
    catch (error) { statusText.textContent = error.message; }
    finally { setBusy(false); }
  };
  choices.append(button);
}

function fields(frame) {
  return [frame.clock && "bộ đếm", frame.roads && frame.roads + " cầu", frame.hands && "kết quả", frame.stats && "thống kê", frame.messages && "thông báo"].filter(Boolean).join(", ");
}

async function use(frame) {
  await request("connect-frame",{documentId:frame.documentId});
  if (frame.mobile) videoOnly.hidden = true;
  else showVideoButton(await request("video-status"));
  await refreshSourceControls();
  choices.replaceChildren();
  statusText.textContent = frame.mobile
    ? "Đã kết nối với bàn di động ở chế độ chỉ đọc. Trên V79 Mobile, mở cùng bàn, nhấn Chọn tab nguồn rồi chọn tab này."
    : "Đã kết nối " + fields(frame) + ". Trên bàn PC, nhấn Chọn tab phát rồi chọn tab này.";
}

function showVideoButton(enabled) {
  videoOnly.hidden = false;
  videoOnly.setAttribute("aria-pressed", String(enabled));
  videoOnly.textContent = enabled ? "Hiện lại giao diện bàn" : "Chỉ hiện video";
}

videoOnly.onclick = async () => {
  const enabled = videoOnly.getAttribute("aria-pressed") !== "true";
  setBusy(true);
  try {
    await request("set-video-only",{enabled});
    showVideoButton(enabled);
    statusText.textContent = enabled ? "Đang phát video và đồng bộ dữ liệu. Nhấn Esc để hiện lại bàn." : "Đã hiện lại giao diện bàn.";
  } catch (error) {
    statusText.textContent = error.message;
    showVideoButton(await request("video-status"));
  } finally { setBusy(false); }
};

async function scan() {
  setBusy(true);
  choices.replaceChildren();
  statusText.textContent = "Đang tìm dữ liệu bàn trong tab này…";
  try {
    const enabled = await request("video-status");
    videoOnly.hidden = !enabled;
    if (enabled) {
      showVideoButton(true);
      statusText.textContent = "Đang phát video và đồng bộ dữ liệu. Nhấn Esc để hiện lại bàn.";
      return;
    }
    const {candidates,blocked} = await request("find-frames");
    const score = f => (Number(f.clock) + f.roads + Number(f.hands) + Number(f.stats)) * 10 + f.visible;
    candidates.sort((a,b) => score(b) - score(a));
    const best = candidates[0];
    if (best && (!candidates[1] || score(best) > score(candidates[1])) &&
        (!blocked.length || (best.clock && best.roads === 5 && best.hands && best.stats))) {
      await use(best);
      return;
    }
    statusText.textContent = candidates.length ? "Chọn khung có dữ liệu của bàn đang xem."
      : blocked.length ? "Dữ liệu bàn nằm trên một tên miền khác. Kiểm tra tên miền trước khi cho phép đọc dữ liệu."
      : "Chưa thấy bộ đếm, bảng cầu, kết quả hoặc thống kê. Hãy vào một bàn, chờ bảng cầu hiện rồi bấm Tìm lại.";
    for (const frame of candidates) {
      addChoice((frame.mobile ? "Bàn di động · " : "Khung " + frame.frameId + " · ") + frame.host + " · " + fields(frame), () => use(frame));
    }
    for (const pattern of blocked) {
      addChoice("Cho phép " + new URL(pattern).host, async () => {
        // Request only the chosen host, directly inside the user's click.
        if (!await chrome.permissions.request({origins:[pattern]})) {
          statusText.textContent = "Chưa được cấp quyền đọc khung này.";
          return;
        }
        await scan();
      });
    }
    if (blocked.length && !candidates.length) statusText.textContent += " Bạn cũng có thể nhấp phải trực tiếp lên bảng cầu để nối đúng khung.";
  } catch (error) { statusText.textContent = error.message; }
  finally {
    await refreshSourceControls();
    setBusy(false);
  }
}

function setupProfile() {
  const el = key => document.getElementById("profile" + (key ? "-" + key : ""));
  let busy = false, pending, latest = 0;
  async function refresh() {
    const revision = ++latest;
    const data = await request("profile-status").catch(()=>null);
    if (busy || !data || revision !== latest) return;
    el().hidden = false;
    el("setup").hidden = data.enabled;
    el("disconnect").hidden = !data.enabled;
    el("stop").hidden = !data.sharing;
    if (!el("label").value && document.activeElement !== el("label")) el("label").value = data.label;
    el("state").textContent = !data.enabled ? data.browser :
      data.browser + " · " + data.label + " · " + (data.sharing ? "Đang chia sẻ" :
        data.connected ? "Đã kết nối" : "Đang chờ bảng điều khiển");
    pending = data.pending;
    el("request").hidden = !pending;
    el("target").textContent = pending ? "Chia sẻ hình ảnh và dữ liệu bàn của tab “" + data.title + "” với bảng điều khiển?" : "";
  }
  for (const action of ["connect","disconnect","share","decline","stop"]) {
    el(action).onclick = async () => {
      if (busy) return;
      busy = true;
      el("error").hidden = true;
      for (const b of el().querySelectorAll("button")) b.disabled = true;
      try {
        if (action === "connect" && !await chrome.permissions.request({
          permissions:["tabs","tabCapture"], origins:["http://127.0.0.1/*"]
        })) throw Error("Cần quyền xem tab và kết nối với máy này để hiển thị danh sách.");
        await request("profile-"+action,{label:el("label").value,id:pending});
      } catch (error) {
        el("error").textContent = /[À-ỹ]/.test(error.message) ? error.message : "Chưa thể kết nối. Hãy kiểm tra quyền của tiện ích.";
        el("error").hidden = false;
      } finally {
        busy = false;
        for (const b of el().querySelectorAll("button")) b.disabled = false;
        refresh();
      }
    };
  }
  refresh();
  setInterval(()=>{ if (!busy) refresh(); },1000);
}

retry.onclick = scan;
document.getElementById("export").onclick = async () => {
  try {
    const events = await request("export-messages");
    if (!events.length) { statusText.textContent = "Chưa ghi được thông báo trên tab này."; return; }
    events.sort((a,b) => a.at-b.at || a.sequence-b.sequence);
    const rows = events.map(({source,recording,...row})=>row);
    const url = URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:"application/json"}));
    const link = document.createElement("a");
    link.href = url; link.download = "baccarat-thong-bao-"+Date.now()+".json"; link.click();
    setTimeout(() => URL.revokeObjectURL(url),3000);
    statusText.textContent = "Đã xuất " + events.filter(e=>e.visible).length + " thông báo.";
  } catch (error) { statusText.textContent = error.message; }
};
chrome.tabs.query({active:true,currentWindow:true}).then(([tab]) => {
  if (!tab?.id) throw Error("Hãy mở tiện ích từ tab nguồn.");
  tabId = tab.id;
  if (!tab.incognito && chrome.permissions) setupProfile();
  return scan();
}).catch(() => { statusText.textContent = "Hãy mở tiện ích từ tab có bàn đang phát."; });

setInterval(() => { if (tabId && !retry.disabled) refreshSourceControls(); }, 1000);
