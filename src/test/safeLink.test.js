import { describe, it, expect } from "vitest";
import { safeLink } from "../lib/safeLink.js";

describe("safeLink", () => {
  it.each(["https://a.com/x", "HTTP://a.com", "/post/1", "//a.com/x", "post.html"])("keeps %s", (u) => {
    expect(safeLink(u)).toBe(u);
  });
  it.each(["javascript:alert(1)", " JavaScript:alert(1)", "java\nscript:alert(1)", "data:text/html,x", "vbscript:x", null])("drops %s", (u) => {
    expect(safeLink(u)).toBe("");
  });
});
