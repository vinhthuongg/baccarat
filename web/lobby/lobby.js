"use strict";

const {categories, tables} = window.LOBBY_DATA;
const byId = id => document.getElementById(id);
const panel = byId("panel");
const panelBody = byId("panel-body");
const recent = [];
const groupsEn = ["Local games", "Traditional", "Xoc Dia", "Dice", "Dragon Tiger", "Roulette"];
const statusEn = {"Mở bài":"Dealing", "Đang lắc":"Rolling", "Đang xoay hạt":"Spinning"};
let group = 1;
let language = "vi";
let folded = matchMedia("(max-width: 700px)").matches;
let menuOpen = true;
const t = (vi, en) => language === "vi" ? vi : en;
const groupName = i => t(categories[i].name, groupsEn[i]);
const asset = file => "assets/" + file;
window.addEventListener("baccarat-wallet-change",renderProfile);

function renderProfile() {
  const profile = BaccaratWallet.state;
  const name = profile.name || t("Khách", "Guest");
  const amount = profile.balance?.toLocaleString("en-US", {minimumFractionDigits:2, maximumFractionDigits:2});
  byId("guest-name").textContent = byId("desk-user").textContent = name;
  byId("balance").querySelector("span").textContent = amount ?? "∞";
  byId("desk-balance").textContent = amount ?? "∞";
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function picture(file, alt) {
  const img = element("img");
  img.src = asset(file);
  img.alt = alt;
  return img;
}

function setLabel(id, text) {
  const control = byId(id);
  control.title = text;
  control.setAttribute("aria-label", text);
}

function setRail() {
  byId("lobby").classList.toggle("folded", folded);
  byId("fold").setAttribute("aria-expanded", String(!folded));
  byId("category-toggle").setAttribute("aria-expanded", String(menuOpen));
  byId("categories").hidden = !menuOpen;
  byId("fold").querySelector("span").textContent = t("Thu gọn", "Collapse");
  setLabel("fold", folded ? t("Mở rộng thanh bên", "Expand sidebar") : t("Thu gọn thanh bên", "Collapse sidebar"));
}

function renderMenu() {
  const menu = byId("categories");
  menu.replaceChildren();
  categories.forEach((category, index) => {
    const button = element("button", undefined, "category");
    button.title = groupName(index);
    button.setAttribute("aria-label", groupName(index));
    button.setAttribute("aria-current", String(group === index));
    button.append(picture("category-" + index + ".png", ""), element("span", groupName(index)));
    button.addEventListener("click", () => selectGroup(index));
    menu.append(button);
  });
}

function selectGroup(index) {
  group = index;
  document.querySelector(".viewer").scrollTop = 0;
  renderMenu();
  byId("group-title").textContent = groupName(group);
  byId("tables").replaceChildren(...categories[group].tables.map(makeCard));
}

function makeCard(key) {
  const data = tables[key];
  const card = byId("card-template").content.firstElementChild.cloneNode(true);
  const part = name => card.querySelector("." + name);
  card.setAttribute("aria-label", data.name + " · " + data.dealer);
  card.classList.toggle("roulette", data.name.startsWith("Roulette"));
  part("table-name").textContent = data.name;
  const timed = /^\d+$/.test(data.status);
  part("table-status").textContent = timed ? "◷ " + data.status : t(data.status, statusEn[data.status] || data.status);
  part("table-status").classList.toggle("urgent", timed && Number(data.status) <= 5);
  part("person").src = asset(data.portrait);
  if (data.badge) part("badge").src = asset(data.badge);
  else part("badge").remove();
  part("dealer").textContent = data.dealer;
  part("road").setAttribute("aria-label",t("Bảng kết quả ", "Results for ") + data.name);
  BaccaratRoads.render(part("road"),key);
  const counts = BaccaratRoads.has(key) ? Object.entries(BaccaratRoads.analyze(BaccaratRoads.results(key)).totals) : data.stats;
  for (const [symbol, number] of counts) {
    const stat = element("span", undefined, "stat");
    stat.append(element("i", symbol), document.createTextNode(number));
    part("stats").append(stat);
  }
  part("players").textContent = data.players;
  part("amount").textContent = data.amount;
  card.addEventListener("click", () => openTable(key));
  return card;
}

function showPanel(title, ...children) {
  byId("panel-title").textContent = title;
  panelBody.replaceChildren(...children);
  if (!panel.open) panel.showModal();
}

function choice(label, handle, selected = false) {
  const button = element("button", label, "panel-choice");
  button.classList.toggle("active", selected);
  button.addEventListener("click", handle);
  return button;
}

function openTable(key) {
  const old = recent.indexOf(key);
  if (old !== -1) recent.splice(old, 1);
  recent.unshift(key);
  if (panel.open) panel.close();
  location.hash = "ban/" + encodeURIComponent(key);
}

function applyLanguage() {
  document.documentElement.lang = language;
  document.title = t("Sexy · Sảnh trò chơi", "Sexy · Game lobby");
  byId("category-toggle").querySelector("span").textContent = t("Danh mục", "Categories");
  document.querySelector(".sidebar").setAttribute("aria-label", t("Danh mục", "Categories"));
  renderProfile();
  setLabel("account", t("Hồ sơ trên thiết bị này", "Profile on this device"));
  setLabel("balance", t("Số dư mô phỏng", "Practice balance"));
  setLabel("history", t("Bàn đã xem", "Recently viewed tables"));
  setLabel("language", t("Ngôn ngữ sảnh", "Lobby language"));
  setLabel("leave", t("Về sảnh chính", "Return to main lobby"));
  setLabel("category-toggle", t("Hiện hoặc ẩn danh mục", "Show or hide categories"));
  setLabel("home", t("Về sảnh chính", "Return to main lobby"));
  setLabel("close-panel", t("Đóng", "Close"));
  setRail();
  selectGroup(group);
}

byId("fold").onclick = () => { folded = !folded; setRail(); };
byId("category-toggle").onclick = () => { menuOpen = !menuOpen; setRail(); };
byId("home").onclick = byId("leave").onclick = () => {
  menuOpen = true;
  setRail();
  selectGroup(1);
};
byId("close-panel").onclick = () => panel.close();
panel.addEventListener("click", event => {
  if (event.target !== panel) return;
  const r = panel.getBoundingClientRect();
  if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) panel.close();
});
byId("account").onclick = byId("balance").onclick = () => studioSettings.open();
byId("history").onclick = () => {
  const items = recent.map(key => choice(tables[key].name + " · " + tables[key].dealer, () => openTable(key)));
  if (!items.length) items.push(element("p", t("Bạn chưa xem bàn nào.", "You haven’t viewed a table yet.")));
  showPanel(t("Bàn đã xem", "Recently viewed tables"), ...items);
};
byId("language").onclick = () => {
  const options = [["vi", "Tiếng Việt"], ["en", "English"]];
  showPanel(t("Ngôn ngữ sảnh", "Lobby language"), ...options.map(([code, label]) => choice(label, () => {
    language = code;
    applyLanguage();
    panel.close();
  }, language === code)));
};
window.addEventListener("roads-updated", ({detail}) => {
  const host = Array.from(byId("tables").querySelectorAll(".road")).find(e=>e.dataset.roadKey===detail.key);
  if (!host) return;
  const counts = BaccaratRoads.analyze(BaccaratRoads.results(detail.key)).totals;
  for (const stat of host.closest(".table").querySelectorAll(".stat")) stat.lastChild.textContent=counts[stat.firstChild.textContent];
});
applyLanguage();
