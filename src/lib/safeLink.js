// Feed links are untrusted: keep http(s) and relative links, drop javascript:, data: and the rest.
export function safeLink(url) {
  const s = String(url || "").trim();
  const scheme = s.replace(/[\u0000-\u0020]/g, "").match(/^([a-z][a-z0-9+.-]*):/i)?.[1];
  return scheme && !/^https?$/i.test(scheme) ? "" : s;
}
