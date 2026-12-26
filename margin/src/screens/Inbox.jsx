import { useMemo, useState } from "react";
import { useStore } from "../store.jsx";
import { daySection, hostOf, plural, when } from "../lib/format.js";
import { href } from "../router.js";
import { Empty, Head, IconButton, Ring, Tile } from "../ui.jsx";
import { FeedsSheet } from "../sheets.jsx";

const ORDER = ["Today", "Yesterday", "This week", "Earlier"];
const PAGE = 60;

function Row({ item, current }) {
  const { read, progress, minutes, highlightCount, setArticleRead } = useStore();
  const done = read.has(item.url), kept = highlightCount[item.url];
  const words = item.fullText?.length > 1500 ? item.fullText.length / 5.7 : 0;
  const mins = minutes[item.url] || (words && Math.max(1, Math.round(words / 230)));
  const source = item.source || hostOf(item.url);
  return (
    <li className={done ? "row done" : "row"}>
      <button type="button" className="ring-btn" aria-pressed={done} aria-label={`${done ? "Mark as unread" : "Mark as read"}: ${item.title}`} onClick={() => setArticleRead(item, !done)}><Ring value={progress[item.url]} done={done} /></button>
      <a href={href("read", item.url)} aria-current={current === item.url ? "true" : undefined}>
        <Tile name={source} />
        <span className="row-text"><b>{item.title}</b><small>{mins ? <span className="mono">{mins}m</span> : item.date ? <span className="mono">{when(item.date)}</span> : null}<span className="row-source">{source}</span>{kept ? <span className="kept">{plural(kept, "card")}</span> : null}</small></span>
      </a>
    </li>
  );
}

export default function Inbox({ current, onAdd }) {
  const { articles, read, justRead, saved, feeds, feedErrors, refreshing, refresh, isReadable } = useStore();
  const [filter, setFilter] = useState(null);
  const [sheet, setSheet] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const readable = feeds.filter(isReadable);
  const feed = readable.find(f => f.id === filter);

  const savedUrls = useMemo(() => new Set(saved.map(s => s.url)), [saved]);
  const list = useMemo(() => articles.filter(a => (!feed || a.feedId === feed.id) && !savedUrls.has(a.url) && (!read.has(a.url) || justRead.has(a.url))), [articles, feed, savedUrls, read, justRead]);
  const unread = list.filter(a => !read.has(a.url)).length;
  const groups = useMemo(() => {
    const m = {};
    list.slice(0, shown).forEach(a => { (m[daySection(a.date)] ||= []).push(a); });
    return ORDER.filter(k => m[k]).map(k => [k, m[k]]);
  }, [list, shown]);
  const someday = feed ? [] : saved;
  const failed = readable.filter(f => feedErrors[f.id]).length;

  return (
    <>
      <Head title={feed ? feed.name : "Inbox"} detail={readable.length > 0 && <><span className="mono">{unread}</span> to read{feed ? "" : <> from {plural(readable.length, "feed")}</>}</>}>
        {readable.length > 0 && <IconButton name="refresh" label={refreshing ? "Checking feeds" : "Check for new articles"} className={refreshing ? "spin" : ""} disabled={refreshing} onClick={refresh} />}
        <IconButton name="options" label="Feeds and settings" onClick={() => setSheet(true)} />
      </Head>
      {failed > 0 && !refreshing && <p className="notice">{plural(failed, "feed")} couldn't be reached. <button type="button" className="text-btn" onClick={refresh}>Try again</button></p>}
      {readable.length === 0 && someday.length === 0 && <Empty title="Add your first feed"><button type="button" className="primary" onClick={onAdd}>Add a feed</button></Empty>}
      {groups.map(([name, items]) => <section key={name}><h2>{name}</h2><ul className="rows">{items.map(a => <Row key={a.url} item={a} current={current} />)}</ul></section>)}
      {list.length > shown && <button type="button" className="secondary more" onClick={() => setShown(n => n + PAGE)}>Show more</button>}
      {readable.length > 0 && list.length === 0 && (refreshing ? <p className="detail pad" role="status">Checking your feeds</p> : <Empty title="All read">New articles will show up here when your feeds publish them.</Empty>)}
      {someday.length > 0 && <section><h2>Someday</h2><ul className="rows">{someday.map(a => <Row key={a.url} item={a} current={current} />)}</ul></section>}
      {sheet && <FeedsSheet filter={filter} onFilter={id => { setFilter(id); setShown(PAGE); }} onClose={() => setSheet(false)} />}
    </>
  );
}
