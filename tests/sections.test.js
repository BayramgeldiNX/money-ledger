import { describe, it, expect } from "vitest";
import { sectionRanks } from "../src/lib/sections.js";

const cats = ["utilities", "groceries", "dining", "coffee"].map((id) => ({ id }));

describe("sectionRanks", () => {
  it("keeps the Settings order when nothing was used", () => {
    expect({ ...sectionRanks(cats, []) }).toEqual({ utilities: 0, groceries: 1, dining: 2, coffee: 3 });
  });
  it("puts the most used first and keeps ties in order", () => {
    const ex = [{ cat: "coffee", date: "2026-12-01" }, { cat: "coffee", date: "2026-12-02" }, { cat: "dining", date: "2026-12-02" }];
    expect({ ...sectionRanks(cats, ex) }).toEqual({ coffee: 0, dining: 1, utilities: 2, groceries: 3 });
  });
  it("leaves out old entries and sections that no longer exist", () => {
    const ex = [{ cat: "coffee", date: "2026-01-01" }, { cat: "gone", date: "2026-12-02" }, { cat: "groceries", date: "2026-12-02" }];
    expect({ ...sectionRanks(cats, ex, "2026-10-01") }).toEqual({ groceries: 0, utilities: 1, dining: 2, coffee: 3 });
  });
});
