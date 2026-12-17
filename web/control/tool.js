"use strict";

(() => {
  const field = id => document.getElementById(id);
  const amountFormat = new Intl.NumberFormat("en-US", {minimumFractionDigits:2,maximumFractionDigits:2});
  const name = field("display-name"), homeName = field("home-name"), amount = field("amount");
  let nameDirty = false, homeDirty = false, amountDirty = false;
  function renderProfile() {
    if (!nameDirty) name.value = BaccaratWallet.state.name;
    if (!homeDirty) homeName.value = BaccaratWallet.state.homeName || "";
    if (!amountDirty) amount.value = BaccaratWallet.state.balance === null ? "" : amountFormat.format(BaccaratWallet.state.balance);
  }
  name.oninput = () => { nameDirty = true; };
  homeName.oninput = () => { homeDirty = true; };
  amount.oninput = () => { amountDirty = true; amount.setCustomValidity(""); };
  async function save(event) {
    event.preventDefault();
    const editName = event.currentTarget.id === "name-form";
    const editHome = event.currentTarget.id === "home-name-form";
    const editAmount = event.currentTarget.id === "balance-form";
    const raw = amount.value.trim();
    const number = raw === "" ? null : Number(raw.replaceAll(",",""));
    if (editAmount && raw && (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw) || number > 999999999999.99)) {
      amount.setCustomValidity("Nhập số từ 0 đến 999,999,999,999.99, tối đa hai chữ số thập phân.");
      amount.reportValidity();
      return;
    }
    try {
      const value = (editHome ? homeName : name).value.trim();
      await BaccaratWallet.change(account => {
        if (editHome) account.homeName = value;
        else if (editName) account.name = value;
        else account.balance = number;
        return true;
      });
      if (editHome) homeDirty = false;
      else if (editName) nameDirty = false;
      else amountDirty = false;
      renderProfile();
      field("profile-status").textContent = editHome ? "Đã lưu tên trang chủ V79." :
        editName ? "Đã lưu tên hiển thị." : "Đã lưu số dư.";
    } catch { field("profile-status").textContent = "Không lưu được thay đổi trên máy."; }
  }
  field("balance-form").onsubmit = field("name-form").onsubmit = field("home-name-form").onsubmit = save;
  window.addEventListener("baccarat-wallet-change", renderProfile);
  renderProfile();

  const viewers = [
    {id:"mobile", path:"/mobile/index.html", route:"#sexy/", title:"Di động"},
    {id:"pc", path:"/index.html", route:"#ban/", title:"PC"}
  ];
  for (const view of viewers) view.name = "baccarat-" + view.id + "-" + crypto.randomUUID();
  let source = null, choosing = false, revision = 0, feedback = "";
  const delay = createDelayControl(ms => {
    for (const view of viewers) send(view, player => player.setDelay(ms));
  }, {preference:"tool"});
  delay.bind(field("delay"),field("delay-value"),ms => (ms / 1000).toLocaleString("vi-VN") + " s");

  function owns(view) {
    try {
      const child = view.child;
      return child && !child.closed && child.location.origin === location.origin &&
        child.location.pathname === view.path && child.location.search === "?tool=1";
    } catch { return false; }
  }

  function send(view, action) {
    if (!owns(view)) return;
    try {
      const player = view.child.baccaratPlayback;
      if (player) action(player);
    } catch { feedback = "Không cập nhật được bàn " + view.title + ". Hãy mở lại bàn."; }
  }

  const mobileView = viewers.find(view => view.id === "mobile");
  const wifi = createWifiShare(() => delay.value, () => framing.manual);
  const pages = {home:crypto.randomUUID(), sexy:crypto.randomUUID()};
  function openPage(id) {
    wifi.show(id);
    if (id === "sexy" && source) return openViewer(viewers.find(view => view.id === field("sexy-view").value));
    const hash = id === "home" ? "hot" : "sexy";
    const view = window.open("/mobile/index.html?profile=1#" + hash, pages[id], "popup,width=430,height=842,resizable=yes");
    if (view) view.focus();
    else field("profile-status").textContent = "Hãy cho phép mở cửa sổ V79.";
  }
  field("open-home").onclick = () => openPage("home");
  field("open-sexy").onclick = () => openPage("sexy");
  const framing = createMobileControls(action => send(mobileView, action), wifi.drawPreview);

  function tableCode() {
    return studioDom.state?.tableName?.trim().match(/^(?:Baccarat\s+)?(C?\d{1,3})$/i)?.[1].toUpperCase();
  }

  function refresh() {
    field("play").disabled = choosing;
    field("stop").disabled = !choosing && !source;
    field("viewers").hidden = !source;
    framing.display(Boolean(source));
    let status = feedback;
    if (source && !status) {
      const connected = studioDom.state?.found;
      status = source.file ? source.file.name + " · Video trên máy" :
        connected ? "Đã kết nối bàn" + (tableCode() ? " · " + tableCode() : "") : "Đã chia sẻ tab · Đang chờ dữ liệu bàn";
      const open = [];
      for (const view of viewers) send(view, player => {
        if (player.hasSource) open.push(view.title);
      });
      if (open.length) status += " · " + open.join(" + ");
    }
    if (field("stream-status").textContent !== status) field("stream-status").textContent = status;
  }

  // One capture handle, one parser. Send public board data to each active player.
  // Subscribers never own or stop the source track.
  function liveSource({stream,board,disconnect}) {
    const subscribers = new Set();
    function deliver(listener) {
      const state = studioDom.frame;
      if (!state) return;
      const {notice, ...frame} = state;
      const message = notice?.value;
      const safe = message && !isSourceWagerNotice(message.text, message.kind);
      try { listener(frame, safe ? notice : null); }
      catch (error) {
        // A transient viewer error must not cut off all later clock ticks.
        console.error("Lỗi đồng bộ bàn", error);
        feedback = "Một cửa sổ bàn chưa cập nhật được dữ liệu. Hãy mở lại bàn.";
      }
    }
    function broadcast() {
      for (const listener of subscribers) deliver(listener);
      refresh();
    }
    window.addEventListener("studio-dom-change", broadcast);
    studioDom.attach(board || stream.getVideoTracks()[0]);
    return {
      stream,
      feed(mobile) {
        return {subscribe(receive) {
          const listener = (frame, notice) => receive({...frame, notice:mobile ? null : notice});
          subscribers.add(listener);
          deliver(listener);
          return () => subscribers.delete(listener);
        }};
      },
      close() {
        subscribers.clear();
        window.removeEventListener("studio-dom-change", broadcast);
        studioDom.attach(null);
        disconnect?.();
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }

  function sync(view) {
    send(view, player => {
      if (view === mobileView) framing.sync(player);
      else player.onDelayEdit = ms => {
        if (source && owns(view) && view.child.baccaratPlayback === player) delay.receive(ms);
      };
      player.setDelay(delay.value);
      if (!source) return;
      player.setSource(source.file ? {file:source.file} :
        {stream:source.stream, feed:source.feed(view.id === "mobile")});
    });
  }

  function release() {
    wifi.stop();
    const old = source;
    source = null;
    for (const view of viewers) send(view, player => {
      if (view.id === "pc") player.onDelayEdit = null;
      player.setSource(null);
    });
    old?.close?.();
  }
  function stop() {
    ++revision;
    choosing = false;
    release();
    refresh();
  }
  function install(next) {
    // Keep open home and lobby links valid when the stream starts.
    if (source) release();
    feedback = "";
    source = next.stream ? liveSource(next) : next;
    wifi.start(source);
    next.stream?.getVideoTracks()[0].addEventListener("ended", () => {
      if (source?.stream !== next.stream) return;
      feedback = "Đã kết thúc chia sẻ tab.";
      stop();
    }, {once:true});
    for (const view of viewers) sync(view);
    refresh();
  }
  const tabs = connectTabSources(next=>{
    ++revision;
    choosing = false;
    install(next);
  },stream=>{
    if (source?.stream !== stream) return;
    feedback = "Đã kết thúc chia sẻ tab.";
    stop();
  });
  field("play").onclick = async () => {
    tabs?.cancel();
    if (field("mode").value === "file") { field("video-file").click(); return; }
    const attempt = ++revision;
    choosing = true;
    feedback = "Chọn tab nguồn trong cửa sổ chia sẻ.";
    refresh();
    try {
      const stream = await chooseStudioTab();
      if (attempt === revision) install({stream});
      else stream.getTracks().forEach(track => track.stop());
    } catch (error) { if (attempt === revision) feedback = error.message; }
    finally { if (attempt === revision) choosing = false; refresh(); }
  };
  field("video-file").onchange = event => {
    const file = event.target.files[0];
    if (file) install({file});
    event.target.value = "";
  };
  field("stop").onclick = () => { tabs?.cancel(); feedback = "Đã dừng luồng."; stop(); };
  function openViewer(view) {
      if (!source || !view) return;
      feedback = "";
      const requested = "baccarat-" + (tableCode() || "C06").toLowerCase();
      const table = Object.hasOwn(window.LOBBY_DATA.tables, requested) ? requested : "baccarat-c06";
      const route = view.route + table;
      if (owns(view)) {
        if (!view.child.location.hash.startsWith(view.route + "baccarat-")) view.child.location.hash = route;
        else send(view, player => { if (!player.hasSource) sync(view); });
        view.child.focus();
      } else {
        const features = view.id === "mobile" ? "popup,width=430,height=842,resizable=yes" : "";
        view.child = window.open(view.path + "?tool=1" + route, view.name, features);
        if (!view.child) feedback = "Hãy cho phép công cụ mở cửa sổ bàn.";
      }
      refresh();
  }
  window.addEventListener("message", event => {
    if (event.origin !== location.origin || event.data?.type !== "baccarat-desk-ready") return;
    const view = viewers.find(item => item.child === event.source);
    if (!view || !owns(view)) return;
    sync(view);
    refresh();
  });
  window.addEventListener("pagehide", stop);
  // Mobile can be closed before a result arrives. Match the desktop refund
  // window even when the PC view is not open to run its recovery timer.
  function recoverMobile() {
    const expired = ticket => ["mobile","wifi"].includes(ticket.mode) && !ticket.receipt && ticket.expiresAt <= Date.now();
    if (!BaccaratWallet.state.tickets.some(expired)) return;
    BaccaratWallet.change(account => {
      const tickets = account.tickets.filter(expired);
      for (const ticket of tickets) {
        BaccaratWallet.settle(account,ticket,{winner:null,win:{},refund:Object.keys(ticket.bets)});
      }
      return tickets.length > 0;
    }).catch(() => { field("profile-status").textContent = "Chưa hoàn được chip của ván cũ."; });
  }
  recoverMobile();
  setInterval(recoverMobile, 10000);
  setInterval(refresh, 1000);
  refresh();
})();
