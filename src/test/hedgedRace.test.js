import { describe, it, expect, vi, afterEach } from "vitest";
import { hedgedRace } from "../lib/hedgedRace";
import { shouldPrune } from "../lib/offlineCache";

afterEach(() => vi.useRealTimers());
const later = (ms, v, fail) => () => new Promise((res, rej) => setTimeout(() => (fail ? rej(new Error(v)) : res(v)), ms));

describe("hedgedRace", () => {
  it("does not start fallbacks when the primary answers in time", async () => {
    vi.useFakeTimers();
    const fb = vi.fn(later(10, "fb"));
    const p = hedgedRace(later(100, "own"), [fb], 2500);
    await vi.advanceTimersByTimeAsync(200);
    await expect(p).resolves.toBe("own");
    await vi.advanceTimersByTimeAsync(5000);
    expect(fb).not.toHaveBeenCalled();
  });
  it("starts fallbacks immediately when the primary fails fast", async () => {
    vi.useFakeTimers();
    const p = hedgedRace(later(50, "boom", true), [later(100, "fb")], 2500);
    await vi.advanceTimersByTimeAsync(200);
    await expect(p).resolves.toBe("fb");
  });
  it("hedges to fallbacks when the primary stalls, and takes whichever wins", async () => {
    vi.useFakeTimers();
    const p = hedgedRace(later(9000, "own"), [later(300, "fb")], 2500);
    await vi.advanceTimersByTimeAsync(2900);
    await expect(p).resolves.toBe("fb");
  });
  it("rejects only after everything started has failed", async () => {
    vi.useFakeTimers();
    const p = hedgedRace(later(50, "a", true), [later(100, "b", true), later(150, "c", true)], 2500, "nope");
    const assertion = expect(p).rejects.toThrow("nope");
    await vi.advanceTimersByTimeAsync(500);
    await assertion;
  });
  it("works with no primary", async () => {
    await expect(hedgedRace(null, [() => Promise.resolve("only")], 100)).resolves.toBe("only");
    await expect(hedgedRace(null, [], 100, "none")).rejects.toThrow("none");
  });
});

describe("shouldPrune", () => {
  it("expires old unpinned records but never pinned ones", () => {
    expect(shouldPrune({ cachedAt: 10 }, 100)).toBe(true);
    expect(shouldPrune({ cachedAt: 10, pinned: true }, 100)).toBe(false);
    expect(shouldPrune({ cachedAt: 500 }, 100)).toBe(false);
  });
});
