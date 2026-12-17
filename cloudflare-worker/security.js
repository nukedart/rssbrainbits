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
