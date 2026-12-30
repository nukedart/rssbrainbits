// @vitest-environment jsdom
/**
 * Fetcher tests. `fetch`, the Supabase client and the IndexedDB cache are fully
 * mocked — nothing here touches the network. The module is re-imported per test
 * so VITE_PROXY_URL and the in-memory caches start clean.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const h = vi.hoisted(() => ({
  supabase: { functions: { invoke: vi.fn() }, auth: { getSession: vi.fn() } },
  offline: {
    getOfflineArticle: vi.fn(),
    setOfflineArticle: vi.fn(),
    pinOfflineArticle: vi.fn(),
    unpinOfflineArticle: vi.fn(),
  },
}));
vi.mock("../lib/supabase.js", () => ({ supabase: h.supabase }));
vi.mock("../lib/offlineCache.js", () => h.offline);

const WORKER = "https://worker.test";
const FEED = "https://blog.test/feed.xml";

async function load({ proxy = "" } = {}) {
  vi.resetModules();
  vi.stubEnv("VITE_PROXY_URL", proxy);
  return import("../lib/fetchers.js");
}

const reply = (body, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  json: async () => (typeof body === "string" ? JSON.parse(body) : body),
});

const via = {
  own: (url) => url.startsWith(`${WORKER}?url=`),
  corsproxy: (url) => url.startsWith("https://corsproxy.io/"),
  allorigins: (url) => url.startsWith("https://api.allorigins.win/"),
  codetabs: (url) => url.startsWith("https://api.codetabs.com/"),
  rss2json: (url) => url.startsWith("https://api.rss2json.com/"),
};

let fetchMock;
/** routes: { name-in-`via`: handler(url, opts) }. Anything unrouted is a network error. */
function route(routes) {
  fetchMock.mockImplementation(async (url, opts) => {
    for (const [name, handler] of Object.entries(routes)) {
      if (via[name](url)) return handler(url, opts);
    }
    throw new Error("network down: " + url);
  });
}
const requested = (name) => fetchMock.mock.calls.filter(([url]) => via[name](url));

const rss = (items, title = "My Blog") => `<?xml version="1.0"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/"
     xmlns:media="http://search.yahoo.com/mrss/" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd"
     xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel><title>${title}</title>${items}</channel></rss>`;
const oneItem = rss("<item><title>Hello</title><link>https://blog.test/hello</link></item>");

// Node's own experimental `localStorage` global shadows jsdom's, so supply one.
const memoryStorage = () => {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
};

