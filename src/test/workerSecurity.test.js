import { describe, it, expect } from "vitest";
import { isPrivateHost, authenticate } from "../../cloudflare-worker/security.js";

describe("isPrivateHost", () => {
  it.each(["localhost", "127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.1", "192.168.1.1",
    "169.254.169.254", "100.64.0.1", "0.0.0.0", "foo.local", "svc.internal", "[::1]", "fd00::1",
    "fe80::1", "::ffff:127.0.0.1", "2130706433", "0x7f000001", ""])("blocks %s", (h) => {
    expect(isPrivateHost(h)).toBe(true);
  });
  it.each(["example.com", "8.8.8.8", "172.32.0.1", "172.15.0.1", "100.63.0.1", "feeds.bbci.co.uk"])("allows %s", (h) => {
    expect(isPrivateHost(h)).toBe(false);
  });
});

describe("authenticate", () => {
  const req = (auth) => ({ headers: { get: () => auth } });
  const env = { SUPABASE_URL: "https://x.supabase.co/", SUPABASE_ANON_KEY: "anon" };
  it("fails closed when unconfigured", async () => {
    expect((await authenticate(req("Bearer t"), {})).status).toBe(503);
  });
  it("401 without a token", async () => {
    expect((await authenticate(req(""), env)).status).toBe(401);
  });
  it("accepts a valid session", async () => {
    const f = async (url, o) => { expect(url).toBe("https://x.supabase.co/auth/v1/user"); expect(o.headers.apikey).toBe("anon"); return { ok: true, json: async () => ({ id: "u1" }) }; };
    expect(await authenticate(req("Bearer t"), env, f)).toEqual({ ok: true, userId: "u1" });
  });
  it("rejects an invalid session", async () => {
    expect((await authenticate(req("Bearer t"), env, async () => ({ ok: false }))).status).toBe(401);
  });
  it("escape hatch", async () => {
    expect((await authenticate(req(""), { ALLOW_UNAUTHENTICATED: "true" })).ok).toBe(true);
  });
});
