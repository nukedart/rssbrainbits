import { useEffect, useState } from "react";

// #/cards/craft → { page: "cards", param: "craft" }
export function parseRoute(hash) {
  const m = /^#\/(inbox|cards|review|notes|read)(?:\/(.+))?$/.exec(hash || "");
  if (!m) return { page: "inbox", param: null };
  let param = null;
  try { param = m[2] ? decodeURIComponent(m[2]) : null; } catch { /* damaged link */ }
  return m[1] === "read" && !param ? { page: "inbox", param: null } : { page: m[1], param };
}
export const href = (page, param) => `#/${page}${param ? `/${encodeURIComponent(param)}` : ""}`;
export const go = (page, param) => { window.location.hash = href(page, param); };

export function useRoute() {
  const [hash, setHash] = useState(() => window.location.hash);
  useEffect(() => {
    const f = () => setHash(window.location.hash);
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);
  return parseRoute(hash);
}
