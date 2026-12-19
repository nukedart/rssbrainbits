// Hierarchical highlight tags: slash-delimited paths such as "philosophy/stoicism".

// Drop empty segments (leading, trailing and double slashes).
export function trimSegments(tag) {
  return String(tag || "").split("/").map(s => s.trim()).filter(Boolean).join("/");
}

export function normalizeTag(tag) {
  return trimSegments(String(tag || "").toLowerCase().replace(/[^a-z0-9\-/]/g, ""));
}

export function parentTag(tag) {
  const i = tag.lastIndexOf("/");
  return i === -1 ? null : tag.slice(0, i);
}

// Ancestors, root first: "a/b/c" → ["a", "a/b"].
export function ancestorTags(tag) {
  const out = [];
  for (let p = parentTag(tag); p; p = parentTag(p)) out.unshift(p);
  return out;
}

// True when `tag` is `target` or one of its sub-tags.
export function matchesTag(tag, target) {
  return tag === target || tag.startsWith(`${target}/`);
}

export function highlightHasTag(highlight, target) {
  return (highlight.tags || []).some(t => matchesTag(t, target));
}

// Collapse sub-tags of `target` into `target` itself, without duplicates.
export function rollUpTags(tags, target) {
  return [...new Set((tags || []).map(t => (matchesTag(t, target) ? target : t)))];
}

// Rename tag `from` (and its sub-tags) to `to`; to=null removes them. Result is deduplicated.
export function renameSubtree(tags, from, to = null) {
  return [...new Set((tags || []).flatMap(t => {
    if (!matchesTag(t, from)) return [t];
    return to ? [to + t.slice(from.length)] : [];
  }))];
}

function compareTags(a, b) {
  const x = a.split("/"), y = b.split("/");
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    const c = x[i].localeCompare(y[i]);
    if (c) return c;
  }
  return x.length - y.length;
}

// Every tag plus its (possibly virtual) ancestors, in tree order.
export function withAncestors(tags) {
  return [...new Set(tags.flatMap(t => [...ancestorTags(t), t]))].sort(compareTags);
}

// Flat pre-order list of the tag tree: [{ tag, name, depth, hasChildren, cards }].
// `cards` includes descendants' highlights, each highlight once. Siblings are ordered by
// card count, or by name when sortAZ. `query` keeps matching tags and their ancestors.
export function buildTagTree(highlights, { sortAZ = false, query = "" } = {}) {
  const cards = new Map();
  highlights.forEach(h => {
    const paths = new Set((h.tags || []).flatMap(t => [...ancestorTags(t), t]));
    paths.forEach(p => {
      if (!cards.has(p)) cards.set(p, []);
      cards.get(p).push(h);
    });
  });

  const q = query.trim().toLowerCase();
  const visible = q
    ? new Set([...cards.keys()].filter(t => t.toLowerCase().includes(q)).flatMap(t => [...ancestorTags(t), t]))
    : new Set(cards.keys());

  const children = new Map();
  for (const tag of cards.keys()) {
    if (!visible.has(tag)) continue;
    const parent = parentTag(tag);
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent).push(tag);
  }

  const out = [];
  const walk = (parent, depth) => {
    (children.get(parent) || [])
      .sort((a, b) => (sortAZ ? a.localeCompare(b) : cards.get(b).length - cards.get(a).length))
      .forEach(tag => {
        out.push({
          tag,
          name: parent ? tag.slice(parent.length + 1) : tag,
          depth,
          hasChildren: children.has(tag),
          cards: cards.get(tag),
        });
        walk(tag, depth + 1);
      });
  };
  walk(null, 0);
  return out;
}
