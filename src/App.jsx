import { Component, useState, useEffect, useLayoutEffect, useRef, lazy, Suspense } from "react";
import { AuthProvider, useAuth } from "./hooks/useAuth";
import { ThemeProvider, useTheme } from "./hooks/useTheme";
import { Spinner, ErrorBoundary } from "./components/UI";
import Sidebar from "./components/Sidebar";
import BottomNav from "./components/BottomNav";
import { useBreakpoint } from "./hooks/useBreakpoint.js";
import { useBackButtonClose } from "./hooks/useBackButtonClose.js";
import { getSmartFeeds, addSmartFeed, updateSmartFeed, deleteSmartFeed,
         getFolders, addFolder, updateFolder, deleteFolder, setFeedFolder,
         getFeeds, addFeed, deleteFeed, markAllRead, saveItem } from "./lib/supabase";
import { saveArticleOffline } from "./lib/fetchers.js";
import { parseSharedUrl } from "./lib/shareTarget.js";
import { getCachedFeed } from "./lib/feedCache.js";
import { loadStartup, saveStartup } from "./lib/startupCache.js";
import { checkLimit } from "./lib/plan";
import { identify, track } from "./lib/analytics";

// ── Lazy page chunks — each becomes a separate JS file ────────
const LoginPage      = lazy(() => import("./pages/LoginPage"));
const InboxPage      = lazy(() => import("./pages/InboxPage"));
const TodayPage      = lazy(() => import("./pages/TodayPage"));
const AnalyticsPage  = lazy(() => import("./pages/AnalyticsPage"));
const ReviewPage     = lazy(() => import("./pages/ReviewPage"));
const CardsPage      = lazy(() => import("./pages/CardsPage"));

// Named exports from SecondaryPages all share one chunk
const lazySecondary = () => import("./pages/SecondaryPages");
const ReadLaterPage  = lazy(() => import("./pages/ReadLaterPage"));
const SettingsPage   = lazy(() => lazySecondary().then(m => ({ default: m.SettingsPage })));
const StatsPage      = lazy(() => lazySecondary().then(m => ({ default: m.StatsPage })));
const ManageFeedsPage = lazy(() => lazySecondary().then(m => ({ default: m.ManageFeedsPage })));
const HistoryPage = lazy(() => lazySecondary().then(m => ({ default: m.HistoryPage })));

// ── Lazy modals/overlays — only load when first opened ────────
import WriteErrorToast from "./components/WriteErrorToast";
const PWAInstallBanner = lazy(() => import("./components/PWAInstallBanner"));
const SmartFeedModal = lazy(() => import("./components/SmartFeedModal"));
const FolderModal    = lazy(() => import("./components/FolderModal"));
const PodcastPlayer      = lazy(() => import("./components/PodcastPlayer"));
const Onboarding         = lazy(() => import("./components/Onboarding"));
const MobileFeedDrawer   = lazy(() => import("./components/MobileFeedDrawer"));
const MoreMenuSheet      = lazy(() => import("./components/MoreMenuSheet"));
const WhatsNew           = lazy(() => import("./components/WhatsNew"));

// Fallback shown while a page chunk is downloading
function PageSpinner({ T }) {
  return (
    <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", background: T?.bg }}>
      <Spinner size={24} />
    </div>
  );
}

// Renders nothing if a lazy overlay fails to load, instead of unmounting the app.
class SilentBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.error("[Overlay]", error); }
  render() { return this.state.failed ? null : this.props.children; }
}

