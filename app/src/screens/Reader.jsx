import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchArticleContent } from "@api";
import { useStore } from "../store.jsx";
import { usePlayer } from "../player.jsx";
import { usePrefs, setPref, FONTS, SPACING } from "../prefs.js";
import { articleBlocks, blocksFromText, countMinutes, highlightRanges, indexSentences, segmentBlock } from "../lib/text.js";
import { ago, hostOf, isHttp } from "../lib/format.js";
import { Choice, Dot, Icon, IconButton, Sheet } from "../ui.jsx";
import { CardSheet } from "../sheets.jsx";

const TAGS = { head: "h2", quote: "blockquote", item: "li", p: "p" };
const THEMES = [["auto", "Auto"], ["white", "White"], ["sepia", "Sepia"], ["dark", "Dark"]];

const Block = memo(function Block({ block, sentences, marks, word, active, picked }) {
  if (block.type === "img") return <img src={block.src} alt={block.alt} loading="lazy" referrerPolicy="no-referrer" onError={e => { e.currentTarget.hidden = true; }} />;
  const Tag = TAGS[block.type];
  return <Tag>{segmentBlock(block.text, sentences, marks, word).map((s, i) => (
    <span key={i} data-s={s.sentence >= 0 ? s.sentence : undefined} data-h={s.highlight?.id}
      className={[s.sentence === active && s.sentence >= 0 && "now", s.sentence === picked && s.sentence >= 0 && "picked", s.word && "word", s.highlight && `hl hl-${s.highlight.color || "yellow"}`].filter(Boolean).join(" ") || undefined}>{s.text}</span>
  ))}</Tag>;
});

function ReadingOptions({ onClose }) {
  const p = usePrefs();
  return (
    <Sheet title="Reading" onClose={onClose}>
      <div className="theme-row" role="radiogroup" aria-label="Page color">{THEMES.map(([id, name]) => (
        <button key={id} type="button" role="radio" aria-checked={p.theme === id} className="theme-opt" onClick={() => setPref({ theme: id })}><span className={`theme-swatch r-${id}`}>Aa</span>{name}</button>))}</div>
      <h3>Font</h3>
      <Choice label="Font" value={p.font} onChange={font => setPref({ font })} options={Object.entries(FONTS).map(([id, [name]]) => [id, name])} />
      <label className="slider"><span>Text size</span><input type="range" min="16" max="30" value={p.size} onChange={e => setPref({ size: Number(e.target.value) })} /><span>{p.size}</span></label>
      <h3>Line spacing</h3>
      <Choice label="Line spacing" value={p.spacing} onChange={spacing => setPref({ spacing })} options={Object.entries(SPACING).map(([id, [name]]) => [id, name])} />
    </Sheet>
  );
}

