import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import * as api from "@api";
import { checkLimit } from "../../src/lib/plan.js";
import { enqueue, dequeue, flush, loadQueue } from "../../src/lib/reviewQueue.js";
import { feedColor, isHttp, hostOf } from "./lib/format.js";
import { rate } from "./lib/srs.js";

const Ctx = createContext(null);
export const useStore = () => useContext(Ctx);

const READABLE = new Set(["rss"]);
const LOCAL_NOTES = id => `feedbox-new-notes-${id}`;
const readLocal = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const writeLocal = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); return true; } catch { return false; } };

async function pool(list, size, fn) {
  const queue = [...list];
  await Promise.all(Array.from({ length: Math.min(size, queue.length) }, async () => { while (queue.length) await fn(queue.shift()); }));
}

export function StoreProvider({ user, children }) {
  const uid = user.id;
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [refreshing, setRefreshing] = useState(false);
  const [feeds, setFeeds] = useState([]);
  const [byFeed, setByFeed] = useState({});
  const [feedErrors, setFeedErrors] = useState({});
  const [read, setRead] = useState(new Set());
  const [justRead, setJustRead] = useState(new Set()); // read since opening: stays in the list, dimmed
  const [saved, setSaved] = useState([]);
  const [progress, setProgress] = useState({});
  const [highlights, setHighlights] = useState([]);
  const [reviews, setReviews] = useState({});
  const [notes, setNotes] = useState([]);
  const [notesOnDevice, setNotesOnDevice] = useState(false);
  const [minutes, setMinutes] = useState(() => readLocal("feedbox-new-minutes", {}));
  const [toast, setToast] = useState(null);
  const toastTimer = useRef();

  const say = useCallback((text, undo) => {
    clearTimeout(toastTimer.current);
    setToast({ text, undo });
    toastTimer.current = setTimeout(() => setToast(null), undo ? 6000 : 4000);
  }, []);

  const loadFeedItems = useCallback(async (list, forceRefresh = false) => {
    setRefreshing(true);
    const put = (f, data) => setByFeed(m => ({ ...m, [f.id]: data.items }));
    await pool(list.filter(f => READABLE.has(f.type)), 6, async f => {
      try {
        put(f, await api.fetchRSSFeed(f.url, { forceRefresh, onFresh: d => put(f, d) }));
        setFeedErrors(({ [f.id]: _, ...rest }) => rest);
      } catch (e) { setFeedErrors(m => ({ ...m, [f.id]: e.message || "Couldn't load" })); }
    });
    setRefreshing(false);
  }, []);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const [f, r, s, h, rv, p] = await Promise.all([
        api.getFeeds(uid), api.getReadUrls(uid), api.getReadLater(uid), api.getAllHighlights(uid, 1000),
        api.getHighlightReviews(uid, 1000), api.getAllProgress(uid).catch(() => ({})),
      ]);
      setFeeds(f); setRead(r); setSaved(s); setHighlights(h); setProgress(p);
      const map = Object.fromEntries(rv.map(x => [x.highlight_id, x]));
      // Ratings that never reached the server still count here.
      loadQueue().filter(q => q.userId === uid).forEach(q => { map[q.highlightId] = { ...map[q.highlightId], ...q.payload }; });
      setReviews(map);
      setStatus("ready");
      loadFeedItems(f);
    } catch { setStatus("error"); return; }
    try { setNotes(await api.getNotes(uid)); setNotesOnDevice(false); }
    catch (e) {
      if (api.isMissingTable(e)) { setNotesOnDevice(true); setNotes(readLocal(LOCAL_NOTES(uid), [])); }
      else say("Your notes didn't load. Refresh to try again.");
    }
  }, [uid, loadFeedItems, say]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const run = () => flush(api.upsertHighlightReview, uid);
    run();
    window.addEventListener("online", run);
    return () => window.removeEventListener("online", run);
  }, [uid]);

  // ── Articles ────────────────────────────────────────────────
  const articles = useMemo(() => {
    const seen = new Set(), out = [];
    for (const f of feeds) for (const it of byFeed[f.id] || []) {
      if (!isHttp(it.url) || seen.has(it.url)) continue;
      seen.add(it.url);
      out.push({ ...it, feedId: f.id, source: f.name || hostOf(f.url) });
    }
    return out.sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));
  }, [feeds, byFeed]);

  const highlightCount = useMemo(() => {
    const m = {};
    highlights.forEach(h => { m[h.article_url] = (m[h.article_url] || 0) + 1; });
    return m;
  }, [highlights]);

  const feedOrder = useMemo(() => feeds.map(f => f.name || hostOf(f.url)), [feeds]);
  const themeOrder = useMemo(() => [...new Set([...highlights, ...notes].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at))).flatMap(x => x.tags || []))], [highlights, notes]);

  const findArticle = url => articles.find(a => a.url === url) || saved.find(s => s.url === url)
    || (h => h && { url, title: h.article_title || hostOf(url), source: hostOf(url) })(highlights.find(h => h.article_url === url));

  const flip = (setter, url, on) => setter(s => { const n = new Set(s); on ? n.add(url) : n.delete(url); return n; });

  async function setArticleRead(item, on, { quiet } = {}) {
    flip(setRead, item.url, on); flip(setJustRead, item.url, on);
    if (on && !quiet) say("Marked as read", () => setArticleRead(item, false));
    try { await (on ? api.markRead(uid, item.url, item.feedId ?? null) : api.markUnread(uid, item.url)); }
    catch { flip(setRead, item.url, !on); flip(setJustRead, item.url, !on); say("That didn't save. Check your connection and try again."); }
  }

  // Undo only brings back the ones this call changed.
  async function markAll(items) {
    const urls = items.map(a => a.url).filter(u => !read.has(u));
    if (!urls.length) return;
    const put = on => [setRead, setJustRead].forEach(set => set(s => { const n = new Set(s); urls.forEach(u => (on ? n.add(u) : n.delete(u))); return n; }));
    put(true);
    try {
      for (let i = 0; i < urls.length; i += 200) await api.markAllRead(uid, urls.slice(i, i + 200));
      say(`Marked ${urls.length} as read`, async () => {
        put(false);
        try { await pool(urls, 6, u => api.markUnread(uid, u)); } catch { say("Some articles are still marked as read. Check your connection."); }
      });
    } catch { put(false); say("That didn't save. Check your connection and try again."); }
  }

  async function toggleSaved(item) {
    const before = saved, was = saved.some(s => s.url === item.url);
    if (!was) {
      const limit = checkLimit(user, "readLater", saved.length);
      if (!limit.allowed) { say(limit.reason); return; }
    }
    setSaved(s => was ? s.filter(x => x.url !== item.url) : [{ url: item.url, title: item.title, source: item.source, saved_at: new Date().toISOString() }, ...s]);
    try {
      await (was ? api.removeReadLater(uid, item.url) : api.addReadLater(uid, item));
      say(was ? "Removed from Saved" : "Saved");
    } catch { setSaved(before); say("That didn't save. Check your connection and try again."); }
  }

  function noteOpened(item, mins) {
    api.addToHistory(uid, item).catch(() => {});
    if (mins) setMinutes(m => { const n = { ...m, [item.url]: mins }; writeLocal("feedbox-new-minutes", Object.fromEntries(Object.entries(n).slice(-400))); return n; });
  }

  async function saveProgress(url, pct) {
    setProgress(p => ({ ...p, [url]: pct }));
    try { await api.setReadingProgress(uid, url, pct); } catch { /* place is kept for this visit; the next scroll saves again */ }
  }

  // ── Feeds ───────────────────────────────────────────────────
  async function addFeedUrl(url) {
    let feedUrl = url, data;
    try { data = await api.fetchRSSFeed(url); }
    catch {
      const found = await api.discoverFeed(url);
      if (!found) throw new Error("No feed found at that address. Try the site's home page, or its RSS link.");
      feedUrl = found.feedUrl;
      data = await api.fetchRSSFeed(feedUrl);
    }
    if (feeds.some(f => f.url === feedUrl)) throw new Error("You already follow this feed.");
    const limit = checkLimit(user, "feeds", feeds.length);
    if (!limit.allowed) throw new Error(limit.reason);
    const f = await api.addFeed(uid, { url: feedUrl, type: "rss", name: data.title });
    setFeeds(x => [...x, f]);
    setByFeed(m => ({ ...m, [f.id]: data.items }));
    say(`Added ${f.name}`);
  }

  async function removeFeed(feed) {
    try { await api.deleteFeed(feed.id); setFeeds(x => x.filter(f => f.id !== feed.id)); say(`Removed ${feed.name || "feed"}`); }
    catch { say("That feed wasn't removed. Check your connection and try again."); }
  }

  // ── Cards. These throw, so the open sheet can keep what was typed. ──
  async function saveCard(card) {
    const { id, passage, note, tags, color, article } = card;
    if (id) {
      await api.updateHighlight(id, { note, tags, color });
      setHighlights(hs => hs.map(h => (h.id === id ? { ...h, note, tags, color } : h)));
      say("Card saved");
      return;
    }
    const h = await api.addHighlight(uid, { article_url: article.url, article_title: article.title, passage, note: note || null, tags, color, position: card.position || 0 });
    setHighlights(hs => [h, ...hs]);
    say("Card saved");
  }
  async function removeCard(id) {
    await api.deleteHighlight(id);
    dequeue(id, uid);
    setHighlights(hs => hs.filter(h => h.id !== id));
    say("Card deleted");
  }
  async function rateCard(id, knew) {
    const payload = rate(reviews[id], knew);
    setReviews(r => ({ ...r, [id]: { highlight_id: id, ...payload } }));
    try { await api.upsertHighlightReview(uid, id, payload); dequeue(id, uid); }
    catch { enqueue({ userId: uid, highlightId: id, payload }); say("You're offline. This review will be saved when you're back."); }
  }

  // ── Quick notes ─────────────────────────────────────────────
  function keepLocal(next) {
    if (!writeLocal(LOCAL_NOTES(uid), next)) throw new Error("This device is out of storage space.");
    setNotes(next);
  }
  async function saveNote({ id, body, tags }) {
    const title = body.trim().split("\n")[0].slice(0, 80);
    const now = new Date().toISOString();
    if (notesOnDevice) {
      keepLocal(id ? [{ ...notes.find(n => n.id === id), body, tags, title, updated_at: now }, ...notes.filter(n => n.id !== id)]
        : [{ id: `local-${Date.now()}`, body, tags, title, created_at: now, updated_at: now }, ...notes]);
    } else {
      const n = await (id ? api.updateNote(id, { body, tags, title }) : api.addNote(uid, { body, tags, title }));
      setNotes(x => [n, ...x.filter(y => y.id !== n.id)]);
    }
    say("Note saved");
  }
  async function removeNote(id) {
    if (notesOnDevice) keepLocal(notes.filter(n => n.id !== id));
    else { await api.deleteNote(id); setNotes(x => x.filter(n => n.id !== id)); }
    say("Note deleted");
  }

  const value = { colorOfFeed: name => feedColor(name, feedOrder), colorOfTheme: tag => feedColor(tag, themeOrder), user, status, refreshing, feeds, feedErrors, articles, read, justRead, saved, progress, minutes, highlights, highlightCount,
    reviews, notes, notesOnDevice, toast, say, hideToast: () => setToast(null), load, refresh: () => loadFeedItems(feeds, true),
    findArticle, setArticleRead, markAll, toggleSaved, noteOpened, saveProgress, addFeedUrl, removeFeed, saveCard, removeCard, rateCard, saveNote, removeNote,
    isReadable: f => READABLE.has(f.type) };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
