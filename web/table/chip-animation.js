"use strict";

// Own only the moving copies. Refreshing the slip must not restart an animation.
function createChipAnimation(desk, consoleBox, format) {
  const wagerFlights = [];
  let flightFrame;

  function clearWagerResults() {
    cancelAnimationFrame(flightFrame);
    for (const {chip} of wagerFlights) chip.remove();
    wagerFlights.length = 0;
  }

  function positionWagerFlights() {
    if (!wagerFlights.length) return;
    const box = consoleBox.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const scale = consoleBox.clientWidth / box.width;
    const rack = byId("chip-rack");
    const selected = rack.querySelector('[aria-pressed="true"] img') || rack;
    const chipTarget = selected.getBoundingClientRect();
    const statusTarget = byId("bet-status").getBoundingClientRect();
    for (const flight of wagerFlights) {
      const {chip,button} = flight;
      const target = chip.dataset.outcome === "lose" ? statusTarget : chipTarget;
      const origin = button.getBoundingClientRect();
      // Match the stationary .wager centre, including its 4px horizontal offset.
      const x = (origin.left + origin.width / 2 - box.left) * scale - 4;
      const y = (origin.top + origin.height / 2 - box.top) * scale;
      chip.style.left = x + "px";
      chip.style.top = y + "px";
      flight.dx = (target.left + target.width / 2 - box.left) * scale - x;
      flight.dy = (target.top + target.height / 2 - box.top) * scale - y;
    }
  }

  function animateSettledWagers(ticket,result) {
    clearWagerResults();
    for (const button of desk.querySelectorAll(".bet-zone")) {
      const zone = button.dataset.zone, amount = ticket.bets[zone];
      if (!amount) continue;
      const won = Object.hasOwn(result.win,zone);
      const refunded = !won && BaccaratSettlement.returns({[zone]:amount},result) > 0;
      const chip = button.querySelector(".wager").cloneNode(true);
      chip.hidden = false;
      chip.classList.add("booked","wager-result");
      chip.dataset.zone = zone;
      chip.dataset.outcome = won ? "win" : refunded ? "refund" : "lose";
      chip.setAttribute("aria-hidden","true");
      chip.querySelector(".wager-sum").textContent = format.format(won ? amount * 2 : amount);
      chip.querySelector(".wager-add").hidden = true;
      consoleBox.append(chip);
      wagerFlights.push({chip,button});
    }
    if (!wagerFlights.length) return;
    positionWagerFlights();
    let elapsed = 0, previous;
    function move(now) {
      // A delayed video frame must not skip the entire trip.
      elapsed += Math.min(64, now - (previous ?? now));
      previous = now;
      const progress = Math.max(0, (elapsed - 180) / 1350);
      if (progress >= 1) return clearWagerResults();
      const opacity = Math.min(1, (1 - progress) / .35);
      for (const {chip,dx,dy} of wagerFlights) {
        chip.style.transform = `translate(-50%, -50%) translate3d(${dx * progress}px, ${dy * progress}px, 0)`;
        chip.style.opacity = opacity;
      }
      flightFrame = requestAnimationFrame(move);
    }
    flightFrame = requestAnimationFrame(move);
  }

  return {
    play: animateSettledWagers,
    reposition: positionWagerFlights,
    clear: clearWagerResults,
  };
}
