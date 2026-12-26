import { normalizeTag } from "../../../src/lib/tags.js";

// Feedbox stores themes as "deep-work" or "philosophy/stoicism".
export const toTag = name => normalizeTag(String(name).trim().replace(/\s+/g, "-"));
export const themeName = tag => tag.split("/").map(p => { const s = p.replace(/-/g, " "); return s.charAt(0).toUpperCase() + s.slice(1); }).join(" / ");

// Same ids and names Feedbox already stores.
export const COLORS = [
  { id: "yellow", name: "Amber", css: "var(--hl-yellow)" },
  { id: "green", name: "Teal", css: "var(--hl-green)" },
  { id: "blue", name: "Rose", css: "var(--hl-blue)" },
  { id: "purple", name: "Violet", css: "var(--hl-purple)" },
];
export const colorOf = id => COLORS.find(c => c.id === id) || COLORS[0];

// Feeds and themes take colors in the order they were added, so neighbors differ: [background, text on it].
const FEED_COLORS = [["#F2C462", "#2A2206"], ["#1D4A44", "#DDF6F1"], ["#F0A08F", "#3A130C"], ["#2B4B7E", "#E3EDFB"],
  ["#A99BE0", "#1F1740"], ["#C94F33", "#FFFFFF"], ["#65D5C4", "#0C2824"], ["#7A3048", "#FBE4EA"]];
export function feedColor(name, order = []) {
  const at = order.indexOf(name);
  if (at !== -1) return FEED_COLORS[at % FEED_COLORS.length];
  let h = 0;
  for (const c of String(name)) h = (h * 33 + c.codePointAt(0)) >>> 0;
  return FEED_COLORS[((h ^ (h >>> 7)) >>> 0) % FEED_COLORS.length];
}

const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
export function daySection(iso, now = new Date()) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "Earlier";
  const days = Math.round((dayStart(now) - dayStart(new Date(t))) / 86400000);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? "This week" : "Earlier";
}
export const shortDate = iso => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { month: "short", day: "numeric" }); };
// "4m", "3h", "2d", then a date.
export function ago(iso, now = Date.now()) {
  const mins = Math.round((now - Date.parse(iso)) / 60000);
  if (Number.isNaN(mins)) return "";
  if (mins < 60) return `${Math.max(1, mins)}m`;
  if (mins < 1440) return `${Math.floor(mins / 60)}h`;
  return mins < 10080 ? `${Math.floor(mins / 1440)}d` : shortDate(iso);
}
export const hostOf = url => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
export const isHttp = url => /^https?:\/\//i.test(url || "");
export const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;

// Accepts "example.com" as well as a full address.
export function cleanUrl(input) {
  const s = String(input).trim();
  if (!s || /\s/.test(s)) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`);
    return isHttp(u.href) && u.hostname.includes(".") ? u.href : null;
  } catch { return null; }
}
