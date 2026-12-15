"use strict";

// Only public table fields. Never serialize markup, player chips, messages or account labels.
globalThis.readMobileBaccarat = (() => {
  function visible(el) {
    if (!el?.getClientRects().length || el.getBoundingClientRect().width <= 0) return false;
    return el.checkVisibility ? el.checkVisibility({checkOpacity:true, checkVisibilityCSS:true}) :
      getComputedStyle(el).visibility === "visible";
  }
  const all = (root, selector) => root ? Array.from(root.querySelectorAll(selector)).filter(visible) : [];
  const first = (root, selector) => all(root, selector)[0];
  const label = el => (el?.innerText ?? el?.textContent ?? "").trim().replace(/\s+/g, " ");
  const count = el => /^\d{1,4}$/.test(label(el)) ? Number(label(el)) : null;
  const metric = (el, selector) => {
    const text = label(first(el, selector));
    return /^\d[\d.,]{0,10}[KMB%]?$/i.test(text) ? text : "";
  };

  function readClock(clock, showingResult) {
    // The numeric countdown and phase title are siblings in the mobile layout.
    // Status labels take priority. The red countdown-end phase still shows 5 through 1.
    const title = label(first(clock, ".progress__title"));
    const text = title || (clock?.querySelector(".countdown__number") ? "" : label(clock));
    if (clock?.matches(".progress--ready") || /xào\s*bài|shuffl|vui lòng đợi/i.test(text)) {
      return {phase:"shuffle", seconds:null};
    }
    if (showingResult || clock?.matches(".progress--result") || /mở\s*bài|deal/i.test(text)) {
      return {phase:"reveal", seconds:null};
    }
    const digits = all(clock, ".countdown__number").map(label).find(s => /^\d{1,3}$/.test(s)) ?? text;
    if (/^\d{1,3}$/.test(digits) && Number(digits) > 0) {
      return {phase:"open", seconds:Number(digits)};
    }
    return {phase:"closed", seconds:null};
  }

  const ranks = ["A","2","3","4","5","6","7","8","9","10","J","Q","K"];
  function cardFace(card) {
    if (!card) return null;
    if (card.matches(".card_back,.poker_back") || first(card, ".card_back,.poker_back")) return "?";
    // Mobile cards show the rank as text, and the suit as a single CSS class.
    const suit = ["c","d","h","s"].find(key => card.classList.contains(key));
    const text = label(card).toUpperCase();
    if (suit && ranks.includes(text)) return suit + String(ranks.indexOf(text) + 1).padStart(2, "0");
    // Only use a rank actually displayed on a visible face. Unknown artwork stays covered.
    for (const el of [card, ...all(card, "[class]")]) {
      const code = String(el.className).match(/(?:^|[\s_-])([cdhs])_?(0?[1-9]|1[0-3])(?=$|[\s_-])/i);
      if (code) return code[1].toLowerCase() + code[2].padStart(2, "0");
    }
    const face = text.match(/^(10|[2-9AJQK])\s*([♣♦♥♠])$/);
    if (!face) return "?";
    const rank = ranks.indexOf(face[1]) + 1;
    return "cdhs"["♣♦♥♠".indexOf(face[2])] + String(rank).padStart(2, "0");
  }

  function hands(panel) {
    if (!panel) return null;
    // A disappearing player row must not shift the banker's cards to the left.
    // Preserve both slots, then filter individual cards for visibility.
    const rows = panel.querySelectorAll(".result_poker");
    const sides = ["left","right"].map((side,i) => {
      const score = first(panel, ".result_" + side + "__hand-value");
      const box = first(panel, ".result_" + side) || score?.closest(".result_left,.result_right");
      const sibling = rows.length === 2 && !rows[i].closest(".result_left,.result_right") ? rows[i] : null;
      const row = box?.querySelector(".result_poker") || sibling;
      const cards = all(row || box, ".poker_card");
      // The optional horizontal third card precedes both upright cards in C07.
      if (cards.length === 3 && cards[0].getBoundingClientRect().width > cards[0].getBoundingClientRect().height) {
        cards.push(cards.shift());
      }
      const n = count(score);
      return {hand:[n !== null && n < 10 ? n : null, ...[0,1,2].map(j => cardFace(cards[j]))],
        win:Boolean(box?.classList.contains("result_" + side + "--win") || first(box, ".icon_win") || first(row, ".icon_win"))};
    });
    const [p,b] = sides;
    const tied = panel.classList.contains("result_tie") || (p.win && b.win);
    const winner = tied ? "T" : p.win ? "P" : b.win ? "B" : null;
    return [winner, p.hand, b.hand];
  }

  function statistics(root) {
    const fields = {B:0,P:1,T:2,TOTAL:3};
    const data = Array(6).fill(null);
    for (const item of all(root, ".info-card__upper-half")) {
      const lower = first(item.parentElement, ".info-card__lower-half");
      const upperKey = label(item).toUpperCase(), lowerKey = label(lower).toUpperCase();
      if (Object.hasOwn(fields, upperKey)) data[fields[upperKey]] = count(lower);
      else if (Object.hasOwn(fields, lowerKey)) data[fields[lowerKey]] = count(item);
    }
    all(root, ".info-card__count").slice(0,2).forEach((el,i) => { data[4+i] = count(el); });
    return data;
  }

  function askRoad(root) {
    return ["red","blue"].map(color => {
      const box = first(root, ".zone_statistics__askroad__box--" + color);
      const marks = all(box, ".road-icon").map(icon =>
        icon.classList.contains("red") ? "B" : icon.classList.contains("blue") ? "P" : ".");
      return marks.length === 3 ? marks.join("") : "...";
    }).join("");
  }

  return function read(root) {
    const name = label(first(root, ".number-table")).match(/^(?:Baccarat\s+)?(C?\d{1,3})\s*(?:#\s*(\d{1,5}))?$/i);
    const zone = first(root, ".gaming_zone");
    if (!name || !zone) return null;
    const show = first(root, ".zone_result.zone_result--show");
    const {phase, seconds} = readClock(first(root, ".progress"), show);
    const top = first(zone, ".zone_bet_top");
    const items = all(top, ".bet-item");
    const side = items.length === 5 ? items : all(top, ":scope > *");
    const boxes = ["player","banker","tie"].map(key => first(zone, ".zone_bet_" + key));
    for (let i=0; i<5; i++) boxes.push(side.length === 5 ? side[i] : null);
    let shown = 0, open = 0, won = 0;
    const metrics = boxes.map((box,i) => {
      if (!box) return null;
      shown |= 1 << i;
      if (phase === "reveal" && box.matches(".bet-item--win,.bet-item--winner")) won |= 1 << i;
      if (phase === "open" && !box.matches(".bet-item--close,[disabled],[aria-disabled=true]") &&
          !box.closest(".bet-item--close") && !box.querySelector(".bet-item--close")) open |= 1 << i;
      return [metric(box,".info_money span"),metric(box,".info_people span"),metric(box,".info-bar__number")];
    });
    const shoe = label(first(root, ".number-shoe"));
    const limit = label(first(root, ".info_table_money")).replace(/\s/g,"");
    return {
      table:name[1].toUpperCase(), round:name[2] || "", shoe:/^\d{1,12}$/.test(shoe) ? shoe : "",
      limit:/^[\d.,KM]+[-–~][\d.,KM]+$/i.test(limit) && limit.length <= 24 ? limit : "",
      phase, seconds, shown, open, won, metrics,
      stats:statistics(first(root, ".zone_statistics")), ask:askRoad(root),
      result:phase === "reveal" ? hands(show) : null
    };
  };
})();