export default function Reader({ url, onClose }) {
  const store = useStore(), player = usePlayer(), prefs = usePrefs();
  const { highlights, saved, read, setArticleRead, toggleSaved, noteOpened, saveProgress, saveCard, say } = store;
  const item = useMemo(() => store.findArticle(url) || { url, title: hostOf(url), source: hostOf(url) }, [url, store.articles, saved]);
  const itemRef = useRef(item);
  itemRef.current = item; // a direct link can open before the feeds have loaded
  const [doc, setDoc] = useState({ status: "loading", blocks: [], title: item.title });
  const [attempt, setAttempt] = useState(0);
  const [pct, setPct] = useState(store.progress[url] || 0);
  const [pick, setPick] = useState(null); // { passage, index } — a tapped sentence or a text selection
  const [card, setCard] = useState(null);
  const [options, setOptions] = useState(false);
  const scroller = useRef(null), body = useRef(null), follow = useRef(true);

  useEffect(() => {
    if (!isHttp(url)) { setDoc({ status: "error", blocks: [], title: item.title }); return; }
    let on = true;
    setDoc(d => ({ ...d, status: "loading" }));
    fetchArticleContent(url).then(a => ({ blocks: articleBlocks({ ...a, title: item.title }), title: item.title || a.title }))
      .catch(() => ({ blocks: [], title: item.title }))
      .then(d => {
        if (!on) return;
        const item = itemRef.current, partial = !d.blocks.length;
        const blocks = partial ? blocksFromText(item.fullText || item.description) : d.blocks;
        setDoc({ status: blocks.length ? "ready" : "error", blocks, title: d.title, partial, minutes: countMinutes(blocks) });
        if (blocks.length) noteOpened({ url, title: d.title, source: item.source }, partial ? null : countMinutes(blocks));
      });
    return () => { on = false; };
  }, [url, attempt]); // eslint-disable-line

  const sentences = useMemo(() => indexSentences(doc.blocks).map((s, index) => ({ ...s, index })), [doc.blocks]);
  const byBlock = useMemo(() => doc.blocks.map((_, i) => sentences.filter(s => s.block === i)), [doc.blocks, sentences]);
  const mine = useMemo(() => highlights.filter(h => h.article_url === url), [highlights, url]);
  const marks = useMemo(() => doc.blocks.map(b => (b.text ? highlightRanges(b.text, mine) : [])), [doc.blocks, mine]);

  const listening = player.article?.url === url;
  const active = listening ? player.index : -1;

  // Open where you left off.
  useEffect(() => {
    const el = scroller.current, at = store.progress[url];
    if (doc.status === "ready" && el && at > 2 && at < 98) el.scrollTop = (at / 100) * (el.scrollHeight - el.clientHeight);
  }, [doc.status]); // eslint-disable-line

  const saveTimer = useRef(), latest = useRef(null);
  const record = useCallback(v => {
    setPct(v); latest.current = v;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => { latest.current = null; saveProgress(url, v); }, 1200);
  }, [url]); // eslint-disable-line
  useEffect(() => () => { clearTimeout(saveTimer.current); if (latest.current != null) saveProgress(url, latest.current); }, []); // eslint-disable-line

  const finished = useRef(read.has(url));
  function finish() { if (!finished.current) { finished.current = true; setArticleRead(item, true, { quiet: true }); } }
  function onScroll() {
    const el = scroller.current, room = el.scrollHeight - el.clientHeight;
    if (doc.status !== "ready" || room < 40) return;
    const v = Math.min(100, Math.round((el.scrollTop / room) * 100));
    if (v !== pct) record(v);
    if (v >= 97) finish();
  }

  // Keep the spoken sentence in view, unless the reader has scrolled away.
  useEffect(() => {
    if (active < 0 || !player.playing || !follow.current) return;
    const el = body.current?.querySelector(`[data-s="${active}"]`);
    el?.scrollIntoView({ block: "center", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    if (sentences.length && active === sentences.length - 1) finish();
  }, [active, player.playing]); // eslint-disable-line

  // A text selection becomes the picked passage once it settles.
  useEffect(() => {
    let t;
    const f = () => { clearTimeout(t); t = setTimeout(() => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !body.current?.contains(sel.anchorNode) || !body.current.contains(sel.focusNode)) return;
      const passage = sel.toString().trim();
      const from = sel.getRangeAt(0).startContainer.parentElement?.closest("[data-s]");
      if (passage) setPick({ passage, index: Number(from?.dataset.s ?? 0), selection: true });
    }, 250); };
    document.addEventListener("selectionchange", f);
    return () => { clearTimeout(t); document.removeEventListener("selectionchange", f); };
  }, []);

  function onTap(e) {
    if (!window.getSelection()?.isCollapsed) return;
    const span = e.target.closest("[data-s],[data-h]");
    if (!span) { setPick(null); return; }
    if (span.dataset.h) { setCard(mine.find(h => String(h.id) === span.dataset.h)); return; }
    const i = Number(span.dataset.s);
    setPick(p => (p && !p.selection && p.index === i ? null : { passage: sentences[i].text, index: i }));
  }
  const clearPick = () => { setPick(null); window.getSelection()?.removeAllRanges(); };

  // J and K step through sentences; Escape clears, then closes.
  useEffect(() => {
    const f = e => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || card || options || document.querySelector("[role=dialog]") || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.key === "Escape") { if (pick) clearPick(); else onClose(); return; }
      const step = { j: 1, k: -1 }[e.key];
      if (!step || !sentences.length) return;
      const i = Math.min(Math.max((pick?.index ?? -1) + step, 0), sentences.length - 1);
      setPick({ passage: sentences[i].text, index: i });
      body.current?.querySelector(`[data-s="${i}"]`)?.scrollIntoView({ block: "nearest" });
    };
    document.addEventListener("keydown", f);
    return () => document.removeEventListener("keydown", f);
  });

  const article = { url, title: doc.title, source: item.source || hostOf(url) };
  async function highlight(passage) {
    try { await saveCard({ passage, note: "", tags: [], color: "yellow", article }); clearPick(); }
    catch { say("That didn't save. Check your connection and try again."); }
  }
  function listen(from) {
    follow.current = true;
    if (from != null) player.play(article, sentences, from);
    else if (listening) player.playing ? player.pause() : player.resume();
    else player.play(article, sentences, sentences.findIndex(s => s.block >= firstVisibleBlock()));
    clearPick();
  }
  function firstVisibleBlock() {
    const top = scroller.current.getBoundingClientRect().top + 64;
    const i = [...body.current.children].findIndex(el => el.getBoundingClientRect().bottom > top);
    return Math.max(0, i);
  }

  const isSaved = saved.some(s => s.url === url), isRead = read.has(url);
  const shownPct = listening && player.count ? Math.round((player.index / player.count) * 100) : pct;
  const left = doc.minutes ? Math.ceil(doc.minutes * (1 - shownPct / 100)) : 0;
  const spoken = listening && player.word && sentences[player.index];
  const [bg, fg] = store.colorOfFeed(article.source);
  return (
    <article className={`reader r-${prefs.theme}`} aria-label={doc.title} style={{ "--feed": bg, "--on-feed": fg, "--read-font": FONTS[prefs.font][1], "--read-size": `${prefs.size}px`, "--read-line": SPACING[prefs.spacing][1], "--read-box": FONTS[prefs.font][2] }}>
      <div className="reader-top">
        <IconButton name="left" label="Close article" onClick={onClose} />
        <span className="reader-source">{article.source}</span>
        {isHttp(url) && <a className="icon-btn" href={url} target="_blank" rel="noopener noreferrer" aria-label="Open the original" title="Open the original"><Icon name="out" size={22} /></a>}
      </div>
      <div className="reader-scroll" ref={scroller} onScroll={onScroll} onWheel={() => { follow.current = false; }} onTouchMove={() => { follow.current = false; }} tabIndex={0} aria-label="Article text">
        <header className="reader-title"><div><h1>{doc.title}</h1><p>{[item.author, item.date && ago(item.date), doc.minutes && `${doc.minutes} min read`].filter(Boolean).join(", ")}</p></div></header>
        <div className="reader-page">
          {doc.status === "loading" && <p className="reader-note" role="status">Getting the article</p>}
          {doc.status === "error" && <div className="reader-note"><p>This page couldn't be opened here. The site may block readers.</p>
            <div className="btn-row"><button type="button" className="secondary" onClick={() => setAttempt(a => a + 1)}>Try again</button></div></div>}
          {doc.status === "ready" && <>
            <div ref={body} className="reader-body" onClick={onTap}>
              {doc.blocks.map((b, i) => <Block key={i} block={b} sentences={byBlock[i]} marks={marks[i]} active={sentences[active]?.block === i ? active : -2}
                picked={pick && !pick.selection && sentences[pick.index]?.block === i ? pick.index : -2} word={spoken && spoken.block === i ? player.word : null} />)}
            </div>
            {doc.partial && <p className="reader-note">Only the feed's own text is available. The site didn't share the full page.</p>}
            {mine.length > 0 && <section className="kept-here"><h2>What you kept</h2><ul>{[...mine].reverse().map(h => (
              <li key={h.id}><button type="button" onClick={() => setCard(h)}><Dot color={h.color} /><span><span className="kept-line">{h.passage}</span><small>{h.note || "Add a note in your own words"}</small></span></button></li>))}</ul></section>}
            <button type="button" className="secondary wide" onClick={() => { if (!isRead) setArticleRead(item, true); onClose(); }}>{isRead ? "Back to the list" : "Mark as read"}</button>
          </>}
        </div>
      </div>
      {doc.status === "ready" && <div className="reader-foot">
        <div className="track" role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={shownPct}><span style={{ width: `${shownPct}%` }} /></div>
        {pick ? <div className="tools pick" role="toolbar" aria-label="Selected passage">
            <button type="button" className="primary" onClick={() => highlight(pick.passage)}>Highlight</button>
            <button type="button" className="tool" onClick={() => setCard({ passage: pick.passage, article })}>Add note</button>
            {player.supported && <button type="button" className="tool" onClick={() => listen(pick.index)}>Listen</button>}
            <IconButton name="close" label="Clear selection" size={20} onClick={clearPick} />
          </div>
        : listening ? <div className="tools" role="toolbar" aria-label="Listening">
            <IconButton name="back" label="Back one sentence" onClick={() => player.jump(player.index - 1)} />
            <button type="button" className="play" aria-label={player.playing ? "Pause" : "Listen"} onClick={() => listen()}><Icon name={player.playing ? "pause" : "play"} /></button>
            <IconButton name="forward" label="Forward one sentence" onClick={() => player.jump(player.index + 1)} />
            <button type="button" className="tool" aria-label={`Speed ${player.speed}, change`} onClick={player.cycleSpeed}>{player.speed.toFixed(1)}×</button>
            <span className="grow" />
            <IconButton name="pen" label="Make a card from this sentence" onClick={() => { player.pause(); setCard({ passage: sentences[player.index].text, article }); }} />
            <IconButton name="close" label="Stop listening" size={20} onClick={player.close} />
          </div>
        : <div className="tools" role="toolbar" aria-label="Article">
            {player.supported && <button type="button" className="listen" onClick={() => listen()}><Icon name="play" size={20} />Listen{left > 0 && <small>{left} min</small>}</button>}
            <span className="grow" />
            <button type="button" className="icon-btn aa" aria-label="Reading options" onClick={() => setOptions(true)}>Aa</button>
            <IconButton name="bookmark" fill={isSaved} label={isSaved ? "Remove from Saved" : "Save for later"} aria-pressed={isSaved} onClick={() => toggleSaved({ url, title: doc.title, source: article.source })} />
            <IconButton name="check" className={isRead ? "on" : ""} label={isRead ? "Mark as unread" : "Mark as read"} aria-pressed={isRead} onClick={() => { finished.current = true; setArticleRead(item, !isRead); }} />
          </div>}
      </div>}
      {card && <CardSheet card={card} onClose={savedIt => { setCard(null); if (savedIt) clearPick(); }} />}
      {options && <ReadingOptions onClose={() => setOptions(false)} />}
    </article>
  );
}