beforeEach(() => {
  vi.stubGlobal("localStorage", memoryStorage());
  vi.clearAllMocks();
  fetchMock = vi.fn();
  route({});
  vi.stubGlobal("fetch", fetchMock);
  h.offline.getOfflineArticle.mockResolvedValue(null);
  h.supabase.auth.getSession.mockResolvedValue({ data: { session: { access_token: "tok" } } });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("RSS 2.0 parsing", () => {
  it("maps item fields, preferring content:encoded for the full text", async () => {
    const { fetchRSSFeed } = await load();
    route({ corsproxy: () => reply(rss(`<item>
      <title> Post One </title>
      <link>https://blog.test/one</link>
      <description><![CDATA[<p>Short   &amp; sweet</p>]]></description>
      <content:encoded><![CDATA[<p>Full body text</p><img src="https://img.test/pic.jpg">]]></content:encoded>
      <pubDate>Tue, 10 Mar 2026 09:30:00 +0000</pubDate>
      <dc:creator>Ann</dc:creator>
    </item>`)) });
    const feed = await fetchRSSFeed(FEED);
    expect(feed.title).toBe("My Blog");
    expect(feed.items).toEqual([{
      title: "Post One",
      url: "https://blog.test/one",
      description: "Short & sweet",
      fullText: "Full body text",
      date: "2026-03-10T09:30:00.000Z",
      author: "Ann",
      image: "https://img.test/pic.jpg",
      audioUrl: null,
      audioDuration: null,
      isPodcast: false,
    }]);
  });

  it("detects podcast audio and duration", async () => {
    const { fetchRSSFeed } = await load();
    route({ corsproxy: () => reply(rss(`<item><title>Ep</title>
      <enclosure url="https://cdn.test/ep.mp3" type="audio/mpeg"/>
      <itunes:duration>42:10</itunes:duration></item>`)) });
    const [item] = (await fetchRSSFeed(FEED)).items;
    expect(item).toMatchObject({ audioUrl: "https://cdn.test/ep.mp3", audioDuration: "42:10", isPodcast: true });
  });

  it("uses media:thumbnail over a non-image media:content", async () => {
    const { fetchRSSFeed } = await load();
    route({ corsproxy: () => reply(rss(`<item><title>V</title>
      <media:content url="https://v.test/embed" type="application/x-shockwave-flash"/>
      <media:thumbnail url="https://img.test/thumb.jpg"/></item>`)) });
    expect((await fetchRSSFeed(FEED)).items[0].image).toBe("https://img.test/thumb.jpg");
  });

  it("skips tracking pixels and data: placeholders when picking an image", async () => {
    const { fetchRSSFeed } = await load();
    route({ corsproxy: () => reply(rss(`<item><title>L</title><description><![CDATA[
      <img src="https://t.test/pixel.gif">
      <img src="data:image/gif;base64,AAAA" data-src="https://img.test/real.jpg">]]></description></item>`)) });
    expect((await fetchRSSFeed(FEED)).items[0].image).toBe("https://img.test/real.jpg");
  });

  it("applies defaults for missing fields and the configured item limit", async () => {
    const { fetchRSSFeed } = await load();
    localStorage.setItem("fb-feed-limit", "2");
    route({ corsproxy: () => reply(rss("<item/><item/><item/>", "")) });
    const feed = await fetchRSSFeed(FEED);
    expect(feed.title).toBe("blog.test");
    expect(feed.items).toHaveLength(2);
    expect(feed.items[0]).toMatchObject({ title: "Untitled", url: "", date: "", image: null });
  });
});

describe("Atom parsing", () => {
  it("maps entries using the alternate link, content and author name", async () => {
    const { fetchRSSFeed } = await load();
    route({ corsproxy: () => reply(`<?xml version="1.0"?>
      <feed xmlns="http://www.w3.org/2005/Atom"><title>Atom Site</title>
        <entry><title>A1</title>
          <link rel="self" href="https://a.test/self"/>
          <link rel="alternate" href="https://a.test/a1"/>
          <link rel="enclosure" type="audio/mpeg" href="https://a.test/a1.mp3"/>
          <summary>Summary only</summary>
          <content type="html">&lt;p&gt;Whole story&lt;/p&gt;</content>
          <updated>2026-02-01T00:00:00Z</updated>
          <author><name>Bo</name></author>
        </entry></feed>`) });
    const feed = await fetchRSSFeed(FEED);
    expect(feed.title).toBe("Atom Site");
    expect(feed.items[0]).toMatchObject({
      title: "A1", url: "https://a.test/a1", description: "Whole story", fullText: "Whole story",
      date: "2026-02-01T00:00:00.000Z", author: "Bo", audioUrl: "https://a.test/a1.mp3", isPodcast: true,
    });
  });
});

describe("proxy fallback", () => {
  it("falls through failing public proxies to the first that works", async () => {
    const { fetchRSSFeed } = await load();
    route({
      corsproxy: () => reply("nope", 500),
      allorigins: () => reply({ contents: "" }),
      codetabs: () => reply(oneItem),
    });
    expect((await fetchRSSFeed(FEED)).items[0].title).toBe("Hello");
    expect(requested("codetabs")[0][0]).toContain(encodeURIComponent(FEED));
    expect(requested("rss2json")).toHaveLength(0);
  });

  it("unwraps the allorigins JSON envelope", async () => {
    const { fetchRSSFeed } = await load();
    route({ allorigins: () => reply({ contents: oneItem }) });
    expect((await fetchRSSFeed(FEED)).items[0].url).toBe("https://blog.test/hello");
  });

  it("contacts only the own Worker when it answers", async () => {
    const { fetchRSSFeed } = await load({ proxy: WORKER });
    route({ own: () => reply(oneItem) });
    await fetchRSSFeed(FEED);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(requested("own")).toHaveLength(1);
  });

  it("sends the session token to the Worker", async () => {
    const { fetchRSSFeed } = await load({ proxy: WORKER });
    route({ own: () => reply(oneItem) });
    await fetchRSSFeed(FEED);
    expect(requested("own")[0][1].headers).toEqual({ Authorization: "Bearer tok" });
  });

  it("never sends the feed address to a third party when a Worker is configured", async () => {
    const { fetchRSSFeed } = await load({ proxy: WORKER });
    route({ own: () => reply("<!doctype html><title>Just a moment</title>"), corsproxy: () => reply(oneItem), rss2json: () => reply(oneItem) });
    await expect(fetchRSSFeed(FEED)).rejects.toThrow();
    expect(requested("own")).toHaveLength(2);
    for (const host of ["corsproxy", "allorigins", "codetabs", "rss2json"]) expect(requested(host)).toHaveLength(0);
  });

  it("aborts a hung request and reports failure", async () => {
    const { fetchRSSFeed } = await load();
    vi.useFakeTimers();
    const hang = (_url, { signal }) => new Promise((_, reject) =>
      signal.addEventListener("abort", () => reject(new Error("aborted"))));
    route({ corsproxy: hang, allorigins: hang, codetabs: hang, rss2json: hang });
    const assertion = expect(fetchRSSFeed(FEED)).rejects.toThrow("aborted");
    await vi.advanceTimersByTimeAsync(12000); // 6s proxies + 6s rss2json
    await assertion;
  });

  it("uses rss2json when every proxy fails, and normalises its items", async () => {
    const { fetchRSSFeed } = await load();
    route({ rss2json: () => reply({
      status: "ok", feed: { title: "Via J" },
      items: [{
        title: "J1", link: "https://j.test/1", description: "<b>Hi</b> there", pubDate: "2026-01-02T03:04:05Z",
        thumbnail: "https://j.test/1x1.gif", enclosure: { type: "audio/mpeg", link: "https://j.test/a.mp3" },
        content: '<img src="https://j.test/photo.jpg">',
      }],
    }) });
    const feed = await fetchRSSFeed(FEED);
    expect(feed.title).toBe("Via J");
    expect(feed.items[0]).toMatchObject({
      title: "J1", url: "https://j.test/1", description: "Hi there", date: "2026-01-02T03:04:05.000Z",
      image: "https://j.test/photo.jpg", audioUrl: "https://j.test/a.mp3", isPodcast: true,
    });
  });

  it("also uses rss2json when the proxy returns malformed XML", async () => {
    const { fetchRSSFeed } = await load();
    route({
      corsproxy: () => reply("<?xml version='1.0'?><rss><channel>"),
      rss2json: () => reply({ status: "ok", feed: { title: "Rescued" }, items: [] }),
    });
    expect((await fetchRSSFeed(FEED)).title).toBe("Rescued");
  });

  it.each([
    ["an error status", { status: "error", message: "bad feed" }, 200, "rss2json: bad feed"],
    ["an HTTP failure", {}, 422, "rss2json HTTP 422"],
  ])("rejects and caches nothing when rss2json returns %s", async (_n, body, status, message) => {
    const { fetchRSSFeed } = await load();
    route({ rss2json: () => reply(body, status) });
    await expect(fetchRSSFeed(FEED)).rejects.toThrow(message);
    expect(localStorage.getItem("fb-feed-" + FEED)).toBeNull();
  });
});

describe("feed caching", () => {
  const seed = (ageMs) => localStorage.setItem("fb-feed-" + FEED,
    JSON.stringify({ data: { title: "Cached", items: [] }, timestamp: Date.now() - ageMs }));

  it("serves a fresh cache without any request, unless forceRefresh", async () => {
    const { fetchRSSFeed } = await load();
    seed(0);
    route({ corsproxy: () => reply(oneItem) });
    expect((await fetchRSSFeed(FEED)).title).toBe("Cached");
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await fetchRSSFeed(FEED, { forceRefresh: true })).title).toBe("My Blog");
  });

  it("serves stale data immediately and delivers the revalidated feed to onFresh", async () => {
    const { fetchRSSFeed } = await load();
    seed(60 * 60 * 1000);
    route({ corsproxy: () => reply(oneItem) });
    let deliver;
    const fresh = new Promise(r => { deliver = r; });
    expect((await fetchRSSFeed(FEED, { onFresh: deliver })).title).toBe("Cached");
    expect((await fresh).title).toBe("My Blog");
  });

  it("dedupes concurrent revalidations and swallows failures", async () => {
    const { revalidateFeed } = await load();
    const first = revalidateFeed(FEED);
    expect(revalidateFeed(FEED)).toBe(first);
    await expect(first).resolves.toBeNull();
    expect(requested("rss2json")).toHaveLength(1);
  });
});

