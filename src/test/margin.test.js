// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { articleBlocks, blocksFromHtml, highlightRanges, indexSentences, segmentBlock, splitSentences } from "../../margin/src/lib/text.js";
import { addDays, isDue, rate } from "../../margin/src/lib/srs.js";
import { cleanUrl, daySection, themeName, toTag } from "../../margin/src/lib/format.js";
import { href, parseRoute } from "../../margin/src/router.js";

describe("article text", () => {
  it("keeps text only, drops the repeated title and unsafe images", () => {
    const blocks = blocksFromHtml('<h1>T</h1><p>One <b>two</b><script>x()</script></p><img src="javascript:1"><img src="https://a.b/c.png" alt="c"><ul><li><p>Item</p></li></ul>', "T");
    expect(blocks.map(b => b.type)).toEqual(["p", "img", "item"]);
    expect(blocks[1].src).toBe("https://a.b/c.png");
  });
  it("uses the plain text when the markup has no paragraphs", () => {
    expect(articleBlocks({ bodyHtml: "<div>Long text here.</div>", bodyText: "Long text here.\n\nMore.", title: "" })).toHaveLength(2);
  });
  it("splits sentences without losing characters, including very long ones", () => {
    const text = "One here. Two “there.” " + "word ".repeat(120).trim() + ".";
    const s = splitSentences(text);
    expect(text.slice(s[0].start, s[0].end)).toBe("One here.");
    expect(s.every(r => r.end - r.start <= 320)).toBe(true);
    expect(s.map(r => text.slice(r.start, r.end)).join(" ")).toBe(text);
  });
  it("marks a passage that crosses two paragraphs in both", () => {
    const h = { id: 1, passage: "ends here.\n\nStarts there" };
    expect(highlightRanges("This ends here.", [h])[0]).toMatchObject({ start: 5, end: 15 });
    expect(highlightRanges("Starts there now.", [h])[0]).toMatchObject({ start: 0, end: 12 });
    expect(highlightRanges("Other", [h])).toEqual([]);
  });
  it("cuts a block so the pieces rebuild it exactly", () => {
    const text = "Alpha beta. Gamma delta.";
    const s = indexSentences([{ type: "p", text }]).map((x, index) => ({ ...x, index }));
    const segs = segmentBlock(text, s, highlightRanges(text, [{ id: 9, passage: "beta. Gamma" }]), { start: 0, end: 5 });
    expect(segs.map(x => x.text).join("")).toBe(text);
    expect(segs.filter(x => x.highlight).map(x => x.text).join("")).toBe("beta. Gamma");
    expect(segs.find(x => x.word).text).toBe("Alpha");
  });
});

describe("review schedule", () => {
  it("matches Feedbox: longer when known, tomorrow when not", () => {
    expect(rate(undefined, true, "2026-01-01")).toEqual({ ease: 2.6, interval: 3, next_review: "2026-01-04" });
    expect(rate({ ease: 1.4, interval: 9 }, false, "2026-01-31")).toEqual({ ease: 1.3, interval: 1, next_review: "2026-02-01" });
    expect(isDue(undefined)).toBe(true);
    expect(isDue({ next_review: addDays("2026-01-01", 1) }, "2026-01-01")).toBe(false);
  });
});

describe("names, addresses and routes", () => {
  it("cleans feed addresses", () => {
    expect(cleanUrl(" example.com/feed ")).toBe("https://example.com/feed");
    for (const bad of ["", "two words", "javascript:alert(1)", "localhost"]) expect(cleanUrl(bad)).toBeNull();
  });
  it("stores themes the way Feedbox does", () => {
    expect(toTag("Deep Work")).toBe("deep-work");
    expect(themeName("craft/deep-work")).toBe("Craft / Deep work");
  });
  it("groups by day", () => {
    const now = new Date(2026, 0, 10, 9);
    expect(daySection(new Date(2026, 0, 9, 23).toISOString(), now)).toBe("Yesterday");
    expect(daySection("nope", now)).toBe("Earlier");
  });
  it("round-trips article links and survives damaged ones", () => {
    expect(parseRoute(href("read", "https://a.b/c?d=1#e"))).toEqual({ page: "read", param: "https://a.b/c?d=1#e" });
    expect(parseRoute("#/read/%E0%A4%A")).toEqual({ page: "inbox", param: null });
  });
});