function AppShell() {
  const { user } = useAuth();
  const { T }    = useTheme();
  const { isMobile } = useBreakpoint();

  // ── ALL state at the top — no hooks after conditional returns ──
  const [page, setPage]             = useState(() => {
    // admin/index.html sets this global to open the admin panel directly
    if (window.__FB_INITIAL_PAGE__) return window.__FB_INITIAL_PAGE__;
    return "inbox";
  });
  const [unreadCount, setUnreadCount] = useState(0);
  const [dueCount, setDueCount]       = useState(0);
  const [smartFeeds, setSmartFeeds]   = useState([]);
  const [editingSF, setEditingSF]     = useState(null);
  const [folders, setFolders]         = useState([]);
  const [editingFolder, setEditingFolder] = useState(null);
  const [sidebarOpen, setSidebarOpen]       = useState(() => {
    try { return localStorage.getItem("fb-sidebar-open") === "1"; } catch { return false; }
  });
  const [podcastItem, setPodcastItem]       = useState(null);
  const [podcastQueue, setPodcastQueue]     = useState([]);
  const [feeds, setFeeds]             = useState([]);
  const [feedsLoaded, setFeedsLoaded] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(() => { try { return !localStorage.getItem("fb-whats-new-2"); } catch { return false; } });
  const [onboardingDone, setOnboardingDone] = useState(() => { try { return !!localStorage.getItem("fb-onboarded"); } catch { return false; } });
  const [globalAdd, setGlobalAdd] = useState(false);
  const [forceOpenSearch, setForceOpenSearch] = useState(false);
  const [feedErrorCount, setFeedErrorCount] = useState(0);
  const [feedUnreadCounts, setFeedUnreadCounts] = useState({});
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const edgeTouchRef = useRef(null);
  const mainRef = useRef(null);
  useEffect(() => { identify(user); }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Back button closes overlays instead of exiting the app ─────
  useBackButtonClose(mobileDrawerOpen, () => setMobileDrawerOpen(false));
  useBackButtonClose(moreMenuOpen, () => setMoreMenuOpen(false));
  useBackButtonClose(!!editingSF, () => setEditingSF(null));
  useBackButtonClose(!!editingFolder, () => setEditingFolder(null));
  useBackButtonClose(!!podcastItem, () => { setPodcastItem(null); setPodcastQueue([]); });

  function handlePlayPodcast(item, queue = []) {
    setPodcastItem(item);
    setPodcastQueue(queue);
  }

  function handleNextEpisode() {
    if (podcastQueue.length === 0) return;
    const [next, ...rest] = podcastQueue;
    setPodcastItem(next);
    setPodcastQueue(rest);
  }

  function handlePlayFromQueue(item) {
    const idx = podcastQueue.indexOf(item);
    if (idx === -1) return;
    setPodcastItem(item);
    setPodcastQueue(podcastQueue.slice(idx + 1));
  }

  function handleRemoveFromQueue(item) {
    setPodcastQueue(q => q.filter(i => i !== item));
  }

  function handleReorderQueue(fromIndex, toIndex) {
    setPodcastQueue(q => {
      if (toIndex < 0 || toIndex >= q.length) return q;
      const next = q.slice();
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  }

  // ── Web Share Target: save a URL shared from the OS share sheet ─
  useEffect(() => {
    if (!user?.id) return;
    const shared = parseSharedUrl(window.location.search);
    if (!shared) return;
    window.history.replaceState(null, "", window.location.pathname + window.location.hash);
    setPage("readlater");
    saveItem(user.id, { url: shared.url, title: shared.title, source: shared.source })
      .then(() => saveArticleOffline(shared.url).catch(() => {}))
      .catch(() => {});
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const PAGE_TITLES = { inbox: "Inbox", today: "Today", cards: "Cards", notes: "Cards", review: "Review", readlater: "Saved", stats: "Stats", settings: "Settings", analytics: "Analytics", history: "History", "manage-feeds": "Manage Feeds" };
    const base = page.startsWith("feed:") ? "Feed" : page.startsWith("folder:") ? "Folder" : page.startsWith("smart:") ? "Smart Feed" : PAGE_TITLES[page];
    document.title = base ? `${base} — Feedbox` : "Feedbox";
  }, [page]);

  useEffect(() => {
    function onOpenFeeds() { setMobileDrawerOpen(true); }
    window.addEventListener("fb-open-feeds", onOpenFeeds);
    return () => window.removeEventListener("fb-open-feeds", onOpenFeeds);
  }, []);

  // Persisted snapshots: seed synchronously before first paint, then revalidate from Supabase.
  const startupLoaded = useRef({ feeds: false, folders: false, smartfeeds: false }); // network result received for this uid
  const feedsSeeded = useRef(false);
  useLayoutEffect(() => {
    const uid = user?.id;
    startupLoaded.current = { feeds: false, folders: false, smartfeeds: false };
    feedsSeeded.current = false;
    if (!uid) return;
    const f = loadStartup("feeds", uid);
    const fo = loadStartup("folders", uid);
    const sf = loadStartup("smartfeeds", uid);
    setFeeds(f || []); setFeedsLoaded(false); feedsSeeded.current = !!f;
    setFolders(fo || []);
    setSmartFeeds(sf || []);
  }, [user?.id]);
  useEffect(() => { if (startupLoaded.current.feeds) saveStartup("feeds", user?.id, feeds); }, [feeds]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (startupLoaded.current.folders) saveStartup("folders", user?.id, folders); }, [folders]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (startupLoaded.current.smartfeeds) saveStartup("smartfeeds", user?.id, smartFeeds); }, [smartFeeds]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!user) return;
    getSmartFeeds(user.id)
      .then(d => { startupLoaded.current.smartfeeds = true; setSmartFeeds(d); })
      .catch(err => { console.error("getSmartFeeds:", err); setSmartFeeds(prev => prev); });
    getFolders(user.id)
      .then(d => { startupLoaded.current.folders = true; setFolders(d); })
      .catch(err => { console.error("getFolders:", err); setFolders(prev => prev); });
    getFeeds(user.id)
      .then(data => { startupLoaded.current.feeds = true; setFeeds(data); setFeedsLoaded(true); if (data.length === 0 && !(() => { try { return localStorage.getItem("fb-onboarded"); } catch { return null; } })()) setOnboardingDone(false); })
      .catch(err => { console.error("getFeeds:", err); if (!feedsSeeded.current) setFeeds([]); setFeedsLoaded(true); });
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Global `/` key — navigate to inbox and open search from any page
  useEffect(() => {
    function onKey(e) {
      if (e.key === "/" && !["INPUT","TEXTAREA","SELECT"].includes(e.target.tagName)) {
        e.preventDefault();
        if (page !== "inbox") setPage("inbox");
        setForceOpenSearch(true);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [page]);

  function navigateTo(p) {
    track("page_navigated", { page: p });
    setPage(p);
  }

  function handleGlobalAdd() {
    if (page !== "inbox") setPage("inbox");
    setGlobalAdd(true);
  }

  async function handleSaveSmartFeed({ name, keywords, color }) {
    if (editingSF && editingSF !== "new") {
      const updated = await updateSmartFeed(editingSF.id, { name, keywords, color });
      setSmartFeeds(prev => prev.map(sf => sf.id === updated.id ? updated : sf));
    } else {
      const { allowed, reason } = checkLimit(user, "smartFeeds", smartFeeds.length);
      if (!allowed) { track("plan_limit_hit", { resource: "smartFeeds", count: smartFeeds.length }); alert(reason); return; }
      const created = await addSmartFeed(user.id, { name, keywords, color });
      setSmartFeeds(prev => [...prev, created]);
      track("smart_feed_created", { keywords_count: keywords.length });
    }
    setEditingSF(null);
  }

  async function handleDeleteSmartFeed(id) {
    await deleteSmartFeed(id);
    setSmartFeeds(prev => prev.filter(sf => sf.id !== id));
    if (page === `smart:${id}`) setPage("inbox");
    setEditingSF(null);
  }

  async function handleMoveFeedToFolder(feedId, folderId) {
    // Capture original for rollback
    const original = feeds.find(f => f.id === feedId);
    setFeeds(prev => prev.map(f => f.id === feedId ? { ...f, folder_id: folderId } : f));
    try {
      await setFeedFolder(feedId, folderId);
    } catch (err) {
      console.error("setFeedFolder failed:", err);
      // Restore original folder_id (not undefined)
      setFeeds(prev => prev.map(f => f.id === feedId ? { ...f, folder_id: original?.folder_id ?? null } : f));
    }
  }

  function handleFeedAdded(record) { setFeeds(prev => [...prev, record]); }
  function handleFeedDeleted(feedId) { setFeeds(prev => prev.filter(f => f.id !== feedId)); }

  async function handleMarkFeedAllRead(feed) {
    if (!user) return;
    const cached = getCachedFeed(feed.url);
    const urls = (cached?.data?.items || []).map(i => i.url).filter(Boolean);
    if (!urls.length) return;
    await markAllRead(user.id, urls);
    window.dispatchEvent(new CustomEvent("fb-mark-feed-read", { detail: { urls } }));
  }

  async function handleOnboardingAdd({ url, type, name }) {
    const { fetchRSSFeed } = await import("./lib/fetchers");
    const feedData = await fetchRSSFeed(url).catch(() => ({ title: name }));
    const record = await addFeed(user.id, { url, type, name: name || feedData.title });
    setFeeds(prev => [...prev, record]);
  }

  async function handleSaveFolder({ name, color }) {
    if (editingFolder && editingFolder !== "new") {
      const updated = await updateFolder(editingFolder.id, { name, color });
      setFolders(prev => prev.map(f => f.id === updated.id ? updated : f));
    } else {
      const { allowed, reason } = checkLimit(user, "folders", folders.length);
      if (!allowed) { track("plan_limit_hit", { resource: "folders", count: folders.length }); alert(reason); return; }
      const created = await addFolder(user.id, { name, color });
      setFolders(prev => [...prev, created]);
      track("folder_created");
    }
    setEditingFolder(null);
  }

  async function handleDeleteFolder(id) {
    await deleteFolder(id);
    setFolders(prev => prev.filter(f => f.id !== id));
    setEditingFolder(null);
  }

  // ── Early returns AFTER all hooks ─────────────────────────
  if (user === undefined) {
    return (
      <div style={{ minHeight: "100vh", background: T.bg, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Spinner size={32} />
      </div>
    );
  }

  if (user === null) return <Suspense fallback={<PageSpinner T={T} />}><LoginPage /></Suspense>;

  // ── Page routing ───────────────────────────────────────────
  function renderPage() {
    if (page.startsWith("smart:")) {
      const sfId  = page.replace("smart:", "");
      const sfDef = smartFeeds.find(sf => sf.id === sfId);
      if (!sfDef) {
        return <InboxPage filterMode="all" onUnreadCount={setUnreadCount} onFeedErrors={setFeedErrorCount} folders={folders} feeds={feeds} feedsLoaded={feedsLoaded} onFeedAdded={handleFeedAdded} onFeedDeleted={handleFeedDeleted} onAddFolder={() => setEditingFolder("new")} onEditFolder={(f) => setEditingFolder(f)} onMoveFeedToFolder={handleMoveFeedToFolder} onPlayPodcast={handlePlayPodcast} user={user} onNavigate={navigateTo} />;
      }
      return <InboxPage filterMode="smart" smartFeedDef={sfDef} onUnreadCount={setUnreadCount} onFeedErrors={setFeedErrorCount} folders={folders} feeds={feeds} feedsLoaded={feedsLoaded} onFeedAdded={handleFeedAdded} onFeedDeleted={handleFeedDeleted} onAddFolder={() => setEditingFolder("new")} onEditFolder={(f) => setEditingFolder(f)} onMoveFeedToFolder={handleMoveFeedToFolder} onPlayPodcast={handlePlayPodcast} user={user} onNavigate={navigateTo} />;
    }
    if (page.startsWith("feed:")) {
      const feedId = page.replace("feed:", "");
      const feedDef = feeds.find(f => f.id === feedId);
      if (!feedDef) return <InboxPage filterMode="all" onUnreadCount={setUnreadCount} folders={folders} feeds={feeds} feedsLoaded={feedsLoaded} onFeedAdded={handleFeedAdded} onFeedDeleted={handleFeedDeleted} onAddFolder={() => setEditingFolder("new")} onEditFolder={(f) => setEditingFolder(f)} onMoveFeedToFolder={handleMoveFeedToFolder} onPlayPodcast={handlePlayPodcast} user={user} onNavigate={navigateTo} />;
      return <InboxPage filterMode="feed" feedDef={feedDef} onUnreadCount={setUnreadCount} folders={folders} feeds={feeds} feedsLoaded={feedsLoaded} onFeedAdded={handleFeedAdded} onFeedDeleted={handleFeedDeleted} onAddFolder={() => setEditingFolder("new")} onEditFolder={(f) => setEditingFolder(f)} onMoveFeedToFolder={handleMoveFeedToFolder} onPlayPodcast={handlePlayPodcast} user={user} onNavigate={navigateTo} />;
    }
    if (page.startsWith("folder:")) {
      const folderId = page.replace("folder:", "");
      const folderDef = folders.find(f => f.id === folderId);
      if (!folderDef) return <InboxPage filterMode="all" onUnreadCount={setUnreadCount} onFeedErrors={setFeedErrorCount} onFeedUnreadCounts={setFeedUnreadCounts} folders={folders} feeds={feeds} feedsLoaded={feedsLoaded} onFeedAdded={handleFeedAdded} onFeedDeleted={handleFeedDeleted} onAddFolder={() => setEditingFolder("new")} onEditFolder={(f) => setEditingFolder(f)} onMoveFeedToFolder={handleMoveFeedToFolder} onPlayPodcast={handlePlayPodcast} user={user} onNavigate={navigateTo} />;
      return <InboxPage filterMode="folder" folderDef={folderDef} onUnreadCount={setUnreadCount} onFeedErrors={setFeedErrorCount} onFeedUnreadCounts={setFeedUnreadCounts} folders={folders} feeds={feeds} feedsLoaded={feedsLoaded} onFeedAdded={handleFeedAdded} onFeedDeleted={handleFeedDeleted} onAddFolder={() => setEditingFolder("new")} onEditFolder={(f) => setEditingFolder(f)} onMoveFeedToFolder={handleMoveFeedToFolder} onPlayPodcast={handlePlayPodcast} user={user} onNavigate={navigateTo} />;
    }
    if (page === "youtube-all") {
      const ytFeeds = feeds.filter(f => f.type === "youtube" || (f.url && f.url.includes("youtube.com/feeds/videos.xml")));
      // Show all YouTube feed items by using a synthetic smart-feed-style filter
      return <InboxPage filterMode="youtube-all" ytFeedIds={ytFeeds.map(f => f.id)} onUnreadCount={setUnreadCount} folders={folders} feeds={feeds} feedsLoaded={feedsLoaded} onFeedAdded={handleFeedAdded} onFeedDeleted={handleFeedDeleted} onAddFolder={() => setEditingFolder("new")} onEditFolder={(f) => setEditingFolder(f)} onMoveFeedToFolder={handleMoveFeedToFolder} onPlayPodcast={handlePlayPodcast} user={user} onNavigate={navigateTo} />;
    }
    switch (page) {
      case "inbox":        return <InboxPage filterMode="all" onUnreadCount={setUnreadCount} onFeedErrors={setFeedErrorCount} onFeedUnreadCounts={setFeedUnreadCounts} folders={folders} feeds={feeds} feedsLoaded={feedsLoaded} onFeedAdded={handleFeedAdded} onFeedDeleted={handleFeedDeleted} onAddFolder={() => setEditingFolder("new")} onEditFolder={(f) => setEditingFolder(f)} onMoveFeedToFolder={handleMoveFeedToFolder} onPlayPodcast={handlePlayPodcast} forceShowAdd={globalAdd} onForcedAddClose={() => setGlobalAdd(false)} forceOpenSearch={forceOpenSearch} onForcedSearchClose={() => setForceOpenSearch(false)} onNavigate={navigateTo} />;
      case "today":        return <TodayPage feeds={feeds} onNavigate={navigateTo} feedUnreadCounts={feedUnreadCounts} unreadCount={unreadCount} />;
      case "readlater":    return <ReadLaterPage />;
      case "stats":        return <StatsPage />;
      case "history":      return <HistoryPage />;
      case "notes":        return <CardsPage />; // redirect legacy notes links to Cards
      case "review":       return <ReviewPage onDueCount={setDueCount} />;
      case "cards":        return <CardsPage />;
      case "analytics":    return <AnalyticsPage />;
      case "settings":     return <SettingsPage feeds={feeds} folders={folders} onFeedUpdate={(id, data) => setFeeds(prev => prev.map(f => f.id === id ? {...f, ...data} : f))} onFeedAdded={handleFeedAdded} onNavigate={navigateTo} />;
      case "manage-feeds": return <ManageFeedsPage feeds={feeds} folders={folders} onFeedUpdate={(id, data) => setFeeds(prev => prev.map(f => f.id === id ? {...f, ...data} : f))} onFeedDeleted={handleFeedDeleted} onNavigate={navigateTo} onAddFolder={() => setEditingFolder("new")} onFolderUpdate={(id, data) => setFolders(prev => prev.map(f => f.id === id ? {...f, ...data} : f))} onFolderDeleted={(id) => setFolders(prev => prev.filter(f => f.id !== id))} onAddSource={handleGlobalAdd} />;
      default:             return <InboxPage filterMode="all" onUnreadCount={setUnreadCount} onFeedErrors={setFeedErrorCount} onFeedUnreadCounts={setFeedUnreadCounts} folders={folders} feeds={feeds} feedsLoaded={feedsLoaded} onFeedAdded={handleFeedAdded} onFeedDeleted={handleFeedDeleted} onAddFolder={() => setEditingFolder("new")} onEditFolder={(f) => setEditingFolder(f)} onMoveFeedToFolder={handleMoveFeedToFolder} onPlayPodcast={handlePlayPodcast} onNavigate={navigateTo} />;
    }
  }

  // ── Left-edge swipe to open nav drawer (mobile) ─────────────
  function onEdgeTouchStart(e) {
    if (!isMobile || mobileDrawerOpen) return;
    const x = e.touches[0].clientX;
    if (x < 28) edgeTouchRef.current = { x, y: e.touches[0].clientY, active: false };
  }
  function onEdgeTouchMove(e) {
    const t = edgeTouchRef.current;
    if (!t) return;
    const dx = e.touches[0].clientX - t.x;
    const dy = e.touches[0].clientY - t.y;
    if (!t.active) {
      if (Math.abs(dy) > Math.abs(dx) + 8) { edgeTouchRef.current = null; return; }
      if (dx > 6) t.active = true; else return;
    }
    t.dx = Math.min(dx, 100);
    const el = mainRef.current;
    if (el) { el.style.transition = "none"; el.style.transform = `translateX(${t.dx * 0.25}px)`; }
  }
  function resetEdge() {
    const el = mainRef.current;
    if (el) { el.style.transition = "transform .22s ease"; el.style.transform = "none"; }
  }
  function onEdgeTouchEnd() {
    if (edgeTouchRef.current && (edgeTouchRef.current.dx || 0) > 55) setMobileDrawerOpen(true);
    edgeTouchRef.current = null;
    resetEdge();
  }

  return (
    <div style={{
      height: "100dvh", display: "flex", flexDirection: "row",
      background: T.bg, color: T.text,
      fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', system-ui, sans-serif",
      WebkitFontSmoothing: "antialiased", overflow: "hidden",
    }}>
      <Sidebar
        active={page}
        onNavigate={navigateTo}
        unreadCount={unreadCount}
        dueCount={dueCount}
        feedErrorCount={feedErrorCount}
        feedUnreadCounts={feedUnreadCounts}
        smartFeeds={smartFeeds}
        onAddSmartFeed={() => setEditingSF("new")}
        onEditSmartFeed={(sf) => setEditingSF(sf)}
        folders={folders}
        feeds={feeds}
        onAddFolder={() => setEditingFolder("new")}
        onEditFolder={(f) => setEditingFolder(f)}
        onMoveFeedToFolder={handleMoveFeedToFolder}
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen(v => { try { localStorage.setItem("fb-sidebar-open", v ? "0" : "1"); } catch {} return !v; })}
        onAddSource={handleGlobalAdd}
        onUnsubscribeFeed={async (feedId) => { await deleteFeed(feedId); handleFeedDeleted(feedId); }}
        onMarkFeedAllRead={handleMarkFeedAllRead}
      />
      <main
        ref={mainRef}
        onTouchStart={onEdgeTouchStart}
        onTouchMove={onEdgeTouchMove}
        onTouchEnd={onEdgeTouchEnd}
        onTouchCancel={() => { edgeTouchRef.current = null; resetEdge(); }}
        style={{
          flex: 1, display: "flex", minWidth: 0, overflow: "hidden", flexDirection: "column",
        }}>
        <div key={page} style={{ flex: 1, overflow: "hidden", display: "flex", flexDirection: "column", animation: "fadeInScale .15s ease" }}>
          <ErrorBoundary>
            <Suspense fallback={<PageSpinner T={T} />}>
              {renderPage()}
            </Suspense>
          </ErrorBoundary>
        </div>
        {isMobile && <BottomNav active={page} onNavigate={navigateTo} unreadCount={unreadCount} dueCount={dueCount} onOpenFeeds={() => setMobileDrawerOpen(true)} onOpenMore={() => setMoreMenuOpen(true)} />}
        {!isMobile && (
          <button onClick={handleGlobalAdd} title="Add source" aria-label="Add source" style={{
            position:"fixed", right:20, bottom:20, width:44, height:44, borderRadius:"50%",
            background:T.accent, color:T.accentText, border:"none", cursor:"pointer",
            display:"flex", alignItems:"center", justifyContent:"center",
            boxShadow:`0 4px 16px ${T.accent}55`, fontSize:22, fontFamily:"inherit",
            transition:"transform .15s, box-shadow .15s", zIndex:100,
          }}
            onMouseEnter={e => { e.currentTarget.style.transform="scale(1.08)"; e.currentTarget.style.boxShadow=`0 6px 20px ${T.accent}77`; }}
            onMouseLeave={e => { e.currentTarget.style.transform="scale(1)"; e.currentTarget.style.boxShadow=`0 4px 16px ${T.accent}55`; }}
          >+</button>
        )}
      </main>

      <SilentBoundary>
      {editingSF && (
        <Suspense fallback={null}>
          <SmartFeedModal
            feed={editingSF === "new" ? null : editingSF}
            feeds={feeds}
            onSave={handleSaveSmartFeed}
            onDelete={handleDeleteSmartFeed}
            onClose={() => setEditingSF(null)}
          />
        </Suspense>
      )}

      {podcastItem && (
        <Suspense fallback={null}>
          <PodcastPlayer item={podcastItem} queue={podcastQueue} onNext={handleNextEpisode} onPlayFromQueue={handlePlayFromQueue} onRemoveFromQueue={handleRemoveFromQueue} onReorderQueue={handleReorderQueue} onClose={() => { setPodcastItem(null); setPodcastQueue([]); }} />
        </Suspense>
      )}

      {!onboardingDone && feeds.length === 0 && feedsLoaded && (
        <Suspense fallback={null}>
          <Onboarding
            onAdd={handleOnboardingAdd}
            onDismiss={() => { setOnboardingDone(true); try { localStorage.setItem("fb-onboarded", "1"); } catch {} }}
          />
        </Suspense>
      )}

      {mobileDrawerOpen && (
        <Suspense fallback={null}>
          <MobileFeedDrawer
            active={page}
            onNavigate={navigateTo}
            onClose={() => setMobileDrawerOpen(false)}
            unreadCount={unreadCount}
            user={user}
            feedUnreadCounts={feedUnreadCounts}
            smartFeeds={smartFeeds}
            onAddSmartFeed={() => { setEditingSF("new"); setMobileDrawerOpen(false); }}
            onEditSmartFeed={(sf) => { setEditingSF(sf); setMobileDrawerOpen(false); }}
            folders={folders}
            feeds={feeds}
            onAddFolder={() => { setEditingFolder("new"); setMobileDrawerOpen(false); }}
            onMoveFeedToFolder={handleMoveFeedToFolder}
            onAddSource={() => { handleGlobalAdd(); }}
            onMarkAllRead={handleMarkFeedAllRead}
            onUnsubscribeFeed={async (feedId) => { await deleteFeed(feedId); handleFeedDeleted(feedId); }}
          />
        </Suspense>
      )}

      {whatsNewOpen && user && feedsLoaded && (onboardingDone || feeds.length > 0) && (
        <Suspense fallback={null}>
          <WhatsNew
            isMobile={isMobile}
            onDismiss={() => { setWhatsNewOpen(false); try { localStorage.setItem("fb-whats-new-2", "1"); } catch {} }}
            onChooseTheme={() => { setWhatsNewOpen(false); try { localStorage.setItem("fb-whats-new-2", "1"); } catch {} navigateTo("settings"); }}
          />
        </Suspense>
      )}

      {moreMenuOpen && (
        <Suspense fallback={null}>
          <MoreMenuSheet active={page} onNavigate={navigateTo} onClose={() => setMoreMenuOpen(false)} feedErrorCount={feedErrorCount} />
        </Suspense>
      )}

      <WriteErrorToast />
      <Suspense fallback={null}><PWAInstallBanner /></Suspense>

      {editingFolder && (
        <Suspense fallback={null}>
          <FolderModal
            folder={editingFolder === "new" ? null : editingFolder}
            onSave={handleSaveFolder}
            onDelete={handleDeleteFolder}
            onClose={() => setEditingFolder(null)}
          />
        </Suspense>
      )}
      </SilentBoundary>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </ThemeProvider>
  );
}
