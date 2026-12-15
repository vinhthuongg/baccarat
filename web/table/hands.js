"use strict";

// A single renderer for a local deal and incremental updates from the shared tab.
// The table controller owns round timing and settlement.
function createHandsView(desk, consoleBox) {
  const { score, mainZone } = BaccaratSettlement;
  let drawnSourceHands = null;
  // The ink sheet has one 51 × 72 tile per rank, followed by the four suits.
  const cardInk = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "♣", "♦", "♥", "♠"];

  function setCardInk(face, value) {
    const offset = glyph => (100 * cardInk.indexOf(glyph) / (cardInk.length - 1)) + "%";
    face.style.setProperty("--rank-offset", offset(value.slice(0, -1)));
    face.style.setProperty("--suit-offset", offset(value.slice(-1)));
    face.classList.toggle("red", /[♥♦]/.test(value));
  }

  function playingCard(value, third) {
    const card = element("span", undefined, "playing-card");
    card.setAttribute("role", "img");
    card.setAttribute("aria-label", "Lá bài úp");
    card.hidden = third;
    card.classList.toggle("third-card", third);
    const plane = element("span", undefined, "card-plane");
    const turn = element("span", undefined, "card-turn");
    const face = element("span", undefined, "card-face");
    if (value) setCardInk(face,value);
    plane.setAttribute("aria-hidden", "true");
    turn.append(element("span", undefined, "card-back"), face);
    plane.append(turn);
    card.append(plane);
    return card;
  }

  function prepareHands(hands) {
    byId("hands").replaceChildren(...hands.map((values, side) => {
      const box = element("div", undefined, "hand");
      const heading = element("div", undefined, "hand-heading");
      heading.append(element("strong", side ? "Nhà cái" : "Tay con"), element("b", "0"));
      const row = element("div", undefined, "cards");
      row.append(...values.map((value, i) => playingCard(value, i === 2)));
      box.append(heading, row);
      return box;
    }));
  }

  function showOutcome(winner, winningZones = 0, sourceBoxes = false) {
    const winningZone = mainZone[winner];
    BaccaratResult.zones.forEach(([zone],i) => {
      const button = consoleBox.querySelector('[data-zone="' + zone + '"]');
      const highlighted = !sourceBoxes && winningZone && ["player","banker","tie"].includes(zone)
        ? zone === winningZone : Boolean(winningZones & (1 << i));
      button?.classList.toggle("zone-winner", highlighted);
    });
    Array.from(byId("hands").children).forEach((box,side) => {
      const color = winner === "T" || winner === (side ? "B" : "P") ? winner : "";
      if (box.dataset.outcome !== color) box.dataset.outcome = color;
    });
  }

  function reveal(hand, count) {
    const exposed = [[], []];
    let dealt = 0;
    for (let slot=0;slot<3;slot++) {
      for (let side=0;side<2;side++) {
        if (hand[side][slot] !== undefined && dealt++ < count) exposed[side].push(hand[side][slot]);
      }
    }
    const scores = exposed.map(score);
    for (const [side, box] of Array.from(byId("hands").children).entries()) {
      box.querySelector(".hand-heading b").textContent = String(scores[side]);
      box.querySelectorAll(".playing-card").forEach((card, slot) => {
        const value = exposed[side][slot];
        card.hidden = slot === 2 && !value;
        card.classList.toggle("face-up", Boolean(value));
        card.setAttribute("aria-label", value || "Lá bài úp");
      });
    }
  }

  function renderSourceHands(result) {
    const host = byId("hands");
    host.hidden = !result;
    desk.querySelector(".road-right").classList.toggle("dealing", Boolean(result));
    if (result) {
      if (!drawnSourceHands) prepareHands([[null,null,null],[null,null,null]]);
      result.hands.forEach(({score,cards}, side) => {
        const box = host.children[side];
        const outcome = result.winner;
        box.querySelector(".hand-heading b").textContent = score ?? "—";
        cards.forEach((value, slot) => {
          if (drawnSourceHands && drawnSourceHands.hands[side].cards[slot] === value) return;
          const card = box.querySelector(".cards").children[slot];
          const flipped = value !== null && value !== "?";
          card.hidden = value === null;
          if (flipped) setCardInk(card.querySelector(".card-face"),value);
          card.setAttribute("aria-label",flipped ? value : "Lá bài úp");
          card.classList.toggle("settled", Boolean(!drawnSourceHands && outcome && flipped));
          card.classList.toggle("face-up",flipped);
        });
      });
    }
    drawnSourceHands = result;
  }

  return {
    prepare: prepareHands,
    reveal,
    highlight: showOutcome,
    renderSource: renderSourceHands,
    resetSource() { drawnSourceHands = null; },
  };
}
