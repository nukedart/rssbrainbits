import { describe, it, expect } from "vitest";
import { rateLimited } from "../../cloudflare-worker/security.js";

describe("rateLimited", () => {
  it("allows 30 calls a minute per user, then refuses", () => {
    for (let i = 0; i < 30; i++) expect(rateLimited("user-a", 1000)).toBe(false);
    expect(rateLimited("user-a", 1000)).toBe(true);
    expect(rateLimited("user-b", 1000)).toBe(false);
  });
  it("allows calls again once the minute has passed", () => {
    for (let i = 0; i < 31; i++) rateLimited("user-c", 1000);
    expect(rateLimited("user-c", 62_000)).toBe(false);
  });
});
