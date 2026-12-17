import { describe, it, expect } from "vitest";
import { parseSharedUrl } from "../lib/shareTarget.js";

describe("parseSharedUrl", () => {
  it("reads url + title", () => {
    expect(parseSharedUrl("?title=Hi&url=https%3A%2F%2Fwww.a.com%2Fx")).toEqual({ url: "https://www.a.com/x", title: "Hi", source: "a.com" });
  });
  it("falls back to a link inside text", () => {
    expect(parseSharedUrl("?text=Read%20https%3A%2F%2Fb.com%2Fp%20now").url).toBe("https://b.com/p");
  });
  it("rejects non-http and empty", () => {
    expect(parseSharedUrl("?url=javascript%3Aalert(1)")).toBeNull();
    expect(parseSharedUrl("")).toBeNull();
  });
});
