// Pure helpers for the Saved page — kept out of the component so they're testable.

const DAY = 86400000;

export function sourceOf(item) {
  if (item.source) return item.source;
  try { return new URL(item.url).hostname.replace(/^www\./, ""); } catch { return ""; }
}

/** "now", "5m", "3h", "yesterday", "4d", "2w", "Mar 4" */
export function relTime(iso, now = Date.now()) {
  if (!iso) return "";
  const ms = now - new Date(iso).getTime();
  if (!Number.isFinite(ms)) return "";
  if (ms < 60000) return "now";
  if (ms < 3600000) return `${Math.floor(ms / 60000)}m`;
  if (ms < DAY) return `${Math.floor(ms / 3600000)}h`;
  const d = Math.floor(ms / DAY);
  if (d === 1) return "yesterday";
  if (d < 7) return `${d}d`;
  if (d < 30) return `${Math.floor(d / 7)}w`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

/** Case-insensitive match on title, source and excerpt. Empty query returns everything. */
export function filterSaved(items, query) {
  const q = (query || "").trim().toLowerCase();
  if (!q) return items;
  return items.filter(i =>
    (i.title || "").toLowerCase().includes(q) ||
    sourceOf(i).toLowerCase().includes(q) ||
    (i.summary || i.description || "").toLowerCase().includes(q)
  );
}

/**
 * Newest first, split into quiet date sections by calendar day (local time):
 * Today / Yesterday / This week / Earlier. Empty sections are omitted.
 */
export function groupByDate(items, now = Date.now()) {
  const startOfToday = new Date(now); startOfToday.setHours(0, 0, 0, 0);
  const t0 = startOfToday.getTime();
  const sections = [
    { key: "today",     label: "Today",     items: [] },
    { key: "yesterday", label: "Yesterday", items: [] },
    { key: "week",      label: "This week", items: [] },
    { key: "earlier",   label: "Earlier",   items: [] },
  ];
  const sorted = [...items].sort((a, b) => new Date(b.saved_at || 0) - new Date(a.saved_at || 0));
  for (const i of sorted) {
    const t = new Date(i.saved_at || 0).getTime();
    const idx = t >= t0 ? 0 : t >= t0 - DAY ? 1 : t >= t0 - 6 * DAY ? 2 : 3;
    sections[idx].items.push(i);
  }
  return sections.filter(s => s.items.length > 0);
}
