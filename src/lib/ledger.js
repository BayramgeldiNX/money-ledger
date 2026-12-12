// The money rules, free of any screen code so they can be tested.
//   An entry is income, savings (counts as saved, not spent) or spending.
//   Left = income - spent - saved.
//   A business entry (biz: true) is kept apart: it never counts in personal totals (left, spent, limits, food),
//   only in the business numbers. It still moves its wallet, because the money really came in or went out.
//   A wallet changes only for things that happened AFTER the balance was set.
import { round2, mainCur } from "./format.js";
import { isoOf } from "./dates.js";

// R = the entry in MAIN money (yuan, or dollars in International mode); U = the other one.
export const R = (e) => (mainCur() === "USD" ? Number(e.usd) || 0 : Number(e.rmb) || 0);
export const U = (e) => (mainCur() === "USD" ? Number(e.rmb) || 0 : Number(e.usd) || 0);
export const isBiz = (e) => !!(e && e.biz);
// isInc: any income, personal or business (wallets need both). isSave / isSpend: personal only.
export const isInc = (e) => e.type === "income";
export const isSave = (e) => !isInc(e) && !isBiz(e) && e.kind === "save";
export const isSpend = (e) => !isInc(e) && !isBiz(e) && e.kind !== "save";
// money that went out in an entry already picked for one side (personal or business): spending, not savings
export const isOut = (e) => !isInc(e) && !isSave(e);

// Saved data can arrive damaged (an old backup, a broken device). One bad row must never stop every screen from drawing.
const isObj = (x) => !!x && typeof x === "object" && !Array.isArray(x);
const text = (v) => (v == null ? "" : String(v));
const rows = (list) => (Array.isArray(list) ? list.filter(isObj) : []);
export const cleanExpenses = (list) => rows(list).map((e) => ({ ...e, date: text(e.date), reason: text(e.reason), note: text(e.note), method: text(e.method), cat: text(e.cat), amount: Number(e.amount) || 0 }));
export const cleanDebts = (list) => rows(list).map((d) => ({ ...d, dir: d.dir === "owe" ? "owe" : "owed", person: text(d.person), amount: Number(d.amount) || 0, reason: text(d.reason), due: text(d.due),
  start: text(d.start) || isoOf(new Date(Number(d.createdAt) || Date.now())), payments: rows(d.payments).map((p) => ({ ...p, amount: Number(p.amount) || 0, date: text(p.date) })) }));
export const cleanTransfers = (list) => rows(list).map((t) => ({ ...t, from: text(t.from), to: text(t.to), date: text(t.date), amount: Number(t.amount) || 0 }));

// Why a backup file must not be restored, or "" if it is fine. Checked before anything is changed.
export function backupProblem(data) {
  if (!isObj(data) || data.app !== "money-ledger" || !Array.isArray(data.expenses)) return "That file is not a Money Ledger backup.";
  const damaged = "That backup is damaged, so nothing was changed.";
  if ((data.debts != null && !Array.isArray(data.debts)) || (data.transfers != null && !Array.isArray(data.transfers)) || (data.config != null && !isObj(data.config))) return damaged;
  const goodId = (x) => isObj(x) && x.id != null && x.id !== "" && !String(x.id).includes("/");
  if (![data.expenses, data.debts || [], data.transfers || []].every((list) => list.every(goodId))) return damaged;
  return data.expenses.every((e) => typeof e.date === "string") ? "" : damaged;
}

// What Settings should save. Only what was really edited on the form changes, so anything another device saved while it sat open is kept.
export function settingsToSave(latest, drawn, form, now) {
  const pick = (k) => (JSON.stringify(form[k]) === JSON.stringify(drawn[k]) ? latest[k] : form[k]);
  return { ...latest, rate: pick("rate"), rateSetAt: form.rate !== drawn.rate || !latest.rateSetAt ? now : latest.rateSetAt,
    foodLimit: pick("foodLimit"), categories: pick("categories"), incomeCats: pick("incomeCats") };
}

// An entry saved before this device had your settings used the default rate (rateGuess). This puts it right once the real rate is known.
export function withRealRate(e, rate) {
  const { rateGuess, ...rest } = e;
  const amount = Number(e.amount) || 0, inUsd = e.currency === "USD";
  return { ...rest, rate, usd: round2(inUsd ? amount : amount / rate), rmb: round2(inUsd ? amount * rate : amount) };
}

export const monthList = (expenses, key) => expenses.filter((e) => typeof e.date === "string" && e.date.slice(0, 7) === key);

