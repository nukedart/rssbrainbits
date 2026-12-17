import { useState, useEffect, useCallback, useRef, useMemo, memo, lazy, Suspense, startTransition } from "react";
import { useTheme } from "../hooks/useTheme";
import { useSwipe } from "../hooks/useSwipe.js";
import { useAuth } from "../hooks/useAuth";
import { getFeeds, addFeed, deleteFeed, addToHistory, saveItem, unsaveItem, getSaved,
         addReadLater, removeReadLater, getReadUrls, markRead, markAllRead, markUnread, matchesSmartFeed, getAllHighlights } from "../lib/supabase";
import { fetchRSSFeed, fetchArticleContent, parseYouTubeUrl, resolveYouTubeChannelRSS, preCacheArticles, saveArticleOffline, unsaveArticleOffline } from "../lib/fetchers";
import { getCachedFeed, invalidateAllFeeds, invalidateCachedFeed, cacheAge } from "../lib/feedCache";
import FeedItem, { invalidateProgressCache } from "../components/FeedItem";
const ContentViewer = lazy(() => import("../components/ContentViewer"));
const AddModal       = lazy(() => import("../components/AddModal"));
const OPMLImport     = lazy(() => import("../components/OPMLImport"));
import { Button, EmptyState, Spinner } from "../components/UI";
import PlanGate from "../components/PlanGate";
import { checkLimit } from "../lib/plan";
import { useBreakpoint } from "../hooks/useBreakpoint.js";
import { useBackButtonClose } from "../hooks/useBackButtonClose.js";
import SearchBar from "../components/SearchBar";
import ItemContextMenu from "../components/ItemContextMenu";
const MobileSearchOverlay = lazy(() => import("../components/MobileSearchOverlay"));
import { track } from "../lib/analytics";
import { SHAPE } from "../lib/tokens";

// localStorage can throw (Safari private mode, quota, disabled storage) — never let it break render.
function lsGet(key, fallback = null) {
  try { const v = localStorage.getItem(key); return v === null ? fallback : v; } catch { return fallback; }
}
function lsSet(key, val) { try { localStorage.setItem(key, val); } catch {} }

// Runs `fn` over items with at most `limit` in flight at once.
async function pooledForEach(items, limit, fn) {
  let idx = 0;
  const run = async () => { while (idx < items.length) { const i = idx++; await fn(items[i], i); } };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
}

// Full-screen reader-shaped placeholder shown while the ContentViewer chunk loads.
function ReaderSkeleton() {
  const { T } = useTheme();
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 500, background: T.bg, display: "flex", flexDirection: "column", gap: 12, padding: "72px 20px 0" }}>
      <div className="skeleton" style={{ width: "72%", height: 30, marginBottom: 8 }} />
      <div className="skeleton" style={{ width: "44%", height: 16, marginBottom: 28 }} />
      {[100, 96, 92, 98, 60, 100, 94, 88].map((w, i) => (
        <div key={i} className="skeleton" style={{ width: `${w}%`, height: 14 }} />
      ))}
    </div>
  );
}

const DISPLAY_PREF_KEYS = {
  imgPosition: "fb-img-pos", previewLines: "fb-preview-lines", imgSize: "fb-img-size", fontSize: "fb-list-font",
  showFavicons: "fb-show-favicons", faviconGrayscale: "fb-favicon-grayscale", dimRead: "fb-dim-read", fontStyle: "fb-list-font-style",
};

const SORT_OPTIONS  = [["newest","Newest first"],["oldest","Oldest first"],["unread","Unread first"],["smart","Smart"]];
const GROUP_OPTIONS = [["none","None"],["date","Date"],["feed","Feed"]];
const FONT_OPTIONS  = [["serif","Serif"],["sans","Sans-serif"]];

function Toggle({ checked, onChange, T, disabled }) {
  return (
    <div
      role="switch"
      aria-checked={checked}
      aria-disabled={disabled || undefined}
      tabIndex={disabled ? -1 : 0}
      onClick={() => { if (!disabled) onChange(!checked); }}
      onKeyDown={e => { if (!disabled && (e.key === " " || e.key === "Enter")) { e.preventDefault(); onChange(!checked); } }}
      style={{ width: 34, height: 19, borderRadius: SHAPE.radiusSm, background: checked ? T.accent : T.surface2, cursor: disabled ? "default" : "pointer", position: "relative", transition: "background .2s", flexShrink: 0, opacity: disabled ? 0.4 : 1 }}
    >
      <div style={{ position: "absolute", top: 2, left: checked ? 17 : 2, width: 15, height: 15, borderRadius: "50%", background: "#fff", transition: "left .2s", boxShadow: "0 1px 3px rgba(0,0,0,.3)" }} />
    </div>
  );
}

// Keeps the per-feed section headers contiguous, preserving each feed's
// existing internal order.
function clusterByFeed(items) {
  const bySource = new Map();
  items.forEach(i => {
    const key = i.source || "Unknown feed";
    if (!bySource.has(key)) bySource.set(key, []);
    bySource.get(key).push(i);
  });
  return [...bySource.keys()].sort((a, b) => a.localeCompare(b)).flatMap(k => bySource.get(k));
}

function dateBucket(dateStr, todayTs) {
  if (!dateStr) return null;
  try {
    const d = new Date(dateStr);
    const itemTs = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((todayTs - itemTs) / 86400000);
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  } catch { return null; }
}

// ── Memoized row wrapper — keeps FeedItem's memo() effective ───────────
// InboxPage re-renders often (search, scroll state, filters). Every one of
// those handler props used to be a fresh arrow-function closure created in
// the .map()/.forEach() below, which defeated FeedItem's memo() and forced
// every visible row to re-render regardless of whether its own data changed.
// This wrapper derives per-item callbacks with useCallback (stable across
// parent re-renders as long as `item`/`idx` don't change) and always invokes
// the *current* handler via a ref, so behavior is identical to calling the
// inline closures directly — nothing here changes what actually happens on
// click, only how often FeedItem has to re-render to find that out.
const FeedItemRow = memo(function FeedItemRow({
  item, idx, viewMode, cardSize, isSelected, isRead, isSaved, feedColor,
  displayPrefs, dismissOnRead, multiSelectMode, isChecked,
  withDataUrl, alsoSetCursor, handlersRef,
}) {
  const handleClick = useCallback(() => {
    if (handlersRef.current.consumeLongPressClick()) return;
    if (multiSelectMode) { handlersRef.current.toggleSelectUrl(item.url); return; }
    const i = handlersRef.current.indexOfUrl(item.url); // read lazily so the callback survives list shifts
    if (i < 0) return;
    if (alsoSetCursor) handlersRef.current.setCursorIdx(i);
    handlersRef.current.openByIdx(i);
  }, [multiSelectMode, alsoSetCursor, item.url, handlersRef]);

  const handleSave = useCallback(() => handlersRef.current.handleSaveItem(item), [item, handlersRef]);
  const handleReadLater = useCallback(() => handlersRef.current.handleReadLater(item), [item, handlersRef]);
  const handleMarkReadToggle = useCallback(() => {
    if (isRead) handlersRef.current.handleMarkUnread(item.url);
    else handlersRef.current.handleMarkRead(item.url);
  }, [isRead, item.url, handlersRef]);
  const handlePointerDown = useCallback((e) => handlersRef.current.startLongPress(item, e), [item, handlersRef]);
  const handlePointerMove = useCallback((e) => handlersRef.current.moveLongPress(e), [handlersRef]);
  const handlePointerEnd = useCallback(() => handlersRef.current.cancelLongPress(), [handlersRef]);
  const handleContextMenu = useCallback((e) => handlersRef.current.openItemMenu(item, e), [item, handlersRef]);
  const handlePlayPodcast = useCallback(() => handlersRef.current.handlePlayPodcast(item), [item, handlersRef]);

  return (
    <div {...(withDataUrl ? { "data-url": item.url } : {})}
      className="fb-row-press"
      style={{ contentVisibility: "auto", containIntrinsicSize: "auto 110px" }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerEnd}
      onPointerMove={handlePointerMove}
      onPointerCancel={handlePointerEnd}
      onContextMenu={handleContextMenu}
    >
      <FeedItem item={item} viewMode={viewMode} cardSize={cardSize}
        isSelected={isSelected} isRead={isRead} isSaved={isSaved}
        feedColor={feedColor} displayPrefs={displayPrefs} dismissOnRead={dismissOnRead}
        inMultiSelect={multiSelectMode} isChecked={isChecked}
        onClick={handleClick} onSave={handleSave} onReadLater={handleReadLater}
        onMarkRead={handleMarkReadToggle} onPlayPodcast={handlePlayPodcast}
      />
    </div>
  );
});

