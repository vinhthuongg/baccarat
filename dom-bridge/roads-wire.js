"use strict";

// Shared by the selected source frame and the local desk. Cell positions are
// column-major, six rows per column. Fixed widths bound a full capture handle.
(() => {
  const boards = [
    {kind:"eye", id:"bigEyeRoad", columns:34, prefix:"road_boder"},
    {kind:"small", id:"smallRoad", columns:17, prefix:"road_dot"},
    {kind:"cockroach", id:"cockrochRoad", columns:17, prefix:"road_cockroch"},
    {kind:"beads", id:"beadBPRoad", columns:5},
    {kind:"big", id:"bigRoad", columns:12}
  ];
  const specialClasses = {sd:"S", bd:"D", st:"H", bt:"G", dt:"X"};
  const specials = {S:"small-dragon", D:"big-dragon", H:"small-tiger", G:"big-tiger", X:"dragon-tiger"};
  const tieNames = ["center","top","bottom"];
  const shapes = {beads:/^(?:\.\.|[BPTSDHGX][BPT.])*$/, big:/^(?:\.{5}|[BPTSDHGXbptsdhgx][0-7](?:\.{3}|\d{3}))*$/};

  function symbol(board, cell) {
    const has = name => cell.classList.contains(name);
    if (board.prefix) {
      if (has(board.prefix + "_red")) return "B";
      if (has(board.prefix + "_blue")) return "P";
    } else if (board.kind === "beads") {
      const codes = {road_dot_red:"B", road_dot_blue:"P", road_dot_green:"T"};
      for (const cls of cell.classList) {
        const type = codes[cls] || specialClasses[cls.match(/^road_dt_(\w+)$/)?.[1]];
        if (!type) continue;
        const label = cell.querySelector(".road_text_default")?.textContent.trim();
        return type + (/^[BPT]$/.test(label) ? label : ".");
      }
    } else {
      for (const cls of cell.classList) {
        const match = cls.match(/^road_big_(player|banker|tie|sd|bd|st|bt|dt)(_good)?$/);
        if (!match) continue;
        const type = {player:"P", banker:"B", tie:"T"}[match[1]] || specialClasses[match[1]];
        const mask = tieNames.reduce((bits,name,i) => bits | (cell.querySelector(".road_tie_" + name) ? 1 << i : 0), 0);
        const count = cell.querySelector(".road_text_green")?.textContent.trim();
        return (match[2] ? type.toLowerCase() : type) + mask + (/^\d{1,3}$/.test(count) ? count.padStart(3,"0") : "...");
      }
    }
    return null;
  }

  function encode(board, root) {
    if (!root) return "";
    const cells = [];
    let right = -1;
    for (const cell of root.children) {
      const mark = symbol(board, cell);
      if (!mark) continue;
      const coords = cell.id.match(/_(\d+)_(\d+)$/);
      const x = Number(cell.style.gridColumnStart) - 1;
      const y = Number(cell.style.gridRowStart) - 1;
      const col = Number.isInteger(x) && x >= 0 ? x : Number(coords?.[1]);
      const row = Number.isInteger(y) && y >= 0 ? y : Number(coords?.[2]);
      if (!Number.isSafeInteger(col) || col < 0 || row < 0 || row >= 6 || !Number.isInteger(row)) continue;
      cells.push({col,row,mark});
      right = Math.max(right,col);
    }
    const first = Math.max(0,right - board.columns + 1);
    const grid = Array((right - first + 1) * 6).fill(".".repeat(width(board)));
    for (const {col,row,mark} of cells) if (col >= first) grid[(col - first) * 6 + row] = mark;
    return grid.join("");
  }

  function width(board) { return board.prefix ? 1 : board.kind === "big" ? 5 : 2; }
  // Three cells of a derived road fit in one base-27 digit. Every column has six cells.
  const cells = ".BP";
  function pack(board, wire) {
    if (!board.prefix) return wire;
    return wire.replace(/.../g, ([a,b,c]) =>
      (9 * cells.indexOf(a) + 3 * cells.indexOf(b) + cells.indexOf(c)).toString(27));
  }
  function unpack(board, wire) {
    if (!board.prefix) return wire;
    if (typeof wire !== "string" || wire.length > board.columns * 2 || wire.length % 2 || /[^0-9a-q]/.test(wire)) return null;
    return wire.replace(/./g, digit => {
      const n = parseInt(digit,27);
      return cells[Math.floor(n/9)] + cells[Math.floor(n/3)%3] + cells[n%3];
    });
  }
  function valid(board, wire) {
    const column = 6 * width(board);
    return typeof wire === "string" && wire.length <= board.columns * column &&
      wire.length % column === 0 && (shapes[board.kind] || /^[.BP]*$/).test(wire);
  }
  function decode(board, wire) {
    const result = [], stride = width(board);
    for (let i = 0; i < wire.length; i += stride) {
      if (wire[i] === ".") continue;
      const type = wire[i].toUpperCase(), n = i / stride;
      const cell = {x:Math.floor(n/6), y:n%6, color:type, special:specials[type]};
      if (board.kind === "beads") cell.label = wire[i+1] === "." ? "" : wire[i+1];
      if (board.kind === "big") {
        cell.good = wire[i] !== type;
        cell.tieMarks = Number(wire[i+1]);
        cell.tieLabel = wire[i+2] === "." ? "" : String(Number(wire.slice(i+2,i+5)));
      }
      result.push(cell);
    }
    return result;
  }
  globalThis.BaccaratWire = Object.freeze({boards, encode, valid, decode, pack, unpack});
})();
