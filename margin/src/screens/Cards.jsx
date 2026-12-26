import { useMemo, useState } from "react";
import { useStore } from "../store.jsx";
import { matchesTag } from "../../../src/lib/tags.js";
import { allHighlightsToMarkdown, downloadFile } from "../../../src/lib/exportUtils.js";
import { isDue } from "../lib/srs.js";
import { hostOf, isHttp, plural, themeName } from "../lib/format.js";
import { go, href } from "../router.js";
import { Dot, Empty, Head, IconButton } from "../ui.jsx";
import { CardSheet, NoteSheet } from "../sheets.jsx";

const NONE = "~";
const root = t => t.split("/")[0];

export function groupThemes(highlights, notes, reviews) {
  const m = new Map();
  const put = (x, kind) => {
    const roots = new Set((x.tags || []).map(root));
    (roots.size ? roots : [NONE]).forEach(t => {
      if (t === NONE && kind === "notes") return; // unfiled notes stay in Notes
      if (!m.has(t)) m.set(t, { tag: t, cards: [], notes: [], due: 0 });
      m.get(t)[kind].push(x);
      if (kind === "cards" && isDue(reviews[x.id])) m.get(t).due += 1;
    });
  };
  highlights.forEach(h => put(h, "cards"));
  notes.forEach(n => put(n, "notes"));
  return [...m.values()].sort((a, b) => (a.tag === NONE) - (b.tag === NONE) || b.cards.length - a.cards.length || a.tag.localeCompare(b.tag));
}
export function mainColor(cards) {
  const n = {};
  cards.forEach(c => { n[c.color] = (n[c.color] || 0) + 1; });
  return Object.keys(n).sort((a, b) => n[b] - n[a])[0];
}

const CardItem = ({ card, onEdit }) => (
  <li className="card-item"><button type="button" onClick={() => onEdit(card)} aria-label={`Edit card: ${card.passage}`}>
    <span className="quote">{card.passage}</span>{card.note && <span className="card-note">{card.note}</span>}</button>
    <span className="card-from"><Dot color={card.color} />{isHttp(card.article_url) ? <a href={href("read", card.article_url)}>{card.article_title || hostOf(card.article_url)}</a> : card.article_title}</span></li>
);

export default function Cards({ theme }) {
  const { highlights, notes, reviews } = useStore();
  const [query, setQuery] = useState(null);
  const [card, setCard] = useState(null);
  const [note, setNote] = useState(null);
  const themes = useMemo(() => groupThemes(highlights, notes, reviews), [highlights, notes, reviews]);
  const q = query?.trim().toLowerCase();
  const hit = x => [x.passage, x.note, x.body, x.article_title, ...(x.tags || [])].some(s => s?.toLowerCase().includes(q));

  let cards = null, small = [];
  if (theme) {
    const inTheme = x => (theme === NONE ? !(x.tags || []).length : (x.tags || []).some(t => matchesTag(t, theme)));
    cards = highlights.filter(inTheme);
    small = theme === NONE ? [] : notes.filter(inTheme);
  } else if (q) { cards = highlights.filter(hit); small = notes.filter(hit); }

  const named = themes.filter(t => t.tag !== NONE && t.cards.length).length;
  return (
    <>
      {theme && <a className="back" href={href("cards")}>All themes</a>}
      <Head title={theme ? (theme === NONE ? "No theme yet" : themeName(theme)) : "Cards"}
        detail={theme ? <>{plural(cards.length, "card")}{small.length > 0 && <>, {plural(small.length, "note")}</>}</> : <><span className="mono">{highlights.length}</span> {highlights.length === 1 ? "card" : "cards"} in <span className="mono">{named}</span> {named === 1 ? "theme" : "themes"}</>}>
        {!theme && highlights.length > 0 && <><IconButton name={query == null ? "search" : "close"} label={query == null ? "Search cards" : "Close search"} onClick={() => setQuery(s => (s == null ? "" : null))} />
          <IconButton name="export" label="Export cards as a file" onClick={() => downloadFile(allHighlightsToMarkdown(highlights), "cards.md", "text/markdown")} /></>}
      </Head>
      {!theme && query != null && <input className="search" type="search" autoFocus aria-label="Search cards and notes" placeholder="Search cards and notes" value={query} onChange={e => setQuery(e.target.value)} />}
      {cards ? <>
        {cards.length > 0 && <ul className="card-list">{cards.map(c => <CardItem key={c.id} card={c} onEdit={setCard} />)}</ul>}
        {small.length > 0 && <section><h2>Notes</h2><ul className="card-list">{small.map(n => <li key={n.id} className="card-item"><button type="button" onClick={() => setNote(n)}><span className="quote">{n.body}</span></button></li>)}</ul></section>}
        {cards.length + small.length === 0 && <Empty title={q ? "Nothing matches" : "No cards here"}>{q ? "Try a shorter word." : "Cards you file under this theme will show up here."}</Empty>}
      </> : themes.length === 0 ? <Empty title="No cards yet">Open an article, tap a sentence, and choose Highlight. It becomes a card.</Empty> : (
        <ul className="theme-list">{themes.map(t => (
          <li key={t.tag}><button type="button" onClick={() => go("cards", t.tag)}>
            <span className="theme-line"><Dot color={mainColor(t.cards)} /><b>{t.tag === NONE ? "No theme yet" : themeName(t.tag)}</b>{t.due > 0 && <span className="due">{t.due} due</span>}<span className="mono">{t.cards.length || plural(t.notes.length, "note")}</span></span>
            <span className="quote clamp">{t.cards[0]?.passage || t.notes[0]?.body}</span></button></li>))}</ul>
      )}
      {card && <CardSheet card={card} onClose={() => setCard(null)} />}
      {note && <NoteSheet note={note} onClose={() => setNote(null)} />}
    </>
  );
}
