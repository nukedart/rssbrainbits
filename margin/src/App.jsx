import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { getUser, onAuthChange } from "@api";
import { mergeUser } from "../../src/lib/mergeUser.js";
import { StoreProvider, useStore } from "./store.jsx";
import { PlayerProvider, usePlayer } from "./player.jsx";
import { usePrefs } from "./prefs.js";
import { href, useRoute, go } from "./router.js";
import { Icon, IconButton, Tile, Toast } from "./ui.jsx";
import { AddSheet } from "./sheets.jsx";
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

function MiniPlayer({ hidden }) {
  const p = usePlayer();
  if (!p.article || hidden) return null;
  return (
    <div className="mini"><a href={href("read", p.article.url)} className="mini-open"><Tile small name={p.article.source || p.article.title} /><span><b>{p.article.title}</b><small>{p.article.source}, <span className="mono">{p.speed.toFixed(1)}×</span></small></span></a>
      <IconButton name={p.playing ? "pause" : "play"} label={p.playing ? "Pause" : "Play"} onClick={p.playing ? p.pause : p.resume} />
      <IconButton name="close" label="Stop listening" size={20} onClick={p.close} /></div>
  );
}

function Shell() {
  const { status, load, toast, hideToast } = useStore();
  const { page, param } = useRoute();
  const [adding, setAdding] = useState(null);
  const lastTab = useRef(["inbox", null]);
  const scrolls = useRef({});
  const narrow = useNarrow();
  if (page !== "read") lastTab.current = [page, param];
  const key = page === "read" ? "inbox/" : `${page}/${param || ""}`;
  // Each screen comes back at the place it was left.
  useLayoutEffect(() => {
    window.scrollTo(0, scrolls.current[key] || 0);
    const f = () => { scrolls.current[key] = window.scrollY; };
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, [key, status]);

  const reading = page === "read";
  const tab = reading ? "inbox" : page;
  if (status === "loading") return <div className="center" role="status">Opening your reading</div>;
  if (status === "error") return <div className="center"><h1>Your reading didn't load</h1><p>Check your connection, then try again.</p><button type="button" className="primary" onClick={load}>Try again</button></div>;
  const covered = reading && narrow ? { inert: "" } : {}; // the reader covers everything on a phone
  return (
    <div className={`app on-${tab}${reading ? " reading" : ""}`}>
      <div className="bar" {...covered}>
        <MiniPlayer hidden={reading} />
        <div className="bar-row">
          <nav className="dock" aria-label="Main">{TABS.map(([id, name]) => <a key={id} href={href(id)} aria-current={tab === id ? "page" : undefined}><Icon name={id} size={22} /><span>{name}</span></a>)}</nav>
          <button type="button" className="add" aria-label="Add a feed or note" onClick={() => setAdding(page === "notes" ? "note" : "feed")}><Icon name="plus" size={26} /></button>
        </div>
      </div>
      <main className="screen" {...covered}>
        {tab === "inbox" && <Inbox current={reading ? param : null} onAdd={() => setAdding("feed")} />}
        {tab === "cards" && <Cards theme={param} />}
        {tab === "review" && <Review />}
        {tab === "notes" && <Notes onAdd={() => setAdding("note")} />}
      </main>
      {reading && <Reader key={param} url={param} onClose={() => go(...lastTab.current)} />}
      {tab === "inbox" && !reading && <aside className="reader-empty"><p>Pick an article to read it here.</p></aside>}
      {adding && <AddSheet start={adding} onClose={() => setAdding(null)} />}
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
  if (user === undefined) return <div className="center" role="status">Opening your reading</div>;
  if (!user) return <SignIn />;
  return <StoreProvider key={user.id} user={user}><PlayerProvider><Shell /></PlayerProvider></StoreProvider>;
}
