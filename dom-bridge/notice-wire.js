"use strict";

function isSourceWagerNotice(text, classes = "") {
  if (/(?:^|\s)message_(?:win|lose|refund)(?=\s|$)/.test(classes)) return true;
  if (typeof text !== "string") return false;
  const label = text.normalize("NFC").trim().replace(/\s+/g," ");
  const accepted = /^(?:(?:bạn đã )?(?:đặt )?cược thành công|(?:your )?bet (?:(?:was )?placed successfully|successful(?:ly placed)?))(?=$|[\s.!:…–—-])/iu;
  const payout = /^(?:win|lose)\s*:?\s*[+\-−]?\s*\d[\d.,]*$/iu;
  return accepted.test(label) || payout.test(label);
}
