import { describe, it, expect } from "vitest";
import { statsOf, bizStatsOf, bizYearOf, isBiz, isSpend, isSave, isOut, walletBalance, spendProblem } from "../src/lib/ledger.js";
import { buildEntry, billEntry } from "../src/lib/records.js";
import { normalizeConfig } from "../src/lib/config.js";
import { weekStats } from "../src/lib/report.js";
import { limSpent, foodOn, entryWarning } from "../src/lib/limits.js";

// Business money is kept apart: it never counts in personal totals, only in its own numbers.
const RATE = 6.7;
const at = (iso, hh = 12) => new Date(iso + "T" + String(hh).padStart(2, "0") + ":00:00").getTime();
const exp = (o) => ({ currency: "RMB", rate: RATE, usd: Math.round((o.rmb / RATE) * 100) / 100, kind: "need", method: "Alipay", ...o });

const expenses = [
  exp({ id: "p1", date: "2026-12-01", rmb: 40, cat: "dining" }),
  exp({ id: "p2", date: "2026-12-02", rmb: 3000, cat: "salary", type: "income", kind: "income" }),
  exp({ id: "p3", date: "2026-12-02", rmb: 500, cat: "savings", kind: "save" }),
  exp({ id: "b1", date: "2026-12-01", rmb: 60, cat: "dining", biz: true }),
  exp({ id: "b2", date: "2026-12-03", rmb: 12.8, cat: "transport", biz: true }),
  exp({ id: "b3", date: "2026-12-03", rmb: 8000, cat: "sidejob", type: "income", kind: "income", biz: true })
];

describe("business entries", () => {
  it("are told apart, and are never personal spending or savings", () => {
    const b1 = expenses[3];
    expect(isBiz(b1)).toBe(true);
    expect(isBiz(expenses[0])).toBe(false);
    expect(isSpend(b1)).toBe(false);
    expect(isSave({ ...b1, kind: "save" })).toBe(false);
    expect(isOut(b1)).toBe(true);
    expect(isOut(expenses[1])).toBe(false);
  });

  it("stay out of the personal month and add up on their own", () => {
    const s = statsOf(expenses, "2026-12");
    expect(s.rmb).toBe(40);
    expect(s.inc).toBe(3000);
    expect(s.saved).toBe(500);
    expect(s.left).toBe(2460);
    expect(s.count).toBe(3);
    expect(s.all.map((e) => e.id)).toEqual(["p1", "p2", "p3"]);
    expect(s.byCat.dining.rmb).toBe(40);
    expect(s.byInc.sidejob).toBeUndefined();

    expect(s.biz.count).toBe(3);
    expect(s.biz.inc).toBe(8000);
    expect(s.biz.spent).toBeCloseTo(72.8, 2);
    expect(s.biz.profit).toBeCloseTo(7927.2, 2);
    expect(s.biz.byCat.transport.rmb).toBe(12.8);
    expect(s.biz.byInc.sidejob.count).toBe(1);
  });

  it("a month with no business has empty business numbers", () => {
    const b = bizStatsOf(expenses.filter((e) => !e.biz));
    expect(b).toMatchObject({ count: 0, inc: 0, spent: 0, profit: 0 });
  });

  it("stay out of week and day reports, limits and the food limit", () => {
    const w = weekStats(expenses, "2026-11-30");
    expect(w.spent).toBe(40);
    expect(w.inc).toBe(3000);
    expect(w.count).toBe(3);
    const lim = { id: "l", cats: ["dining"], amount: 50, period: "month" };
    expect(limSpent(lim, "2026-12-05", expenses)).toBe(40);
    expect(foodOn(expenses, "2026-12-01", ["dining"])).toBe(40);
    expect(entryWarning([lim], { cat: "dining", date: "2026-12-05", amt: 5, expenses })).toMatchObject({ before: 40, after: 45 });
  });

  it("still move their wallet, because the money really moved", () => {
    const w = { id: "alipay", methods: ["Alipay"], balance: 1000, setAt: at("2026-11-30") };
    const data = { expenses, debts: [], transfers: [], wallets: [w] };
    // 1000 - 40 + 3000 - 500 - 60 - 12.8 + 8000
    expect(walletBalance(w, data, RATE)).toBe(11387.2);
    // a business expense the wallet cannot cover is refused like any other
    const big = buildEntry({ date: "2026-12-04", amount: 20000, currency: "RMB", rate: RATE, cat: "other", kind: "need", reason: "", method: "Alipay", createdAt: at("2026-12-04"), biz: true });
    expect(spendProblem(big, data, RATE, null)).not.toBeNull();
  });
});

describe("building business entries", () => {
  it("marks business only when asked, and a business expense is never savings", () => {
    const base = { date: "2026-12-04", amount: 12.8, currency: "RMB", rate: RATE, cat: "other", kind: "save", reason: "", method: "Alipay", createdAt: 1 };
    expect(buildEntry(base).biz).toBeUndefined();
    expect(buildEntry(base).kind).toBe("save");
    const b = buildEntry({ ...base, biz: true });
    expect(b.biz).toBe(true);
    expect(b.kind).toBe("need");
    expect(b.rmb).toBe(12.8);
    const inc = buildEntry({ ...base, income: true, biz: true });
    expect(inc).toMatchObject({ biz: true, type: "income", kind: "income" });
  });

  it("a business monthly bill keeps its mark, and adds business entries", () => {
    const c = normalizeConfig({ bills: [{ id: "x", name: "Office", amount: 900, day: 1, cat: "other", biz: true }, { id: "y", name: "Phone", amount: 50, day: 2, cat: "utilities" }] });
    expect(c.bills[0].biz).toBe(true);
    expect(c.bills[1].biz).toBeUndefined();
    expect(billEntry(c.bills[0], "2026-12-01", RATE, "need", 1).biz).toBe(true);
    expect(billEntry(c.bills[1], "2026-12-02", RATE, "need", 1).biz).toBeUndefined();
  });
});

describe("a year of business", () => {
  it("adds up each month and the whole year, leaving personal entries out", () => {
    const more = expenses.concat([
      exp({ id: "b4", date: "2026-03-10", rmb: 2000, cat: "sidejob", type: "income", kind: "income", biz: true }),
      exp({ id: "b5", date: "2026-03-11", rmb: 2500.5, cat: "other", biz: true }),
      exp({ id: "b6", date: "2025-12-30", rmb: 999, cat: "sidejob", type: "income", kind: "income", biz: true })
    ]);
    const y = bizYearOf(more, 2026);
    expect(y.months).toHaveLength(12);
    expect(y.months[2]).toMatchObject({ key: "2026-03", inc: 2000, spent: 2500.5, count: 2 });
    expect(y.months[2].profit).toBeCloseTo(-500.5, 2);
    expect(y.months[11].count).toBe(3);
    expect(y.months[0].count).toBe(0);
    expect(y.count).toBe(5);
    expect(y.inc).toBe(10000);
    expect(y.spent).toBeCloseTo(2573.3, 2);
    expect(y.byInc.sidejob.count).toBe(2);
    expect(y.byCat.other.rmb).toBe(2500.5);
  });
});
