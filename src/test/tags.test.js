import { describe, it, expect } from "vitest";
import {
  normalizeTag, trimSegments, parentTag, ancestorTags, matchesTag, highlightHasTag,
  rollUpTags, renameSubtree, withAncestors, buildTagTree,
} from "../lib/tags";

describe("normalizeTag", () => {
  it("keeps slashes and drops empty segments", () => {
    expect(normalizeTag("Philosophy/Stoicism")).toBe("philosophy/stoicism");
    expect(normalizeTag("/a//b/")).toBe("a/b");
    expect(normalizeTag(" a / !! / b ")).toBe("a/b");
    expect(normalizeTag("///")).toBe("");
  });
  it("trimSegments preserves spaces inside a segment", () => {
    expect(trimSegments("/ big ideas // x /")).toBe("big ideas/x");
  });
});

describe("hierarchy helpers", () => {
  it("finds parents and ancestors", () => {
    expect(parentTag("a")).toBeNull();
    expect(parentTag("a/b/c")).toBe("a/b");
    expect(ancestorTags("a/b/c")).toEqual(["a", "a/b"]);
  });
  it("matches a tag or its descendants only", () => {
    expect(matchesTag("a", "a")).toBe(true);
    expect(matchesTag("a/b", "a")).toBe(true);
    expect(matchesTag("ab", "a")).toBe(false);
    expect(matchesTag("a", "a/b")).toBe(false);
    expect(highlightHasTag({ tags: ["a/b"] }, "a")).toBe(true);
    expect(highlightHasTag({}, "a")).toBe(false);
  });
  it("rolls sub-tags up without duplicates", () => {
    expect(rollUpTags(["a/b", "a/c", "z"], "a")).toEqual(["a", "z"]);
  });
  it("adds virtual parents in tree order", () => {
    expect(withAncestors(["a-b", "a/c"])).toEqual(["a", "a/c", "a-b"]);
  });
});

describe("renameSubtree", () => {
  it("carries sub-tags to the new prefix", () => {
    expect(renameSubtree(["a", "a/b/c", "ab"], "a", "x")).toEqual(["x", "x/b/c", "ab"]);
  });
  it("merges without duplicates", () => {
    expect(renameSubtree(["a/b", "x/b"], "a", "x")).toEqual(["x/b"]);
  });
  it("can move a tag beneath itself", () => {
    expect(renameSubtree(["a", "a/c"], "a", "a/b")).toEqual(["a/b", "a/b/c"]);
  });
  it("deletes the tag and its sub-tags", () => {
    expect(renameSubtree(["a", "a/b", "z"], "a")).toEqual(["z"]);
  });
});

describe("buildTagTree", () => {
  const hs = [
    { id: 1, tags: ["philosophy/stoicism", "philosophy/ethics"] },
    { id: 2, tags: ["philosophy/stoicism"] },
    { id: 3, tags: ["art"] },
  ];
  const shape = list => list.map(n => [n.tag, n.depth, n.cards.length]);

  it("shows virtual parents, counting each highlight once", () => {
    expect(shape(buildTagTree(hs))).toEqual([
      ["philosophy", 0, 2],
      ["philosophy/stoicism", 1, 2],
      ["philosophy/ethics", 1, 1],
      ["art", 0, 1],
    ]);
    const [root, child] = buildTagTree(hs);
    expect([root.hasChildren, child.name]).toEqual([true, "stoicism"]);
  });
  it("sorts siblings by name", () => {
    expect(buildTagTree(hs, { sortAZ: true }).map(n => n.tag))
      .toEqual(["art", "philosophy", "philosophy/ethics", "philosophy/stoicism"]);
  });
  it("keeps ancestors of filter matches", () => {
    expect(buildTagTree(hs, { query: "ethic" }).map(n => n.tag)).toEqual(["philosophy", "philosophy/ethics"]);
  });
});
