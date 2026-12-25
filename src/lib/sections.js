// Which sections the add form shows first on a phone with an icon grid (iPhone 17 Pro): the ones used most.

export const TOP_SECTIONS = 8;

// Section id -> its place, most used first. Sections used equally often keep the order they have in Settings,
// so a new account sees its own list unchanged. `since` (an ISO date) leaves older entries out.
export function sectionRanks(cats, expenses = [], since = "") {
  const n = Object.create(null);
  expenses.forEach((e) => { if (e && String(e.date || "") >= since) n[e.cat] = (n[e.cat] || 0) + 1; });
  const ranks = Object.create(null);
  cats.map((c, i) => ({ id: c.id, i, n: n[c.id] || 0 })).sort((a, b) => b.n - a.n || a.i - b.i).forEach((x, r) => { ranks[x.id] = r; });
  return ranks;
}
