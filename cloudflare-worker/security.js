// Pure helpers for the Worker: SSRF host check + Supabase JWT verification.

// True for hostnames/IPs that must never be proxied (loopback, private, link-local,
// CGNAT, cloud metadata, IPv6 local ranges, internal TLDs).
export function isPrivateHost(hostname) {
  let h = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!h) return true;
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || h.endsWith(".internal") || h.endsWith(".lan")) return true;
  // IPv4-mapped IPv6 (::ffff:a.b.c.d) → check the embedded v4
  const mapped = h.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) h = mapped[1];
  const v4 = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return (
      a === 0 || a === 10 || a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||   // CGNAT
      (a === 169 && b === 254) ||              // link-local + cloud metadata
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      a >= 224                                  // multicast / reserved
    );
  }
  if (h.includes(":")) {
    return h === "::" || h === "::1" || /^f[cd]/.test(h) || /^fe[89ab]/.test(h) || h.startsWith("::ffff:");
  }
  // Pure-numeric / hex hosts like "2130706433" or "0x7f000001" resolve to IPv4 in some stacks
  if (/^(0x[0-9a-f]+|\d+)$/.test(h)) return true;
  return false;
}

// Returns the Supabase user id for a valid "Authorization: Bearer <jwt>", else null.
// Fails closed unless ALLOW_UNAUTHENTICATED === "true".
export async function authenticate(request, env, fetchImpl = fetch) {
  if (env.ALLOW_UNAUTHENTICATED === "true") return { ok: true, userId: null };
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return { ok: false, status: 503, error: "Worker auth is not configured" };
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return { ok: false, status: 401, error: "Sign in required" };
  try {
    const res = await fetchImpl(`${env.SUPABASE_URL.replace(/\/$/, "")}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${token}`, apikey: env.SUPABASE_ANON_KEY },
    });
    if (!res.ok) return { ok: false, status: 401, error: "Invalid session" };
    const user = await res.json();
    return user?.id ? { ok: true, userId: user.id } : { ok: false, status: 401, error: "Invalid session" };
  } catch {
    return { ok: false, status: 503, error: "Auth check failed" };
  }
}

// authenticate() with a short memory: a feed refresh makes many proxy calls with one token.
const _verified = new Map();
export async function authenticateCached(request, env, fetchImpl = fetch, ttlMs = 60000) {
  const key = request.headers.get("Authorization") || "";
  if (key && _verified.get(key) > Date.now()) return { ok: true };
  const auth = await authenticate(request, env, fetchImpl);
  if (auth.ok && key) {
    if (_verified.size >= 500) _verified.clear();
    _verified.set(key, Date.now() + ttlMs);
  }
  return auth;
}

// Only feed, page and data responses may be proxied. Some servers label feeds as binary.
export function isAllowedContent(contentType, body) {
  const type = String(contentType || "").split(";")[0].trim().toLowerCase();
  if (!type || /^text\/|[/+](xml|json)$|^application\/(javascript|xhtml)/.test(type)) return true;
  return /^\s*<(\?xml|rss|feed|rdf:)/i.test(body);
}

// Counts one AI call against the caller's daily ceiling (see consume_ai_quota in migrations).
export async function consumeQuota(request, env, fetchImpl = fetch, isSummary = false) {
  if (env.ALLOW_UNAUTHENTICATED === "true") return { ok: true };
  try {
    const res = await fetchImpl(`${env.SUPABASE_URL.replace(/\/$/, "")}/rest/v1/rpc/consume_ai_quota`, {
      method: "POST",
      headers: {
        Authorization: request.headers.get("Authorization"),
        apikey: env.SUPABASE_ANON_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ p_summary: isSummary }),
    });
    if (!res.ok) return { ok: false, status: 503, error: "Usage check failed" };
    return (await res.json()) === true
      ? { ok: true }
      : { ok: false, status: 429, error: "Daily AI limit reached. Try again tomorrow." };
  } catch {
    return { ok: false, status: 503, error: "Usage check failed" };
  }
}

// fetch() that re-checks every redirect hop, so a public URL cannot bounce to a private one.
export async function fetchPublic(url, init = {}, fetchImpl = fetch, maxHops = 5) {
  let current = new URL(url);
  for (let hop = 0; hop <= maxHops; hop++) {
    if (!["http:", "https:"].includes(current.protocol) || isPrivateHost(current.hostname)) {
      throw new Error("Private or unsupported address");
    }
    const res = await fetchImpl(current.toString(), { ...init, redirect: "manual" });
    const location = res.headers.get("Location");
    if (res.status < 300 || res.status >= 400 || !location) return res;
    current = new URL(location, current);
  }
  throw new Error("Too many redirects");
}

// Per-user burst limit on top of the daily quota. Best-effort: each Worker isolate counts on its own.
const hits = new Map();

export function rateLimited(token, now = Date.now(), max = 30, windowMs = 60_000) {
  const recent = (hits.get(token) || []).filter((t) => now - t < windowMs);
  recent.push(now);
  hits.set(token, recent);
  return recent.length > max;
}
