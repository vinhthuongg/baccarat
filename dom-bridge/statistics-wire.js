"use strict";

(() => {
  const fields = [
    ["bankerCount","B","Nhà cái"], ["playerCount","P","Tay con"], ["tieCount","T","Hòa"],
    ["totalCount","Total","Tổng số ván"], ["bankerPairCount","BP","Nhà cái đôi"], ["playerPairCount","PP","Tay con đôi"],
    ["smallTigerCount","small-tiger","Tiểu Hổ"], ["bigTigerCount","big-tiger","Đại Hổ"],
    ["tigerDragonCount","dragon-tiger","Long Hổ đấu"], ["smallDragonCount","small-dragon","Tiểu Long"],
    ["bigDragonCount","big-dragon","Đại Long"]
  ];
  const keys = "abcdefghijk";
  const selector = fields.map(([id]) => "#" + id).join(",");
  const keyById = new Map(fields.map(([id],i) => [id,keys[i]]));

  // Source order is also display order. An omitted field is absent, '-' is
  // hidden and '?' is visible with no numeric value. A real zero stays '0'.
  function read(root) {
    if (!root) return null;
    return Array.from(root.querySelectorAll(selector), el => {
      const value = el.textContent.trim();
      const count = /^\d+$/.test(value) && Number.isSafeInteger(Number(value)) ? String(Number(value)) : "?";
      return keyById.get(el.id) + (BaccaratResult.visible(el) ? count : "-");
    }).join(".");
  }
  function valid(wire) {
    if (wire === null || wire === "") return true;
    if (typeof wire !== "string" || wire.length > fields.length * 18) return false;
    const tokens = wire.split(".");
    return tokens.every(token => /^[a-k](?:-|\?|\d{1,16})$/.test(token)) &&
      new Set(tokens.map(token => token[0])).size === tokens.length;
  }
  function counters(wire) {
    if (!wire) return [];
    return wire.split(".").filter(token => token.slice(1) !== "-").map(token => {
      const [,type,label] = fields[keys.indexOf(token[0])];
      return [type,token[1] === "?" ? "—" : token.slice(1),label];
    });
  }
  // Only the three main boxes publish pool totals on the desktop table.
  // Use a compact field so a full shoe still fits the capture handle.
  const quantity = /^\d[\d.,]{0,10}[KMB]?$/i;
  const percent = /^(?:100|\d{1,2})(?:[.,]\d+)?%$/;
  function pools(root, boxes) {
    function text(el, pattern) {
      const value = BaccaratResult.visible(el) ? el.textContent.trim() : "";
      return pattern.test(value) ? value : "";
    }
    function limit(id) {
      const value = text(root.getElementById(id), quantity).replaceAll(",", "");
      const n = Number(value);
      if (!n || !Number.isInteger(n)) return value;
      return n % 1000000 === 0 ? n / 1000000 + "M" : n % 1000 === 0 ? n / 1000 + "K" : String(n);
    }
    const min = limit("minBet"), max = limit("maxBet");
    const rows = boxes.slice(0,3).map((box,i) => {
      if (!BaccaratResult.visible(box)) return "";
      const values = [text(box.querySelector(".info_money"),quantity),
        text(box.querySelector(".info_people"),quantity),
        i < 2 ? text(box.querySelector(".info_bar_number"),percent) : ""];
      return values.some(Boolean) ? values.join(";") : "";
    });
    return [min && max ? min + "-" + max : "", ...rows].join("|");
  }
  function decodePools(wire) {
    if (typeof wire !== "string" || wire.length > 144) return null;
    const [limit,...rows] = wire.split("|");
    if (rows.length !== 3 || limit && (limit.split("-").length !== 2 ||
        !limit.split("-").every(value => quantity.test(value)))) return null;
    const metrics = Array(8).fill(null);
    for (const [i,row] of rows.entries()) {
      if (!row) continue;
      const values = row.split(";");
      if (values.length !== 3 || values.some((s,j) => s && !(j === 2 ? percent : quantity).test(s))) return null;
      metrics[i] = values;
    }
    return {limit,metrics};
  }
  globalThis.BaccaratStatistics = Object.freeze({read, valid, counters, pools, decodePools});
})();