describe("summarizeContent", () => {
  const long = "x".repeat(7000);

  it("invokes the edge function with truncated text and returns its summary", async () => {
    const { summarizeContent } = await load({ proxy: WORKER });
    h.supabase.functions.invoke.mockResolvedValue({ data: { summary: "S" }, error: null });
    await expect(summarizeContent(long, "", "brief")).resolves.toBe("S");
    expect(h.supabase.functions.invoke).toHaveBeenCalledWith("summarize", {
      body: { text: "x".repeat(6000), title: "Untitled", style: "brief" },
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports an empty edge response", async () => {
    const { summarizeContent } = await load();
    h.supabase.functions.invoke.mockResolvedValue({ data: {}, error: null });
    await expect(summarizeContent("t", "T")).resolves.toBe("Could not generate summary.");
  });

  it("falls back to the Worker with the session token and chosen provider", async () => {
    const { summarizeContent } = await load({ proxy: WORKER });
    localStorage.setItem("fb-apikey-provider", "openai");
    h.supabase.functions.invoke.mockResolvedValue({ data: null, error: new Error("edge down") });
    fetchMock.mockResolvedValue(reply({ summary: "from worker" }));
    await expect(summarizeContent(long, "T")).resolves.toBe("from worker");
    const [url, opts] = fetchMock.mock.calls[0];
    expect(url).toBe(`${WORKER}/summarize`);
    expect(opts.method).toBe("POST");
    expect(opts.headers.Authorization).toBe("Bearer tok");
    expect(JSON.parse(opts.body)).toEqual({ text: "x".repeat(6000), title: "T", style: "keypoints", provider: "openai" });
  });

  it.each([
    ["the Worker also fails", WORKER, 1],
    ["no Worker is configured", "", 0],
  ])("returns a failure message when %s", async (_n, proxy, fetches) => {
    const { summarizeContent } = await load({ proxy });
    vi.spyOn(console, "error").mockImplementation(() => {});
    h.supabase.functions.invoke.mockRejectedValue(new Error("edge down"));
    fetchMock.mockResolvedValue(reply("quota exceeded", 429));
    await expect(summarizeContent("t", "T")).resolves.toBe("AI summarization failed. Please try again.");
    expect(fetchMock).toHaveBeenCalledTimes(fetches);
  });
});

describe("other Worker AI calls", () => {
  it("askQuestion posts the question and returns the answer", async () => {
    const { askQuestion } = await load({ proxy: WORKER });
    fetchMock.mockResolvedValue(reply({ answer: "42" }));
    await expect(askQuestion("body", "T", "why?")).resolves.toBe("42");
    expect(fetchMock.mock.calls[0][0]).toBe(`${WORKER}/ask`);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ text: "body", title: "T", question: "why?" });
  });

  it("omits Authorization when there is no session", async () => {
    const { askQuestion } = await load({ proxy: WORKER });
    h.supabase.auth.getSession.mockRejectedValue(new Error("no session"));
    fetchMock.mockResolvedValue(reply({}));
    await expect(askQuestion("b", "T", "q")).resolves.toBe("No answer found.");
    expect(fetchMock.mock.calls[0][1].headers).toEqual({ "Content-Type": "application/json" });
  });

  it("askQuestion throws the Worker's error text, and throws with no Worker", async () => {
    let mod = await load({ proxy: WORKER });
    fetchMock.mockResolvedValue(reply("rate limited", 429));
    await expect(mod.askQuestion("b", "T", "q")).rejects.toThrow("rate limited");
    mod = await load();
    await expect(mod.askQuestion("b", "T", "q")).rejects.toThrow("VITE_PROXY_URL");
  });

  it("best-effort helpers return empty values on failure or without a Worker", async () => {
    for (const proxy of [WORKER, ""]) {
      const m = await load({ proxy });
      fetchMock.mockClear();
      fetchMock.mockResolvedValue(reply({ answer: "ignored", tags: ["ignored"] }, 500));
      await expect(m.lookupTerm("term")).resolves.toBeNull();
      await expect(m.translateText("t", "T")).resolves.toBeNull();
      await expect(m.suggestTags("t", "T")).resolves.toEqual([]);
      expect(fetchMock).toHaveBeenCalledTimes(proxy ? 3 : 0);
    }
  });

  it("suggestTags truncates input and returns at most five tags", async () => {
    const { suggestTags } = await load({ proxy: WORKER });
    fetchMock.mockResolvedValue(reply({ tags: ["1", "2", "3", "4", "5", "6"] }));
    await expect(suggestTags("y".repeat(3000), "")).resolves.toEqual(["1", "2", "3", "4", "5"]);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ text: "y".repeat(2000), title: "Untitled" });
  });
});