// Business numbers for a list of entries: income, spent, profit (income - spent), per section.
export function bizStatsOf(list) {
  const all = list.filter(isBiz);
  const b = { all, list: [], incList: [], inc: 0, incU: 0, spent: 0, spentU: 0, profit: 0, profitU: 0, count: all.length, byCat: Object.create(null), byInc: Object.create(null) };
  all.forEach((e) => {
    const r = R(e), u = U(e), inc = isInc(e);
    if (inc) { b.incList.push(e); b.inc += r; b.incU += u; } else { b.list.push(e); b.spent += r; b.spentU += u; }
    const by = inc ? b.byInc : b.byCat, c = (by[e.cat] = by[e.cat] || { rmb: 0, usd: 0, count: 0, items: [] });
    c.rmb += r; c.usd += u; c.count++; c.items.push(e);
  });
  b.profit = b.inc - b.spent; b.profitU = b.incU - b.spentU;
  return b;
}

// A year of business: each month's numbers (keys "YYYY-01".."YYYY-12"), plus the year's totals and sections.
export function bizYearOf(expenses, year) {
  const y = String(year);
  const months = Array.from({ length: 12 }, (_, i) => { const key = y + "-" + String(i + 1).padStart(2, "0"); return { key, ...bizStatsOf(monthList(expenses, key)) }; });
  return { year: y, months, ...bizStatsOf(expenses.filter((e) => typeof e.date === "string" && e.date.slice(0, 4) === y)) };
}

// Personal month: all = personal entries; list = spending only (no income, no savings). rmb/usd = spent.
// biz = the month's business numbers (bizStatsOf), never mixed into the personal ones.
export function statsOf(expenses, key) {
  const month = monthList(expenses, key), all = month.filter((e) => !isBiz(e));
  const s = { all, list: [], incList: [], rmb: 0, usd: 0, inc: 0, incU: 0, saved: 0, savedU: 0, count: all.length, byCat: Object.create(null), byInc: Object.create(null), byKind: { need: 0, want: 0, save: 0 }, biz: bizStatsOf(month) };
  all.forEach((e) => {
    const r = R(e), u = U(e);
    if (isInc(e)) {
      s.incList.push(e); s.inc += r; s.incU += u;
      const c = (s.byInc[e.cat] = s.byInc[e.cat] || { rmb: 0, usd: 0, count: 0, items: [] });
      c.rmb += r; c.usd += u; c.count++; c.items.push(e);
      return;
    }
    if (isSave(e)) { s.saved += r; s.savedU += u; s.byKind.save += r; return; }
    s.list.push(e);
    s.rmb += r; s.usd += u;
    const c = (s.byCat[e.cat] = s.byCat[e.cat] || { rmb: 0, usd: 0, count: 0, items: [] });
    c.rmb += r; c.usd += u; c.count++; c.items.push(e);
    s.byKind[e.kind === "need" ? "need" : "want"] += r;
  });
  s.left = s.inc - s.rmb - s.saved; s.leftU = s.incU - s.usd - s.savedU;
  return s;
}

export const wCur = (w) => (w && w.currency === "USD" ? "USD" : "RMB");
// a wallet amount in MAIN money (yuan, or dollars in International mode)
export const wToRmb = (w, n, rate) => (mainCur() === "USD" ? (wCur(w) === "USD" ? n : n / rate) : wCur(w) === "USD" ? n * rate : n);

// An entry changes a wallet only if it happened after the balance was set: dated a later day,
// or dated that same day and added after the balance. Older-dated entries you type in later are
// already inside the balance you set, so they are not taken off a second time.
export function afterSet(w, date, created) {
  const setDay = isoOf(new Date(w.setAt));
  const d = String(date || "");
  if (!d) return (created || 0) > w.setAt;
  return d > setDay || (d === setDay && (created || 0) > w.setAt);
}

// a debt amount in the wallet's currency (debts keep the rate they were made with)
export const inWalletCur = (w, d, amt, rate) => {
  const dc = d.currency === "USD" ? "USD" : "RMB", r = Number(d.rate) || rate;
  if (dc === wCur(w)) return amt;
  return dc === "USD" ? amt * r : amt / r;
};

// The wallet a payment method takes money from: the first wallet that lists it (the one the add form names).
export const ownerOf = (method, wallets) => (wallets || []).find((x) => (x.methods || []).includes(method)) || null;

