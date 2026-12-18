import { describe, it, expect } from "vitest";
import { highlightStreak } from "../lib/streak";

const now = new Date(2026, 2, 2, 9); // 2 Mar, spans a month boundary
const at = (m, d, h = 12) => new Date(2026, m, d, h).toISOString();

describe("highlightStreak", () => {
  it("is zero with no highlights", () => {
    expect(highlightStreak([], now)).toEqual({ streak: 0, doneToday: false });
  });
  it("counts consecutive days once each", () => {
    const ts = [at(2, 2, 0), at(2, 1, 23), at(2, 1, 1), at(1, 28)];
    expect(highlightStreak(ts, now)).toEqual({ streak: 3, doneToday: true });
  });
  it("stays alive from yesterday", () => {
    expect(highlightStreak([at(2, 1), at(1, 28)], now)).toEqual({ streak: 2, doneToday: false });
  });
  it("breaks after a missed day", () => {
    expect(highlightStreak([at(1, 28)], now).streak).toBe(0);
  });
});