export default function InboxPage({ filterMode = "all", smartFeedDef = null, feedDef = null, folderDef = null, ytFeedIds = null, onUnreadCount, onFeedErrors, onFeedUnreadCounts, folders = [], feeds: propFeeds = null, feedsLoaded = true, onFeedAdded, onFeedDeleted, onAddFolder, onEditFolder, onMoveFeedToFolder, onPlayPodcast, user: propUser = null, forceShowAdd = false, onForcedAddClose, forceOpenSearch = false, onForcedSearchClose, onNavigate }) {
  const { T } = useTheme();
  const { user: authUser } = useAuth();
  const user = propUser || authUser;
  const { isMobile, isTablet } = useBreakpoint();

  const [_localFeeds, _setLocalFeeds]   = useState([]);
  // Use lifted feeds from App.jsx if provided — eliminates folder_id drift
  const feeds    = propFeeds !== null ? propFeeds : _localFeeds;
  const setFeeds = propFeeds !== null
    ? (updater) => {} // no-op: App.jsx owns state; use callbacks instead
    : _setLocalFeeds;
  const [allItems, setAllItems]         = useState([]);
  const [activeSource, setActiveSource] = useState("all");
  const [pickerDismissed, setPickerDismissed] = useState(false);
  const [loadingFeeds, setLoadingFeeds] = useState(true);
  const [loadingItems, setLoadingItems] = useState(true);
  const [showAdd, setShowAdd]           = useState(false);
  const [openItem, setOpenItem]         = useState(null);
  const [openIdx, setOpenIdx]           = useState(-1);
  const [expandedView, setExpandedView] = useState(false);
  const [wideDesktop, setWideDesktop] = useState(() => typeof window === "undefined" || window.innerWidth >= 900);
  useEffect(() => { const f = () => setWideDesktop(window.innerWidth >= 900); window.addEventListener("resize", f, { passive: true }); return () => window.removeEventListener("resize", f); }, []);
  const threePane = !isMobile && !!openItem && wideDesktop;
  const [cursorIdx, setCursorIdx]       = useState(0); // keyboard nav cursor
  const [viewMode, setViewMode]         = useState(() => isMobile ? (lsGet("fb-viewmode-mobile") || "list") : (lsGet("fb-viewmode") || "list"));
  const [cardSize, setCardSize]           = useState(() => lsGet("fb-cardsize") || "lg");
  const [displayPrefs, setDisplayPrefs]   = useState(() => {
    const raw = lsGet("fb-list-font");
    const fontSize = raw && !isNaN(Number(raw)) ? Number(raw) : 16;
    const rawImg = lsGet("fb-img-size");
    return {
      imgPosition:  lsGet("fb-img-pos") || "left",
      previewLines: parseInt(lsGet("fb-preview-lines") ?? "2", 10),
      fontSize,
      imgSize: rawImg ? parseInt(rawImg, 10) : (isMobile ? 64 : 72),
      showFavicons:     lsGet("fb-show-favicons") !== "false",
      faviconGrayscale: lsGet("fb-favicon-grayscale") === "true",
      dimRead:          lsGet("fb-dim-read") !== "false",
      fontStyle:        lsGet("fb-list-font-style") || "serif",
    };
  });
  const [showDisplaySheet, setShowDisplaySheet] = useState(false);
  const [readUrls, setReadUrls]         = useState(() => {
    // Seed synchronously from localStorage so the unread filter works on first render,
    // preventing already-read items from flashing as unread while Supabase loads.
    try {
      const uid = propUser?.id;
      if (!uid) return new Set();
      const cached = lsGet(`fb-readurls-${uid}`);
      return cached ? new Set(JSON.parse(cached)) : new Set();
    } catch { return new Set(); }
  });
  const readUrlsRef = useRef(readUrls);
  useEffect(() => { readUrlsRef.current = readUrls; }, [readUrls]);
  // Debounced persistence of the read set — avoids re-stringifying the whole set on every click.
  const userIdRef = useRef(propUser?.id || authUser?.id || null);
  userIdRef.current = (propUser || authUser)?.id || null;
  const readPersistTimerRef = useRef(null);
  const flushReadPersist = useCallback(() => {
    if (readPersistTimerRef.current === null) return;
    clearTimeout(readPersistTimerRef.current);
    readPersistTimerRef.current = null;
    if (userIdRef.current) lsSet(`fb-readurls-${userIdRef.current}`, JSON.stringify([...readUrlsRef.current]));
  }, []);
  const scheduleReadPersist = useCallback(() => {
    clearTimeout(readPersistTimerRef.current);
    readPersistTimerRef.current = setTimeout(flushReadPersist, 500);
  }, [flushReadPersist]);
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === "hidden") flushReadPersist(); };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", flushReadPersist);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", flushReadPersist);
      flushReadPersist();
    };
  }, [flushReadPersist]);
  // Snapshot of readUrls used for list filtering — frozen at session/filter start so
  // marking items read during scroll doesn't remove them from the list mid-scroll.
  // Live readUrls still drives the visual isRead state (dimming/opacity).
  const sessionFilterUrlsRef = useRef(new Set(readUrls));
  const [savedUrls, setSavedUrls]       = useState(new Set());
  const [savedItems, setSavedItems]     = useState([]);
  const [readFilter, setReadFilter]     = useState("unread"); // "all" | "unread"
  const [autoMarkRead, setAutoMarkRead] = useState(() => lsGet("fb-automark") === "true");
  const [markingAllRead, setMarkingAllRead] = useState(false); // guards handleMarkAllRead against double-fire
  const [toast, setToast]               = useState(null);
  const [searchResult, setSearchResult]   = useState(null);
  const [liveSearch, setLiveSearch]       = useState(""); // client-side search across unread
  const [mutedKeywords, setMutedKeywords] = useState(() => {
    try { return JSON.parse(lsGet("fb-muted-keywords") || "[]"); } catch { return []; }
  });
  const [feedErrors, setFeedErrors]         = useState({});   // feedId -> error message
  const [feedLoading, setFeedLoading]       = useState({});   // feedId -> bool
  const [lastRefresh, setLastRefresh]       = useState(null);
  const [newArticleCount, setNewArticleCount] = useState(0);
  const prevItemUrlsRef = useRef(new Set());
  const newItemUrlsRef = useRef(new Set()); // tracks which URLs arrived in background refreshes
  const [showOPML, setShowOPML]           = useState(false);
  const [opmlProgress, setOpmlProgress]   = useState(null); // null | { done, total }
  const [dragFeedId, setDragFeedId]         = useState(null);
  const [openFolders, setOpenFolders]       = useState(() => new Set());
  const [dragOverFolder, setDragOverFolder] = useState(null);
  const [pullY, setPullY]           = useState(0);
  const [isPulling, setIsPulling]   = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const pullRef = useRef(null);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedUrls, setSelectedUrls]       = useState(new Set());
  const longPressTimerRef = useRef(null);
  const longPressFiredRef = useRef(false);   // the press that just opened the menu must not also "click" the row
  const pressStartRef     = useRef({ x: 0, y: 0 });
  const [ctxMenu, setCtxMenu] = useState(null); // { item, x, y } — long-press / right-click menu
  const [scrolledAway, setScrolledAway] = useState(false); // list scrolled past the top → "N new" pill may show
  const [interestKeywords, setInterestKeywords] = useState(() => {
    try { return JSON.parse(lsGet("fb-interest-kw") || "[]"); } catch { return []; }
  });
  const [sortOrder, setSortOrder] = useState(() => lsGet("fb-sort-order") || "newest");
  const [groupBy, setGroupBy]     = useState(() => lsGet("fb-group-by") || "date");
  const pullStartY = useRef(null); // touch start Y for pull-to-refresh
  const fetchAllRef = useRef(null); // stable ref to fetchAll — accessible from PTR handlers
  const [draggingFeed, setDraggingFeed]     = useState(null); // feed id being dragged
  const [displayedCount, setDisplayedCount] = useState(60);
  const [viewMenuOpen, setViewMenuOpen]     = useState(false);
  const viewMenuRef = useRef(null);
  const [searchOpen, setSearchOpen]         = useState(false);
  const [errorPopoverOpen, setErrorPopoverOpen] = useState(false);
  const errorPopoverRef = useRef(null);
  const [sourceDropOpen, setSourceDropOpen] = useState(false);
  const sourceDropRef = useRef(null);
  const toastTimerRef = useRef(null);

  function toggleFolderOpen(id) {
    setOpenFolders(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }
  const listRef = useRef(null);
  const handlersRef = useRef({}); // always holds the latest row-action handlers — see FeedItemRow above
  const searchBarRef = useRef(null); // for f-key focus
  const markReadFnRef = useRef(null);
  const autoMarkReadRef = useRef(autoMarkRead);
  const lastScrollRef = useRef(0); // timestamp of last real scroll — gates auto-mark-read
  const scrollSaveTimer = useRef(null);
  const scrollRestored = useRef(false);
  const scrollKey = `fb-scroll-${filterMode}-${feedDef?.id || folderDef?.id || smartFeedDef?.id || ''}`;

  // Restore scroll position after items load (once per mount)
  useEffect(() => {
    if (scrollRestored.current || !listRef.current || allItems.length === 0) return;
    const saved = sessionStorage.getItem(scrollKey);
    if (saved) {
      scrollRestored.current = true;
      requestAnimationFrame(() => { if (listRef.current) listRef.current.scrollTop = parseInt(saved, 10); });
    }
  }, [allItems.length > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  // BottomNav + button: open AddModal when App.jsx signals forceShowAdd
  useEffect(() => {
    if (forceShowAdd) {
      setShowAdd(true);
      onForcedAddClose?.();
    }
  }, [forceShowAdd]);

  // Global `/` shortcut: open search from any page
  useEffect(() => {
    if (forceOpenSearch) {
      setSearchOpen(true);
      setTimeout(() => searchBarRef.current?.focusInput?.(), 50);
      onForcedSearchClose?.();
    }
  }, [forceOpenSearch]);

  // Back button closes full-screen mobile overlays instead of exiting the app
  useBackButtonClose(showAdd, () => setShowAdd(false));
  useBackButtonClose(isMobile && searchOpen, () => { setSearchOpen(false); setLiveSearch(""); });
  useBackButtonClose(isMobile && !!openItem, () => { invalidateProgressCache(openItem?.url); setOpenItem(null); setOpenIdx(-1); window.dispatchEvent(new CustomEvent("fb-nav-dir", { detail: "up" })); });
  useBackButtonClose(!!searchResult, () => setSearchResult(null));

  // ── Idle-prefetch the ContentViewer chunk so the first article tap is instant ──
  useEffect(() => {
    if (typeof window === "undefined") return;
    const load = () => { import("../components/ContentViewer"); };
    if (window.requestIdleCallback) {
      const id = window.requestIdleCallback(load);
      return () => window.cancelIdleCallback?.(id);
    }
    const t = setTimeout(load, 1500);
    return () => clearTimeout(t);
  }, []);


  // ── Interest keyword profile — built once per session from highlight history ──
  useEffect(() => {
    if (!user) return;
    getAllHighlights(user.id, 500).then(highlights => {
      const STOP = new Set(["the","a","an","is","are","was","were","be","been","have","has","had","do","does","will","would","could","should","may","might","can","to","of","in","for","on","with","at","by","from","that","this","it","its","as","or","and","but","if","we","you","he","she","they","not","no","all","more","some","any","one","new","also","just","into","about","than","then","there","these","those","after","before","other","over","out","up","so"]);
      const counts = {};
      for (const h of highlights) {
        if ((h.passage || "").startsWith("[IMAGE]: ")) continue;
        const words = h.passage.toLowerCase().replace(/[^a-z\s]/g, " ").split(/\s+/);
        for (const w of words) {
          if (w.length > 4 && !STOP.has(w)) counts[w] = (counts[w] || 0) + 1;
        }
      }
      const kws = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 80).map(([w]) => w);
      setInterestKeywords(kws);
      lsSet("fb-interest-kw", JSON.stringify(kws));
    }).catch(() => {});
  }, [user?.id]);

  // ── Background sync: listen for SW "BG_SYNC" message ─────
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const handler = (e) => {
      if (e.data?.type === "BG_SYNC") fetchAllRef.current?.(false);
    };
    navigator.serviceWorker.addEventListener("message", handler);
    return () => navigator.serviceWorker.removeEventListener("message", handler);
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    let cancelled = false;
    const uid = user.id;
    // If feeds are lifted from App.jsx, don't re-fetch them (read/saved state still loads below)
    if (propFeeds !== null) setLoadingFeeds(false);
    else {
      getFeeds(uid).then(f => { if (!cancelled) _setLocalFeeds(f); }).catch(console.error).finally(() => { if (!cancelled) setLoadingFeeds(false); });
      // Open all folders by default when component mounts
      if (folders.length > 0) setOpenFolders(new Set(folders.map(f => f.id)));
    }
    // Merge Supabase read URLs (authoritative) with localStorage cache
    getReadUrls(uid).then(urls => {
      if (cancelled) return;
      setReadUrls(urls);
      lsSet(`fb-readurls-${uid}`, JSON.stringify([...urls]));
    }).catch(console.error);
    getSaved(uid).then(items => {
      if (cancelled) return;
      setSavedUrls(new Set(items.map(i => i.url)));
      setSavedItems(items);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [user?.id]);

  useEffect(() => {
    // Include youtube feeds — they use the same RSS fetch path
    const rssFeeds = feeds.filter((f) => f.type === "rss" || f.type === "podcast" || f.type === "youtube");
    if (!rssFeeds.length) {
      if (!feedsLoaded) return; // feeds still loading: keep skeleton, no empty/onboarding flash
      setAllItems([]); setLoadingItems(false); return;
    }

    setFeedErrors({});

    // Cancellation: `cancelled` flips on cleanup (feeds changed / unmount); `runId` supersedes
    // an older in-flight fetchAll when a newer one starts (manual refresh, interval, BG sync).
    let cancelled = false;
    let runId = 0;

    // Fetch all feeds — each resolves independently, items merge as they arrive.
    // fetchRSSFeed handles cache internally (returns cached data instantly when fresh).
    const fetchAll = async (forceRefresh = false) => {
      const itemMap = new Map();
      const myRun = ++runId;
      const stale = () => cancelled || myRun !== runId;
      let dirty = false;
      let flushTimer = null; // per-run so a superseded run can't clear a newer run's timer

      function normaliseUrl(url) {
        try {
          const u = new URL(url);
          u.protocol = "https:";
          u.hash = "";
          // remove common tracking params
          ["utm_source","utm_medium","utm_campaign","utm_term","utm_content","ref","source"].forEach(p => u.searchParams.delete(p));
          return u.toString().replace(/\/$/, "");
        } catch { return url; }
      }

      // Merges are buffered and flushed with a trailing throttle so a refresh of N feeds
      // does a handful of sort+render passes instead of N.
      const seenFresh = new Set(); // fresh URLs already handled this run (counted or seen at top)
      function flush() {
        clearTimeout(flushTimer); flushTimer = null;
        if (stale() || !dirty) return;
        dirty = false;
        const sorted = [...itemMap.values()].sort((a, b) => b._ts - a._ts);
        if (prevItemUrlsRef.current.size > 0) {
          const freshUrls = sorted.filter(i => !prevItemUrlsRef.current.has(i.url) && !newItemUrlsRef.current.has(i.url) && !seenFresh.has(i.url)).map(i => i.url);
          freshUrls.forEach(u => seenFresh.add(u));
          // At the top the new rows are simply visible — only count what lands above a scrolled reading position.
          const scrolled = (listRef.current?.scrollTop ?? 0) >= 40;
          if (scrolled && freshUrls.length > 0) {
            freshUrls.forEach(u => newItemUrlsRef.current.add(u));
            setNewArticleCount(n => n + freshUrls.length);
          }
        }
        startTransition(() => { setAllItems(sorted); setLoadingItems(false); });
      }

      function mergeItems(newItems) {
        newItems.forEach(item => { if (item.url) itemMap.set(normaliseUrl(item.url), { ...item, _ts: new Date(item.date || 0).getTime() }); });
        dirty = true;
        if (flushTimer === null) flushTimer = setTimeout(flush, 300);
      }

      // ── Instant paint: synchronously seed itemMap from localStorage cache ──
      // This means users with any cached data see articles on the very first render,
      // with no loading spinner, while stale feeds refresh in the background.
      if (!forceRefresh) {
        rssFeeds.forEach(feed => {
          const cached = getCachedFeed(feed.url);
          if (cached?.data?.items) {
            cached.data.items.forEach(item => {
              if (item.url) itemMap.set(normaliseUrl(item.url), { ...item, feedId: feed.id, source: feed.name || cached.data.title, fetchFullContent: !!feed.fetch_full_content, type: feed.type || "rss", _ts: new Date(item.date || 0).getTime() });
            });
          }
        });
        if (itemMap.size > 0) {
          setAllItems([...itemMap.values()].sort((a, b) => b._ts - a._ts));
          setLoadingItems(false);
        }
      }

      setFeedLoading(Object.fromEntries(rssFeeds.map(f => [f.id, true])));
      // Only show global spinner if we have nothing to show yet
      if (itemMap.size === 0) setLoadingItems(true);

      await pooledForEach(rssFeeds, 6, async (feed) => {
          try {
            const toItems = (d) => d.items.map((item) => ({
              ...item,
              feedId: feed.id,
              source: feed.name || d.title,
              fetchFullContent: !!feed.fetch_full_content,
              type: feed.type || "rss",
            }));
            // A stale-cache hit returns instantly; onFresh swaps in the revalidated feed when it lands.
            const data = await fetchRSSFeed(feed.url, {
              forceRefresh,
              onFresh: (d) => { if (!stale() && d?.items?.length) mergeItems(toItems(d)); },
            });
            if (!data?.items?.length) throw new Error("No items in feed");
            const items = toItems(data);
            if (stale()) return;
            mergeItems(items);
            setFeedErrors(prev => { const n = { ...prev }; delete n[feed.id]; return n; });
          } catch (err) {
            if (!stale()) setFeedErrors(prev => ({ ...prev, [feed.id]: err.message || "Failed to load" }));
          } finally {
            if (!stale()) setFeedLoading(prev => ({ ...prev, [feed.id]: false }));
          }
        });

      if (stale()) return;
      flush(); // final flush so nothing buffered is lost
      setLoadingItems(false);
      setLastRefresh(new Date());
      // Store all known URLs for new-article detection on next refresh
      prevItemUrlsRef.current = new Set([...itemMap.values()].map(i => i.url));
      // Background pre-cache recent articles for offline reading
      preCacheArticles([...itemMap.values()]);
    };

    fetchAllRef.current = fetchAll;
    fetchAll();

    // ── Auto-refresh every 30 minutes ────────────────────────
    const REFRESH_INTERVAL = 30 * 60 * 1000;
    const timer = setInterval(() => fetchAll(false), REFRESH_INTERVAL);

    return () => { cancelled = true; clearInterval(timer); };
  }, [feeds]);

  // Debounced search term — avoids re-running the full filter/sort pipeline on every keystroke.
  // liveSearch itself still updates instantly (for the input binding and other UI bits below).
  const [debouncedSearch, setDebouncedSearch] = useState(liveSearch);
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(liveSearch), 150);
    return () => clearTimeout(t);
  }, [liveSearch]);

  // ── Filtered + sorted item list ───────────────────────────────
  // Saved filter: use Supabase data directly — no waiting for RSS feeds.
  // Split into its own memo so saving/unsaving (savedItems changes) never
  // forces the (unrelated) main filter/sort pipeline below to recompute.
  const savedBaseItems = useMemo(() => {
    const rssMap = new Map(allItems.map(i => [i.url, i]));
    let items = savedItems.map(s => rssMap.get(s.url) || {
      url: s.url, title: s.title, source: s.source,
      description: s.summary, image: s.image || null,
      date: s.saved_at, feedId: null,
    });
    if (debouncedSearch.trim().length > 1) {
      const q = debouncedSearch.toLowerCase();
      items = items.filter(i =>
        (i.title||"").toLowerCase().includes(q) ||
        (i.description||"").toLowerCase().includes(q) ||
        (i.source||"").toLowerCase().includes(q)
      );
    }
    return groupBy === "feed" ? clusterByFeed(items) : items;
  }, [allItems, savedItems, debouncedSearch, groupBy]);

  const mainBaseItems = useMemo(() => {
    let items = activeSource === "all" ? allItems : allItems.filter((i) => i.feedId === activeSource);
    if (filterMode === "today") {
      const yesterday = Date.now() - 86400000;
      items = items.filter((i) => i._ts > yesterday);
    }
    if (filterMode === "unread") {
      items = items.filter((i) => !sessionFilterUrlsRef.current.has(i.url));
    }
    if (filterMode === "smart") {
      if (!smartFeedDef) return [];
      items = items.filter((i) => matchesSmartFeed(i, smartFeedDef));
    }
    if (filterMode === "feed") {
      if (!feedDef) return [];
      items = items.filter((i) => i.feedId === feedDef.id);
    }
    if (filterMode === "youtube-all") {
      const ids = ytFeedIds || [];
      items = items.filter((i) => ids.includes(i.feedId));
    }
    if (filterMode === "folder") {
      if (!folderDef) return [];
      const folderFeedIds = new Set(feeds.filter(f => f.folder_id === folderDef.id).map(f => f.id));
      items = items.filter((i) => folderFeedIds.has(i.feedId));
    }
    if (filterMode === "catch-up") {
      const sevenDaysAgo = Date.now() - 7 * 86400000;
      items = items.filter((i) => i._ts < sevenDaysAgo && !sessionFilterUrlsRef.current.has(i.url));
    }
    if (filterMode !== "unread" && readFilter === "unread") items = items.filter((i) => !sessionFilterUrlsRef.current.has(i.url));
    if (filterMode !== "unread" && readFilter === "read")   items = items.filter((i) =>  sessionFilterUrlsRef.current.has(i.url));
    if (mutedKeywords.length > 0) {
      const muteTerms = mutedKeywords.map(k => k.toLowerCase());
      items = items.filter(i => {
        const haystack = `${i.title||""} ${i.description||""}`.toLowerCase();
        return !muteTerms.some(term => haystack.includes(term));
      });
    }
    if (debouncedSearch.trim().length > 1) {
      const q = debouncedSearch.toLowerCase();
      items = items.filter(i =>
        (i.title||"").toLowerCase().includes(q) ||
        (i.description||"").toLowerCase().includes(q) ||
        (i.source||"").toLowerCase().includes(q) ||
        (i.author||"").toLowerCase().includes(q)
      );
    }
    if (sortOrder === "smart" && interestKeywords.length > 0) {
      const scoreItem = (item) => {
        const text = `${item.title||""} ${item.description||""}`.toLowerCase();
        return interestKeywords.reduce((s, kw) => s + (text.includes(kw) ? 1 : 0), 0);
      };
      items.sort((a, b) => {
        const sd = scoreItem(b) - scoreItem(a);
        if (sd !== 0) return sd;
        return (b._ts || 0) - (a._ts || 0);
      });
    } else if (sortOrder === "oldest") {
      items.sort((a, b) => (a._ts || 0) - (b._ts || 0));
    } else if (sortOrder === "unread") {
      items.sort((a, b) => {
        const ra = sessionFilterUrlsRef.current.has(a.url) ? 1 : 0;
        const rb = sessionFilterUrlsRef.current.has(b.url) ? 1 : 0;
        if (ra !== rb) return ra - rb;
        return (b._ts || 0) - (a._ts || 0);
      });
    } else {
      items.sort((a, b) => (b._ts || 0) - (a._ts || 0));
    }
    return groupBy === "feed" ? clusterByFeed(items) : items;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allItems, activeSource, filterMode, smartFeedDef, feedDef, ytFeedIds, folderDef, feeds, debouncedSearch, readFilter, mutedKeywords, sortOrder, groupBy, interestKeywords]);

  // Single downstream item list: route to whichever memo actually applies for the
  // current view, so every existing baseItems call site below is unaffected.
  const baseItems = readFilter === "saved" ? savedBaseItems : mainBaseItems;

  // ── Feed → folder color map (for per-feed colored dots in list rows) ────────
  const FCOLS = { gray:"#8A9099", teal:"#accfae", blue:"#2F6FED", amber:"#AA8439", red:"#EF4444", purple:"#8B5CF6", green:"#22C55E" };
  const feedColorMap = useMemo(() => {
    const folderById = new Map(folders.map(f => [f.id, f]));
    const map = {};
    feeds.forEach(feed => {
      if (feed.folder_id) {
        const folder = folderById.get(feed.folder_id);
        if (folder?.color) map[feed.id] = FCOLS[folder.color] || "#8A9099";
      }
    });
    return map;
  }, [feeds, folders]);

  // Reset displayed count and refresh the read-URL snapshot when the view changes.
  // Deliberately excludes readUrls from deps — we only want to re-snapshot on
  // explicit navigation (source/filter change), not on every mark-read action.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    setDisplayedCount(60);
    sessionFilterUrlsRef.current = new Set(readUrlsRef.current);
  }, [readFilter, liveSearch, activeSource, filterMode, allItems]);

  // Reset new-article banner when the user switches source/folder/filter context
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { newItemUrlsRef.current = new Set(); setNewArticleCount(0); }, [activeSource, filterMode, folderDef?.id, feedDef?.id, smartFeedDef?.id]);

  // Sync muted keywords if changed from another tab or Settings page
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === "fb-muted-keywords") {
        try { setMutedKeywords(JSON.parse(e.newValue || "[]")); } catch { setMutedKeywords([]); }
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  // The first article open used to pay for two cold chunk downloads (reader UI + Readability).
  // Warm them once the list has painted and the browser is idle.
  const warmedReaderRef = useRef(false);
  useEffect(() => {
    if (warmedReaderRef.current || allItems.length === 0) return;
    warmedReaderRef.current = true;
    const warm = () => { import("../components/ContentViewer").catch(() => {}); import("@mozilla/readability").catch(() => {}); };
    if (typeof requestIdleCallback === "function") requestIdleCallback(warm, { timeout: 4000 });
    else setTimeout(warm, 2000);
  }, [allItems.length]);

  // ── Open item by index ────────────────────────────────────────
  function openByIdx(idx) {
    if (idx < 0 || idx >= baseItems.length) return;
    const item = baseItems[idx];
    setOpenItem(item);
    setOpenIdx(idx);
    addToHistory(user.id, item).catch(console.error);
    handleMarkRead(item.url);
    track("article_opened", { source: item.source, filter: filterMode, type: item.type || "rss" });
  }

  // ── Keyboard shortcuts ────────────────────────────────────────
  useEffect(() => {
    function onKey(e) {
      // Don't fire when typing in an input
      if (["INPUT","TEXTAREA","SELECT"].includes(e.target.tagName) || e.target.isContentEditable) return;
      // Leave browser/OS chords alone (⌘R reload, ⌘A select all…) and stand down while the item menu is open.
      if (e.metaKey || e.ctrlKey || e.altKey || ctxMenu) return;

      switch (e.key) {
        case "j": case "ArrowDown":
          e.preventDefault();
          if (openItem) {
            const nx = openIdx < baseItems.length - 1 ? openIdx + 1 : openIdx;
            setDisplayedCount(c => nx >= c - 5 ? Math.min(c + 40, baseItems.length) : c);
            openByIdx(nx);
          } else {
            const nx = Math.min(cursorIdx + 1, baseItems.length - 1);
            setDisplayedCount(c => nx >= c - 5 ? Math.min(c + 40, baseItems.length) : c);
            setCursorIdx(nx);
          }
          break;
        case "k": case "ArrowUp":
          e.preventDefault();
          if (openItem) {
            openByIdx(openIdx > 0 ? openIdx - 1 : 0);
          } else {
            setCursorIdx(prev => Math.max(prev - 1, 0));
          }
          break;
        case "o": case "Enter":
          if (openItem) break;
          if (cursorIdx >= 0) openByIdx(cursorIdx);
          break;
        case " ":
          if (!openItem && cursorIdx >= 0 && baseItems[cursorIdx]) {
            e.preventDefault();
            const cur = baseItems[cursorIdx];
            readUrls.has(cur.url) ? handleMarkUnread(cur.url) : handleMarkRead(cur.url);
          }
          break;
        case "m":
          if (!openItem && cursorIdx >= 0 && baseItems[cursorIdx]) {
            const cur = baseItems[cursorIdx];
            readUrls.has(cur.url) ? handleMarkUnread(cur.url) : handleMarkRead(cur.url);
          }
          break;
        case "r":
          if (openItem) {
            readUrls.has(openItem.url) ? handleMarkUnread(openItem.url) : handleMarkRead(openItem.url);
          }
          break;
        case "l":
          if (openItem) handleReadLater(openItem);
          break;
        case "s":
          if (openItem) handleSaveItem(openItem);
          break;
        case "Escape":
          if (openIdx >= 0) setCursorIdx(openIdx);
          setOpenItem(null); setOpenIdx(-1); setExpandedView(false);
          break;
        case "a":
          setShowAdd(true);
          break;
        // ── Reeder-style additions ──
        case "A": // Shift+A — mark everything in view as read
          if (!openItem) handleMarkAllRead();
          break;
        case "R": // Shift+R — refresh all feeds
          handleRefreshAll();
          break;
        case "v": { // open the original page in a new tab
          const target = openItem || (cursorIdx >= 0 ? baseItems[cursorIdx] : null);
          if (target?.url) window.open(target.url, "_blank", "noopener,noreferrer");
          break;
        }
        case "x": // toggle selection on the cursor row (enters multi-select)
          if (!openItem && cursorIdx >= 0 && baseItems[cursorIdx]) {
            if (!multiSelectMode) startMultiSelectWith(baseItems[cursorIdx].url);
            else toggleSelectUrl(baseItems[cursorIdx].url);
          }
          break;
        case "g": case "Home": // jump to top
          if (openItem) break;
          e.preventDefault();
          setCursorIdx(0);
          scrollListToTop();
          break;
        case "?":
          window.dispatchEvent(new CustomEvent("fb-show-shortcuts"));
          break;
        default: break;
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openIdx, openItem, baseItems, readUrls, cursorIdx, ctxMenu, multiSelectMode]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    function onMarkFeedRead(e) {
      const urls = e.detail?.urls || [];
      if (!urls.length) return;
      setReadUrls(prev => { const n = new Set(prev); urls.forEach(u => n.add(u)); return n; });
    }
    window.addEventListener("fb-mark-feed-read", onMarkFeedRead);
    return () => window.removeEventListener("fb-mark-feed-read", onMarkFeedRead);
  }, []);

  // ── Action handlers ───────────────────────────────────────────
  const handleAdd = useCallback(async ({ url, type, name }) => {
    if (type === "rss" || type === "podcast") {
      const limit = checkLimit(user, "feeds", feeds.length);
      if (!limit.allowed) { track("plan_limit_hit", { resource: "feeds", count: feeds.length }); throw new Error(limit.reason); }
      const feedData = await fetchRSSFeed(url);
      const record   = await addFeed(user.id, { url, type: type === "podcast" ? "podcast" : "rss", name: name || feedData.title });
      if (onFeedAdded) onFeedAdded(record);
      else setFeeds((prev) => [...prev, record]);
      track("feed_added", { type: record.type });
    } else if (type === "youtube") {
      const limit = checkLimit(user, "feeds", feeds.length);
      if (!limit.allowed) { track("plan_limit_hit", { resource: "feeds", count: feeds.length }); throw new Error(limit.reason); }
      const rssUrl = await resolveYouTubeChannelRSS(url);
      if (!rssUrl) throw new Error("Could not find an RSS feed for this YouTube channel.");
      const feedData = await fetchRSSFeed(rssUrl).catch(() => ({ title: name || "YouTube Channel" }));
      const record   = await addFeed(user.id, { url: rssUrl, type: "youtube", name: name || feedData.title });
      if (onFeedAdded) onFeedAdded(record);
      else setFeeds((prev) => [...prev, record]);
      track("feed_added", { type: "youtube" });
    } else {
      const yt = parseYouTubeUrl(url);
      let item;
      if (yt.isYouTube) {
        item = { url, type: "youtube", title: "YouTube Video", source: "YouTube" };
      } else {
        const content = await fetchArticleContent(url);
        item = { url, type: "article", title: content.title, source: new URL(url).hostname, description: content.description, image: content.image };
      }
      await addToHistory(user.id, item);
      setOpenItem(item); setOpenIdx(-1);
    }
  }, [user]);

  // Force-refresh all feeds, bypassing cache
  function handleRefreshAll() {
    invalidateAllFeeds();
    fetchAllRef.current?.(true);
  }

  async function handleOPMLImport(feedOrList) {
    // Accept a single feed OR an array (bulk OPML import)
    const list = Array.isArray(feedOrList) ? feedOrList : [feedOrList];
    setOpmlProgress({ done: 0, total: list.length });
    let imported = 0;
    for (let i = 0; i < list.length; i++) {
      const feed = list[i];
      try {
        const feedData = await fetchRSSFeed(feed.url).catch(() => ({ title: feed.name || feed.url, items: [] }));
        const record   = await addFeed(user.id, { url: feed.url, type: "rss", name: feed.name || feedData.title });
        if (onFeedAdded) onFeedAdded(record);
        else setFeeds(prev => [...prev, record]);
        imported++;
      } catch (err) {
        console.error("OPML import error:", feed.url, err);
      }
      setOpmlProgress({ done: i + 1, total: list.length });
    }
    setOpmlProgress(null);
    track("opml_imported", { total: list.length, imported });
  }

  async function handleRetryFeed(feed) {
    setFeedErrors(prev => { const n = {...prev}; delete n[feed.id]; return n; });
    setFeedLoading(prev => ({ ...prev, [feed.id]: true }));
    try {
      invalidateCachedFeed(feed.url);
      const data = await fetchRSSFeed(feed.url, { forceRefresh: true });
      const items = data.items.map(item => ({
        ...item, feedId: feed.id, source: feed.name || data.title, type: "rss",
        _ts: new Date(item.date || 0).getTime(),
      }));
      setAllItems(prev => {
        const filtered = prev.filter(i => i.feedId !== feed.id);
        return [...filtered, ...items].sort((a,b) => b._ts - a._ts);
      });
    } catch (err) {
      setFeedErrors(prev => ({ ...prev, [feed.id]: err.message || "Failed to load" }));
    } finally {
      setFeedLoading(prev => ({ ...prev, [feed.id]: false }));
    }
  }

  function handleDeleteFeed(feedId) {
    const removedFeed = feeds.find((f) => f.id === feedId);
    if (onFeedDeleted) onFeedDeleted(feedId);
    else setFeeds((prev) => prev.filter((f) => f.id !== feedId));
    if (activeSource === feedId) setActiveSource("all");
    track("feed_deleted");
    deleteFeed(feedId).catch(() => {
      if (!onFeedDeleted && removedFeed) {
        setFeeds((prev) => prev.some((f) => f.id === feedId) ? prev : [...prev, removedFeed]);
      }
    });
  }

  function handleMarkRead(url) {
    // Optimistic update — sidebar counts and unread filter respond instantly
    setReadUrls((prev) => {
      if (prev.has(url)) return prev;
      return new Set([...prev, url]);
    });
    scheduleReadPersist();
    if (newItemUrlsRef.current.has(url)) {
      newItemUrlsRef.current.delete(url);
      setNewArticleCount(n => Math.max(0, n - 1));
    }
    // Persist in background — don't block the UI
    markRead(user.id, url).catch(console.error);
  }
  // Keep ref current every render so the IntersectionObserver callback never closes over a stale copy
  markReadFnRef.current = handleMarkRead;

  function handleMarkUnread(url) {
    setReadUrls((prev) => {
      const next = new Set(prev); next.delete(url);
      return next;
    });
    scheduleReadPersist();
    markUnread(user.id, url).catch(console.error);
  }

  function markAboveRead() {
    if (!listRef.current) return;
    const containerTop = listRef.current.getBoundingClientRect().top;
    const urlsToMark = [];
    listRef.current.querySelectorAll("[data-url]").forEach(el => {
      if (el.getBoundingClientRect().bottom < containerTop) {
        const u = el.dataset.url;
        if (u && !readUrlsRef.current.has(u)) urlsToMark.push(u);
      }
    });
    if (!urlsToMark.length) return;
    urlsToMark.forEach(u => handleMarkRead(u));
    showToast(`✓ ${urlsToMark.length} marked read`);
  }

  // Long-press (touch/pen) opens the item menu; right-click does the same on desktop.
  // Multi-select is still one tap away via the menu's "Select…" (or the `x` key).
  function startLongPress(item, e) {
    clearTimeout(longPressTimerRef.current);
    longPressFiredRef.current = false;
    if (multiSelectMode || e?.pointerType === "mouse") return;
    const x = e?.clientX ?? 0, y = e?.clientY ?? 0;
    pressStartRef.current = { x, y };
    longPressTimerRef.current = setTimeout(() => {
      try { navigator.vibrate?.(30); } catch {}
      longPressFiredRef.current = true;
      setCtxMenu({ item, x, y });
    }, 500);
  }
  // Ignore finger jitter; only a real drag (scroll/swipe) cancels the press.
  function moveLongPress(e) {
    const dx = (e?.clientX ?? 0) - pressStartRef.current.x, dy = (e?.clientY ?? 0) - pressStartRef.current.y;
    if (dx * dx + dy * dy > 100) clearTimeout(longPressTimerRef.current);
  }
  function cancelLongPress() { clearTimeout(longPressTimerRef.current); }
  function consumeLongPressClick() {
    if (!longPressFiredRef.current) return false;
    longPressFiredRef.current = false;
    return true;
  }
  function openItemMenu(item, e) {
    e.preventDefault(); // suppress the browser's own menu (Android long-press fires this too)
    if (multiSelectMode) return;
    clearTimeout(longPressTimerRef.current);
    setCtxMenu(prev => prev || { item, x: e.clientX, y: e.clientY });
  }
  function copyItemLink(item) {
    const done = () => showToast("Link copied");
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(item.url).then(done, () => showToast("Couldn't copy link"));
    else showToast("Couldn't copy link");
  }
  function scrollListToTop() {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    listRef.current?.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  }
  function toggleSelectUrl(url) {
    setSelectedUrls(prev => { const n = new Set(prev); n.has(url) ? n.delete(url) : n.add(url); return n; });
  }
  function cancelMultiSelect() { setMultiSelectMode(false); setSelectedUrls(new Set()); }
  function startMultiSelectWith(url) { setMultiSelectMode(true); setSelectedUrls(new Set([url])); }
  function handleBulkMarkRead() {
    const urls = [...selectedUrls];
    urls.forEach(u => handleMarkRead(u));
    showToast(`✓ Marked ${urls.length} as read`);
    cancelMultiSelect();
  }
  async function handleBulkSave() {
    const items = baseItems.filter(i => selectedUrls.has(i.url) && !savedUrls.has(i.url));
    await Promise.all(items.map(item => handleSaveItem(item)));
    showToast(`✓ Saved ${items.length}`);
    cancelMultiSelect();
  }

  function handleMarkAllRead() {
    if (markingAllRead) return; // ignore double-fire while previous call is in flight
    const urlsToMark = baseItems.map(i => i.url).filter(u => !readUrls.has(u));
    if (urlsToMark.length === 0) return;
    setMarkingAllRead(true);
    setReadUrls(prev => new Set([...prev, ...urlsToMark]));
    scheduleReadPersist();
    showToast(`✓ Marked ${urlsToMark.length} as read`);
    track("mark_all_read", { count: urlsToMark.length });
    markAllRead(user.id, urlsToMark)
      .catch(() => {
        setReadUrls(prev => {
          const next = new Set(prev);
          urlsToMark.forEach(u => next.delete(u));
          return next;
        });
        scheduleReadPersist();
      })
      .finally(() => setMarkingAllRead(false));
  }

  async function handleQuickAddFeed(url, name) {
    try {
      await handleAdd({ url, type: "rss", name });
      showToast(`✓ Added ${name}`);
    } catch (err) {
      showToast(`Failed: ${err.message}`);
    }
  }

  function handleSaveItem(item) {
    if (savedUrls.has(item.url)) {
      const removedItem = savedItems.find(i => i.url === item.url);
      setSavedUrls(prev => { const next = new Set(prev); next.delete(item.url); return next; });
      setSavedItems(prev => prev.filter(i => i.url !== item.url));
      showToast("Removed from Saved");
      unsaveArticleOffline(item.url).catch(() => {});
      unsaveItem(user.id, item.url).catch(() => {
        setSavedUrls(prev => { const next = new Set(prev); next.add(item.url); return next; });
        setSavedItems(prev => prev.some(i => i.url === item.url) ? prev : [removedItem || item, ...prev]);
      });
    } else {
      setSavedUrls(prev => { const next = new Set(prev); next.add(item.url); return next; });
      setSavedItems(prev => [{ url: item.url, title: item.title, source: item.source, summary: item.description || item.summary || null, image: item.image || null, saved_at: new Date().toISOString() }, ...prev]);
      showToast("Saved");
      if (!item.isPodcast) saveArticleOffline(item.url).catch(() => {}); // keep the text on-device
      saveItem(user.id, { ...item }).catch(() => {
        setSavedUrls(prev => { const next = new Set(prev); next.delete(item.url); return next; });
        setSavedItems(prev => prev.filter(i => i.url !== item.url));
      });
    }
  }

  // Builds the "up next" queue from other episodes of the same show already
  // loaded in allItems, in the order they appear below this one in the list.
  function handlePlayPodcast(item) {
    if (!onPlayPodcast) return;
    const showEpisodes = allItems.filter(i => i.isPodcast && i.feedId === item.feedId);
    const idx = showEpisodes.findIndex(i => i.url === item.url);
    onPlayPodcast(item, idx >= 0 ? showEpisodes.slice(idx + 1) : []);
  }

  // Used by ContentViewer's onSave/onUnsave — keeps savedUrls AND savedItems in sync
  function handleViewerSave(item) {
    if (!item.isPodcast) saveArticleOffline(item.url).catch(() => {});
    saveItem(user.id, item).catch(() => {});
    setSavedUrls(prev => { const n = new Set(prev); n.add(item.url); return n; });
    setSavedItems(prev => prev.some(i => i.url === item.url) ? prev : [{
      url: item.url, title: item.title, source: item.source,
      image: item.image || null,
      summary: item.description || item.summary || null,
      saved_at: new Date().toISOString(),
    }, ...prev]);
  }
  function handleViewerUnsave(url) {
    unsaveArticleOffline(url).catch(() => {});
    unsaveItem(user.id, url).catch(() => {});
    setSavedUrls(prev => { const n = new Set(prev); n.delete(url); return n; });
    setSavedItems(prev => prev.filter(i => i.url !== url));
  }

  async function handleSaveForLater({ url, type }) {
    // Fetch article metadata then save as read-later
    let item = { url, type: "article", title: url, source: new URL(url).hostname };
    try {
      const { fetchArticleContent } = await import("../lib/fetchers");
      const content = await fetchArticleContent(url);
      item = { url, type: "article", title: content.title || url, source: new URL(url).hostname, description: content.description, image: content.image };
    } catch { /* use fallback */ }
    showToast("🔖 Saved");
    saveArticleOffline(url).catch(() => {});
    addReadLater(user.id, item).catch(() => {
      showToast("Failed to save — try again");
    });
  }

  function handleReadLater(item) {
    showToast("🔖 Saved");
    track("article_saved_for_later", { source: item.source });
    if (!item.isPodcast) saveArticleOffline(item.url).catch(() => {});
    addReadLater(user.id, { ...item }).catch(() => {
      showToast("Failed to save — try again");
    });
  }

  function showToast(msg) {
    clearTimeout(toastTimerRef.current);
    setToast(msg);
    toastTimerRef.current = setTimeout(() => setToast(null), 2000);
  }

  function toggleViewMode(mode) { setViewMode(mode); lsSet(isMobile ? "fb-viewmode-mobile" : "fb-viewmode", mode); }

  function updateDisplayPref(key, val) {
    setDisplayPrefs(p => ({ ...p, [key]: val }));
    lsSet(DISPLAY_PREF_KEYS[key], String(val));
  }

  useEffect(() => {
    if (!viewMenuOpen) return;
    const h = e => { if (viewMenuRef.current && !viewMenuRef.current.contains(e.target)) setViewMenuOpen(false); };
    document.addEventListener("mousedown", h);
    document.addEventListener("touchstart", h);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("touchstart", h); };
  }, [viewMenuOpen]);

  useEffect(() => {
    if (!sourceDropOpen) return;
    const h = e => { if (sourceDropRef.current && !sourceDropRef.current.contains(e.target)) setSourceDropOpen(false); };
    document.addEventListener("mousedown", h);
    document.addEventListener("touchstart", h);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("touchstart", h); };
  }, [sourceDropOpen]);

  useEffect(() => {
    if (!errorPopoverOpen) return;
    const h = e => { if (errorPopoverRef.current && !errorPopoverRef.current.contains(e.target)) setErrorPopoverOpen(false); };
    document.addEventListener("mousedown", h);
    document.addEventListener("touchstart", h);
    return () => { document.removeEventListener("mousedown", h); document.removeEventListener("touchstart", h); };
  }, [errorPopoverOpen]);

  // activeSource only has meaning inside plain Inbox — reset it on every filterMode
  // change so a feed picked there doesn't leak an intersection filter into Folder/
  // Smart/Feed/YouTube views (InboxPage is reused across filterModes, never remounted)
  useEffect(() => {
    setPickerDismissed(false);
    setActiveSource("all");
  }, [filterMode]);

  const feedPickerVisible = filterMode === "all" && readFilter === "all" && activeSource === "all" && !pickerDismissed && !searchOpen && !searchResult;

  const pickerUnreadCounts = useMemo(() => {
    const counts = {};
    allItems.forEach(item => {
      if (!readUrls.has(item.url) && item.feedId) {
        counts[item.feedId] = (counts[item.feedId] || 0) + 1;
      }
    });
    return counts;
  }, [allItems, readUrls]);

  const activeFeedName = filterMode === "today"       ? "Today"
    : filterMode === "unread"     ? "Unread"
    : filterMode === "catch-up"   ? "Catch up"
    : filterMode === "smart"      ? (smartFeedDef?.name || "Smart Feed")
    : filterMode === "feed"       ? (feedDef?.name || "Feed")
    : filterMode === "folder"     ? (folderDef?.name || "Folder")
    : filterMode === "youtube-all" ? "YouTube Channels"
    : feedPickerVisible ? "Feeds"
    : activeSource === "all" && readFilter === "unread" ? "Unread"
    : activeSource === "all" && readFilter === "saved" ? "Saved"
    : activeSource === "all" ? "All Items"
    : feeds.find((f) => f.id === activeSource)?.name || "Feed";

  const showPickerBack = filterMode === "all" && (activeSource !== "all" || (readFilter === "all" && pickerDismissed));
  const showFeedPicker = feedPickerVisible && feeds.length > 0;

  const unreadCount = useMemo(() => allItems.filter(i => !readUrls.has(i.url)).length, [allItems, readUrls]);

  // Report total unread count to parent (for sidebar badge)
  useEffect(() => {
    onUnreadCount?.(unreadCount);
  }, [unreadCount]);

  // Report per-feed unread counts to parent (for sidebar feed tree)
  useEffect(() => {
    if (!onFeedUnreadCounts) return;
    const counts = {};
    allItems.forEach(item => {
      if (!readUrls.has(item.url) && item.feedId) {
        counts[item.feedId] = (counts[item.feedId] || 0) + 1;
      }
    });
    onFeedUnreadCounts(counts);
  }, [unreadCount, allItems.length]);

  // Report feed error count to parent (for Sources badge)
  useEffect(() => {
    onFeedErrors?.(Object.keys(feedErrors).length);
  }, [feedErrors]);


  // Refresh saved items from Supabase whenever the saved filter is activated
  useEffect(() => {
    if (readFilter !== "saved" || !user) return;
    getSaved(user.id).then(items => {
      setSavedUrls(new Set(items.map(i => i.url)));
      setSavedItems(items);
    }).catch(() => {});
  }, [readFilter, user?.id]);

  // ── Auto-mark-read on scroll ─────────────────────────────
  // Mark an item as read once its bottom edge has scrolled above the
  // top of the list container (i.e. the user has fully scrolled past it).
  //
  // Design: one stable IntersectionObserver for the component's lifetime.
  // All mutable values (handleMarkRead, autoMarkRead) are accessed via refs
  // so the callback never closes over stale data.
  useEffect(() => { autoMarkReadRef.current = autoMarkRead; }, [autoMarkRead]);

  const observerRef = useRef(null);

  // Create the observer once after the list mounts. root=listRef.current is
  // stable — React reuses the same DOM node for the lifetime of InboxPage.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const obs = new IntersectionObserver(entries => {
      if (!autoMarkReadRef.current) return;
      // Guard: only fire during/shortly after a real scroll event.
      // Layout shifts (items disappearing when marked read) also trigger
      // IntersectionObserver, which causes a cascade of all items being
      // marked read. Scroll events don't fire during layout shifts.
      if (Date.now() - lastScrollRef.current > 1200) return;
      entries.forEach(entry => {
        // Only fire when the item's bottom has scrolled above the container top
        if (!entry.isIntersecting && entry.boundingClientRect.bottom < (entry.rootBounds?.top ?? 0)) {
          const url = entry.target.dataset.url;
          if (url && !readUrlsRef.current.has(url)) markReadFnRef.current?.(url);
        }
      });
    }, { root: list, threshold: 0 });
    observerRef.current = obs;
    return () => obs.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Register items with the observer whenever the list content changes.
  // observe() on an already-observed element is a no-op, so this is safe.
  useEffect(() => {
    const obs = observerRef.current;
    const list = listRef.current;
    if (!obs || !list) return;
    list.querySelectorAll("[data-url]").forEach(el => obs.observe(el));
  }, [baseItems, displayedCount, autoMarkRead]);

  // ── Pull-to-refresh (mobile) ─────────────────────────────
  function handlePTRStart(e) {
    if (!isMobile) return;
    const el = pullRef.current;
    if (!el || (el.scrollTop || 0) > 0) return;
    pullStartY.current = e.touches[0].clientY;
    setIsPulling(true);
  }
  function handlePTRMove(e) {
    if (!isMobile || pullStartY.current === null) return;
    const dy = e.touches[0].clientY - pullStartY.current;
    if (dy > 0) {
      e.preventDefault();
      setPullY(Math.min(dy * 0.4, 72)); // dampen pull
    }
  }
  async function handlePTREnd() {
    if (!isMobile) return;
    setIsPulling(false);
    if (pullY > 55) {
      setRefreshing(true);
      setPullY(44); // snap to loading position
      await fetchAllRef.current?.(true);
      setRefreshing(false);
    }
    setPullY(0);
    pullStartY.current = null;
  }

  // Keep the ref current every render so FeedItemRow's stable callbacks
  // always call through to the latest version of each handler.
  handlersRef.current.openByIdx        = openByIdx;
  handlersRef.current.indexOfUrl       = (url) => baseItems.findIndex(b => b.url === url);
  handlersRef.current.toggleSelectUrl  = toggleSelectUrl;
  handlersRef.current.handleSaveItem   = handleSaveItem;
  handlersRef.current.handleReadLater  = handleReadLater;
  handlersRef.current.handleMarkRead   = handleMarkRead;
  handlersRef.current.handleMarkUnread = handleMarkUnread;
  handlersRef.current.startLongPress   = startLongPress;
  handlersRef.current.cancelLongPress  = cancelLongPress;
  handlersRef.current.moveLongPress    = moveLongPress;
  handlersRef.current.consumeLongPressClick = consumeLongPressClick;
  handlersRef.current.openItemMenu     = openItemMenu;
  handlersRef.current.setCursorIdx     = setCursorIdx;
  handlersRef.current.handlePlayPodcast = handlePlayPodcast;

  return (
    <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>


      {/* ── Article list ── */}
      <div style={{ flex: !isMobile && openItem ? (threePane ? "0 0 400px" : `0 0 ${isTablet ? 280 : 420}px`) : 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden", background: T.bg, transition: "flex .2s ease", ...(!isMobile && openItem ? { borderRight: `1px solid ${T.border}` } : {}) }}>

        {/* Header — large title + quiet icon actions. Tapping the empty header or the title jumps to the top. */}
        <div
          onClick={e => {
            const t = e.target;
            if (t.closest("button,a,input,select,textarea,[role=button],[role=menu]")) return;
            if (t === e.currentTarget || t.closest("[data-scroll-top]")) scrollListToTop();
          }}
          style={{ padding: isMobile ? "calc(env(safe-area-inset-top, 0px) + 40px) 12px 4px 16px" : (threePane ? "20px 16px 4px" : "32px max(20px, calc((100% - 720px) / 2)) 4px"), background: T.bg, display: "flex", alignItems: "flex-start", gap: isMobile ? 2 : 4, flexShrink: 0, flexWrap: threePane ? "wrap" : "nowrap", minWidth: 0 }}>

          {/* Title + unread badge + error badge — hidden when desktop search open */}
          {(!searchOpen || isMobile) && (
            <div style={{ display: "flex", alignItems: "flex-start", gap: 8, flexShrink: 1, minWidth: 0, overflow: "hidden", paddingTop: 2 }}>
              {showPickerBack && (
                <button
                  onClick={() => { setActiveSource("all"); setPickerDismissed(false); }}
                  aria-label="Back to feeds"
                  style={{
                    display: "flex", alignItems: "center", justifyContent: "center",
                    width: 28, height: 28, marginLeft: -6, padding: 0, borderRadius: 8,
                    border: "none", background: "none", cursor: "pointer",
                    color: T.textTertiary, flexShrink: 0, transition: "color .12s",
                  }}
                  onMouseEnter={e => { e.currentTarget.style.color = T.text; }}
                  onMouseLeave={e => { e.currentTarget.style.color = T.textTertiary; }}
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10 3L5 8l5 5"/></svg>
                </button>
              )}
              <div data-scroll-top style={{ minWidth: 0, display: "flex", flexDirection: "column" }}>
                <div style={{ fontSize: isMobile && activeSource !== "all" ? 28 : threePane ? 24 : 36, fontWeight: 600, lineHeight: 1.1, color: T.text, letterSpacing: "-0.02em", overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
                  {activeFeedName}
                </div>
                {unreadCount > 0 && (
                  <button
                    onClick={markAboveRead}
                    title="Tap to mark scrolled-past items as read"
                    aria-label="Mark scrolled-past items as read"
                    style={{ fontSize: 15, fontWeight: 400, background: "none", color: T.textTertiary, padding: 0, marginTop: 4, border: "none", cursor: "pointer", fontFamily: "inherit", textAlign: "left", WebkitTapHighlightColor: "transparent" }}
                  >
                    {unreadCount} unread{activeSource === "all" && filterMode === "all" && feeds.length > 1 ? ` across ${feeds.length} feeds` : ""}
                  </button>
                )}
              </div>
              {/* Red ! error badge with popover */}
              {Object.keys(feedErrors).length > 0 && (
                <div ref={errorPopoverRef} style={{ position: "relative", flexShrink: 0 }}>
                  <button
                    onClick={() => setErrorPopoverOpen(v => !v)}
                    title={`${Object.keys(feedErrors).length} feed error${Object.keys(feedErrors).length > 1 ? "s" : ""} — click for details`}
                    style={{
                      width: 17, height: 17, borderRadius: "50%", border: "none",
                      background: T.danger, color: T.dangerText, cursor: "pointer",
                      fontSize: 10, fontWeight: 700, fontFamily: "inherit",
                      display: "flex", alignItems: "center", justifyContent: "center",
                      flexShrink: 0,
                    }}
                  >!</button>
                  {errorPopoverOpen && (
                    <div style={{
                      position: "absolute", top: "calc(100% + 8px)", left: 0,
                      background: T.card, border: `1px solid ${T.border}`,
                      borderRadius: 10, boxShadow: "0 8px 24px rgba(0,0,0,.2)",
                      zIndex: 950, minWidth: 230, overflow: "hidden",
                      animation: "fadeIn .12s ease",
                    }}>
                      <div style={{ padding: "8px 12px 4px", fontSize: 10, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".08em", color: T.textTertiary }}>
                        Failed Feeds
                      </div>
                      {feeds.filter(f => feedErrors[f.id]).map(feed => (
                        <div key={feed.id} style={{ padding: "5px 12px", display: "flex", alignItems: "center", gap: 8 }}>
                          <span style={{ flex: 1, fontSize: 12, color: T.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {feed.name || feed.url}
                          </span>
                          <button
                            onClick={() => { handleRetryFeed(feed); setErrorPopoverOpen(false); }}
                            style={{ background: T.accentSurface, color: T.accent, border: "none", borderRadius: 6, padding: "3px 8px", fontSize: 11, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", flexShrink: 0 }}
                          >Retry</button>
                        </div>
                      ))}
                      <div style={{ borderTop: `1px solid ${T.border}`, margin: "4px 0 0" }}>
                        <button
                          onClick={() => { feeds.filter(f => feedErrors[f.id]).forEach(f => handleRetryFeed(f)); setErrorPopoverOpen(false); }}
                          style={{ width: "100%", background: "transparent", color: T.textSecondary, border: "none", padding: "7px 12px", fontSize: 11, cursor: "pointer", fontFamily: "inherit", textAlign: "center" }}
                        >Retry all</button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Source filter dropdown — only in inbox mode with multiple feeds, desktop only */}
          {!searchOpen && !isMobile && filterMode === "all" && feeds.length > 1 && (
            <div ref={sourceDropRef} style={{ position: "relative", flexShrink: 0 }}>
              <button onClick={() => setSourceDropOpen(v => !v)}
                aria-haspopup="listbox"
                aria-expanded={sourceDropOpen}
                aria-label={`Filter by source: ${activeSource === "all" ? "All sources" : feeds.find(f => f.id === activeSource)?.name || "Source"}`}
                style={{
                display: "flex", alignItems: "center", gap: 5,
                padding: "4px 10px 4px 10px", borderRadius: 20,
                border: `1px solid ${activeSource !== "all" ? T.accent : "transparent"}`,
                background: activeSource !== "all" ? T.accentSurface : T.surface,
                color: activeSource !== "all" ? T.accent : T.textSecondary,
                cursor: "pointer", fontSize: 12, fontWeight: 500, fontFamily: "inherit",
                transition: "background .12s, color .12s, border-color .12s", whiteSpace: "nowrap",
              }}>
                <svg width="11" height="11" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M2 4h12M4 8h8M6 12h4"/></svg>
                {activeSource === "all" ? "All sources" : feeds.find(f => f.id === activeSource)?.name || "Source"}
                <svg width="9" height="9" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M2 3.5l3 3 3-3"/></svg>
              </button>
              {sourceDropOpen && (
                <div role="listbox" aria-label="Filter by source" style={{
                  position: "absolute", top: "calc(100% + 6px)", left: 0,
                  background: T.card, border: `1px solid ${T.border}`,
                  borderRadius: 12, boxShadow: "0 8px 24px rgba(0,0,0,.18)",
                  zIndex: 900, minWidth: 200, maxHeight: 320, overflowY: "auto",
                  padding: "4px 0", animation: "fadeIn .12s ease",
                }}>
                  {[{ id: "all", name: "All sources" }, ...feeds].map(f => (
                    <button key={f.id} role="option" aria-selected={activeSource === f.id} onClick={() => { setActiveSource(f.id); setPickerDismissed(true); setSourceDropOpen(false); }} style={{
                      display: "flex", alignItems: "center", gap: 8, width: "100%",
                      padding: "7px 14px", background: activeSource === f.id ? T.accentSurface : "none",
                      border: "none", cursor: "pointer", fontFamily: "inherit", textAlign: "left",
                      fontSize: 13, color: activeSource === f.id ? T.accent : T.text,
                      fontWeight: activeSource === f.id ? 600 : 400, transition: "background .1s",
                    }}
                      onMouseEnter={e => { if (activeSource !== f.id) e.currentTarget.style.background = T.surface2; }}
                      onMouseLeave={e => { if (activeSource !== f.id) e.currentTarget.style.background = "none"; }}
                    >
                      {f.id === "all" ? "📥 All sources" : f.name || new URL(f.url).hostname}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Spacer — pushes controls right when title is visible */}
          {(!searchOpen || isMobile) && <div style={{ flex: 1 }} />}

          {/* Mark all read — desktop only; moved to bottom bar on mobile */}
          {unreadCount > 0 && !searchOpen && !isMobile && (
            <button onClick={handleMarkAllRead} disabled={markingAllRead} title="Mark all as read" aria-label="Mark all as read"
              style={{
                background: "transparent", border: "none", borderRadius: 8,
                width: 44, height: 44, cursor: markingAllRead ? "default" : "pointer", flexShrink: 0,
                display: "flex", alignItems: "center", justifyContent: "center",
                color: T.textTertiary, transition: "background .15s, color .15s",
              }}
              onMouseEnter={e => { e.currentTarget.style.background = T.surface; e.currentTarget.style.color = T.accent; }}
              onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = T.textTertiary; }}
            >
              <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M1 9l4 4 10-10"/><path d="M1 5l4 4 10-10" strokeOpacity=".3"/>
              </svg>
            </button>
          )}

          {/* Search input — desktop only (mobile uses overlay below) */}
          {searchOpen && !isMobile && (
            <SearchBar ref={searchBarRef} onSelectResult={(item) => { setSearchResult(item); setSearchOpen(false); setLiveSearch(""); }} onLiveSearch={setLiveSearch} onClose={() => { setLiveSearch(""); setSearchOpen(false); }} allItems={allItems} />
          )}

          {/* Search icon toggle — desktop only */}
          {!isMobile && (
            <button
              onClick={() => { const next = !searchOpen; setSearchOpen(next); if (next) setTimeout(() => searchBarRef.current?.focusInput?.(), 50); else setLiveSearch(""); }}
              title="Search"
              aria-label="Search"
              style={{
                background: "transparent", border: "none", borderRadius: 10,
                width: 44, height: 44, cursor: "pointer", flexShrink: 0,
                display: "flex", alignItems: "center", justifyContent: "center",
                color: searchOpen ? T.accent : T.textTertiary, transition: "background .15s, color .15s",
              }}
              onMouseEnter={e => { if (!searchOpen) { e.currentTarget.style.background = T.surface; e.currentTarget.style.color = T.text; } }}
              onMouseLeave={e => { if (!searchOpen) { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = T.textTertiary; } }}
            >
              <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
                <circle cx="6.5" cy="6.5" r="4.5"/><path d="M10 10l3.5 3.5"/>
              </svg>
            </button>
          )}


          {/* Refresh button — desktop only; mobile uses pull-to-refresh */}
          {!isMobile && <button onClick={handleRefreshAll} title={lastRefresh ? `Last refreshed ${Math.round((Date.now()-lastRefresh)/60000)}m ago` : "Refresh feeds"} aria-label={lastRefresh ? `Last refreshed ${Math.round((Date.now()-lastRefresh)/60000)} minutes ago` : "Refresh feeds"} style={{
            background: "transparent", border: "none", borderRadius: 8,
            width: 44, height: 44, cursor: "pointer", flexShrink: 0,
            display: "flex", alignItems: "center", justifyContent: "center",
            color: T.textTertiary, transition: "background .15s, color .15s",
          }}
            onMouseEnter={e => { e.currentTarget.style.background = T.surface; e.currentTarget.style.color = T.accent; }}
            onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = T.textTertiary; }}
          >
            <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
              <path d="M13.5 8A5.5 5.5 0 1 1 8 2.5"/><path d="M13.5 2.5v3.5h-3.5"/>
            </svg>
          </button>}

          {/* View options — desktop only */}
          {!isMobile && <div ref={viewMenuRef} style={{ position: "relative", flexShrink: 0 }}>
            <button
              onClick={() => setViewMenuOpen(v => !v)}
              title="View options"
              aria-label="View options"
              style={{
                width: 44, height: 44, borderRadius: 8, border: "none",
                background: "transparent",
                color: viewMenuOpen ? T.text : T.textTertiary,
                cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                transition: "background .15s, color .15s",
              }}
              onMouseEnter={e => { if (!viewMenuOpen) { e.currentTarget.style.background = T.surface; e.currentTarget.style.color = T.text; } }}
              onMouseLeave={e => { if (!viewMenuOpen) { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = T.textTertiary; } }}
            >
              {viewMode === "card"
                ? <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="1" width="6" height="6" rx="1.5"/><rect x="9" y="1" width="6" height="6" rx="1.5"/><rect x="1" y="9" width="6" height="6" rx="1.5"/><rect x="9" y="9" width="6" height="6" rx="1.5"/></svg>
                  : <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M2 4h12M2 8h12M2 12h12"/></svg>
              }
            </button>
            {viewMenuOpen && (
              <div style={{
                position: "absolute", top: "calc(100% + 6px)", right: 0,
                background: T.card, border: `1px solid ${T.border}`,
                borderRadius: 12, boxShadow: "0 8px 24px rgba(0,0,0,.18)",
                zIndex: 900, minWidth: 160, overflow: "hidden",
                animation: "fadeIn .12s ease",
              }}>
                <div style={{ padding: "10px 12px 6px" }}>
                  <div style={{ fontSize: 10, fontWeight: 600, color: T.textTertiary, textTransform: "uppercase", letterSpacing: ".08em", marginBottom: 6 }}>Layout</div>
                  <div style={{ display: "flex", gap: 4 }}>
                    {[{ mode: "list", label: "List", icon: <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M2 4h12M2 8h12M2 12h12"/></svg> },
                      { mode: "card", label: "Cards", icon: <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="1" width="6" height="6" rx="1.5"/><rect x="9" y="1" width="6" height="6" rx="1.5"/><rect x="1" y="9" width="6" height="6" rx="1.5"/><rect x="9" y="9" width="6" height="6" rx="1.5"/></svg> }
                    ].map(({ mode, label, icon }) => (
                      <button key={mode} onClick={() => toggleViewMode(mode)} aria-pressed={viewMode === mode} style={{
                        flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 5,
                        padding: "6px 8px", borderRadius: 8, border: "none",
                        background: viewMode === mode ? T.accentSurface : T.surface,
                        color: viewMode === mode ? T.accent : T.textSecondary,
                        cursor: "pointer", fontSize: 12, fontWeight: viewMode === mode ? 600 : 400,
                        fontFamily: "inherit", transition: "background .12s, color .12s",
                      }}>{icon}{label}</button>
                    ))}
                  </div>
                </div>
                <div style={{ padding: "6px 12px 10px" }}>
                  <div style={{ fontSize: 10, fontWeight: 600, color: T.textTertiary, textTransform: "uppercase", letterSpacing: ".08em", marginBottom: 6 }}>Size</div>
                  <div style={{ display: "flex", gap: 4 }}>
                    {[{ size: "sm", label: "S", name: "Small" }, { size: "md", label: "M", name: "Medium" }, { size: "lg", label: "L", name: "Large" }].map(({ size, label, name }) => (
                      <button key={size} onClick={() => { setCardSize(size); lsSet("fb-cardsize", size); }} aria-label={`${name} card size`} aria-pressed={cardSize === size} style={{
                        flex: 1, padding: "5px 0", borderRadius: 8, border: "none",
                        background: cardSize === size ? T.accentSurface : T.surface,
                        color: cardSize === size ? T.accent : T.textSecondary,
                        cursor: "pointer", fontSize: 12, fontWeight: cardSize === size ? 700 : 400,
                        fontFamily: "inherit", transition: "background .12s, color .12s",
                      }}>{label}</button>
                    ))}
                  </div>
                </div>
                <div style={{ padding: "6px 12px 10px", borderTop: `1px solid ${T.border}` }}>
                  {[["Sort", sortOrder, v => { setSortOrder(v); lsSet("fb-sort-order", v); }, SORT_OPTIONS],
                    ["Group by", groupBy, v => { setGroupBy(v); lsSet("fb-group-by", v); }, GROUP_OPTIONS],
                    ["Font", displayPrefs.fontStyle, v => updateDisplayPref("fontStyle", v), FONT_OPTIONS],
                  ].map(([label, value, onChange, options]) => (
                    <div key={label} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 8 }}>
                      <span style={{ fontSize: 12, color: T.textSecondary }}>{label}</span>
                      <select value={value} onChange={e => onChange(e.target.value)} aria-label={label} style={{
                        fontSize: 12, padding: "4px 6px", borderRadius: 8,
                        border: `1px solid ${T.border}`, background: T.surface,
                        color: T.text, fontFamily: "inherit", cursor: "pointer",
                      }}>
                        {options.map(([val, name]) => <option key={val} value={val}>{name}</option>)}
                      </select>
                    </div>
                  ))}
                  {[["Favicons", displayPrefs.showFavicons, v => updateDisplayPref("showFavicons", v), false],
                    ["Grayscale favicons", displayPrefs.faviconGrayscale, v => updateDisplayPref("faviconGrayscale", v), !displayPrefs.showFavicons],
                    ["Dim archived", displayPrefs.dimRead, v => updateDisplayPref("dimRead", v), false],
                  ].map(([label, checked, onChange, disabled]) => (
                    <div key={label} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 10 }}>
                      <span style={{ fontSize: 12, color: disabled ? T.textTertiary : T.textSecondary }}>{label}</span>
                      <Toggle checked={checked} onChange={onChange} T={T} disabled={disabled} />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>}

          {/* Mobile icon cluster — Feeds · Search · Display */}
          {isMobile && (<>
            <button onClick={() => window.dispatchEvent(new CustomEvent("fb-open-feeds"))}
              aria-label="Feeds"
              style={{ display:"flex", alignItems:"center", justifyContent:"center", width:44, height:44, border:"none", background:"transparent", borderRadius:8, cursor:"pointer", color:T.textSecondary, flexShrink:0, WebkitTapHighlightColor:"transparent" }}
              onTouchStart={e => { e.currentTarget.style.opacity="0.5"; }} onTouchEnd={e => { e.currentTarget.style.opacity="1"; }} onTouchCancel={e => { e.currentTarget.style.opacity="1"; }}
            >
              <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M2 4h12M2 8h12M2 11.5h8"/></svg>
            </button>
            <button onClick={() => setSearchOpen(true)}
              aria-label="Search"
              style={{ display:"flex", alignItems:"center", justifyContent:"center", width:44, height:44, border:"none", background:"transparent", borderRadius:8, cursor:"pointer", color:T.textSecondary, flexShrink:0, WebkitTapHighlightColor:"transparent" }}
              onTouchStart={e => { e.currentTarget.style.opacity="0.5"; }} onTouchEnd={e => { e.currentTarget.style.opacity="1"; }} onTouchCancel={e => { e.currentTarget.style.opacity="1"; }}
            >
              <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><circle cx="6.5" cy="6.5" r="4.5"/><path d="M10 10l3.5 3.5"/></svg>
            </button>
            <button onClick={() => setShowDisplaySheet(true)}
              aria-label="Display settings"
              style={{ display:"flex", alignItems:"center", justifyContent:"center", width:44, height:44, border:"none", background:"transparent", borderRadius:8, cursor:"pointer", color:T.textSecondary, flexShrink:0, WebkitTapHighlightColor:"transparent" }}
              onTouchStart={e => { e.currentTarget.style.opacity="0.5"; }} onTouchEnd={e => { e.currentTarget.style.opacity="1"; }} onTouchCancel={e => { e.currentTarget.style.opacity="1"; }}
            >
              <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M2 4h12M4 8h8M6 12h4"/></svg>
            </button>
          </>)}

          <button
            onClick={() => setShowAdd(true)}
            title="Add feed or article"
            aria-label="Add feed or article"
            style={{
              display:"flex", alignItems:"center", justifyContent:"center",
              width: 44, height: 44, background: "transparent", color: T.accent,
              border:"none", borderRadius:8, cursor:"pointer",
              fontFamily:"inherit", flexShrink:0, WebkitTapHighlightColor:"transparent",
              transition:"opacity .12s",
            }}
            onMouseEnter={e => e.currentTarget.style.opacity = ".7"}
            onMouseLeave={e => e.currentTarget.style.opacity = "1"}
          >
            <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
              <line x1="8" y1="2" x2="8" y2="14"/>
              <line x1="2" y1="8" x2="14" y2="8"/>
            </svg>
          </button>
        </div>

        {/* Filter tabs */}
        {filterMode !== "unread" && !(searchOpen && !isMobile) && (
          <div style={{ padding: isMobile ? "4px 16px 2px" : "4px max(20px, calc((100% - 720px) / 2)) 2px", flexShrink: 0, background: T.bg }}>
            <div role="tablist" aria-label="Filter articles" style={{ display: "inline-flex", padding: 2, gap: 2, borderRadius: 999, background: T.surface2 }}>
              {[{ label: "Unread", val: "unread" }, { label: "Saved", val: "saved" }, { label: "All", val: "all" }].map(({ label, val }) => (
                <button key={label} role="tab" aria-selected={readFilter === val} onClick={() => setReadFilter(val)} style={{
                  height: 24, padding: "0 12px", border: "none", borderRadius: 999,
                  background: readFilter === val ? T.card : "transparent",
                  boxShadow: readFilter === val ? "0 1px 2px rgba(0,0,0,.1)" : "none",
                  color: readFilter === val ? T.text : T.textTertiary,
                  fontWeight: 600, fontSize: 12, letterSpacing: ".01em", lineHeight: 1,
                  cursor: "pointer", fontFamily: "inherit", WebkitTapHighlightColor: "transparent",
                  transition: "background .12s, color .12s",
                }}>{label}</button>
              ))}
            </div>
          </div>
        )}

        {/* Article list / grid */}
        <div
          ref={el => { listRef.current = el; pullRef.current = el; }}
          onTouchStart={isMobile ? handlePTRStart : undefined}
          onTouchMove={isMobile ? handlePTRMove : undefined}
          onTouchEnd={isMobile ? handlePTREnd : undefined}
          onScroll={e => {
            lastScrollRef.current = Date.now();
            const el = e.currentTarget;
            const away = el.scrollTop >= 40;
            setScrolledAway(prev => prev === away ? prev : away);
            if (!away && newItemUrlsRef.current.size > 0) { newItemUrlsRef.current = new Set(); setNewArticleCount(0); }
            if (scrollSaveTimer.current) clearTimeout(scrollSaveTimer.current);
            scrollSaveTimer.current = setTimeout(() => sessionStorage.setItem(scrollKey, el.scrollTop), 150);
            if (isMobile) {
              const top = el.scrollTop;
              const delta = top - (el._lastTop ?? top);
              el._lastTop = top;
              if (top < 80) { el._acc = 0; window.dispatchEvent(new CustomEvent("fb-nav-dir", { detail: "up" })); }
              else if (Math.abs(delta) >= 1) {
                el._acc = (el._acc ?? 0) + delta;
                if (el._acc > 60) { el._acc = 0; window.dispatchEvent(new CustomEvent("fb-nav-dir", { detail: "down" })); }
                else if (el._acc < -60) { el._acc = 0; window.dispatchEvent(new CustomEvent("fb-nav-dir", { detail: "up" })); }
              }
            }
            if (el.scrollHeight - el.scrollTop - el.clientHeight < 300) {
              setDisplayedCount(c => c < baseItems.length ? Math.min(c + 40, baseItems.length) : c);
            }
          }}
          style={{ flex: 1, overflowY: "auto", padding: viewMode === "card" ? (isMobile ? "8px 8px 12px" : "14px max(14px, calc((100% - 720px) / 2))") : (isMobile ? "0" : "12px max(14px, calc((100% - 720px) / 2)) 24px"), paddingBottom: isMobile ? "calc(80px + env(safe-area-inset-bottom, 16px))" : undefined, WebkitOverflowScrolling: "touch" }}>
          {/* Pull-to-refresh indicator */}
          {isMobile && (pullY > 0 || refreshing) && (
            <div style={{
              display:"flex", justifyContent:"center", alignItems:"center",
              height: refreshing ? 48 : pullY,
              overflow:"hidden",
              transition: refreshing ? "height .15s ease" : "none",
              flexShrink: 0,
            }}>
              <svg width="26" height="26" viewBox="0 0 26 26" fill="none"
                style={{ animation: refreshing ? "spin .75s linear infinite" : "none" }}>
                <circle cx="13" cy="13" r="10" stroke={T.border} strokeWidth="2.2"/>
                <path d="M13 3a10 10 0 0 1 10 10" stroke={T.accent} strokeWidth="2.5" strokeLinecap="round"
                  style={{ transformOrigin:"13px 13px", transform: !refreshing ? `rotate(${(pullY/72)*300}deg)` : undefined }}/>
              </svg>
            </div>
          )}

          {/* "N new" pill — sticky, only while scrolled below items that arrived above the reading position */}
          {newArticleCount > 0 && scrolledAway && !loadingItems && (
            <div style={{ position: "sticky", top: 10, height: 0, zIndex: 20, display: "flex", justifyContent: "center", pointerEvents: "none" }}>
              <button
                onClick={() => { newItemUrlsRef.current = new Set(); setNewArticleCount(0); scrollListToTop(); }}
                aria-label={`${newArticleCount} newer article${newArticleCount !== 1 ? "s" : ""} — jump to top`}
                style={{
                  pointerEvents: "auto", flexShrink: 0, alignSelf: "flex-start",
                  display: "flex", alignItems: "center", gap: 6, height: 32, padding: "0 14px",
                  border: "none", borderRadius: SHAPE.radiusPill, background: T.accent, color: T.accentText,
                  boxShadow: "0 4px 14px rgba(0,0,0,.22)", cursor: "pointer", fontFamily: "inherit",
                  fontSize: 13, fontWeight: 600, WebkitTapHighlightColor: "transparent", animation: "fadeIn .18s ease",
                }}
              >
                <svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 10V2M2 6l4-4 4 4"/></svg>
                {newArticleCount} new
              </button>
            </div>
          )}

          {showFeedPicker && (
            <FeedPickerList
              feeds={feeds}
              counts={pickerUnreadCounts}
              onSelectFeed={(id) => { setActiveSource(id); setPickerDismissed(true); }}
              T={T}
              isMobile={isMobile}
            />
          )}

          {!showFeedPicker && loadingItems && (
            viewMode === "card"
              ? <SkeletonList count={8} cardSize={cardSize} viewMode="card" />
              : <div style={{ padding: "8px 0" }}>
                  {[...Array(8)].map((_, i) => (
                    <SkeletonRow key={i} delay={i * 40} T={T} />
                  ))}
                </div>
          )}

          {!loadingItems && feedsLoaded && feeds.length === 0 && (
            <OnboardingCard
              onAddFeed={() => setShowAdd(true)}
              onQuickAdd={handleQuickAddFeed}
              T={T}
            />
          )}

          {!showFeedPicker && !loadingItems && baseItems.length === 0 && (readFilter === "saved" || feeds.length > 0) && (
            <EmptyState
              icon={readFilter === "unread"
                ? <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.45 }}><circle cx="12" cy="12" r="10"/><path d="M7 12l3.5 3.5L17 9"/></svg>
                : readFilter === "saved"
                ? <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.45 }}><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
                : <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.45 }}><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="20" r="1" fill="currentColor"/></svg>
              }
              title={readFilter === "unread" ? "All caught up!" : readFilter === "saved" ? "Nothing saved yet" : "Fetching articles…"}
              subtitle={readFilter === "unread" ? "No unread articles. Switch to All to see everything." : readFilter === "saved" ? "Tap the bookmark icon while reading to save articles." : "Loading from your feeds."}
            />
          )}

          {showFeedPicker ? null : viewMode === "card" ? (() => { const seenUrls = new Set(); return (
            <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2, 1fr)" : `repeat(auto-fill, minmax(${cardSize === "sm" ? 180 : cardSize === "lg" ? 340 : 260}px, 1fr))`, gap: isMobile ? 8 : (cardSize === "lg" ? 18 : 14) }}>
              {baseItems.slice(0, displayedCount).map((item, i) => (seenUrls.has(item.url) ? null : (seenUrls.add(item.url), (
                <FeedItemRow key={item.url}
                  item={item} idx={i} viewMode="card" cardSize={isMobile ? "sm" : cardSize}
                  isSelected={openItem?.url === item.url}
                  isRead={readUrls.has(item.url)}
                  isSaved={savedUrls.has(item.url)}
                  feedColor={feedColorMap[item.feedId]}
                  multiSelectMode={multiSelectMode}
                  isChecked={multiSelectMode && selectedUrls.has(item.url)}
                  withDataUrl={false}
                  alsoSetCursor={false}
                  handlersRef={handlersRef}
                />
              ))))}
            </div>
          ); })() : (() => {
            const rows = [];
            const seenUrls = new Set();
            let lastBucket = null;
            const n = new Date(); const todayTs = new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime();
            baseItems.slice(0, displayedCount).forEach((item, i) => {
              if (seenUrls.has(item.url)) return; // defensive: keys must be unique
              seenUrls.add(item.url);
              const bucket = groupBy === "none" ? null
                : groupBy === "feed" ? (item.source || "Unknown feed")
                : dateBucket(item.date, todayTs);
              if (bucket && bucket !== lastBucket) {
                lastBucket = bucket;
                rows.push(
                  <div key={`hdr-${bucket}-${i}`} style={{
                    padding: isMobile ? "14px 16px 6px" : "14px 20px 6px",
                    fontSize: 13, fontWeight: 500,
                    color: T.textTertiary,
                    userSelect: "none",
                  }}>{bucket}</div>
                );
              }
              rows.push(
                <FeedItemRow key={item.url}
                  item={item} idx={i} viewMode="list" cardSize={cardSize}
                  isSelected={openItem ? openItem?.url === item.url : (!isMobile && cursorIdx === i)}
                  isRead={readUrls.has(item.url)}
                  isSaved={savedUrls.has(item.url)}
                  feedColor={feedColorMap[item.feedId]}
                  displayPrefs={displayPrefs}
                  dismissOnRead={isMobile && filterMode === "catch-up"}
                  multiSelectMode={multiSelectMode}
                  isChecked={multiSelectMode && selectedUrls.has(item.url)}
                  withDataUrl={true}
                  alsoSetCursor={true}
                  handlersRef={handlersRef}
                />
              );
            });
            return <div style={{ background: T.card, borderRadius: SHAPE.radiusCard, boxShadow: "0 1px 2px rgba(0,0,0,.05)", overflow: "hidden", margin: isMobile ? "8px 16px 0" : 0 }}>{rows}</div>;
          })()}

          {/* Load-more indicator — shows while there are items beyond displayedCount */}
          {!showFeedPicker && !loadingItems && displayedCount < baseItems.length && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "18px 0", gap: 8, color: T.textTertiary, fontSize: 12 }}>
              <div style={{ width: 10, height: 10, border: `1.5px solid ${T.textTertiary}`, borderTopColor: T.accent, borderRadius: "50%", animation: "spin .7s linear infinite" }} />
              {baseItems.length - displayedCount} more
            </div>
          )}
        </div>

      </div>

      {/* Display settings bottom sheet */}
      {showDisplaySheet && (
        <>
          <div onClick={() => setShowDisplaySheet(false)} style={{ position:"fixed", inset:0, zIndex:1200, background:"rgba(0,0,0,.45)" }} />
          <div role="dialog" aria-modal="true" aria-label="Display settings" style={{
            position:"fixed", bottom:0, left:0, right:0, zIndex:1201,
            background: T.card, borderRadius:"20px 20px 0 0",
            padding:`20px 20px calc(20px + env(safe-area-inset-bottom, 16px))`,
            maxHeight:"82vh", overflowY:"auto", WebkitOverflowScrolling:"touch",
            boxShadow:"0 -8px 40px rgba(0,0,0,.22)",
            animation:"slideInUp .2s cubic-bezier(.22,.68,0,1.12)",
          }}>
            <div style={{ width:40, height:4, borderRadius:2, background:T.textTertiary, opacity:.3, margin:"0 auto 20px" }} />
            <div style={{ fontSize:16, fontWeight:700, color:T.text, marginBottom:22, letterSpacing:"-.015em" }}>Display</div>

            {/* Images */}
            <div style={{ marginBottom:20 }}>
              <div style={{ fontSize:12, fontWeight:600, color:T.textTertiary, textTransform:"uppercase", letterSpacing:".07em", marginBottom:10 }}>Images</div>
              <div style={{ display:"flex", gap:6 }}>
                {[["left","Left"],["right","Right"],["none","None"]].map(([val,label]) => (
                  <button key={val} onClick={() => updateDisplayPref("imgPosition", val)} aria-pressed={displayPrefs.imgPosition===val} style={{
                    flex:1, padding:"10px 0", borderRadius:10, border:"none",
                    background: displayPrefs.imgPosition===val ? T.accentSurface : T.surface,
                    color: displayPrefs.imgPosition===val ? T.accent : T.textSecondary,
                    fontWeight: displayPrefs.imgPosition===val ? 700 : 500,
                    fontSize:14, cursor:"pointer", fontFamily:"inherit",
                    WebkitTapHighlightColor:"transparent",
                    transition:"background .1s, color .1s",
                  }}>{label}</button>
                ))}
              </div>
            </div>

            {/* Image Size */}
            {displayPrefs.imgPosition !== "none" && (
              <div style={{ marginBottom:24 }}>
                <div style={{ display:"flex", alignItems:"baseline", justifyContent:"space-between", marginBottom:12 }}>
                  <span style={{ fontSize:12, fontWeight:600, color:T.textTertiary, textTransform:"uppercase", letterSpacing:".07em" }}>Image Size</span>
                  <span style={{ fontSize:13, fontWeight:600, color:T.textSecondary }}>{displayPrefs.imgSize}px</span>
                </div>
                <input
                  type="range" min={44} max={120} step={4}
                  value={displayPrefs.imgSize}
                  onChange={e => updateDisplayPref("imgSize", parseInt(e.target.value, 10))}
                  style={{ width:"100%", height:28, cursor:"pointer", accentColor: T.accent }}
                  className="fb-slider"
                />
                <div style={{ display:"flex", justifyContent:"space-between", marginTop:6 }}>
                  <span style={{ fontSize:10, color:T.textTertiary }}>Small</span>
                  <span style={{ fontSize:10, color:T.textTertiary }}>Large</span>
                </div>
              </div>
            )}

            {/* Preview lines */}
            <div style={{ marginBottom:24 }}>
              <div style={{ display:"flex", alignItems:"baseline", justifyContent:"space-between", marginBottom:12 }}>
                <span style={{ fontSize:12, fontWeight:600, color:T.textTertiary, textTransform:"uppercase", letterSpacing:".07em" }}>Preview Lines</span>
                <span style={{ fontSize:13, fontWeight:600, color:T.textSecondary }}>{displayPrefs.previewLines}</span>
              </div>
              <input
                type="range" min={0} max={4} step={1}
                value={displayPrefs.previewLines}
                onChange={e => updateDisplayPref("previewLines", parseInt(e.target.value, 10))}
                style={{ width:"100%", height:28, cursor:"pointer", accentColor: T.accent }}
                className="fb-slider"
              />
              <div style={{ display:"flex", justifyContent:"space-between", marginTop:6 }}>
                <span style={{ fontSize:10, color:T.textTertiary }}>None</span>
                <span style={{ fontSize:10, color:T.textTertiary }}>4 lines</span>
              </div>
            </div>

            {/* Text Size */}
            <div>
              <div style={{ display:"flex", alignItems:"baseline", justifyContent:"space-between", marginBottom:12 }}>
                <span style={{ fontSize:12, fontWeight:600, color:T.textTertiary, textTransform:"uppercase", letterSpacing:".07em" }}>Text Size</span>
                <span style={{ fontSize: displayPrefs.fontSize, fontWeight:600, color:T.text, lineHeight:1 }}>Aa</span>
              </div>
              <input
                type="range" min={14} max={22} step={1}
                value={displayPrefs.fontSize}
                onChange={e => updateDisplayPref("fontSize", parseInt(e.target.value, 10))}
                style={{ width:"100%", height:28, cursor:"pointer", accentColor: T.accent }}
                className="fb-slider"
              />
              <div style={{ display:"flex", justifyContent:"space-between", marginTop:6 }}>
                <span style={{ fontSize:10, color:T.textTertiary }}>Small</span>
                <span style={{ fontSize:10, color:T.textTertiary }}>Large</span>
              </div>
            </div>

            {/* Sort · Group · Font */}
            <div style={{ marginTop:24 }}>
              {[["Sort", sortOrder, v => { setSortOrder(v); lsSet("fb-sort-order", v); }, SORT_OPTIONS],
                ["Group by", groupBy, v => { setGroupBy(v); lsSet("fb-group-by", v); }, GROUP_OPTIONS],
                ["Font style", displayPrefs.fontStyle, v => updateDisplayPref("fontStyle", v), FONT_OPTIONS],
              ].map(([label, value, onChange, options]) => (
                <div key={label} style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:12, marginBottom:20 }}>
                  <span style={{ fontSize:14, color:T.text }}>{label}</span>
                  <select value={value} onChange={e => onChange(e.target.value)} aria-label={label} style={{
                    fontSize:14, padding:"8px 10px", borderRadius:10,
                    border:`1px solid ${T.border}`, background:T.surface,
                    color:T.text, fontFamily:"inherit", cursor:"pointer",
                  }}>
                    {options.map(([val, name]) => <option key={val} value={val}>{name}</option>)}
                  </select>
                </div>
              ))}
              {[["Display favicons", displayPrefs.showFavicons, v => updateDisplayPref("showFavicons", v), false],
                ["Grayscale favicons", displayPrefs.faviconGrayscale, v => updateDisplayPref("faviconGrayscale", v), !displayPrefs.showFavicons],
                ["Dim archived articles", displayPrefs.dimRead, v => updateDisplayPref("dimRead", v), false],
              ].map(([label, checked, onChange, disabled]) => (
                <div key={label} style={{ display:"flex", alignItems:"center", justifyContent:"space-between", gap:12, marginBottom:20 }}>
                  <span style={{ fontSize:14, color: disabled ? T.textTertiary : T.text }}>{label}</span>
                  <Toggle checked={checked} onChange={onChange} T={T} disabled={disabled} />
                </div>
              ))}
            </div>
          </div>

          <style>{`
            .fb-slider { -webkit-appearance: none; appearance: none; background: transparent; outline: none; width: 100%; }
            .fb-slider::-webkit-slider-runnable-track { height: 5px; border-radius: 3px; background: ${T.border}; }
            .fb-slider::-webkit-slider-thumb { -webkit-appearance: none; width: 28px; height: 28px; border-radius: 50%; background: ${T.accent}; border: 3px solid ${T.card}; box-shadow: 0 2px 8px rgba(0,0,0,.18); margin-top: -12px; cursor: grab; }
            .fb-slider::-webkit-slider-thumb:active { transform: scale(1.15); }
            .fb-slider::-moz-range-track { height: 5px; border-radius: 3px; background: ${T.border}; }
            .fb-slider::-moz-range-thumb { width: 28px; height: 28px; border-radius: 50%; background: ${T.accent}; border: 3px solid ${T.card}; box-shadow: 0 2px 8px rgba(0,0,0,.18); cursor: grab; }
          `}</style>
        </>
      )}

      {/* Toast */}
      {toast && (
        <div role="status" aria-live="polite" style={{
          position: "fixed", bottom: isMobile ? "calc(80px + env(safe-area-inset-bottom, 0px))" : 24, left: "50%", transform: "translateX(-50%)",
          background: T.text, color: T.bg, borderRadius: 20,
          padding: "8px 18px", fontSize: 13, fontWeight: 600,
          boxShadow: "0 4px 16px rgba(0,0,0,.2)", zIndex: 1100,
          animation: "slideUp .2s ease", pointerEvents: "none",
        }}>{toast}</div>
      )}

      {/* ── Right panel — shown on desktop when an article is open ── */}
      {!isMobile && openItem && !expandedView && (
        <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", minWidth: 0 }}>
          <Suspense fallback={<ReaderSkeleton />}>
            <ContentViewer
              inline={true}
              item={openItem}
              isSaved={savedUrls.has(openItem?.url)}
              onSave={() => handleViewerSave(openItem)}
              onUnsave={() => handleViewerUnsave(openItem.url)}
              onClose={() => { invalidateProgressCache(openItem?.url); setOpenItem(null); setOpenIdx(-1); }}
              onNext={openIdx < baseItems.length - 1 ? () => openByIdx(openIdx + 1) : undefined}
              onPrev={openIdx > 0 ? () => openByIdx(openIdx - 1) : undefined}
              currentIdx={openIdx}
              totalCount={baseItems.length}
              onExpand={() => setExpandedView(true)}
            />
          </Suspense>
        </div>
      )}
      {/* ── Full-screen expanded view (desktop) ── */}
      {!isMobile && openItem && expandedView && (
        <Suspense fallback={<ReaderSkeleton />}>
          <ContentViewer
            item={openItem}
            isSaved={savedUrls.has(openItem?.url)}
            onSave={() => setSavedUrls(prev => { const n = new Set(prev); n.add(openItem.url); return n; })}
            onUnsave={() => setSavedUrls(prev => { const n = new Set(prev); n.delete(openItem.url); return n; })}
            onClose={() => setExpandedView(false)}
            onNext={openIdx < baseItems.length - 1 ? () => openByIdx(openIdx + 1) : undefined}
            onPrev={openIdx > 0 ? () => openByIdx(openIdx - 1) : undefined}
            currentIdx={openIdx}
            totalCount={baseItems.length}
          />
        </Suspense>
      )}

      {showAdd && (
        <Suspense fallback={null}>
          <AddModal onAdd={handleAdd} onClose={() => setShowAdd(false)} onSaveForLater={handleSaveForLater} />
        </Suspense>
      )}

      {/* Mobile search — full-screen overlay */}
      {isMobile && searchOpen && (
        <Suspense fallback={null}>
          <MobileSearchOverlay
            allItems={allItems}
            onClose={() => { setSearchOpen(false); setLiveSearch(""); }}
            onSelectResult={(item) => { setSearchResult(item); setSearchOpen(false); setLiveSearch(""); }}
            onLiveSearch={setLiveSearch}
          />
        </Suspense>
      )}
      {/* Mobile: ContentViewer as full-screen overlay */}
      {openItem && isMobile && (
        <Suspense fallback={<ReaderSkeleton />}>
          <ContentViewer
            item={openItem}
            isSaved={savedUrls.has(openItem?.url)}
            onSave={() => setSavedUrls(prev => { const n = new Set(prev); n.add(openItem.url); return n; })}
            onUnsave={() => setSavedUrls(prev => { const n = new Set(prev); n.delete(openItem.url); return n; })}
            onClose={() => { invalidateProgressCache(openItem?.url); setOpenItem(null); setOpenIdx(-1); window.dispatchEvent(new CustomEvent("fb-nav-dir", { detail: "up" })); }}
            onNext={openIdx < baseItems.length - 1 ? () => openByIdx(openIdx + 1) : undefined}
            onPrev={openIdx > 0 ? () => openByIdx(openIdx - 1) : undefined}
            currentIdx={openIdx}
            totalCount={baseItems.length}
          />
        </Suspense>
      )}
      {searchResult && (
        <Suspense fallback={<ReaderSkeleton />}>
          <ContentViewer item={searchResult} onClose={() => setSearchResult(null)} />
        </Suspense>
      )}
      {showOPML && (
        <Suspense fallback={null}>
          <OPMLImport onImport={handleOPMLImport} onClose={() => setShowOPML(false)} />
        </Suspense>
      )}
      {opmlProgress && (
        <div role="status" aria-live="polite" aria-label="Import progress" style={{ position:"fixed", bottom: isMobile?80:24, left:"50%", transform:"translateX(-50%)", zIndex:2000, background:T.card, border:`1px solid ${T.border}`, borderRadius:12, padding:"12px 20px", boxShadow:"0 4px 24px rgba(0,0,0,.15)", display:"flex", alignItems:"center", gap:12, minWidth:220 }}>
          <div style={{ width:10, height:10, border:`2px solid ${T.accent}`, borderTopColor:"transparent", borderRadius:"50%", animation:"spin .7s linear infinite", flexShrink:0 }} />
          <div>
            <div style={{ fontSize:13, fontWeight:600, color:T.text }}>Importing feeds…</div>
            <div style={{ fontSize:11, color:T.textTertiary, marginTop:2 }}>{opmlProgress.done} of {opmlProgress.total} done</div>
          </div>
          <div style={{ marginLeft:"auto" }}>
            <div style={{ width:80, height:4, background:T.surface2, borderRadius:2, overflow:"hidden" }}>
              <div style={{ width:"100%", height:"100%", background:T.accent, borderRadius:2, transform:`scaleX(${opmlProgress.done/opmlProgress.total})`, transformOrigin:"left", transition:"transform .3s" }} />
            </div>
          </div>
        </div>
      )}
      {ctxMenu && (() => {
        const it = ctxMenu.item;
        return (
          <ItemContextMenu
            menu={ctxMenu} isMobile={isMobile}
            isRead={readUrls.has(it.url)} isSaved={savedUrls.has(it.url)}
            onClose={() => setCtxMenu(null)}
            onToggleRead={() => (readUrls.has(it.url) ? handleMarkUnread(it.url) : handleMarkRead(it.url))}
            onToggleSave={() => handleSaveItem(it)}
            onReadLater={() => handleReadLater(it)}
            onPlay={() => handlePlayPodcast(it)}
            onSelect={() => startMultiSelectWith(it.url)}
            onCopyLink={() => copyItemLink(it)}
          />
        );
      })()}
      {/* Bulk select action bar */}
      {multiSelectMode && (
        <div style={{
          position: "fixed", bottom: isMobile ? 56 : 0, left: 0, right: 0, zIndex: 500,
          background: T.card, borderTop: `1px solid ${T.border}`,
          boxShadow: "0 -2px 16px rgba(0,0,0,.12)",
          display: "flex", alignItems: "center", gap: 8,
          padding: `12px 16px calc(12px + env(safe-area-inset-bottom, 0px))`,
        }}>
          <span style={{ flex: 1, fontSize: 14, fontWeight: 600, color: T.text }}>
            {selectedUrls.size} selected
          </span>
          <button onClick={handleBulkMarkRead} disabled={selectedUrls.size === 0} style={{
            background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8,
            padding: "7px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer",
            color: T.text, fontFamily: "inherit", transition: "background .1s",
          }}
            onMouseEnter={e => { e.currentTarget.style.background = T.surface2; }}
            onMouseLeave={e => { e.currentTarget.style.background = T.surface; }}
          >Mark read</button>
          <button onClick={handleBulkSave} disabled={selectedUrls.size === 0} style={{
            background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8,
            padding: "7px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer",
            color: T.text, fontFamily: "inherit", transition: "background .1s",
          }}
            onMouseEnter={e => { e.currentTarget.style.background = T.surface2; }}
            onMouseLeave={e => { e.currentTarget.style.background = T.surface; }}
          >Save all</button>
          <button onClick={cancelMultiSelect} style={{
            background: T.accentSurface, border: `1px solid ${T.accent}`, borderRadius: 8,
            padding: "7px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer",
            color: T.accent, fontFamily: "inherit",
          }}>Cancel</button>
        </div>
      )}

      {/* FolderModal is owned by App.jsx — onAddFolder/onEditFolder props trigger it */}
    </div>
  );
}

// ── Onboarding card — shown to new users with no feeds ────────
function OnboardingCard({ onAddFeed, onQuickAdd, T }) {
  const SUGGESTIONS = [
    { name: "Hacker News", url: "https://news.ycombinator.com/rss", emoji: "🟠" },
    { name: "The Verge",   url: "https://www.theverge.com/rss/index.xml", emoji: "⚡" },
    { name: "Wired",       url: "https://www.wired.com/feed/rss", emoji: "🔵" },
    { name: "NASA",        url: "https://www.nasa.gov/rss/dyn/breaking_news.rss", emoji: "🚀" },
    { name: "BBC News",    url: "https://feeds.bbci.co.uk/news/rss.xml", emoji: "🌍" },
    { name: "TechCrunch",  url: "https://techcrunch.com/feed/", emoji: "🟢" },
  ];
  const STEPS = [
    { icon: "📡", title: "Add a feed", desc: "Paste any RSS URL, YouTube channel, or article link" },
    { icon: "📖", title: "Read calmly", desc: "Clean reader view, swipe between articles, no noise" },
    { icon: "⭐", title: "Star what matters", desc: "Highlight, tag, and export to Markdown" },
  ];
  return (
    <div style={{ maxWidth: 560, margin: "40px auto 0", padding: "0 20px 80px" }}>
      <div style={{ textAlign: "center", marginBottom: 32 }}>
        <div style={{ fontSize: 36, marginBottom: 12 }}>📬</div>
        <div style={{ fontSize: 22, fontWeight: 800, color: T.text, letterSpacing: "-.02em", marginBottom: 8 }}>
          Welcome to Feedbox
        </div>
        <div style={{ fontSize: 14, color: T.textSecondary, lineHeight: 1.6, maxWidth: 380, margin: "0 auto" }}>
          A calm reading space for RSS, YouTube, and articles — no algorithm, no noise.
        </div>
      </div>

      {/* Steps */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 28 }}>
        {STEPS.map((step, i) => (
          <div key={i} style={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 12, padding: "16px 14px", textAlign: "center" }}>
            <div style={{ fontSize: 24, marginBottom: 8 }}>{step.icon}</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: T.text, marginBottom: 4 }}>{step.title}</div>
            <div style={{ fontSize: 11, color: T.textTertiary, lineHeight: 1.5 }}>{step.desc}</div>
          </div>
        ))}
      </div>

      {/* CTA */}
      <button onClick={onAddFeed} style={{
        display: "block", width: "100%", padding: "13px 0", background: T.accent, color: T.accentText,
        border: "none", borderRadius: 10, fontSize: 14, fontWeight: 700, cursor: "pointer",
        fontFamily: "inherit", letterSpacing: "-.01em", marginBottom: 24,
        boxShadow: "0 2px 12px rgba(47,111,237,.25)", transition: "opacity .15s",
      }}
        onMouseEnter={e => e.currentTarget.style.opacity=".88"}
        onMouseLeave={e => e.currentTarget.style.opacity="1"}
      >+ Add your first feed</button>

      {/* Suggestions */}
      <div style={{ fontSize: 11, fontWeight: 700, textTransform: "uppercase", letterSpacing: ".08em", color: T.textTertiary, marginBottom: 10 }}>
        Or start with a popular feed
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {SUGGESTIONS.map(s => (
          <button key={s.url} onClick={() => onQuickAdd(s.url, s.name)}
            style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", background: T.card, border: `1px solid ${T.border}`, borderRadius: 10, cursor: "pointer", fontFamily: "inherit", textAlign: "left", transition: "border-color .12s" }}
            onMouseEnter={e => e.currentTarget.style.borderColor=T.accent}
            onMouseLeave={e => e.currentTarget.style.borderColor=T.border}
          >
            <span style={{ fontSize: 18 }}>{s.emoji}</span>
            <span style={{ flex: 1, fontSize: 13, fontWeight: 500, color: T.text }}>{s.name}</span>
            <span style={{ fontSize: 11, color: T.accent, fontWeight: 600 }}>Add →</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Feed error classifier ─────────────────────────────────────
function classifyFeedError(msg = "") {
  if (msg.includes("Could not reach") || msg.includes("block external") || msg.includes("blocked"))
    return "Feed unreachable — site may block proxies, or the URL changed.";
  if (msg.includes("Invalid RSS") || msg.includes("Invalid XML") || msg.includes("parsererror"))
    return "Invalid feed format — URL doesn't point to valid RSS/Atom XML.";
  if (msg.includes("timed out") || msg.includes("abort") || msg.includes("Timeout"))
    return "Feed timed out — server is too slow or temporarily unavailable.";
  if (msg.includes("404") || msg.includes("Not Found"))
    return "Feed not found (404) — the URL may have moved or been deleted.";
  if (msg.includes("403") || msg.includes("Forbidden") || msg.includes("401"))
    return "Access denied — this feed may require authentication.";
  if (msg.includes("No items"))
    return "Feed is empty — no articles were found.";
  return msg || "Failed to load feed.";
}

// ── Source sidebar item ───────────────────────────────────────

// ── Skeleton loading row ──────────────────────────────────────
// Widths cycle through 3 visual patterns so rows don't look identical
const SK_PATTERNS = [
  { t1: 88, t2: 70, p1: 96, p2: 82, src: 38 },
  { t1: 75, t2: 58, p1: 88, p2: 74, src: 44 },
  { t1: 92, t2: 79, p1: 78, p2: 91, src: 33 },
];
function SkeletonRow({ delay = 0, T }) {
  const p = SK_PATTERNS[Math.round(delay / 40) % 3];
  return (
    <div style={{
      display: "flex", alignItems: "flex-start", gap: 12,
      padding: "12px 16px",
      borderBottom: `1px solid ${T.border}`,
      opacity: 0, animation: `fadeIn .25s ease ${delay}ms forwards`,
    }}>
      {/* Image placeholder — matches MobileThumb default 72px */}
      <div className="skeleton" style={{ width: 72, height: 72, borderRadius: 10, flexShrink: 0 }} />
      {/* Text block */}
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 7, paddingTop: 2 }}>
        <div className="skeleton" style={{ height: 15, width: `${p.t1}%`, borderRadius: 4 }} />
        <div className="skeleton" style={{ height: 15, width: `${p.t2}%`, borderRadius: 4 }} />
        <div className="skeleton" style={{ height: 13, width: `${p.p1}%`, borderRadius: 3, opacity: 0.62, marginTop: 2 }} />
        <div className="skeleton" style={{ height: 13, width: `${p.p2}%`, borderRadius: 3, opacity: 0.62 }} />
        <div className="skeleton" style={{ height: 11, width: `${p.src}%`, borderRadius: 3, opacity: 0.42, marginTop: 5 }} />
      </div>
    </div>
  );
}

// ── Skeleton loader — shown during initial feed fetch ─────────
// ── Feed picker — landing view for the plain Inbox ────────────
function FeedPickerRow({ feed, count, onSelect, T, isMobile }) {
  const [hovered, setHovered] = useState(false);
  let favicon = null;
  try { favicon = feed.url ? `https://www.google.com/s2/favicons?domain=${new URL(feed.url).hostname}&sz=32` : null; } catch { favicon = null; }
  return (
    <button
      onClick={() => onSelect(feed.id)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex", alignItems: "center", gap: 12, width: "100%",
        padding: isMobile ? "14px 16px" : "14px 22px",
        minHeight: 56, border: "none", borderBottom: `1px solid ${T.border}`,
        background: hovered ? T.surface2 : "transparent",
        cursor: "pointer", fontFamily: "inherit", textAlign: "left",
        transition: "background .12s",
      }}
    >
      <div style={{ width: 24, height: 24, borderRadius: 6, overflow: "hidden", background: T.surface2, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        {favicon && <img src={favicon} alt="" width={20} height={20} loading="lazy" decoding="async" style={{ display: "block" }} onError={e => { e.target.style.display = "none"; }} />}
      </div>
      <span style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 500, color: T.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {feed.name || feed.url}
      </span>
      {count > 0 && (
        <span style={{ flexShrink: 0, color: T.textTertiary, fontSize: 14, fontWeight: 400, fontVariantNumeric: "tabular-nums" }}>
          {count}
        </span>
      )}
      <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke={T.textTertiary} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}><path d="M6 3l5 5-5 5"/></svg>
    </button>
  );
}

function FeedPickerList({ feeds, counts, onSelectFeed, T, isMobile }) {
  return (
    <div style={{ background: T.card, maxWidth: 720, margin: isMobile ? "8px 16px 0" : "28px auto", borderRadius: SHAPE.radiusCard, overflow: "hidden", boxShadow: "0 1px 2px rgba(0,0,0,0.05)" }}>
      {feeds.map(f => (
        <FeedPickerRow key={f.id} feed={f} count={counts[f.id] || 0} onSelect={onSelectFeed} T={T} isMobile={isMobile} />
      ))}
    </div>
  );
}

function SkeletonList({ count = 8, cardSize = "md", viewMode = "list" }) {
  const { T } = useTheme();
  if (viewMode === "card") {
    return (
      <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill, minmax(${cardSize === "sm" ? 180 : cardSize === "lg" ? 340 : 260}px, 1fr))`, gap: 14, padding: 14 }}>
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} style={{ background: T.card, borderRadius: 12, overflow: "hidden", animation: `fadeIn .3s ease both`, animationDelay: `${i * 50}ms` }}>
            <div className="skeleton" style={{ aspectRatio: "16/9", width: "100%" }} />
            <div style={{ padding: "12px 14px 14px" }}>
              <div className="skeleton" style={{ height: 10, width: "40%", marginBottom: 10 }} />
              <div className="skeleton" style={{ height: 13, width: "90%", marginBottom: 6 }} />
              <div className="skeleton" style={{ height: 13, width: "75%", marginBottom: 12 }} />
              <div className="skeleton" style={{ height: 10, width: "55%" }} />
            </div>
          </div>
        ))}
      </div>
    );
  }
  return (
    <div>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: cardSize === "lg" ? "14px 18px" : "10px 16px", animation: `fadeIn .25s ease both`, animationDelay: `${i * 40}ms` }}>
          <div className="skeleton" style={{ width: cardSize === "lg" ? 96 : 60, height: cardSize === "lg" ? 64 : 44, borderRadius: 6, flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="skeleton" style={{ height: 13, width: `${60 + (i % 3) * 15}%`, marginBottom: 7 }} />
            <div className="skeleton" style={{ height: 10, width: "35%" }} />
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Source item — clean Reeder-style feed row ─────────────────
function SourceItem({ label, icon, feedUrl, feedId, active, onClick, onDelete, onRetry, onMoveToFolder, count, isLoading, error, folders = [] }) {
  const { T } = useTheme();
  const [hovered, setHovered] = useState(false);
  const [showError, setShowError] = useState(false);
  const [showFolderMenu, setShowFolderMenu] = useState(false);
  const menuRef = useRef(null);
  const favicon = feedUrl ? `https://www.google.com/s2/favicons?domain=${new URL(feedUrl).hostname}&sz=32` : null;
  const FCOLS = { gray:"#8A9099", teal:"#accfae", blue:"#2F6FED", amber:"#AA8439", red:"#EF4444", purple:"#8B5CF6", green:"#22C55E" };

  useEffect(() => {
    if (!showFolderMenu) return;
    const h = e => { if (menuRef.current && !menuRef.current.contains(e.target)) setShowFolderMenu(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [showFolderMenu]);

  return (
    <div style={{ position: "relative" }}>
      <div
        role="button"
        tabIndex={0}
        aria-label={label}
        aria-pressed={active}
        onClick={onClick}
        onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick?.(); } }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          display: "flex", alignItems: "center", gap: 8,
          padding: "5px 8px 5px 10px", borderRadius: 8,
          cursor: "pointer", marginBottom: 1,
          background: active ? T.accentSurface : hovered ? T.surface2 : "transparent",
          transition: "background .12s",
        }}
      >
        {/* Drag handle — separate from click area */}
        {feedId && hovered && (
          <span
            draggable
            onDragStart={e => { e.stopPropagation(); e.dataTransfer.setData("feedId", feedId); e.dataTransfer.effectAllowed = "move"; }}
            onClick={e => e.stopPropagation()}
            title="Drag to folder"
            style={{ cursor:"grab", color:T.textTertiary, fontSize:10, flexShrink:0, userSelect:"none", marginLeft:-4, marginRight:-4 }}
          >⠿</span>
        )}
        <div style={{ width: 14, height: 14, borderRadius: 3, overflow: "hidden", background: T.surface2, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, opacity: active ? 1 : 0.7 }}>
          {favicon
            ? <img src={favicon} alt="" width={12} height={12} loading="lazy" decoding="async" style={{ display: "block" }} onError={e => { e.target.style.display = "none"; }} />
            : <span style={{ fontSize: 8 }}>{icon || "•"}</span>}
        </div>

        <span style={{ flex: 1, fontSize: 13, fontWeight: active ? 600 : 400, color: error ? T.warning : active ? T.accentText : T.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", letterSpacing: "-.01em" }}>
          {label}
        </span>

        {isLoading && <span style={{ width: 9, height: 9, border: `1.5px solid ${T.border}`, borderTopColor: T.accent, borderRadius: "50%", display: "inline-block", animation: "spin 0.7s linear infinite", flexShrink: 0 }} />}
        {error && !isLoading && !hovered && <span style={{ width: 6, height: 6, borderRadius: "50%", background: T.danger, flexShrink: 0 }} />}
        {count > 0 && !error && !isLoading && !hovered && (
          <span style={{ fontSize: 11, fontWeight: 600, color: active ? T.accent : T.textTertiary, flexShrink: 0 }}>{count}</span>
        )}

        {hovered && !isLoading && (
          <span style={{ display: "flex", gap: 1, flexShrink: 0 }}>
            {onMoveToFolder && folders.length > 0 && (
              <button onClick={e => { e.stopPropagation(); setShowFolderMenu(v => !v); }}
                aria-label="Move to folder"
                style={{ background: "none", border: "none", color: T.textTertiary, cursor: "pointer", fontSize: 12, padding: "1px 4px", borderRadius: 4, lineHeight: 1, fontFamily: "inherit" }}
                onMouseEnter={e => e.currentTarget.style.color = T.accent}
                onMouseLeave={e => e.currentTarget.style.color = T.textTertiary}
              >⤴</button>
            )}
            {error && (
              <button onClick={e => { e.stopPropagation(); setShowError(v => !v); }}
                aria-label="Show feed error"
                style={{ background: `${T.danger}18`, border: "none", borderRadius: 4, color: T.danger, cursor: "pointer", fontSize: 10, fontWeight: 700, padding: "1px 4px", fontFamily: "inherit" }}>!</button>
            )}
            {onDelete && (
              <button onClick={e => { e.stopPropagation(); onDelete(); }}
                aria-label="Remove feed"
                style={{ background: "none", border: "none", color: T.textTertiary, cursor: "pointer", fontSize: 14, padding: "0 3px", lineHeight: 1, fontFamily: "inherit" }}
                onMouseEnter={e => e.currentTarget.style.color = T.danger}
                onMouseLeave={e => e.currentTarget.style.color = T.textTertiary}
              >×</button>
            )}
          </span>
        )}
      </div>

      {/* Folder picker */}
      {showFolderMenu && (
        <div ref={menuRef} role="menu" aria-label="Move to folder" style={{ position: "absolute", right: 6, top: "100%", zIndex: 100, background: T.card, border: `1px solid ${T.border}`, borderRadius: 10, boxShadow: "0 4px 20px rgba(0,0,0,.14)", minWidth: 152, padding: "4px 0", animation: "fadeInScale .12s ease" }}>
          <div style={{ padding: "5px 12px 6px", fontSize: 10, fontWeight: 600, color: T.textTertiary, textTransform: "uppercase", letterSpacing: ".07em", borderBottom: `1px solid ${T.border}`, marginBottom: 3 }}>Move to folder</div>
          <button role="menuitem" onClick={e => { e.stopPropagation(); onMoveToFolder(null); setShowFolderMenu(false); }}
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 12px", fontSize: 13, cursor: "pointer", color: T.textSecondary, width: "100%", border: "none", background: "transparent", fontFamily: "inherit", textAlign: "left", WebkitTapHighlightColor: "transparent" }}
            onMouseEnter={e => e.currentTarget.style.background = T.surface2}
            onMouseLeave={e => e.currentTarget.style.background = "transparent"}
          >
            <span style={{ width: 7, height: 7, borderRadius: "50%", border: `1px solid ${T.border}`, flexShrink: 0 }} />
            No folder
          </button>
          {folders.map(f => (
            <button key={f.id} role="menuitem"
              onClick={e => { e.stopPropagation(); onMoveToFolder(f.id); setShowFolderMenu(false); }}
              style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 12px", fontSize: 13, cursor: "pointer", color: T.text, width: "100%", border: "none", background: "transparent", fontFamily: "inherit", textAlign: "left", WebkitTapHighlightColor: "transparent" }}
              onMouseEnter={e => e.currentTarget.style.background = T.surface2}
              onMouseLeave={e => e.currentTarget.style.background = "transparent"}
            >
              <span style={{ width: 7, height: 7, borderRadius: "50%", background: FCOLS[f.color] || "#8A9099", flexShrink: 0 }} />
              {f.name}
            </button>
          ))}
        </div>
      )}

      {/* Error panel */}
      {error && showError && (
        <div style={{ margin: "0 6px 6px", background: `${T.danger}10`, border: `1px solid ${T.danger}30`, borderRadius: 8, padding: "8px 10px" }}>
          <div style={{ fontSize: 11, color: T.danger, lineHeight: 1.5, marginBottom: 6 }}>
            {classifyFeedError(error)}
          </div>
          {onRetry && (
            <button onClick={e => { e.stopPropagation(); onRetry(); setShowError(false); }}
              style={{ background: T.accent, border: "none", borderRadius: 6, padding: "4px 10px", cursor: "pointer", fontSize: 11, fontWeight: 600, color: T.accentText, fontFamily: "inherit" }}>
              Retry
            </button>
          )}
        </div>
      )}
    </div>
  );
}
