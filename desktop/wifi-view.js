import {mountTable,tableForRoute} from "./src/table/table.js?v=30";
import {mountWifiStudio} from "./src/table/wifi-stream.js";

const dialog = document.getElementById("details");
dialog.querySelector("button").onclick = () => dialog.close();
function panel(title,html) {
  dialog.className = "mt-panel";
  document.getElementById("detail-title").textContent = title;
  document.getElementById("detail-content").innerHTML = html;
  dialog.showModal();
}

const page = document.getElementById("page");
const unmount = mountTable(page,tableForRoute("sexy/baccarat-c06"),panel,mountWifiStudio);
for (const button of page.querySelectorAll("[data-action=leaveTable]")) button.hidden = true;
page.querySelector("[data-cmd=menu]").onclick = event => {
  event.stopPropagation();
  panel("Bàn qua Wi-Fi",`<p>Video do máy tính cùng mạng phát. Chip mô phỏng dùng chung ví với máy phát. Nếu liên kết thay đổi, hãy quét mã QR mới.</p>
    <nav class="wifi-wallet"><a href="mobile#hot">Trang chủ V79</a><a href="mobile#withdraw">Rút tiền</a></nav>`);
};
window.addEventListener("pagehide",event => { if (!event.persisted) unmount(); });
