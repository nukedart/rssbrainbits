// Parses the query string the OS share sheet sends to the PWA's share_target
// (manifest.json): ?title=…&text=…&url=…. Many apps put the link in `text`
// instead of `url`, so fall back to the first http(s) URL found there.
export function parseSharedUrl(search) {
  const q = new URLSearchParams(search);
  const title = (q.get("title") || "").trim();
  const text = (q.get("text") || "").trim();
  const raw = q.get("url") || (text.match(/https?:\/\/[^\s]+/) || [])[0] || "";
  let u;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  return { url: u.href, title: title || (text && !text.includes(u.href) ? text : u.hostname), source: u.hostname.replace(/^www\./, "") };
}
