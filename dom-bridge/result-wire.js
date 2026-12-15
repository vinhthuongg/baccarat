"use strict";

// A visible hand is [displayed score, first card, second card, third card].
// null is an absent slot, "?" is a visible back. Only flipped ranks cross tabs.
(() => {
  const cardCode = /^([cdhs])(0[1-9]|1[0-3])$/;
  const ranks = ["A","2","3","4","5","6","7","8","9","10","J","Q","K"];
  const suits = {c:"♣",d:"♦",h:"♥",s:"♠"};
  // The index is the bit position in the snapshot of highlighted betting boxes.
  const zones = [["player","betBoxPlayer"],["banker","betBoxBanker"],["tie","betBoxTie"],
    ["small-dragon","betBoxSmallDragon"],["big-dragon","betBoxBigDragon"],["dragon-tiger","betBoxTigerDragon"],
    ["big-tiger","betBoxBigTiger"],["small-tiger","betBoxSmallTiger"]];
  function visible(el) {
    if (!el) return false;
    if (el.checkVisibility) return el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
    if (!el.getClientRects().length || getComputedStyle(el).visibility !== "visible") return false;
    for (let node = el; node; node = node.parentElement) if (getComputedStyle(node).opacity === "0") return false;
    return true;
  }
  function readHand(box, side) {
    const score = box?.querySelector("#" + side + "HandValue");
    const text = visible(score) ? score.textContent.trim() : "";
    return [/^\d$/.test(text) ? Number(text) : null, ...["1st","2nd","3rd"].map(slot => {
      const card = box?.querySelector("#" + side + slot + "CardAnime");
      if (!visible(card)) return null;
      if (card.classList.contains("poker_back")) return "?";
      const code = Array.from(card.classList).find(cls => cardCode.test(cls));
      if (!code) return null;
      const flipped = card.classList.contains("animation_poker_flipped") ||
        (slot === "3rd" && card.classList.contains("animation_poker_flipped_horizontal"));
      return flipped ? code : "?";
    })];
  }
  function marked(box, side, color) {
    return box && [...box.classList].some(cls => cls === "result_win" || cls === "result_" + side + "_win" ||
      cls === "result_" + side + "_" + color || cls === "result_win_" + color);
  }
  function read(root) {
    if (!root) return null;
    const player = root.querySelector("#gameWinnerPlayer"), banker = root.querySelector("#gameWinnerBanker");
    const boxes = [player,banker].map(box => visible(box) ? box : null);
    let winner = null;
    if (boxes.some(box => box?.classList.contains("result_tie_green"))) winner = "T";
    else {
      const p = Boolean(marked(boxes[0],"player","blue")), b = Boolean(marked(boxes[1],"banker","red"));
      if (p !== b) winner = p ? "P" : "B";
    }
    const hands = [readHand(boxes[0],"player"),readHand(boxes[1],"banker")];
    return hands.some(hand => hand.some(v => v !== null)) ? [winner,...hands] : null;
  }
  function valid(data) {
    return data === null || Array.isArray(data) && data.length === 3 && [null,"P","B","T"].includes(data[0]) &&
      data.slice(1).every(hand => Array.isArray(hand) && hand.length === 4 &&
        (hand[0] === null || Number.isInteger(hand[0]) && hand[0] >= 0 && hand[0] <= 9) &&
        hand.slice(1).every(code => code === null || code === "?" || typeof code === "string" && cardCode.test(code)));
  }
  function decode(data) {
    if (!data) return null;
    return {winner:data[0], hands:data.slice(1).map(([score,...cards]) => ({score,cards:cards.map(code =>
      !code || code === "?" ? code : ranks[Number(code.slice(1))-1] + suits[code[0]])}))};
  }
  globalThis.BaccaratResult = Object.freeze({read, valid, decode, visible, zones});
})();
