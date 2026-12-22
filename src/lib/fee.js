// Commission: a card or service fee on an entry, personal or business. Pure.
// An entry keeps its commission as `fee`, in the entry's own currency. The entry's amount is what really moved:
//   expense: amount = price + commission (the commission is part of what you paid, so it counts as spending)
//   income:  amount = what was sent − commission (only the rest reached you, so that is the income)
// Reports therefore count commission by themselves; feeStatsOf shows how much of it there was.
import { round2, mainCur, parseAmt } from "./format.js";

export const feeOf = (e) => Math.max(0, Number(e && e.fee) || 0);

// the commission in "RMB" or "USD" (an entry keeps the rate it was made with)
export function feeIn(e, cur) {
  const f = feeOf(e);
  if (!f) return 0;
  const own = e.currency === "USD" ? "USD" : "RMB", rate = Number(e.rate) || 1;
  return own === cur ? f : cur === "USD" ? f / rate : f * rate;
}
// in main money (yuan, or dollars in International mode), and in the other money
export const feeMain = (e) => feeIn(e, mainCur() === "USD" ? "USD" : "RMB");
export const feeOther = (e) => feeIn(e, mainCur() === "USD" ? "RMB" : "USD");

// The amount an entry keeps, from what the form typed (the price, or what was sent) and the commission
export const withFee = (base, fee, income) => round2(income ? Number(base) - Number(fee || 0) : Number(base) + Number(fee || 0));
// and back: what the form shows when the entry is opened again
export const baseOf = (amount, fee, income) => round2(income ? Number(amount) + Number(fee || 0) : Number(amount) - Number(fee || 0));

// The commission the owner typed: an amount ("3", "2,5") or, with unit "pct", a percent of the base ("3" = 3%).
// Empty is no commission. bad = not a number, below zero, or (income) not less than what was sent.
export function feeFromForm(text, unit, base, income) {
  const t = String(text == null ? "" : text).trim();
  if (!t) return { fee: 0, bad: false };
  const n = parseAmt(t);
  if (!(n >= 0)) return { fee: 0, bad: true };
  const fee = round2(unit === "pct" ? (Number(base) || 0) * n / 100 : n);
  return income && Number(base) > 0 && fee >= Number(base) ? { fee, bad: true } : { fee, bad: false };
}

// Commission paid over a list of entries: total in main money, how many entries, per payment method, and those entries (newest first)
export function feeStatsOf(list) {
  const items = (list || []).filter((e) => feeOf(e) > 0);
  const s = { total: 0, totalU: 0, count: items.length, byMethod: Object.create(null), items: items.slice().sort((a, b) => (b.date < a.date ? -1 : b.date > a.date ? 1 : (b.createdAt || 0) - (a.createdAt || 0))) };
  items.forEach((e) => {
    const r = feeMain(e), u = feeOther(e), k = String(e.method || "").trim() || "Other";
    s.total += r; s.totalU += u;
    const m = (s.byMethod[k] = s.byMethod[k] || { rmb: 0, usd: 0, count: 0 });
    m.rmb += r; m.usd += u; m.count++;
  });
  s.total = round2(s.total); s.totalU = round2(s.totalU);
  return s;
}
