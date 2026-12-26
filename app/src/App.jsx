import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { getUser, onAuthChange } from "@api";
import { mergeUser } from "../../src/lib/mergeUser.js";
import { StoreProvider, useStore } from "./store.jsx";
import { PlayerProvider, usePlayer } from "./player.jsx";
import { usePrefs } from "./prefs.js";
import { href, useRoute, go } from "./router.js";
import { isDue } from "./lib/srs.js";
import logo from "../../public/favicon.svg";
import { FeedDot, Icon, IconButton, Toast } from "./ui.jsx";
import { AddSheet, SettingsSheet, useUnread } from "./sheets.jsx";
import Inbox from "./screens/Inbox.jsx";
import Reader from "./screens/Reader.jsx";
import Cards from "./screens/Cards.jsx";
import Review from "./screens/Review.jsx";
import Notes from "./screens/Notes.jsx";
import SignIn from "./screens/SignIn.jsx";

const TABS = [["inbox", "Inbox"], ["cards", "Cards"], ["review", "Review"], ["notes", "Notes"]];

function useAppearance() {
  const { appearance } = usePrefs();
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => { document.documentElement.dataset.theme = appearance === "system" ? (mq.matches ? "dark" : "light") : appearance; };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [appearance]);
}

function useNarrow() {
  const [narrow, setNarrow] = useState(() => window.matchMedia("(max-width: 999px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 999px)"), f = () => setNarrow(mq.matches);
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  return narrow;
}

function ListeningStrip() {
  const p = usePlayer();
  return (
    <div className="strip"><FeedDot name={p.article.source} />
      <a href={href("read", p.article.url)}><b>{p.article.title}</b><small>{p.playing ? "Reading aloud" : "Paused"}</small></a>
      <IconButton name={p.playing ? "pause" : "play"} label={p.playing ? "Pause" : "Play"} onClick={p.playing ? p.pause : p.resume} />
      <IconButton name="close" label="Stop listening" size={20} onClick={p.close} /></div>
  );
}

function SideFeeds({ view }) {
  const { feeds, isReadable, saved } = useStore();
  const unread = useUnread();
  return (
    <div className="side-feeds">
      <a href={href("inbox", "saved")} aria-current={view === "saved" ? "page" : undefined}><Icon name="bookmark" size={18} /><span>Saved</span><small>{saved.length || ""}</small></a>
      {feeds.filter(isReadable).map(f => <a key={f.id} href={href("inbox", f.id)} aria-current={view === f.id ? "page" : undefined}><FeedDot name={f.name || f.url} /><span>{f.name || f.url}</span><small>{unread[f.id] || ""}</small></a>)}
    </div>
  );
}

function Shell() {
  const { status, load, toast, hideToast, highlights, reviews } = useStore();
  const player = usePlayer();
  const { page, param } = useRoute();
  const [sheet, setSheet] = useState(null); // feed | note | settings
  const lastTab = useRef(["inbox", null]);
  const scrolls = useRef({});
  const narrow = useNarrow();
  const reading = page === "read";
  if (!reading) lastTab.current = [page, param];
  // Beside an open article, the list keeps showing what it showed before.
  const view = lastTab.current[0] === "inbox" ? lastTab.current[1] : null;
  const key = reading ? `inbox/${view || ""}` : `${page}/${param || ""}`;
  // Each screen comes back at the place it was left.
  useLayoutEffect(() => {
    window.scrollTo(0, scrolls.current[key] || 0);
    const f = () => { scrolls.current[key] = window.scrollY; };
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, [key, status]);

  const tab = reading ? "inbox" : page;
  if (status === "loading") return <div className="center" role="status">Opening Feedbox</div>;
  if (status === "error") return <div className="center"><h1>Feedbox didn't load</h1><p>Check your connection, then try again.</p><button type="button" className="primary" onClick={load}>Try again</button></div>;
  const covered = reading && narrow ? { inert: "" } : {}; // the reader covers everything on a phone
  const due = highlights.filter(h => isDue(reviews[h.id])).length;
  const strip = player.article && !(reading && (narrow || param === player.article.url));
  const tabLink = ([id, name]) => <a key={id} className="tab" href={href(id)} aria-current={tab === id && !(id === "inbox" && view && !narrow) ? "page" : undefined}><Icon name={id} size={22} /><span>{name}</span>{id === "review" && due > 0 && <small aria-label={`${due} due`}>{due}</small>}</a>;
  const add = <button type="button" className="add" aria-label="Add a feed or note" onClick={() => setSheet(page === "notes" ? "note" : "feed")}><Icon name="plus" size={24} /><span>Add</span></button>;
  return (
    <div className={`app on-${tab}${reading ? " reading" : ""}${strip ? " has-strip" : ""}`}>
      <div className="side" {...covered}>
        <a className="brand" href={href("inbox")}><img src={logo} alt="" width="32" height="32" />Feedbox</a>
        <nav aria-label="Main">{TABS.slice(0, 2).map(tabLink)}{add}{TABS.slice(2).map(tabLink)}</nav>
        <SideFeeds view={tab === "inbox" ? view : undefined} />
        {strip && <ListeningStrip />}
        <button type="button" className="side-settings" onClick={() => setSheet("settings")}><Icon name="options" size={20} />Settings</button>
      </div>
      <main className="screen" {...covered}>
        {tab === "inbox" && <Inbox key={view} view={view} current={reading ? param : null} onAdd={() => setSheet("feed")} onSettings={() => setSheet("settings")} />}
        {tab === "cards" && <Cards theme={param} />}
        {tab === "review" && <Review />}
        {tab === "notes" && <Notes />}
      </main>
      {reading && <Reader key={param} url={param} onClose={() => go(...lastTab.current)} />}
      {tab === "inbox" && !reading && <aside className="reader-empty"><p>Choose an article to read it here.</p></aside>}
      {sheet === "settings" ? <SettingsSheet onAdd={() => setSheet("feed")} onClose={() => setSheet(null)} /> : sheet && <AddSheet start={sheet} onClose={() => setSheet(null)} />}
      <Toast toast={toast} onHide={hideToast} />
    </div>
  );
}

export default function App() {
  useAppearance();
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    let on = true;
    const set = u => { if (on) setUser(prev => mergeUser(prev, u)); };
    getUser().then(set).catch(() => set(null));
    const { data: { subscription } } = onAuthChange(set);
    return () => { on = false; subscription.unsubscribe(); };
  }, []);
  if (user === undefined) return <div className="center" role="status">Opening Feedbox</div>;
  if (!user) return <SignIn />;
  return <StoreProvider key={user.id} user={user}><PlayerProvider><Shell /></PlayerProvider></StoreProvider>;
}
