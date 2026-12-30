import { describe, it, expect } from "vitest";
import { writeErrorMessage } from "../lib/writeError";

describe("writeErrorMessage", () => {
  it("passes plan-limit errors through", () => {
    const msg = "Free plan limit reached (10). Upgrade to Pro to add more.";
    expect(writeErrorMessage({ message: msg })).toBe(msg);
  });
  it("names a duplicate", () => {
    expect(writeErrorMessage({ code: "23505", message: "duplicate key value" })).toBe("You already have that one.");
  });
  it("hides technical errors behind a plain message", () => {
    expect(writeErrorMessage({ message: "PGRST301 JWT expired" })).toMatch(/wasn't saved/);
    expect(writeErrorMessage(undefined)).toMatch(/wasn't saved/);
  });
});
