"use strict";

// This list belongs to the local controller. The phone never needs tab titles,
// hostnames, profile names or the stream awaiting the operator's approval.
function createTabList({onChoose,onRefresh,onCancel,onAccept}) {
  const get = name => document.getElementById("tab-" + name);
  const picker = get("picker"), mode = document.getElementById("mode");
  const search = get("search"), filter = get("profile"), results = get("results");
  const count = get("count"), empty = get("empty"), error = get("error");
  const stage = get("stage"), video = get("video"), accept = get("accept");
  const playing = get("playing");
  let profiles = [], active;
  const names = new Map(), windows = new Map();

  function node(tag, text, className) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    item.textContent = text;
    return item;
  }
  const normalize = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/đ/g,"d");
  const tabKey = (profile,tab) => profile.id + "/" + tab.id;
  const title = tab => tab.title || tab.host || "Tab không có tiêu đề";
  const identity = profile => profile.browser + " · " + (names.get(profile.id) || profile.label);
  const position = (profile,tab) => "Cửa sổ " + windows.get(profile.id).get(tab.windowId) + " · Tab " + (tab.index+1);
  function draw() {
    const words = normalize(search.value.trim()).split(/\s+/);
    const before = results.contains(document.activeElement) ? document.activeElement.dataset.focusKey : null;
    const list = document.createDocumentFragment();
    let focused, shown = 0, total = 0;
    for (const profile of profiles) {
      total += profile.tabs.length;
      if (filter.value && filter.value !== profile.id) continue;
      const group = document.createElement("ul");
      for (const tab of profile.tabs) {
        const detail = position(profile,tab) + (tab.host ? " · " + tab.host : "");
        const description = [identity(profile),title(tab),detail,tab.table].join(" ");
        const haystack = normalize(description);
        if (!words.every(word => haystack.includes(word))) continue;
        const key = tabKey(profile,tab), current = key === active;
        const item = document.createElement("li");
        item.dataset.tabId = tab.id;
        item.dataset.profileId = profile.id;
        if (current) item.setAttribute("aria-current","true");
        const info = node("div","","tab-identity");
        info.title = description;
        info.append(node("b",title(tab)), node("span",detail,"tab-position"));
        item.append(info);
        if (tab.table) item.append(node("span",tab.table,"tab-table"));
        const button = node("button",current ? "Đang phát" : tab.shareable ? "Chia sẻ" : "Bị khóa","tab-share");
        button.type = "button";
        button.disabled = !tab.shareable || current;
        button.setAttribute("aria-label",button.textContent + " · " + description);
        button.dataset.focusKey = key;
        if (!tab.shareable) button.title = "Không thể chia sẻ tab này qua tiện ích.";
        button.onclick = () => onChoose(profile,tab);
        if (key === before) focused = button;
        item.append(button);
        group.append(item);
        shown++;
      }
      if (!group.childElementCount) continue;
      const heading = node("h3",names.get(profile.id));
      heading.prepend(node("span",profile.browser,"tab-browser " + (profile.browser === "Edge" ? "edge" : "chrome")));
      group.setAttribute("aria-label",identity(profile));
      const block = document.createElement("div");
      block.append(heading,group);
      list.append(block);
    }
    const scroll = results.scrollTop;
    results.replaceChildren(list);
    results.scrollTop = scroll;
    results.hidden = !shown;
    if (before) (focused || search).focus({preventScroll:true});
    const summary = profiles.length + " hồ sơ · " + (shown === total ? shown : shown + "/" + total) + " tab";
    if (count.textContent !== summary) count.textContent = summary;
    empty.hidden = !!shown;
    if (!shown) empty.textContent = !profiles.length
      ? "Chưa có hồ sơ kết nối. Mở tiện ích Đồng bộ bàn Baccarat trong từng hồ sơ Chrome hoặc Edge rồi chọn Kết nối hồ sơ."
      : total ? "Không tìm thấy tab phù hợp. Thử đổi từ khóa hoặc hồ sơ." : "Chưa có tab nào trong các hồ sơ đã kết nối.";
  }

  function render(next) {
    // The transport only calls render when the directory has changed.
    profiles = next;
    const selected = filter.value;
    const labels = new Set();
    names.clear();
    windows.clear();
    filter.replaceChildren(new Option("Tất cả hồ sơ",""));
    for (const profile of profiles) {
      let name = profile.label;
      if (labels.has(profile.browser + name)) name += " · " + profile.id.slice(0,4);
      labels.add(profile.browser + name);
      names.set(profile.id,name);
      const numbers = new Map();
      for (const {windowId} of profile.tabs) {
        if (!numbers.has(windowId)) numbers.set(windowId,numbers.size+1);
      }
      windows.set(profile.id,numbers);
      filter.add(new Option(identity(profile),profile.id));
    }
    if (names.has(selected)) filter.value = selected;
    get("tools").hidden = !profiles.length;
    get("setup").querySelector("summary").textContent = profiles.length ? "Kết nối thêm hồ sơ" : "Cách cài tiện ích";
    draw();
  }
  function setTable(tableName) {
    const label = tableName || "Chưa nhận được mã bàn";
    if (get("table").textContent !== label) get("table").textContent = label;
  }
  function reset(message = "") {
    stage.close();
    video.srcObject = null;
    video.hidden = accept.hidden = get("table").hidden = true;
    error.hidden = !message;
    error.textContent = message;
  }
  function showMode() {
    picker.hidden = mode.value !== "live";
    if (picker.hidden && stage.open) onCancel();
  }
  mode.addEventListener("change",showMode);
  showMode();
  search.oninput = filter.onchange = () => { results.scrollTop = 0; draw(); };
  get("refresh").onclick = () => onRefresh();
  stage.oncancel = event => { event.preventDefault(); onCancel(); };
  get("cancel").onclick = () => onCancel();
  accept.onclick = () => onAccept();
  video.onplaying = video.onresize = () => {
    if (video.srcObject && video.videoWidth && video.readyState >= 2) accept.disabled = false;
  };
  return {
    render, reset, setTable,
    waiting(profile,tab) {
      reset();
      get("stage-heading").textContent = "Chờ cho phép chia sẻ";
      get("origin").textContent = identity(profile) + " · " + position(profile,tab);
      get("title").textContent = title(tab);
      get("host").textContent = tab.host;
      get("prompt").textContent = "Trên tab đã chọn, mở tiện ích Đồng bộ bàn Baccarat và bấm Chia sẻ tab này. Sau đó quay lại đây để kiểm tra hình.";
      stage.showModal();
    },
    preview(stream,tableName) {
      get("stage-heading").textContent = "Kiểm tra tab trước khi phát";
      get("prompt").textContent = "Kiểm tra đúng bàn và tránh để lộ thông tin riêng. Khi phát, người có liên kết Wi-Fi sẽ xem được hình.";
      setTable(tableName);
      accept.disabled = true;
      video.hidden = accept.hidden = get("table").hidden = false;
      video.srcObject = stream;
      video.play().catch(() => {
        if (video.srcObject === stream) get("prompt").textContent = "Không mở được hình. Hãy hủy và chọn lại tab.";
      });
    },
    playing(profile,tab) {
      active = profile && tab ? tabKey(profile,tab) : null;
      playing.hidden = !active;
      playing.textContent = active ? "Đang phát · " + identity(profile) + " · " + title(tab) : "";
      draw();
    }
  };
}
