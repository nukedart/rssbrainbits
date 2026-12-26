import { useEffect, useMemo, useRef, useState } from "react";
import { useStore } from "../store.jsx";
import { ago, daySection, hostOf, plural } from "../lib/format.js";
import { href } from "../router.js";
import { Empty, FeedDot, Head, IconButton } from "../ui.jsx";
import { useUnread } from "../sheets.jsx";

const ORDER = ["Today", "Yesterday", "This week", "Earlier"];
const PAGE = 60;

function Article({ item, current, lead }) {
  const { read, progress, minutes, highlightCount, setArticleRead, colorOfFeed } = useStore();
  const [broken, setBroken] = useState(false);
  const done = read.has(item.url), kept = highlightCount[item.url], part = progress[item.url];
  const source = item.source || hostOf(item.url);
  const image = !broken && item.image;
  const [bg, fg] = colorOfFeed(source);
  const mins = minutes[item.url];
  const facts = [item.date && ago(item.date), !done && part > 2 && part < 97 ? `${part}% read` : mins && `${mins} min`].filter(Boolean).join(", ");
  const picture = image && <img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
  return (
    <li className={`item${lead ? " lead" : ""}${done ? " done" : ""}${lead && !image ? " solid" : ""}`} style={lead ? { "--feed": bg, "--on-feed": fg } : undefined}>
      <a className="item-link" href={href("read", item.url)} aria-current={current === item.url ? "true" : undefined}>
        {lead && picture}
        <span className="item-text"><b>{item.title}</b>{item.description && <span className="excerpt">{item.description}</span>}</span>
        {!lead && picture}
      </a>
      <div className="item-foot"><FeedDot name={source} /><span className="item-source">{source}</span><span className="item-facts">{facts}</span>{kept ? <span className="kept">{plural(kept, "card")}</span> : null}
        <IconButton name="check" size={20} className="item-check" aria-pressed={done} label={`${done ? "Mark as unread" : "Mark as read"}: ${item.title}`} onClick={() => setArticleRead(item, !done)} /></div>
    </li>
  );
}

export default function Inbox({ view, current, onAdd, onSettings }) {
  const { articles, read, justRead, saved, feeds, feedErrors, refreshing, refresh, isReadable, markAll } = useStore();
  const [shown, setShown] = useState(PAGE);
  const counts = useUnread();
  const readable = feeds.filter(isReadable);
  const feed = readable.find(f => f.id === view), isSaved = view === "saved";
  const strip = useRef(null);
  useEffect(() => { strip.current?.querySelector("[aria-current]")?.scrollIntoView({ inline: "center", block: "nearest" }); }, []);

  const list = useMemo(() => (isSaved
    ? saved.map(s => ({ ...articles.find(a => a.url === s.url), ...s, description: s.summary || articles.find(a => a.url === s.url)?.description }))
    : articles.filter(a => (!feed || a.feedId === feed.id) && (!read.has(a.url) || justRead.has(a.url)))), [articles, saved, isSaved, feed, read, justRead]);
  const unread = list.filter(a => !read.has(a.url)).length;
  const groups = useMemo(() => {
    if (isSaved) return [[null, list.slice(0, shown)]];
    const m = {};
    list.slice(0, shown).forEach(a => { (m[daySection(a.date)] ||= []).push(a); });
    return ORDER.filter(k => m[k]).map(k => [k, m[k]]);
  }, [list, shown, isSaved]);
  const failed = readable.filter(f => feedErrors[f.id]).length;

  return (
    <>
      <Head title={isSaved ? "Saved" : feed ? feed.name : "Inbox"} detail={isSaved ? plural(saved.length, "article") : readable.length > 0 && (unread ? `${unread} new ${unread === 1 ? "article" : "articles"}` : "Nothing new")}>
        {!isSaved && unread > 0 && <IconButton name="checks" label="Mark all as read" onClick={() => markAll(list)} />}
        {readable.length > 0 && <IconButton name="refresh" label={refreshing ? "Checking feeds" : "Check for new articles"} className={refreshing ? "spin" : ""} disabled={refreshing} onClick={refresh} />}
        <IconButton name="options" label="Settings" className="phone-only" onClick={onSettings} />
      </Head>
      {(readable.length > 0 || saved.length > 0) && <nav className="chips scroll-x feed-strip" aria-label="Feeds" ref={strip}>
        <a className="chip" href={href("inbox")} aria-current={!view ? "page" : undefined}>All</a>
        <a className="chip" href={href("inbox", "saved")} aria-current={isSaved ? "page" : undefined}>Saved</a>
        {readable.map(f => <a key={f.id} className="chip" href={href("inbox", f.id)} aria-current={view === f.id ? "page" : undefined}><FeedDot name={f.name || f.url} />{f.name || f.url}{counts[f.id] ? <small>{counts[f.id]}</small> : null}</a>)}
      </nav>}
      {failed > 0 && !refreshing && !isSaved && <p className="notice">{plural(failed, "feed")} couldn't be reached. <button type="button" className="text-btn" onClick={refresh}>Try again</button></p>}
      {readable.length === 0 && !isSaved && <Empty title="Add your first feed"><button type="button" className="primary" onClick={onAdd}>Add a feed</button></Empty>}
      {groups.map(([name, items], g) => <section key={name || "saved"}>{name && <h2>{name}</h2>}<ul>{items.map((a, i) => <Article key={a.url} item={a} current={current} lead={g === 0 && i === 0 && !isSaved} />)}</ul></section>)}
      {list.length > shown && <button type="button" className="secondary wide" onClick={() => setShown(n => n + PAGE)}>Show more</button>}
      {isSaved && list.length === 0 && <Empty title="Nothing saved">Use the bookmark in an article to keep it here for later.</Empty>}
      {!isSaved && readable.length > 0 && list.length === 0 && (refreshing ? <p className="detail gap" role="status">Checking your feeds</p> : <Empty title="All read">New articles show up here when your feeds publish them.</Empty>)}
    </>
  );
}
