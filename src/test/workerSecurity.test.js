import { describe, it, expect, vi } from "vitest";
import { isPrivateHost, authenticate, consumeQuota, fetchPublic, authenticateCached, isAllowedContent } from "../../cloudflare-worker/security.js";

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

describe("consumeQuota", () => {
  const req = { headers: { get: () => "Bearer t" } };
  const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_ANON_KEY: "anon" };
  const answer = (v, ok = true) => async () => ({ ok, json: async () => v });
  it("allows under the ceiling", async () => expect((await consumeQuota(req, env, answer(true))).ok).toBe(true));
  it("429 once reached", async () => expect((await consumeQuota(req, env, answer(false))).status).toBe(429));
  it("fails closed when the check errors", async () => expect((await consumeQuota(req, env, answer(null, false))).status).toBe(503));
});

describe("fetchPublic", () => {
  const reply = (status, location) => ({ status, headers: { get: () => location ?? null } });
  it("refuses a redirect to a private address", async () => {
    const f = async () => reply(302, "http://169.254.169.254/latest");
    await expect(fetchPublic("https://a.com", {}, f)).rejects.toThrow(/Private/);
  });
  it("follows a public redirect", async () => {
    const f = async (u) => (u === "https://a.com/" ? reply(301, "/feed") : reply(200));
    expect((await fetchPublic("https://a.com", {}, f)).status).toBe(200);
  });
  it("gives up on a loop", async () => {
    await expect(fetchPublic("https://a.com", {}, async () => reply(302, "/"))).rejects.toThrow(/redirects/);
  });
});

describe("authenticateCached", () => {
  const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_ANON_KEY: "a" };
  const req = (t) => new Request("https://w.example/", { headers: t ? { Authorization: `Bearer ${t}` } : {} });

  it("rejects a request with no session", async () => {
    await expect(authenticateCached(req(), env)).resolves.toMatchObject({ ok: false, status: 401 });
  });
  it("verifies a token once, then remembers it", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ id: "u1" })));
    await authenticateCached(req("good"), env, f);
    await expect(authenticateCached(req("good"), env, f)).resolves.toMatchObject({ ok: true });
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("does not remember a rejected token", async () => {
    const f = vi.fn(async () => new Response("", { status: 401 }));
    await authenticateCached(req("bad"), env, f);
    await authenticateCached(req("bad"), env, f);
    expect(f).toHaveBeenCalledTimes(2);
  });
});

describe("isAllowedContent", () => {
  it("allows feeds and pages", () => {
    for (const t of ["application/rss+xml; charset=utf-8", "text/html", "application/json", "text/javascript", ""]) {
      expect(isAllowedContent(t, "x")).toBe(true);
    }
    expect(isAllowedContent("application/octet-stream", "<?xml version='1.0'?><rss/>")).toBe(true);
  });
  it("refuses binaries", () => {
    for (const t of ["image/png", "video/mp4", "application/zip", "application/octet-stream"]) {
      expect(isAllowedContent(t, "PK")).toBe(false);
    }
  });
});
