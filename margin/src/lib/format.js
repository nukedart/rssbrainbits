import { normalizeTag } from "../../../src/lib/tags.js";

// Feedbox stores themes as "deep-work" or "philosophy/stoicism".
export const toTag = name => normalizeTag(String(name).trim().replace(/\s+/g, "-"));
export const themeName = tag => tag.split("/").map(p => { const s = p.replace(/-/g, " "); return s.charAt(0).toUpperCase() + s.slice(1); }).join(" / ");

// Ids are the ones Feedbox already stores; "blue" is the red-toned color there too.
export const COLORS = [
  { id: "blue", name: "Vermilion", css: "var(--hl-vermilion)" },
  { id: "yellow", name: "Amber", css: "#F5B841" },
  { id: "green", name: "Green", css: "#8FD0A5" },
  { id: "purple", name: "Lilac", css: "#CDB7F6" },
];
export const colorOf = id => COLORS.find(c => c.id === id) || COLORS[1];

const TILES = [["#BFD9C4", "#24523F"], ["#2F4B7C", "#F7DE9A"], ["#7A2E2E", "#F7DE9A"], ["#E3D3E8", "#5B3A6E"],
  ["#BFE0EE", "#2F4B7C"], ["#2F6B57", "#F3EBCB"], ["#F2B544", "#1C1917"], ["#5B3A6E", "#E3D3E8"]];
export function tileFor(name) {
  let h = 0;
  for (const c of String(name)) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return TILES[h % TILES.length];
}
export const initial = name => (String(name).replace(/^the\s+/i, "").match(/[\p{L}\p{N}]/u)?.[0] || "?").toUpperCase();

const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
export function daySection(iso, now = new Date()) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return "Earlier";
  const days = Math.round((dayStart(now) - dayStart(new Date(t))) / 86400000);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? "This week" : "Earlier";
}
export const shortDate = iso => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(undefined, { month: "short", day: "numeric" }); };
// Clock time for the last two days, a date before that.
export const when = iso => {
  const d = new Date(iso);
  return ["Today", "Yesterday"].includes(daySection(iso)) ? d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }) : shortDate(iso);
};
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
