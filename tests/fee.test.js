import { describe, it, expect, afterEach } from "vitest";
import { feeOf, feeIn, feeMain, withFee, baseOf, feeFromForm, feeStatsOf } from "../src/lib/fee.js";
import { buildEntry } from "../src/lib/records.js";
import { statsOf, walletBalance } from "../src/lib/ledger.js";
import { setMainCur } from "../src/lib/format.js";

// Commission is inside the amount: an expense pays price + commission, income keeps what was sent − commission.
const RATE = 6.7;
const at = (iso, hh = 12) => new Date(iso + "T" + String(hh).padStart(2, "0") + ":00:00").getTime();
const entry = (o) => buildEntry({ date: "2026-12-10", currency: "RMB", rate: RATE, cat: "shopping", kind: "want", reason: "", method: "Bank card", createdAt: at("2026-12-10"), ...o });

afterEach(() => setMainCur("RMB"));

describe("commission on the form", () => {
  it("is added to an expense and taken off income", () => {
    expect(withFee(100, 3, false)).toBe(103);
    expect(withFee(8000, 200, true)).toBe(7800);
    expect(withFee(12.8, 0, false)).toBe(12.8);
    expect(baseOf(103, 3, false)).toBe(100);
    expect(baseOf(7800, 200, true)).toBe(8000);
  });

  it("reads an amount, a comma decimal or a percent of the price", () => {
    expect(feeFromForm("", "amt", 100, false)).toEqual({ fee: 0, bad: false });
    expect(feeFromForm("2,5", "amt", 100, false)).toEqual({ fee: 2.5, bad: false });
    expect(feeFromForm("3", "pct", 250, false)).toEqual({ fee: 7.5, bad: false });
    expect(feeFromForm("0.1", "pct", 12.8, false).fee).toBe(0.01);
    expect(feeFromForm("abc", "amt", 100, false).bad).toBe(true);
  });

  it("can never take all of the income", () => {
    expect(feeFromForm("100", "amt", 100, true).bad).toBe(true);
    expect(feeFromForm("150", "pct", 100, true).bad).toBe(true);
    expect(feeFromForm("99.99", "amt", 100, true).bad).toBe(false);
    // an expense commission may be any size
    expect(feeFromForm("150", "amt", 100, false).bad).toBe(false);
  });
});

describe("commission on entries", () => {
  it("is kept on the entry, and the amount is what really moved", () => {
    const e = entry({ amount: withFee(100, 3, false), fee: 3 });
    expect(e).toMatchObject({ amount: 103, fee: 3, rmb: 103 });
    expect(entry({ amount: 50 }).fee).toBeUndefined();
    const inc = entry({ amount: withFee(8000, 200, true), fee: 200, income: true, cat: "sidejob" });
    expect(inc).toMatchObject({ amount: 7800, fee: 200, type: "income" });
  });

  it("is counted by the reports by itself: spending includes it, income is net of it", () => {
    const list = [
      { id: "a", ...entry({ amount: 103, fee: 3 }) },
      { id: "b", ...entry({ amount: 7800, fee: 200, income: true, cat: "sidejob" }) }
    ];
    const s = statsOf(list, "2026-12");
    expect(s.rmb).toBe(103);
    expect(s.inc).toBe(7800);
    const w = { id: "card", methods: ["Bank card"], balance: 1000, setAt: at("2026-12-01") };
    expect(walletBalance(w, { expenses: list, debts: [], transfers: [], wallets: [w] }, RATE)).toBe(8697);
  });

  it("converts between yuan and dollars at the entry's own rate", () => {
    const e = entry({ amount: 13, currency: "USD", fee: 1, rate: 7 });
    expect(feeOf(e)).toBe(1);
    expect(feeIn(e, "USD")).toBe(1);
    expect(feeIn(e, "RMB")).toBe(7);
    expect(feeMain(e)).toBe(7);
    setMainCur("USD");
    expect(feeMain(e)).toBe(1);
  });
});

describe("commission paid", () => {
  it("adds up per payment method, newest first, leaving entries without one out", () => {
    const list = [
      { id: "1", ...entry({ amount: 103, fee: 3, date: "2026-12-01" }) },
      { id: "2", ...entry({ amount: 51.5, fee: 1.5, date: "2026-12-05", method: "Credit card" }) },
      { id: "3", ...entry({ amount: 7800, fee: 200, income: true, cat: "sidejob", date: "2026-12-03", method: "Alipay" }) },
      { id: "4", ...entry({ amount: 20, date: "2026-12-06" }) },
      { id: "5", ...entry({ amount: 10.3, fee: 0.3, date: "2026-12-07", currency: "USD", rate: 7 }) }
    ];
    const f = feeStatsOf(list);
    expect(f.count).toBe(4);
    expect(f.total).toBe(206.6);
    expect(f.byMethod["Bank card"]).toMatchObject({ rmb: 5.1, count: 2 });
    expect(f.byMethod.Alipay.rmb).toBe(200);
    expect(f.items.map((e) => e.id)).toEqual(["5", "2", "3", "1"]);
    expect(feeStatsOf([])).toMatchObject({ total: 0, count: 0 });
  });
});