describe("fetchArticleContent", () => {
  const URL_ = "https://news.test/a/story";
  const paragraph = "This is a reasonably long paragraph of article prose, with commas, to satisfy extraction. ";

  it("extracts readable content, absolutises links and caches the result", async () => {
    const { fetchArticleContent } = await load();
    route({ corsproxy: () => reply(`<html><head><title>Page</title>
      <meta property="og:title" content="OG Title"><meta property="og:image" content="/img/cover.jpg"></head>
      <body><article><h1>Story</h1><p>${paragraph.repeat(3)}<a href="/more">more</a></p>
      <p>${paragraph.repeat(3)}</p><p>${paragraph.repeat(3)}</p></article></body></html>`) });
    const out = await fetchArticleContent(URL_);
    expect(out).toMatchObject({ title: "OG Title", url: URL_, image: "https://news.test/img/cover.jpg" });
    expect(out.bodyText).toContain("reasonably long paragraph");
    expect(out.bodyHtml).toContain('href="https://news.test/more"');
    expect(out.bodyHtml).toContain('rel="noopener noreferrer"');
    expect(h.offline.setOfflineArticle).toHaveBeenCalledWith(URL_, out);
    fetchMock.mockClear();
    await expect(fetchArticleContent(URL_)).resolves.toBe(out);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("returns the offline copy without a request", async () => {
    const { fetchArticleContent } = await load();
    h.offline.getOfflineArticle.mockResolvedValue({ title: "saved" });
    await expect(fetchArticleContent(URL_)).resolves.toEqual({ title: "saved" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("throws site-blocked for a bot challenge and stores nothing", async () => {
    const { fetchArticleContent } = await load();
    route({ corsproxy: () => reply("<html><title>Just a moment...</title></html>") });
    await expect(fetchArticleContent(URL_)).rejects.toThrow("site-blocked");
    expect(h.offline.setOfflineArticle).not.toHaveBeenCalled();
  });

  it("strips inline event handlers in the short-page fallback extractor", async () => {
    const { fetchArticleContent } = await load();
    route({ corsproxy: () => reply(`<html><body><article><p onclick="x()">Tiny.</p>
      <img src="/i.png" onerror="x()" width="10"></article></body></html>`) });
    const out = await fetchArticleContent(URL_);
    expect(out.bodyHtml).toContain("https://news.test/i.png");
    expect(out.bodyHtml).not.toMatch(/onclick|onerror|width/);
  });

  it("saveArticleOffline pins articles but skips YouTube", async () => {
    const { saveArticleOffline, unsaveArticleOffline } = await load();
    h.offline.getOfflineArticle.mockResolvedValue({ title: "saved" });
    await expect(saveArticleOffline(URL_)).resolves.toBe(true);
    expect(h.offline.pinOfflineArticle).toHaveBeenCalledWith(URL_, { title: "saved" });
    await expect(saveArticleOffline("https://youtu.be/abc")).resolves.toBe(false);
    await unsaveArticleOffline("https://youtu.be/abc");
    expect(h.offline.pinOfflineArticle).toHaveBeenCalledTimes(1);
    expect(h.offline.unpinOfflineArticle).not.toHaveBeenCalled();
  });
});

describe("feed discovery", () => {
  it("resolves a relative <link rel=alternate> against the page", async () => {
    const { discoverFeed } = await load();
    route({ corsproxy: () => reply(`<html><head>
      <link rel="alternate" type="application/atom+xml" title="News" href="/atom"></head></html>`) });
    await expect(discoverFeed("https://s.test/blog/post")).resolves
      .toEqual({ feedUrl: "https://s.test/atom", title: "News" });
  });

  it("probes common paths when the page advertises no feed", async () => {
    const { discoverFeed } = await load();
    route({ corsproxy: (url) => {
      const target = decodeURIComponent(url.split("?")[1]);
      if (target === "https://s.test/rss.xml") return reply(rss("", "Found It"));
      if (target === "https://s.test/") return reply("<html></html>");
      return reply("", 404);
    } });
    await expect(discoverFeed("https://s.test/")).resolves
      .toEqual({ feedUrl: "https://s.test/rss.xml", title: "Found It" });
  });

  it("returns null when the site is unreachable", async () => {
    const { discoverFeed } = await load();
    await expect(discoverFeed("https://s.test/")).resolves.toBeNull();
  });

  it("converts channel URLs without fetching and scrapes handles", async () => {
    const { resolveYouTubeChannelRSS } = await load();
    await expect(resolveYouTubeChannelRSS("https://www.youtube.com/channel/UCabc-1"))
      .resolves.toBe("https://www.youtube.com/feeds/videos.xml?channel_id=UCabc-1");
    expect(fetchMock).not.toHaveBeenCalled();
    route({ corsproxy: () => reply('<script>{"externalChannelId":"UCzzz"}</script>') });
    await expect(resolveYouTubeChannelRSS("https://www.youtube.com/@who"))
      .resolves.toBe("https://www.youtube.com/feeds/videos.xml?channel_id=UCzzz");
  });

  it("resolves an Apple Podcasts URL through the iTunes lookup", async () => {
    const { resolvePodcastFeedUrl } = await load();
    fetchMock.mockResolvedValue(reply({ results: [{ feedUrl: "https://p.test/rss", collectionName: "Pod" }] }));
    await expect(resolvePodcastFeedUrl("https://podcasts.apple.com/us/podcast/x/id1234567"))
      .resolves.toEqual({ feedUrl: "https://p.test/rss", title: "Pod" });
    expect(fetchMock.mock.calls[0][0]).toBe("https://itunes.apple.com/lookup?id=1234567&entity=podcast");
  });

  it("searchApplePodcasts drops results without a feed and survives errors", async () => {
    const { searchApplePodcasts } = await load();
    fetchMock.mockResolvedValueOnce(reply({ results: [{ collectionName: "A", feedUrl: "f" }, { collectionName: "B" }] }));
    expect((await searchApplePodcasts("news")).map(r => r.title)).toEqual(["A"]);
    await expect(searchApplePodcasts("news")).resolves.toEqual([]);
  });
});

describe("YouTube transcript", () => {
  it("parses timedtext captions", async () => {
    const { fetchYouTubeTranscript } = await load();
    route({ corsproxy: () => reply('<transcript><text start="1.5" dur="3">Tom &amp;amp; Jerry</text></transcript>') });
    await expect(fetchYouTubeTranscript("vid")).resolves.toEqual([{ start: 1.5, dur: 3, text: "Tom & Jerry" }]);
  });

  it("returns [] after trying all caption variants", async () => {
    const { fetchYouTubeTranscript } = await load();
    await expect(fetchYouTubeTranscript("vid")).resolves.toEqual([]);
    expect(requested("corsproxy")).toHaveLength(3);
  });
});

describe("input type detection", () => {
  it.each([
    ["https://www.youtube.com/watch?v=abc", "youtube"],
    ["https://www.youtube.com/@who", "youtube"],
    ["https://x.com/jack", "twitter"],
    ["https://feeds.buzzsprout.com/1.rss", "podcast"],
    ["https://a.test/feed", "rss"],
    ["https://a.test/story", "article"],
  ])("%s -> %s", async (url, type) => {
    const { detectInputType } = await load();
    expect(detectInputType(url)).toBe(type);
  });
});

describe("AI daily limit", () => {
  it("reports the limit without retrying on the Worker", async () => {
    const { summarizeContent } = await load({ proxy: WORKER });
    h.supabase.functions.invoke.mockResolvedValue({ data: null, error: Object.assign(new Error("429"), { context: { status: 429 } }) });
    await expect(summarizeContent("t", "T")).resolves.toMatch(/^AI summarization limit reached/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
