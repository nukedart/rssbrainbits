import { useEffect, useState } from "react";
import { useStore } from "../store.jsx";
import { isDue } from "../lib/srs.js";
import { hostOf, plural, themeName } from "../lib/format.js";
import { href } from "../router.js";
import { Dot, Empty, Head, IconButton } from "../ui.jsx";
import { CardSheet } from "../sheets.jsx";

const SESSION = 10;

// Cards already on a schedule come first, most overdue first. New ones follow, oldest first.
export function pickSession(highlights, reviews, size = SESSION) {
  return highlights.filter(h => isDue(reviews[h.id]))
    .sort((a, b) => (reviews[a.id]?.next_review || "9999").localeCompare(reviews[b.id]?.next_review || "9999") || String(a.created_at).localeCompare(String(b.created_at)))
    .slice(0, size).map(h => h.id);
}

export default function Review() {
  const { highlights, reviews, rateCard } = useStore();
  const [queue, setQueue] = useState(() => pickSession(highlights, reviews));
  const [at, setAt] = useState(0);
  const [editing, setEditing] = useState(false);
  const cards = queue.map(id => highlights.find(h => h.id === id)).filter(Boolean);
  const card = cards[at];
  const due = highlights.filter(h => isDue(reviews[h.id])).length;

  const next = knew => { rateCard(card.id, knew); setAt(n => n + 1); };
  useEffect(() => {
    const f = e => {
      if (!card || editing || e.repeat || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("[role=dialog]")) return;
      if (e.key === "ArrowRight") next(true);
      if (e.key === "ArrowLeft") next(false);
    };
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  });

  if (!card) return (
    <>
      <Head title="Review" />
      {highlights.length === 0 ? <Empty title="Nothing to review yet">Highlight a sentence in any article and it will come back here.</Empty>
        : <Empty title={at ? "That's the set" : "You're caught up"}>{due > 0 ? <button type="button" className="primary" onClick={() => { setQueue(pickSession(highlights, reviews)); setAt(0); }}>Review {plural(Math.min(due, SESSION), "more card")}</button> : "Cards come back here when it's time to see them again."}</Empty>}
    </>
  );
  const tag = card.tags?.[0];
  return (
    <div className="review">
      <Head title="Review" detail={<><span className="mono">{at + 1}</span> of <span className="mono">{cards.length}</span> cards today</>}><IconButton name="pen" label="Edit this card" onClick={() => setEditing(true)} /></Head>
      <div className="track" role="progressbar" aria-label="Cards reviewed" aria-valuemin={0} aria-valuemax={cards.length} aria-valuenow={at}><span style={{ width: `${(at / cards.length) * 100}%` }} /></div>
      <section className="review-card" key={card.id} aria-live="polite">
        <p className="review-quote">{card.passage}</p>
        {card.note && <p className="review-note">{card.note}</p>}
        <p className="review-from"><Dot color={card.color} /><span>{tag && `${themeName(tag)}, `}{tag ? "from " : "From "}<a href={href("read", card.article_url)}>{card.article_title || hostOf(card.article_url)}</a></span></p>
      </section>
      <div className="review-actions"><button type="button" className="secondary" onClick={() => next(false)}>Show again soon</button><button type="button" className="primary" onClick={() => next(true)}>Next card</button></div>
      {editing && <CardSheet card={card} onClose={() => setEditing(false)} />}
    </div>
  );
}
