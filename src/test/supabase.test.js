/**
 * Data-layer tests. The Supabase client is fully mocked: every query chain is
 * recorded so we can assert table, operation and filters, and each await pops
 * the next queued { data, error } response.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const h = vi.hoisted(() => {
  const state = { queries: [], responses: [] };
  const next = () => state.responses.shift() ?? { data: [], error: null };
  const METHODS = ["select", "insert", "upsert", "update", "delete", "eq", "in", "gte",
    "order", "limit", "single", "maybeSingle", "ilike", "textSearch", "contains"];
  const from = (table) => {
    const q = { table, calls: [] };
    state.queries.push(q);
    const builder = {
      then: (res, rej) => Promise.resolve(next()).then(res, rej),
    };
    for (const m of METHODS) builder[m] = (...args) => { q.calls.push([m, ...args]); return builder; };
    return builder;
  };
  const client = {
    from,
    rpc: vi.fn(async () => next()),
    auth: {
      signInWithOAuth: vi.fn(),
      signInWithOtp: vi.fn(),
      signOut: vi.fn(),
      onAuthStateChange: vi.fn(),
    },
  };
  return { state, client };
});

vi.mock("@supabase/supabase-js", () => ({ createClient: () => h.client }));

import * as db from "../lib/supabase.js";

const respond = (...rs) => h.state.responses.push(...rs);
const ok = (data, extra) => ({ data, error: null, ...extra });
const fail = (message = "boom") => ({ data: null, error: { message } });
const q = (i = 0) => h.state.queries[i];
const calls = (name, i = 0) => q(i).calls.filter(c => c[0] === name).map(c => c.slice(1));
const DAY = 86400000;

beforeEach(() => {
  h.state.queries.length = 0;
  h.state.responses.length = 0;
  vi.clearAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("auth wrappers", () => {
  beforeEach(() => vi.stubGlobal("window", { location: { origin: "https://app.test" } }));

  it.each([
    ["signInWithGitHub", "github"],
    ["signInWithGoogle", "google"],
  ])("%s uses the %s provider and redirects back to the app", async (fn, provider) => {
    h.client.auth.signInWithOAuth.mockResolvedValue({ error: null });
    await db[fn]();
    expect(h.client.auth.signInWithOAuth).toHaveBeenCalledWith({
      provider, options: { redirectTo: "https://app.test/" },
    });
  });

  it("magic link passes the email and redirect", async () => {
    h.client.auth.signInWithOtp.mockResolvedValue({ error: null });
    await db.signInWithMagicLink("a@b.test");
    expect(h.client.auth.signInWithOtp).toHaveBeenCalledWith({
      email: "a@b.test", options: { emailRedirectTo: "https://app.test/" },
    });
  });

  it.each([
    ["signInWithGitHub", "signInWithOAuth"],
    ["signInWithGoogle", "signInWithOAuth"],
    ["signInWithMagicLink", "signInWithOtp"],
    ["signOut", "signOut"],
  ])("%s throws the auth error", async (fn, method) => {
    const error = { message: "denied" };
    h.client.auth[method].mockResolvedValue({ error });
    await expect(db[fn]("a@b.test")).rejects.toBe(error);
  });

  it("onAuthChange forwards the user, or null when signed out", () => {
    let listener;
    h.client.auth.onAuthStateChange.mockImplementation(cb => { listener = cb; return "sub"; });
    const cb = vi.fn();
    expect(db.onAuthChange(cb)).toBe("sub");
    listener("SIGNED_IN", { user: { id: "u1" } });
    listener("SIGNED_OUT", null);
    expect(cb.mock.calls).toEqual([[{ id: "u1" }], [null]]);
  });
});

describe("write operations surface database errors", () => {
  it.each([
    ["addFeed", "feeds", "insert", () => db.addFeed("u1", { url: "https://a.test/feed" })],
    ["updateFeedSettings", "feeds", "update", () => db.updateFeedSettings("f1", { name: "n" })],
    ["deleteFeed", "feeds", "delete", () => db.deleteFeed("f1")],
    ["addToHistory", "history", "upsert", () => db.addToHistory("u1", { url: "u" })],
    ["clearHistory", "history", "delete", () => db.clearHistory("u1")],
    ["saveItem", "saved", "upsert", () => db.saveItem("u1", { url: "u" })],
    ["unsaveItem", "saved", "delete", () => db.unsaveItem("u1", "u")],
    ["addHighlight", "highlights", "insert", () => db.addHighlight("u1", { text: "t" })],
    ["updateHighlightNote", "highlights", "update", () => db.updateHighlightNote("h1", "n")],
    ["updateHighlightTags", "highlights", "update", () => db.updateHighlightTags("h1", ["a"])],
    ["deleteHighlight", "highlights", "delete", () => db.deleteHighlight("h1")],
    ["deleteHighlights", "highlights", "delete", () => db.deleteHighlights(["h1"])],
    ["addArticleTag", "article_tags", "upsert", () => db.addArticleTag("u1", "u", "T", "x")],
    ["deleteArticleTag", "article_tags", "delete", () => db.deleteArticleTag("t1")],
    ["addReadLater", "saved", "upsert", () => db.addReadLater("u1", { url: "u" })],
    ["removeReadLater", "saved", "delete", () => db.removeReadLater("u1", "u")],
    ["markRead", "read_items", "upsert", () => db.markRead("u1", "u")],
    ["markAllRead", "read_items", "upsert", () => db.markAllRead("u1", ["u"])],
    ["markUnread", "read_items", "delete", () => db.markUnread("u1", "u")],
    ["addSmartFeed", "smart_feeds", "insert", () => db.addSmartFeed("u1", { name: "n", keywords: [] })],
    ["updateSmartFeed", "smart_feeds", "update", () => db.updateSmartFeed("s1", { name: "n", keywords: [] })],
    ["deleteSmartFeed", "smart_feeds", "delete", () => db.deleteSmartFeed("s1")],
    ["upsertHighlightReview", "highlight_reviews", "upsert", () => db.upsertHighlightReview("u1", "h1", {})],
    ["setReadingProgress", "reading_progress", "upsert", () => db.setReadingProgress("u1", "u", 0.5)],
    ["addFolder", "feed_folders", "insert", () => db.addFolder("u1", { name: "n" })],
    ["updateFolder", "feed_folders", "update", () => db.updateFolder("d1", { name: "n" })],
    ["deleteFolder", "feed_folders", "delete", () => db.deleteFolder("d1")],
    ["setFeedFolder", "feeds", "update", () => db.setFeedFolder("f1", "d1")],
    ["setAppConfig", "app_config", "upsert", () => db.setAppConfig("k", "v")],
    ["setAppSecret", "app_secrets", "upsert", () => db.setAppSecret("k", "v")],
    ["setAppSecret (clear)", "app_secrets", "delete", () => db.setAppSecret("k", "")],
  ])("%s rejects with the error from %s.%s", async (_name, table, op, run) => {
    const response = fail();
    respond(response);
    await expect(run()).rejects.toBe(response.error);
    expect(q().table).toBe(table);
    expect(calls(op)).toHaveLength(1);
  });

  it("incrementAiUsage calls the atomic RPC and returns the new count or throws", async () => {
    vi.useFakeTimers({ now: new Date("2026-03-04T10:00:00Z") });
    respond(ok(7));
    await expect(db.incrementAiUsage("u1")).resolves.toBe(7);
    expect(h.client.rpc).toHaveBeenCalledWith("increment_ai_usage", { p_user_id: "u1", p_date: "2026-03-04" });
    const response = fail();
    respond(response);
    await expect(db.incrementAiUsage("u1")).rejects.toBe(response.error);
  });
});

describe("list reads are scoped to the user and propagate errors", () => {
  const reads = [
    ["getFeeds", "feeds", () => db.getFeeds("u1")],
    ["getHistory", "history", () => db.getHistory("u1")],
    ["getSaved", "saved", () => db.getSaved("u1")],
    ["getHighlights", "highlights", () => db.getHighlights("u1", "a")],
    ["getArticleTags", "article_tags", () => db.getArticleTags("u1", "a")],
    ["getAllTags", "article_tags", () => db.getAllTags("u1")],
    ["getReadLater", "saved", () => db.getReadLater("u1")],
    ["getReadUrls", "read_items", () => db.getReadUrls("u1")],
    ["getSmartFeeds", "smart_feeds", () => db.getSmartFeeds("u1")],
    ["getAllHighlights", "highlights", () => db.getAllHighlights("u1")],
    ["getHighlightDates", "highlights", () => db.getHighlightDates("u1")],
    ["getHighlightReviews", "highlight_reviews", () => db.getHighlightReviews("u1")],
    ["getFolders", "feed_folders", () => db.getFolders("u1")],
  ];

  it.each(reads)("%s filters %s by user_id", async (_name, table, run) => {
    respond(ok([]));
    await run();
    expect(q().table).toBe(table);
    expect(calls("eq")).toContainEqual(["user_id", "u1"]);
  });

  it.each(reads)("%s throws on a query error", async (_name, _table, run) => {
    const response = fail();
    respond(response);
    await expect(run()).rejects.toBe(response.error);
  });

  it("per-article reads also filter by article_url", async () => {
    await db.getHighlights("u1", "https://a.test/1");
    await db.getArticleTags("u1", "https://a.test/1");
    expect(calls("eq", 0)).toContainEqual(["article_url", "https://a.test/1"]);
    expect(calls("eq", 1)).toContainEqual(["article_url", "https://a.test/1"]);
  });

  it("getHistory applies newest-first ordering and the requested limit", async () => {
    await db.getHistory("u1", 5);
    expect(calls("order")).toEqual([["read_at", { ascending: false }]]);
    expect(calls("limit")).toEqual([[5]]);
  });

  it("getReadLater only returns read-later rows", async () => {
    await db.getReadLater("u1");
    expect(calls("eq")).toContainEqual(["is_read_later", true]);
  });
});

describe("delete filters", () => {
  it.each([
    ["unsaveItem", () => db.unsaveItem("u1", "x")],
    ["removeReadLater", () => db.removeReadLater("u1", "x")],
    ["markUnread", () => db.markUnread("u1", "x")],
  ])("%s deletes only this user's row for the url", async (_n, run) => {
    await run();
    expect(calls("eq")).toEqual([["user_id", "u1"], ["url", "x"]]);
  });

  it("clearHistory is limited to the user", async () => {
    await db.clearHistory("u1");
    expect(calls("eq")).toEqual([["user_id", "u1"]]);
  });

  it.each([
    ["deleteFeed", () => db.deleteFeed("id1")],
    ["deleteHighlight", () => db.deleteHighlight("id1")],
    ["deleteArticleTag", () => db.deleteArticleTag("id1")],
    ["deleteSmartFeed", () => db.deleteSmartFeed("id1")],
    ["deleteFolder", () => db.deleteFolder("id1")],
  ])("%s targets exactly one id", async (_n, run) => {
    await run();
    expect(calls("eq")).toEqual([["id", "id1"]]);
  });

  it("deleteHighlights targets the given ids", async () => {
    await db.deleteHighlights(["a", "b"]);
    expect(calls("in")).toEqual([["id", ["a", "b"]]]);
  });
});

describe("payloads", () => {
  it.each(["ftp://a.test/feed", "javascript:alert(1)", "not a url"])(
    "addFeed rejects %s without touching the database", async (url) => {
      await expect(db.addFeed("u1", { url })).rejects.toThrow("Invalid feed URL");
      expect(h.state.queries).toHaveLength(0);
    });

  it("addFeed inserts the feed under the user and returns the row", async () => {
    respond(ok({ id: "f1" }));
    await expect(db.addFeed("u1", { url: "https://a.test/feed", name: "A" })).resolves.toEqual({ id: "f1" });
    expect(calls("insert")).toEqual([[{ user_id: "u1", url: "https://a.test/feed", name: "A" }]]);
  });

  it.each(["saveItem", "addReadLater"])("%s upserts on (user_id,url) as read-later", async (fn) => {
    await db[fn]("u1", { url: "x", title: "T", source: "S" });
    const [[row, opts]] = calls("upsert");
    expect(row).toMatchObject({ user_id: "u1", url: "x", title: "T", source: "S", summary: null, is_read_later: true });
    expect(opts).toEqual({ onConflict: "user_id,url" });
  });

  it("markAllRead skips the request for an empty list", async () => {
    await db.markAllRead("u1", []);
    await db.markAllRead("u1", undefined);
    expect(h.state.queries).toHaveLength(0);
  });

  it("markAllRead writes one row per url for the user", async () => {
    await db.markAllRead("u1", ["a", "b"]);
    const [[rows, opts]] = calls("upsert");
    expect(rows.map(r => [r.user_id, r.url])).toEqual([["u1", "a"], ["u1", "b"]]);
    expect(opts).toEqual({ onConflict: "user_id,url" });
  });

  it("getReadUrls looks back 90 days and returns a Set", async () => {
    vi.useFakeTimers({ now: new Date("2026-06-30T00:00:00Z") });
    respond(ok([{ url: "a" }, { url: "a" }, { url: "b" }]));
    await expect(db.getReadUrls("u1")).resolves.toEqual(new Set(["a", "b"]));
    expect(calls("gte")).toEqual([["read_at", "2026-04-01T00:00:00.000Z"]]);
  });

  it("getAllTags returns unique sorted tags", async () => {
    respond(ok([{ tag: "z" }, { tag: "a" }, { tag: "z" }]));
    await expect(db.getAllTags("u1")).resolves.toEqual(["a", "z"]);
  });

  it("getHighlightDates returns bare timestamps", async () => {
    respond(ok([{ created_at: "b" }, { created_at: "a" }]));
    await expect(db.getHighlightDates("u1")).resolves.toEqual(["b", "a"]);
  });

  it("getSmartFeeds fills defaults for legacy rows", async () => {
    respond(ok([{ id: 1 }, { id: 2, feed_ids: ["f"], match_mode: "all" }]));
    await expect(db.getSmartFeeds("u1")).resolves.toEqual([
      { id: 1, feed_ids: null, match_mode: "any" },
      { id: 2, feed_ids: ["f"], match_mode: "all" },
    ]);
  });

  it("addSmartFeed omits default scope and mode, updateSmartFeed resets them", async () => {
    await db.addSmartFeed("u1", { name: "n", keywords: ["k"], color: "red", feed_ids: [] });
    await db.updateSmartFeed("s1", { name: "n", keywords: ["k"], color: "red", feed_ids: [] });
    expect(calls("insert", 0)).toEqual([[{ user_id: "u1", name: "n", keywords: ["k"], color: "red" }]]);
    expect(calls("update", 1)).toEqual([[{ name: "n", keywords: ["k"], color: "red", feed_ids: null, match_mode: "any" }]]);
  });

  it("setFeedFolder treats an empty result as a blocked update", async () => {
    respond(ok(null));
    await expect(db.setFeedFolder("f1", "d1")).rejects.toThrow("blocked");
    expect(calls("update")).toEqual([[{ folder_id: "d1" }]]);
  });

  it("setAppSecret trims the value", async () => {
    await db.setAppSecret("k", "  secret  ");
    expect(calls("upsert")[0][0]).toMatchObject({ key: "k", value: "secret" });
  });
});

describe("single-value reads", () => {
  it.each([
    ["getReadingProgress", () => db.getReadingProgress("u1", "a"), { progress: 0.4 }, 0.4, 0],
    ["getAiUsageToday", () => db.getAiUsageToday("u1"), { count: 3 }, 3, 0],
    ["getAppConfig", () => db.getAppConfig("k"), { value: "v" }, "v", null],
    ["getAppSecret", () => db.getAppSecret("k"), { value: "s" }, "s", null],
  ])("%s returns the value, or a default when there is no row", async (_n, run, row, value, fallback) => {
    respond(ok(row), ok(null));
    await expect(run()).resolves.toBe(value);
    await expect(run()).resolves.toBe(fallback);
  });
});

describe("searchItems", () => {
  it("returns nothing for blank queries without querying", async () => {
    await expect(db.searchItems("u1", "   ")).resolves.toEqual([]);
    expect(h.state.queries).toHaveLength(0);
  });

  it("uses ilike on title for short queries, scoped to the user", async () => {
    await db.searchItems("u1", "ai");
    expect(h.state.queries.map(x => x.table)).toEqual(["history", "saved"]);
    for (const i of [0, 1]) {
      expect(calls("eq", i)).toEqual([["user_id", "u1"]]);
      expect(calls("ilike", i)).toEqual([["title", "%ai%"]]);
    }
  });

  it("uses full-text search for 3+ characters, scoped to the user", async () => {
    await db.searchItems("u1", " rust ");
    for (const i of [0, 1]) {
      expect(calls("eq", i)).toEqual([["user_id", "u1"]]);
      expect(calls("textSearch", i)).toEqual([["search_vector", "rust", { type: "websearch" }]]);
    }
  });

  it("merges by url with the history row winning", async () => {
    respond(ok([{ url: "a", title: "h" }]), ok([{ url: "a", title: "s" }, { url: "b", title: "s2" }]));
    const out = await db.searchItems("u1", "query");
    expect(out.map(r => [r.url, r.title])).toEqual([["a", "h"], ["b", "s2"]]);
  });
});

describe("matchesSmartFeed", () => {
  const item = { title: "Apple Watch review", description: "Great battery", source: "Verge", author: "Ann", feedId: "f1" };

  it.each([
    [["apple"], true],
    [["android"], false],
    [['"apple watch"'], true],
    [['"watch apple"'], false],
    [["android OR battery"], true],
    [["apple", "-battery"], false],
    [["apple", '-"apple tv"'], true],
    [["-android"], true],
    [[], false],
  ])("keywords %j -> %s", (keywords, expected) => {
    expect(db.matchesSmartFeed(item, keywords)).toBe(expected);
  });

  it("honours match_mode all vs any", () => {
    const keywords = ["apple", "android"];
    expect(db.matchesSmartFeed(item, { keywords, match_mode: "any" })).toBe(true);
    expect(db.matchesSmartFeed(item, { keywords, match_mode: "all" })).toBe(false);
  });

  it("restricts to the selected feeds", () => {
    expect(db.matchesSmartFeed(item, { keywords: ["apple"], feed_ids: ["f2"] })).toBe(false);
    expect(db.matchesSmartFeed(item, { keywords: ["apple"], feed_ids: ["f1"] })).toBe(true);
  });
});

describe("getReadingStats", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-06-30T12:00:00Z") });
    vi.stubGlobal("localStorage", { getItem: () => JSON.stringify(["a", "b", "c"]) });
  });
  const at = (days) => new Date(Date.now() - days * DAY).toISOString();

  it("computes week count, streak and 30-day histogram for the user", async () => {
    respond(ok(null, { count: 42 }), ok([at(0), at(1), at(2), at(10), at(40)].map(read_at => ({ read_at }))));
    const stats = await db.getReadingStats("u1");
    expect(stats).toMatchObject({ allTime: 42, thisWeek: 3, streak: 3 });
    expect(Object.keys(stats.perDay).sort()).toEqual(["2026-06-20", "2026-06-28", "2026-06-29", "2026-06-30"]);
    expect(calls("eq", 0)).toEqual([["user_id", "u1"]]);
    expect(calls("eq", 1)).toEqual([["user_id", "u1"]]);
  });

  it("falls back to the local read cache when the queries fail", async () => {
    respond(fail(), fail());
    await expect(db.getReadingStats("u1")).resolves.toEqual({ thisWeek: 0, allTime: 3, streak: 0, perDay: {} });
  });
});
