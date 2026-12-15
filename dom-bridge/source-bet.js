"use strict";

function createSourceBet(sourceView) {
  const sides = {player:"Tay con",banker:"Nhà cái"};
  const boxIds = Object.fromEntries(BaccaratResult.zones);
  const unavailable = ".mode_none,.mode_open,:disabled,[disabled],[aria-disabled=true],[inert]";
  const clicksPerRound = 3;
  const attempted = new Set();
  let mode = null, table = "", timer = null, message = "";

  function label(id) {
    const node = document.getElementById(id);
    return BaccaratResult.visible(node) ? node.innerText.trim().replace(/\s+/g," ") : "";
  }

  function read() {
    const name = label("currentGameTable"), round = label("currentShoeRound");
    const clock = document.querySelector("#countdownTime p");
    const value = BaccaratResult.visible(clock) ? clock.textContent.trim() : "";
    const waiting = /xào\s*bài|vui lòng đợi|shuffl/i.test(label("countdown") + " " + label("processBar"));
    const videoOnly = Boolean(document.querySelector("[data-baccarat-video-only]"));
    const open = /^\d{1,3}$/.test(value) && Number(value) > 1 && !waiting && !videoOnly;
    return {name, key:name && round ? JSON.stringify([name, round]) : "", open, videoOnly};
  }

  function betBox(side) {
    const box = document.getElementById(boxIds[side]);
    if (!BaccaratResult.visible(box) || box.closest(unavailable) || getComputedStyle(box).pointerEvents === "none") return null;
    return sourceView.hits(box) ? box : null;
  }

  function stop(note = "Đã tắt tự bấm cửa cược.") {
    clearTimeout(timer);
    timer = null;
    mode = null;
    message = note;
  }

  function press(ticket, sent) {
    timer = null;
    if (!mode || !chrome.runtime?.id) return;
    const round = read(), box = betBox(ticket.side);
    if (round.name && round.name !== table) {
      stop("Đã tắt tự bấm vì tab nguồn đổi bàn.");
      return;
    }
    if (round.key !== ticket.key || !round.open || !box) {
      if (sent) message = `Đã dừng sau ${sent}/${clicksPerRound} lần bấm ${sides[ticket.side]}.`;
      return;
    }
    attempted.add(ticket.key);
    box.click();
    sent++;
    message = `Đã bấm ${sides[ticket.side]} ${sent}/${clicksPerRound} lần trên sảnh.`;
    if (sent < clicksPerRound) timer = setTimeout(() => press(ticket, sent), 150);
  }

  function update() {
    if (!mode || timer !== null) return;
    const round = read();
    if (round.name && round.name !== table) {
      stop("Đã tắt tự bấm vì tab nguồn đổi bàn.");
      return;
    }
    if (!round.open || !round.key || attempted.has(round.key)) return;
    const available = (mode === "random" ? Object.keys(sides) : [mode]).filter(betBox);
    if (!available.length) return;
    const side = available[Math.floor(Math.random() * available.length)];
    timer = setTimeout(() => press({key:round.key,side}, 0), 150);
  }

  function status() {
    const round = read();
    const note = mode && round.videoOnly ? "Tự bấm tạm dừng khi chỉ hiện video." : message;
    return {ready:Boolean(round.key), mode, message:note};
  }

  function configure(choice) {
    if (choice === null) stop();
    else if (!mode) {
      const round = read();
      if (!round.key) throw Error("Chưa thấy tên bàn và mã ván trong khung nguồn.");
      table = round.name;
      mode = choice;
      message = "Đang chờ cửa cược mở trên " + table + ".";
      update();
    }
    return status();
  }

  return {update,status,configure,stop};
}
