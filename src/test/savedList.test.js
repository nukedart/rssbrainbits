import { describe, it, expect } from "vitest";
import { groupByDate, filterSaved, relTime, sourceOf } from "../lib/savedList";

const NOW = new Date("2026-12-17T15:00:00").getTime();
const ago = (ms) => new Date(NOW - ms).toISOString();
const H = 3600000, D = 86400000;

describe("groupByDate", () => {
  it("splits by calendar day, newest first, omitting empty sections", () => {
    const items = [
      { url: "a", saved_at: ago(30 * D) },
      { url: "b", saved_at: ago(1 * H) },
      { url: "c", saved_at: ago(20 * H) },   // yesterday (15:00 - 20h = previous day 19:00)
      { url: "d", saved_at: ago(4 * D) },
      { url: "e", saved_at: ago(2 * H) },
    ];
    const g = groupByDate(items, NOW);
    expect(g.map(s => s.key)).toEqual(["today", "yesterday", "week", "earlier"]);
    expect(g[0].items.map(i => i.url)).toEqual(["b", "e"]);
    expect(g[1].items.map(i => i.url)).toEqual(["c"]);
    expect(g[2].items.map(i => i.url)).toEqual(["d"]);
    expect(g[3].items.map(i => i.url)).toEqual(["a"]);
  });
  it("omits sections with no items and tolerates missing dates", () => {
    const g = groupByDate([{ url: "x" }], NOW);
    expect(g.map(s => s.key)).toEqual(["earlier"]);
    expect(groupByDate([], NOW)).toEqual([]);
  });
});

describe("filterSaved", () => {
  const items = [
    { url: "https://a.com/1", title: "Rust ownership", source: "Blog A", summary: "borrow checker" },
    { url: "https://b.com/2", title: "Gardening", source: "Plants" },
  ];
  it("matches title, source and summary case-insensitively", () => {
    expect(filterSaved(items, "RUST")).toHaveLength(1);
    expect(filterSaved(items, "plants")).toHaveLength(1);
    expect(filterSaved(items, "borrow")).toHaveLength(1);
    expect(filterSaved(items, "zzz")).toHaveLength(0);
  });
  it("returns everything for an empty or blank query", () => {
    expect(filterSaved(items, "")).toBe(items);
    expect(filterSaved(items, "   ")).toBe(items);
  });
});

describe("relTime / sourceOf", () => {
  it("formats recent and older times compactly", () => {
    expect(relTime(ago(10 * 1000), NOW)).toBe("now");
    expect(relTime(ago(5 * 60000), NOW)).toBe("5m");
    expect(relTime(ago(3 * H), NOW)).toBe("3h");
    expect(relTime(ago(1.5 * D), NOW)).toBe("yesterday");
    expect(relTime(ago(4 * D), NOW)).toBe("4d");
    expect(relTime(ago(15 * D), NOW)).toBe("2w");
    expect(relTime(null, NOW)).toBe("");
  });
  it("falls back to the hostname when there is no source", () => {
    expect(sourceOf({ url: "https://www.example.com/x" })).toBe("example.com");
    expect(sourceOf({ source: "Named", url: "https://z.com" })).toBe("Named");
  });
});
