import { describe, it, expect } from "vitest";
import { buildMetadataInit, buildPositionState, bindMediaSession } from "../lib/mediaSession";

describe("buildMetadataInit", () => {
  it("maps episode fields and artwork", () => {
    expect(buildMetadataInit({ title: "Ep 1", source: "Show", image: "https://x/y.jpg" })).toEqual({
      title: "Ep 1", artist: "Show", album: "Show", artwork: [{ src: "https://x/y.jpg", sizes: "512x512" }],
    });
  });
  it("falls back when fields are missing and omits artwork", () => {
    const m = buildMetadataInit({});
    expect(m.title).toBe("Podcast episode");
    expect(m.artist).toBe("Feedbox");
    expect(m.artwork).toBeUndefined();
  });
});

describe("buildPositionState", () => {
  it("returns null until duration is known (setPositionState would throw)", () => {
    expect(buildPositionState({ duration: NaN, currentTime: 0, playbackRate: 1 })).toBeNull();
    expect(buildPositionState({ duration: Infinity, currentTime: 0, playbackRate: 1 })).toBeNull();
    expect(buildPositionState({ duration: 0, currentTime: 0, playbackRate: 1 })).toBeNull();
  });
  it("clamps position into [0, duration] and sanitises rate", () => {
    expect(buildPositionState({ duration: 100, currentTime: 140, playbackRate: 0 })).toEqual({ duration: 100, position: 100, playbackRate: 1 });
    expect(buildPositionState({ duration: 100, currentTime: -5, playbackRate: 1.5 })).toEqual({ duration: 100, position: 0, playbackRate: 1.5 });
  });
});

describe("bindMediaSession", () => {
  it("is a safe no-op without navigator.mediaSession", () => {
    const off = bindMediaSession({ audio: {}, item: { title: "x" } });
    expect(typeof off).toBe("function");
    expect(() => off()).not.toThrow();
  });
});