// Every move that changed wallet `w` since its balance was set, newest first.
// data = { expenses, debts, transfers, wallets }; names = { cat(id) -> name } only used for the label.
export function walletMoves(w, data, rate, catName = (id) => id) {
  const moves = [];
  // A payment method belongs to the first wallet that lists it (the one the add form names), so two wallets
  // sharing a method never both take the same expense off.
  const owns = (e) => {
    const first = ownerOf(e.method, data.wallets);
    return first ? first.id === w.id : w.methods.includes(e.method);
  };
  data.expenses.forEach((e) => {
    if (!afterSet(w, e.date, e.createdAt) || !owns(e)) return;
    const v = wCur(w) === "USD" ? Number(e.usd) || 0 : Number(e.rmb) || 0; // the wallet's own currency, whatever the main money is
    moves.push({ at: e.createdAt, date: e.date, label: e.reason || catName(e.cat), amt: isInc(e) ? v : -v });
  });
  data.debts.forEach((d) => {
    const sgn = d.dir === "owed" ? -1 : 1, name = String(d.person || "").trim();
    if (d.wallet === w.id && afterSet(w, d.start, d.walletAt || d.createdAt)) moves.push({ at: d.walletAt || d.createdAt, date: d.start, label: (d.dir === "owed" ? "Lent to " : "Borrowed from ") + name, amt: sgn * inWalletCur(w, d, Number(d.amount), rate) });
    (d.payments || []).forEach((p) => { if (p.wallet === w.id && afterSet(w, p.date, p.at)) moves.push({ at: p.at, date: p.date, label: d.dir === "owed" ? name + " paid back" : "Paid back " + name, amt: -sgn * inWalletCur(w, d, Number(p.amount), rate) }); });
  });
  data.transfers.forEach((t) => {
    if (!afterSet(w, t.date, t.createdAt)) return;
    const other = (data.wallets || []).find((x) => x.id === (t.from === w.id ? t.to : t.from));
    if (t.from === w.id) moves.push({ at: t.createdAt, date: t.date, label: "Moved to " + (other ? other.name : "wallet"), amt: -Number(t.amount), tid: t.id });
    if (t.to === w.id) moves.push({ at: t.createdAt, date: t.date, label: "Moved from " + (other ? other.name : "wallet"), amt: Number(t.amountTo != null ? t.amountTo : t.amount), tid: t.id });
  });
  return moves.sort((a, b) => b.at - a.at);
}

export const walletBalance = (w, data, rate) => round2(w.balance + walletMoves(w, data, rate).reduce((a, m) => a + m.amt, 0));

// A spend that would take a wallet below zero. null = fine. Income never, a method with no wallet never,
// and an entry dated before the wallet's balance was set never (it is already inside that balance).
// editId: the entry being edited is left out first, so its old amount is not counted twice. An edit that does not
// take more out than before (a new reason, a smaller amount) is never blocked, even on a wallet that is already below zero.
export function spendProblem(e, data, rate, editId) {
  if (!e || isInc(e)) return null;
  const w = ownerOf(e.method, data.wallets);
  if (!w || !afterSet(w, e.date, e.createdAt)) return null;
  const all = { ...data, expenses: data.expenses || [], debts: data.debts || [], transfers: data.transfers || [] };
  const rest = { ...all, expenses: all.expenses.filter((x) => !editId || x.id !== editId) };
  const have = walletBalance(w, rest, rate);
  const need = round2(wCur(w) === "USD" ? Number(e.usd) || 0 : Number(e.rmb) || 0);
  const after = round2(have - need);
  if (after >= 0) return null;
  if (editId && after >= walletBalance(w, all, rate)) return null;
  return { wallet: w, have, need };
}

// What a wallet held at the end of a day. null for a day before its balance was set: that is not known, so it is never guessed.
export function walletBalanceOn(w, data, rate, iso) {
  if (iso < isoOf(new Date(w.setAt))) return null;
  return round2(w.balance + walletMoves(w, data, rate).filter((m) => (m.date || "") <= iso).reduce((a, m) => a + m.amt, 0));
}

// All wallets at the end of a day; total is in main money (yuan, or dollars in International mode). `missing` = wallets whose balance starts after that day, left out of the total.
export function moneyOn(wallets, data, rate, iso) {
  const rows = wallets.map((w) => ({ w, b: walletBalanceOn(w, data, rate, iso) }));
  const known = rows.filter((x) => x.b != null), missing = rows.filter((x) => x.b == null).map((x) => x.w);
  return { total: round2(known.reduce((a, x) => a + wToRmb(x.w, x.b, rate), 0)), known, missing };
}
