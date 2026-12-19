// ── CardsPage — Ryan Holiday notecard theme browser ───────────
// Shows highlights grouped by their theme tags.
// Bucket view → click a theme → card list for that theme.
import { useState, useEffect, useMemo, useRef, useCallback, useDeferredValue, memo } from "react";
import { useTheme } from "../hooks/useTheme";
import { useAuth } from "../hooks/useAuth";
import { useBreakpoint } from "../hooks/useBreakpoint.js";
import { Spinner } from "../components/UI";
import TagsInput from "../components/TagsInput";
import ThemeGraph from "../components/ThemeGraph";
import { getAllHighlights, addHighlight, updateHighlightNote, updateHighlightTags, deleteHighlight, deleteHighlights, getHighlightReviews, replaceTagAcrossHighlights } from "../lib/supabase";
import { HIGHLIGHT_COLORS } from "../components/SelectionToolbar";
import { askQuestion } from "../lib/fetchers";
import { SHAPE } from "../lib/tokens";
import { relatedHighlights, coOccurringTags } from "../lib/zettel";
import { normalizeTag, matchesTag, highlightHasTag, rollUpTags, renameSubtree, withAncestors, buildTagTree } from "../lib/tags";

const AVATAR_COLORS = ["#2F6FED","#AA8439","#65D5C4","#8B5CF6","#EF4444","#22C55E","#F97316","#EC4899"];
function themeAvatar(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) & 0xFFFFFFFF;
  return { letter: (name[0] || "?").toUpperCase(), color: AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length] };
}

function navDirScroll(e) {
  const el = e.currentTarget;
  const top = el.scrollTop;
  const delta = top - (el._lastTop ?? top);
  el._lastTop = top;
  if (top < 80) { el._acc = 0; window.dispatchEvent(new CustomEvent("fb-nav-dir", { detail: "up" })); return; }
  if (Math.abs(delta) < 1) return;
  el._acc = (el._acc ?? 0) + delta;
  if (el._acc > 60) { el._acc = 0; window.dispatchEvent(new CustomEvent("fb-nav-dir", { detail: "down" })); }
  else if (el._acc < -60) { el._acc = 0; window.dispatchEvent(new CustomEvent("fb-nav-dir", { detail: "up" })); }
}

function TrashIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 4h12M5 4V2.5h6V4M6 7v5M10 7v5M3 4l1 9.5h8L13 4"/>
    </svg>
  );
}

const PAGE_SIZE = 50;
const CARD_WRAP_STYLE = { contentVisibility: "auto", containIntrinsicSize: "auto 160px" };

export default function CardsPage() {
  const { T } = useTheme();
  const { user } = useAuth();
  const { isMobile } = useBreakpoint();
  const [highlights, setHighlights] = useState([]);
  const [reviews, setReviews] = useState({});
  const [manageOpen, setManageOpen] = useState(false);
  const [manageTag, setManageTag] = useState(null);
  const [manageInput, setManageInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [selectedTheme, setSelectedTheme] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editNote, setEditNote] = useState("");
  const [showNewCard, setShowNewCard] = useState(false);
  const [sortAZ, setSortAZ] = useState(false);
  const [mapView, setMapView] = useState(false);
  const [filterQuery, setFilterQuery] = useState("");
  const [cardSearch, setCardSearch] = useState("");
  const [globalSearch, setGlobalSearch] = useState("");
  const [newCard, setNewCard] = useState({ passage: "", note: "", color: "yellow", tags: [] });
  const [chatInput, setChatInput]   = useState("");
  const [chatAnswer, setChatAnswer] = useState(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [shuffleHighlight, setShuffleHighlight] = useState(null);
  const [lastTheme, setLastTheme] = useState(null);
  const [edgePair, setEdgePair] = useState(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());

  const allExistingTags = useMemo(() =>
    [...new Set(highlights.flatMap(h => h.tags || []))].sort(),
  [highlights]);

  // Includes parents that exist only through their sub-tags.
  const manageTags = useMemo(() => withAncestors(allExistingTags), [allExistingTags]);

  const dueSet = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const s = new Set();
    highlights.forEach(h => {
      const r = reviews[h.id];
      if (!r || r.next_review <= today) s.add(h.id);
    });
    return s;
  }, [highlights, reviews]);

  const connectedCards = useMemo(() =>
    shuffleHighlight ? relatedHighlights(shuffleHighlight, highlights, 4) : [],
  [shuffleHighlight, highlights]);

  const edgeCards = useMemo(() =>
    edgePair ? highlights.filter(h => (h.tags || []).includes(edgePair.a) && (h.tags || []).includes(edgePair.b)) : [],
  [edgePair, highlights]);

  const relatedThemes = useMemo(() =>
    (selectedTheme && selectedTheme !== "__untagged__")
      ? coOccurringTags(selectedTheme, highlights.map(h => ({ ...h, tags: rollUpTags(h.tags, selectedTheme) })), 6)
      : [],
  [selectedTheme, highlights]);

  async function saveNote(h) {
    const note = editNote.trim();
    setHighlights(prev => prev.map(x => x.id === h.id ? { ...x, note } : x));
    setEditingId(null);
    try { await updateHighlightNote(h.id, note); } catch {}
  }

  async function applyTagChange(from, to, confirmMsg) {
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    try {
      const changed = await replaceTagAcrossHighlights(user.id, from, to);
      const map = new Map(changed.map(c => [c.id, c.tags]));
      setHighlights(prev => prev.map(x => map.has(x.id) ? { ...x, tags: map.get(x.id) } : x));
      const retag = t => (t && matchesTag(t, from)) ? (renameSubtree([t], from, to)[0] || null) : t;
      setSelectedTheme(retag);
      setLastTheme(retag);
    } catch { window.alert("Could not update tags. Please try again."); }
    setManageTag(null); setManageInput("");
  }

  async function updateTags(h, tags) {
    setHighlights(prev => prev.map(x => x.id === h.id ? { ...x, tags } : x));
    try { await updateHighlightTags(h.id, tags); } catch {}
  }

  async function handleDeleteCard(id) {
    setHighlights(prev => prev.filter(x => x.id !== id));
    try { await deleteHighlight(id); } catch {}
  }

  function toggleSelectCard(id) {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function exitSelectMode() {
    setSelectMode(false);
    setSelectedIds(new Set());
  }

  async function handleBulkDelete() {
    if (selectedIds.size === 0) return;
    if (!window.confirm(`Delete ${selectedIds.size} card${selectedIds.size !== 1 ? "s" : ""}?`)) return;
    const ids = [...selectedIds];
    setHighlights(prev => prev.filter(x => !selectedIds.has(x.id)));
    exitSelectMode();
    try { await deleteHighlights(ids); } catch {}
  }

  async function handleBulkAddTag() {
    if (selectedIds.size === 0) return;
    const tag = normalizeTag(window.prompt("Tag name"));
    if (!tag) return;
    const updates = highlights
      .filter(h => selectedIds.has(h.id))
      .map(h => ({ id: h.id, tags: [...new Set([...(h.tags || []), tag])] }));
    setHighlights(prev => prev.map(x => {
      const u = updates.find(u => u.id === x.id);
      return u ? { ...x, tags: u.tags } : x;
    }));
    exitSelectMode();
    try { await Promise.all(updates.map(u => updateHighlightTags(u.id, u.tags))); } catch {}
  }

  function shuffleSpotlight() {
    if (!highlights.length) return;
    setShuffleHighlight(highlights[Math.floor(Math.random() * highlights.length)]);
  }

  async function createCard() {
    const passage = newCard.passage.trim();
    if (!passage) return;
    const record = { passage, note: newCard.note.trim(), color: newCard.color, tags: newCard.tags };
    setShowNewCard(false);
    setNewCard({ passage: "", note: "", color: "yellow", tags: [] });
    try {
      const saved = await addHighlight(user.id, record);
      setHighlights(prev => [saved, ...prev]);
    } catch {}
  }

  function handleExport() {
    const today = new Date().toISOString().slice(0, 10);
    const sections = buckets
      .map(([tag, cards]) => [tag, cards.filter(h => h.tags.includes(tag))])
      .filter(([, cards]) => cards.length);
    const lines = [`# Feedbox Highlights`, `*Exported ${today} · ${highlights.length} highlight${highlights.length !== 1 ? "s" : ""} · ${sections.length} theme${sections.length !== 1 ? "s" : ""}*`, ""];
    sections.forEach(([tag, cards]) => {
      lines.push(`## ${tag}`, "");
      cards.forEach(h => {
        lines.push(`> ${(h.passage || "").replace(/\n/g, "\n> ")}`, "");
        if (h.note) lines.push(`**Note:** ${h.note}`, "");
        if ((h.tags || []).length > 1) lines.push(`*Tags: ${h.tags.join(", ")}*`, "");
        lines.push("---", "");
      });
    });
    if (untagged.length) {
      lines.push("## Untagged", "");
      untagged.forEach(h => {
        lines.push(`> ${(h.passage || "").replace(/\n/g, "\n> ")}`, "");
        if (h.note) lines.push(`**Note:** ${h.note}`, "");
        lines.push("---", "");
      });
    }
    const blob = new Blob([lines.join("\n")], { type: "text/markdown" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `feedbox-highlights-${today}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function handleChat(e) {
    e.preventDefault();
    if (!chatInput.trim() || chatLoading) return;
    setChatLoading(true);
    setChatAnswer(null);
    const themeCards = selectedTheme === "__untagged__"
      ? untagged
      : highlights.filter(h => highlightHasTag(h, selectedTheme));
    const context = themeCards
      .map(h => `Passage: ${h.passage}${h.note ? `\nNote: ${h.note}` : ""}`)
      .join("\n\n");
    try {
      const answer = await askQuestion(context, selectedTheme || "highlights", chatInput.trim());
      setChatAnswer(answer);
    } catch { setChatAnswer("Sorry, couldn't get an answer. Check that AI features are configured."); }
    setChatLoading(false);
  }

  useEffect(() => { setChatInput(""); setChatAnswer(null); }, [selectedTheme]);

  useEffect(() => {
    if (!user) return;
    const hKey = `fb-highlights-${user.id}`;
    const rKey = `fb-highlight-reviews-${user.id}`;
    try {
      const hs = JSON.parse(localStorage.getItem(hKey) || "null");
      const rs = JSON.parse(localStorage.getItem(rKey) || "null");
      if (hs && rs) {
        setHighlights(hs);
        const map = {};
        rs.forEach(r => { map[r.highlight_id] = r; });
        setReviews(map);
        setLoading(false);
      }
    } catch {}
    Promise.all([getAllHighlights(user.id), getHighlightReviews(user.id)])
      .then(([hs, rs]) => {
        setHighlights(hs);
        const map = {};
        rs.forEach(r => { map[r.highlight_id] = r; });
        setReviews(map);
        try { localStorage.setItem(hKey, JSON.stringify(hs)); } catch {}
        try { localStorage.setItem(rKey, JSON.stringify(rs)); } catch {}
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [user]);

  const themeTree = useMemo(() =>
    buildTagTree(highlights, { sortAZ, query: filterQuery }),
  [highlights, sortAZ, filterQuery]);
  const buckets = useMemo(() => themeTree.map(n => [n.tag, n.cards]), [themeTree]);

  const untagged = useMemo(() =>
    highlights.filter(h => !(h.tags || []).length),
  [highlights]);

  const dCardSearch = useDeferredValue(cardSearch);
  const dGlobalSearch = useDeferredValue(globalSearch);

  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  useEffect(() => { setVisibleCount(PAGE_SIZE); }, [selectedTheme, dCardSearch, dGlobalSearch]);

  // Stable handlers: always call the latest closures via a ref so memoized cards don't re-render.
  const hRef = useRef({});
  hRef.current = { saveNote, updateTags, handleDeleteCard, toggleSelectCard, editNote };
  const hs = useMemo(() => ({
    editStart: (h) => { setEditingId(h.id); setEditNote(h.note || ""); },
    editSave: (h) => hRef.current.saveNote(h),
    editCancel: () => setEditingId(null),
    updateTags: (h, tags) => hRef.current.updateTags(h, tags),
    deleteCard: (id) => hRef.current.handleDeleteCard(id),
    toggleSelect: (id) => hRef.current.toggleSelectCard(id),
    tagClick: (t) => { setLastTheme(t); setSelectedTheme(t); setCardSearch(""); },
    tagClickGlobal: (t) => { setGlobalSearch(""); setLastTheme(t); setSelectedTheme(t); setCardSearch(""); },
  }), []);

  const showMoreBtn = (total) => (
    <button
      onClick={() => setVisibleCount(c => c + PAGE_SIZE)}
      aria-label={`Show more cards, ${Math.min(PAGE_SIZE, total - visibleCount)} more`}
      style={{
        minHeight: 44, alignSelf: "center", padding: "0 20px", background: "transparent",
        color: T.accent, border: `1px solid ${T.border}`, borderRadius: SHAPE.radiusSm,
        fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit",
      }}
    >Show more ({total - visibleCount} remaining)</button>
  );

  const globalResults = useMemo(() => {
    const q = dGlobalSearch.trim().toLowerCase();
    if (!q) return null;
    return highlights.filter(h =>
      (h.passage || "").toLowerCase().includes(q) ||
      (h.note || "").toLowerCase().includes(q) ||
      (h.tags || []).some(t => t.toLowerCase().includes(q))
    );
  }, [highlights, dGlobalSearch]);

  if (loading) return (
    <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", background: T.bg }}>
      <Spinner size={24} />
    </div>
  );

  // ── Card list view (theme selected) ──────────────────────────
  if (selectedTheme) {
    const allCards = selectedTheme === "__untagged__"
      ? untagged
      : highlights.filter(h => highlightHasTag(h, selectedTheme));

    const cards = dCardSearch.trim()
      ? allCards.filter(h => {
          const q = dCardSearch.trim().toLowerCase();
          return (h.passage || "").toLowerCase().includes(q) || (h.note || "").toLowerCase().includes(q);
        })
      : allCards;

    const themeLabel = selectedTheme === "__untagged__" ? "Untagged" : selectedTheme;
    const av = selectedTheme === "__untagged__" ? null : themeAvatar(selectedTheme);

    return (
      <div onScroll={navDirScroll} style={{ flex: 1, overflowY: "auto", background: T.bg, minHeight: 0 }}>
        <div style={{ maxWidth: 740, margin: "0 auto", padding: isMobile ? "16px 14px 100px" : "28px 24px 80px" }}>

          {/* Header */}
          <div style={{ marginBottom: 20 }}>
            <button onClick={() => { setSelectedTheme(null); setCardSearch(""); }} style={{
              background: "none", border: "none", cursor: "pointer", color: T.textTertiary,
              fontSize: 13, fontFamily: "inherit", padding: "0 0 8px", display: "flex", alignItems: "center", gap: 4,
            }}
              onMouseEnter={e => e.currentTarget.style.color = T.accent}
              onMouseLeave={e => e.currentTarget.style.color = T.textTertiary}
            >
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10 3L5 8l5 5"/></svg>
              Cards
            </button>
            <div style={{ display: "flex", alignItems: "center", gap: 10, justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                {av && (
                  <div style={{
                    width: 38, height: 38, borderRadius: 10, flexShrink: 0,
                    background: av.color + "18", border: `1.5px solid ${av.color}44`,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 16, fontWeight: 700, color: av.color,
                  }}>
                    {av.letter}
                  </div>
                )}
                <div>
                  <div style={{ fontSize: isMobile ? 20 : 22, fontWeight: 700, color: T.text, letterSpacing: "-.02em" }}>
                    {themeLabel}
                  </div>
                  <div style={{ fontSize: 12, color: T.textTertiary, marginTop: 1 }}>
                    {allCards.length} card{allCards.length !== 1 ? "s" : ""}
                    {cardSearch && cards.length !== allCards.length ? ` · ${cards.length} matching` : ""}
                  </div>
                </div>
              </div>
              {allCards.length > 0 && (
                <button
                  onClick={() => { if (selectMode) exitSelectMode(); else { setEditingId(null); setSelectMode(true); } }}
                  style={{
                    flexShrink: 0, background: selectMode ? T.accentSurface : "transparent",
                    color: selectMode ? T.accent : T.textTertiary,
                    border: `1px solid ${selectMode ? T.accent : T.border}`,
                    borderRadius: SHAPE.radiusSm, padding: "6px 12px", cursor: "pointer",
                    fontSize: 13, fontWeight: 600, fontFamily: "inherit",
                  }}
                >{selectMode ? "Done" : "Select"}</button>
              )}
            </div>
          </div>

          {/* Related themes trail */}
          {relatedThemes.length > 0 && (
            <div style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: T.textTertiary, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 8 }}>
                Related themes
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {relatedThemes.map(({ tag, count }) => (
                  <button
                    key={tag}
                    onClick={() => { setLastTheme(tag); setSelectedTheme(tag); setCardSearch(""); }}
                    style={{
                      display: "inline-flex", alignItems: "center",
                      padding: "3px 8px", borderRadius: 20,
                      background: T.accentSurface, color: T.accent,
                      fontSize: 12, fontWeight: 500, border: `1px solid ${T.accent}33`,
                      cursor: "pointer", fontFamily: "inherit",
                    }}
                  >#{tag} · {count}</button>
                ))}
              </div>
            </div>
          )}

          {/* Search within theme */}
          {allCards.length > 3 && (
            <div style={{ marginBottom: 16, position: "relative" }}>
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
                style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: T.textTertiary, pointerEvents: "none" }}>
                <circle cx="6.5" cy="6.5" r="4.5"/><path d="M10 10l3.5 3.5"/>
              </svg>
              <input
                value={cardSearch}
                onChange={e => setCardSearch(e.target.value)}
                placeholder="Search passages and notes…"
                aria-label="Search passages and notes"
                style={{
                  width: "100%", boxSizing: "border-box",
                  background: T.surface, border: `1px solid ${T.border}`, borderRadius: SHAPE.radiusSm,
                  padding: "9px 12px 9px 32px", fontSize: 13, color: T.text, fontFamily: "inherit",
                  outline: "none", transition: "border-color .12s",
                }}
                onFocus={e => e.target.style.borderColor = T.accent}
                onBlur={e => e.target.style.borderColor = T.border}
              />
            </div>
          )}

          {/* Card stack */}
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {cards.slice(0, visibleCount).map(h => {
              const col = HIGHLIGHT_COLORS.find(c => c.id === h.color) || HIGHLIGHT_COLORS[0];
              const isEditing = editingId === h.id;
              return (
                <div key={h.id} style={CARD_WRAP_STYLE}>
                  <CardItem
                    h={h}
                    col={col}
                    reviewEntry={reviews[h.id]}
                    isEditing={isEditing}
                    editNote={isEditing ? editNote : ""}
                    allExistingTags={allExistingTags}
                    T={T}
                    onEditStart={hs.editStart}
                    onEditChange={setEditNote}
                    onEditSave={hs.editSave}
                    onEditCancel={hs.editCancel}
                    onUpdateTags={hs.updateTags}
                    onTagClick={hs.tagClick}
                    onDelete={hs.deleteCard}
                    allHighlights={isEditing ? highlights : undefined}
                    onOpenCard={setShuffleHighlight}
                    selectMode={selectMode}
                    isSelected={selectedIds.has(h.id)}
                    onToggleSelect={hs.toggleSelect}
                  />
                </div>
              );
            })}
            {cards.length > visibleCount && showMoreBtn(cards.length)}
          </div>

          {cards.length === 0 && (
            <div style={{ textAlign: "center", padding: "40px 0", color: T.textTertiary, fontSize: 13 }}>
              {cardSearch ? "No cards match your search." : "No cards in this theme yet."}
            </div>
          )}

          {/* Chat with highlights */}
          {allCards.length > 0 && (
            <div style={{ marginTop: 32, borderTop: `1px solid ${T.border}`, paddingTop: 24 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: T.textTertiary, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 12 }}>
                Ask about these {allCards.length} highlights
              </div>
              <form onSubmit={handleChat} style={{ display: "flex", gap: 8 }}>
                <input
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  placeholder={`Ask anything about "${themeLabel}"…`}
                  aria-label="Ask a question about your highlights"
                  disabled={chatLoading}
                  style={{
                    flex: 1, background: T.surface, border: `1px solid ${T.border}`, borderRadius: SHAPE.radiusSm,
                    padding: "10px 14px", fontSize: 13, color: T.text, fontFamily: "inherit",
                    outline: "none", transition: "border-color .12s",
                    opacity: chatLoading ? 0.6 : 1,
                  }}
                  onFocus={e => e.target.style.borderColor = T.accent}
                  onBlur={e => e.target.style.borderColor = T.border}
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim() || chatLoading}
                  style={{
                    background: T.accent, color: T.accentText, border: "none",
                    borderRadius: SHAPE.radiusSm, padding: "10px 16px", cursor: chatInput.trim() && !chatLoading ? "pointer" : "default",
                    fontSize: 13, fontWeight: 600, fontFamily: "inherit", flexShrink: 0,
                    opacity: !chatInput.trim() || chatLoading ? 0.5 : 1, transition: "opacity .1s",
                  }}
                >{chatLoading ? "…" : "Ask"}</button>
              </form>

              {chatAnswer && (
                <div style={{
                  marginTop: 14, padding: "14px 16px", background: T.surface,
                  border: `1px solid ${T.border}`, borderRadius: SHAPE.radiusMd,
                  fontSize: 13, color: T.text, lineHeight: 1.65,
                }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: T.accent, textTransform: "uppercase", letterSpacing: ".08em", marginBottom: 8 }}>Answer</div>
                  {chatAnswer}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bulk select action bar */}
        {selectMode && (
          <div style={{
            position: "fixed", bottom: isMobile ? 56 : 0, left: 0, right: 0, zIndex: 500,
            background: T.card, borderTop: `1px solid ${T.border}`,
            boxShadow: "0 -2px 16px rgba(0,0,0,.12)",
            display: "flex", alignItems: "center", gap: 8,
            padding: `12px 16px calc(12px + env(safe-area-inset-bottom, 0px))`,
          }}>
            <span style={{ flex: 1, fontSize: 14, fontWeight: 600, color: T.text }}>
              {selectedIds.size} selected
            </span>
            <button onClick={handleBulkAddTag} disabled={selectedIds.size === 0} style={{
              background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8,
              padding: "7px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer",
              color: T.text, fontFamily: "inherit", transition: "background .1s",
            }}
              onMouseEnter={e => { e.currentTarget.style.background = T.surface2; }}
              onMouseLeave={e => { e.currentTarget.style.background = T.surface; }}
            >Add tag</button>
            <button onClick={handleBulkDelete} disabled={selectedIds.size === 0} style={{
              background: T.surface, border: `1px solid ${T.border}`, borderRadius: 8,
              padding: "7px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer",
              color: T.danger, fontFamily: "inherit", transition: "background .1s",
            }}
              onMouseEnter={e => { e.currentTarget.style.background = T.surface2; }}
              onMouseLeave={e => { e.currentTarget.style.background = T.surface; }}
            >Delete</button>
            <button onClick={exitSelectMode} style={{
              background: T.accentSurface, border: `1px solid ${T.accent}`, borderRadius: 8,
              padding: "7px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer",
              color: T.accent, fontFamily: "inherit",
            }}>Cancel</button>
          </div>
        )}
      </div>
    );
  }

  // ── Bucket view (all themes) ──────────────────────────────────
  return (
    <div onScroll={navDirScroll} style={{ flex: 1, overflowY: "auto", background: T.bg, minHeight: 0 }}>
      <div style={{ maxWidth: 720, margin: "0 auto", padding: isMobile ? "56px 24px 100px" : "56px 24px 80px" }}>

        {/* Header */}
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 24 }}>
          <div>
            <h1 style={{ margin: 0, fontSize: 36, fontWeight: 600, color: T.text, letterSpacing: "-0.02em", lineHeight: 1.1 }}>Cards</h1>
            <div style={{ fontSize: 15, color: T.textTertiary, marginTop: 6 }}>
              {highlights.length} card{highlights.length !== 1 ? "s" : ""} in {buckets.length} theme{buckets.length !== 1 ? "s" : ""}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexShrink: 0 }}>
            {highlights.length > 0 && (
              <button
                onClick={handleExport}
                title="Export highlights as Markdown"
                aria-label="Export highlights as Markdown"
                style={{ display:"flex", alignItems:"center", justifyContent:"center", width:44, height:44, background:"transparent", color:T.textTertiary, border:"none", borderRadius:999, cursor:"pointer", transition:"color .12s" }}
                onMouseEnter={e => { e.currentTarget.style.color=T.text; }}
                onMouseLeave={e => { e.currentTarget.style.color=T.textTertiary; }}
              >
                <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M8 2v9M4 8l4 4 4-4M2 14h12"/></svg>
              </button>
            )}
          <button
            onClick={() => setShowNewCard(true)}
            style={{
              display: "flex", alignItems: "center", gap: 6,
              background: T.accent, color: T.accentText, border: "none",
              borderRadius: 999, padding: "0 18px", minHeight: 44, cursor: "pointer",
              fontSize: 15, fontWeight: 600, fontFamily: "inherit", flexShrink: 0,
              transition: "opacity .12s",
            }}
            onMouseEnter={e => e.currentTarget.style.opacity = ".85"}
            onMouseLeave={e => e.currentTarget.style.opacity = "1"}
          >
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 1v10M1 6h10"/></svg>
            New card
          </button>
          </div>
        </div>

        {/* Global search */}
        <div style={{ marginBottom: 16, position: "relative" }}>
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
            style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: T.textTertiary, pointerEvents: "none" }}>
            <circle cx="6.5" cy="6.5" r="4.5"/><path d="M10 10l3.5 3.5"/>
          </svg>
          <input
            value={globalSearch}
            onChange={e => setGlobalSearch(e.target.value)}
            placeholder="Search all highlights and notes…"
            aria-label="Search all highlights and notes"
            style={{
              width: "100%", boxSizing: "border-box",
              background: T.surface, border: `1px solid ${globalSearch ? T.accent : T.border}`, borderRadius: SHAPE.radiusSm,
              padding: "9px 12px 9px 32px", fontSize: 13, color: T.text, fontFamily: "inherit",
              outline: "none", transition: "border-color .12s",
            }}
            onFocus={e => e.target.style.borderColor = T.accent}
            onBlur={e => { if (!globalSearch) e.target.style.borderColor = T.border; }}
          />
          {globalSearch && (
            <button onClick={() => setGlobalSearch("")} aria-label="Clear search" style={{ position:"absolute", right:10, top:"50%", transform:"translateY(-50%)", background:"none", border:"none", cursor:"pointer", color:T.textTertiary, fontSize:16, lineHeight:1, padding:2 }}>×</button>
          )}
        </div>

        {/* New Card Modal */}
        {showNewCard && (
          <div
            onClick={e => { if (e.target === e.currentTarget) setShowNewCard(false); }}
            onKeyDown={e => { if (e.key === "Escape") setShowNewCard(false); }}
            style={{
              position: "fixed", inset: 0, zIndex: 800,
              background: "rgba(0,0,0,.55)",
              display: "flex", alignItems: "center", justifyContent: "center",
              padding: 20, animation: "fadeIn .15s ease",
            }}
          >
            <div role="dialog" aria-modal="true" aria-label="New card" style={{
              background: T.card, borderRadius: SHAPE.radiusCard, padding: "24px",
              width: "100%", maxWidth: 500, boxShadow: SHAPE.shadowFloat,
              display: "flex", flexDirection: "column", gap: 16,
            }}>
              <div style={{ fontSize: 17, fontWeight: 700, color: T.text, letterSpacing: "-.02em" }}>New card</div>

              {/* Passage */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, color: T.textTertiary, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 7 }}>Passage</div>
                <textarea
                  autoFocus
                  value={newCard.passage}
                  onChange={e => setNewCard(p => ({ ...p, passage: e.target.value }))}
                  placeholder="The passage or quote you want to remember…"
                  aria-label="Passage"
                  style={{
                    width: "100%", boxSizing: "border-box", minHeight: 96, resize: "vertical",
                    background: T.surface, border: `1px solid ${T.border}`, borderRadius: SHAPE.radiusSm,
                    padding: "10px 13px", fontSize: 15, color: T.text, lineHeight: 1.65,
                    fontFamily: "var(--reader-font-family)", fontStyle: "italic",
                    outline: "none", transition: "border-color .12s",
                  }}
                  onFocus={e => e.target.style.borderColor = T.accent}
                  onBlur={e => e.target.style.borderColor = T.border}
                />
              </div>

              {/* Annotation */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, color: T.textTertiary, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 7 }}>
                  Annotation <span style={{ fontWeight: 400, textTransform: "none", opacity: .7 }}>— optional</span>
                </div>
                <textarea
                  value={newCard.note}
                  onChange={e => setNewCard(p => ({ ...p, note: e.target.value }))}
                  placeholder="Your synthesis in your own words…"
                  aria-label="Annotation"
                  style={{
                    width: "100%", boxSizing: "border-box", minHeight: 72, resize: "vertical",
                    background: T.surface, border: `1px solid ${T.border}`, borderRadius: SHAPE.radiusSm,
                    padding: "10px 13px", fontSize: 13, color: T.text, lineHeight: 1.6,
                    fontFamily: "inherit", outline: "none", transition: "border-color .12s",
                  }}
                  onFocus={e => e.target.style.borderColor = T.accent}
                  onBlur={e => e.target.style.borderColor = T.border}
                />
              </div>

              {/* Tags */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, color: T.textTertiary, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 7 }}>Tags</div>
                <TagsInput
                  tags={newCard.tags}
                  onAdd={tag => setNewCard(p => ({ ...p, tags: [...new Set([...p.tags, tag])] }))}
                  onRemove={tag => setNewCard(p => ({ ...p, tags: p.tags.filter(t => t !== tag) }))}
                  allTags={allExistingTags}
                />
              </div>

              {/* Color */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, color: T.textTertiary, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 7 }}>Highlight color</div>
                <div style={{ display: "flex", gap: 8 }}>
                  {HIGHLIGHT_COLORS.map(c => (
                    <button key={c.id} onClick={() => setNewCard(p => ({ ...p, color: c.id }))}
                      aria-label={c.label}
                      style={{
                        width: 28, height: 28, borderRadius: 8,
                        border: `2.5px solid ${newCard.color === c.id ? c.border : "transparent"}`,
                        background: c.bg, cursor: "pointer", transition: "border-color .12s, box-shadow .12s",
                        boxShadow: newCard.color === c.id ? `0 0 0 2px ${T.bg}, 0 0 0 4px ${c.border}` : "none",
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Actions */}
              <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", paddingTop: 4 }}>
                <button onClick={() => setShowNewCard(false)} style={{
                  background: T.surface2, border: "none", borderRadius: SHAPE.radiusSm, padding: "9px 18px",
                  cursor: "pointer", color: T.textSecondary, fontSize: 13, fontFamily: "inherit",
                }}>Cancel</button>
                <button
                  onClick={createCard}
                  disabled={!newCard.passage.trim()}
                  style={{
                    background: newCard.passage.trim() ? T.accent : T.surface2,
                    color: newCard.passage.trim() ? T.accentText : T.textTertiary,
                    border: "none", borderRadius: SHAPE.radiusSm, padding: "9px 22px",
                    cursor: newCard.passage.trim() ? "pointer" : "default",
                    fontSize: 13, fontWeight: 600, fontFamily: "inherit", transition: "background .15s, color .15s",
                  }}
                >Save card</button>
              </div>
            </div>
          </div>
        )}

        {/* Shuffle spotlight modal */}
        {shuffleHighlight && (
          <div
            tabIndex={-1}
            ref={el => el?.focus()}
            onClick={e => { if (e.target === e.currentTarget) setShuffleHighlight(null); }}
            onKeyDown={e => { if (e.key === "Escape") setShuffleHighlight(null); }}
            style={{
              position: "fixed", inset: 0, zIndex: 800,
              background: T.overlay,
              display: "flex", alignItems: "center", justifyContent: "center",
              padding: 20, animation: "fadeIn .15s ease", outline: "none",
            }}
          >
            <div role="dialog" aria-modal="true" aria-label="Highlight spotlight" style={{
              position: "relative", background: T.card, borderRadius: SHAPE.radiusCard,
              border: `1px solid ${T.border}`, boxShadow: SHAPE.shadowFloat,
              width: "100%", maxWidth: 520, padding: "24px",
              display: "flex", flexDirection: "column", gap: 16,
            }}>
              <button
                onClick={() => setShuffleHighlight(null)}
                aria-label="Close"
                style={{
                  position: "absolute", top: 16, right: 16,
                  background: T.surface2, border: "none", borderRadius: SHAPE.radiusSm,
                  width: 28, height: 28, cursor: "pointer", color: T.textSecondary, fontSize: 16,
                  display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "inherit",
                }}
              >×</button>

              <div style={{
                fontSize: 16, color: T.text, lineHeight: 1.65, fontStyle: "italic",
                fontFamily: "var(--reader-font-family)", paddingRight: 24,
              }}>
                "{shuffleHighlight.passage}"
              </div>

              {shuffleHighlight.note && (
                <div style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.6 }}>
                  {shuffleHighlight.note}
                </div>
              )}

              {(shuffleHighlight.tags || []).length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {shuffleHighlight.tags.map(tag => (
                    <span key={tag} style={{
                      display: "inline-flex", alignItems: "center",
                      padding: "3px 8px", borderRadius: 20,
                      background: T.accentSurface, color: T.accent,
                      fontSize: 12, fontWeight: 500, border: `1px solid ${T.accent}33`,
                    }}>#{tag}</span>
                  ))}
                </div>
              )}

              {shuffleHighlight.article_title && (
                <div style={{ fontSize: 12, color: T.textTertiary }}>
                  {shuffleHighlight.article_title}
                </div>
              )}

              {connectedCards.length > 0 && (
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: T.textTertiary, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 8 }}>
                    Connected cards
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    {connectedCards.map(c => (
                      <button
                        key={c.id}
                        onClick={() => setShuffleHighlight(c)}
                        style={{
                          display: "flex", alignItems: "center", gap: 8,
                          background: "none", border: "none", cursor: "pointer",
                          padding: "6px 8px", borderRadius: SHAPE.radiusSm,
                          fontFamily: "inherit", textAlign: "left", width: "100%",
                        }}
                        onMouseEnter={e => e.currentTarget.style.background = T.surface2}
                        onMouseLeave={e => e.currentTarget.style.background = "none"}
                      >
                        <span style={{
                          flex: 1, minWidth: 0, fontSize: 13, color: T.textSecondary,
                          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                        }}>{c.passage}</span>
                        {c.tags?.[0] && (
                          <span style={{
                            flexShrink: 0, display: "inline-flex", alignItems: "center",
                            padding: "2px 7px", borderRadius: 20,
                            background: T.accentSurface, color: T.accent,
                            fontSize: 11, fontWeight: 500,
                          }}>#{c.tags[0]}</span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <button
                onClick={shuffleSpotlight}
                style={{
                  alignSelf: "flex-start",
                  background: T.surface2, color: T.textSecondary, border: "none",
                  borderRadius: SHAPE.radiusSm, padding: "9px 18px", cursor: "pointer",
                  fontSize: 13, fontWeight: 600, fontFamily: "inherit",
                }}
              >Show another</button>
            </div>
          </div>
        )}

        {/* Shared-cards preview modal — theme graph edge click */}
        {edgePair && (
          <div
            tabIndex={-1}
            ref={el => el?.focus()}
            onClick={e => { if (e.target === e.currentTarget) setEdgePair(null); }}
            onKeyDown={e => { if (e.key === "Escape") setEdgePair(null); }}
            style={{
              position: "fixed", inset: 0, zIndex: 800,
              background: T.overlay,
              display: "flex", alignItems: "center", justifyContent: "center",
              padding: 20, animation: "fadeIn .15s ease", outline: "none",
            }}
          >
            <div role="dialog" aria-modal="true" aria-label={`Cards in ${edgePair.a} and ${edgePair.b}`} style={{
              position: "relative", background: T.card, borderRadius: SHAPE.radiusCard,
              border: `1px solid ${T.border}`, boxShadow: SHAPE.shadowFloat,
              width: "100%", maxWidth: 480, padding: "24px",
              display: "flex", flexDirection: "column", gap: 16,
            }}>
              <button
                onClick={() => setEdgePair(null)}
                aria-label="Close"
                style={{
                  position: "absolute", top: 16, right: 16,
                  background: T.surface2, border: "none", borderRadius: SHAPE.radiusSm,
                  width: 28, height: 28, cursor: "pointer", color: T.textSecondary, fontSize: 16,
                  display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "inherit",
                }}
              >×</button>

              <div style={{ fontSize: 11, fontWeight: 700, color: T.textTertiary, textTransform: "uppercase", letterSpacing: ".05em", paddingRight: 24 }}>
                cards in {edgePair.a} + {edgePair.b}
              </div>

              {edgeCards.length === 0 ? (
                <div style={{ fontSize: 13, color: T.textTertiary }}>No shared cards.</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {edgeCards.map(c => (
                    <button
                      key={c.id}
                      onClick={() => { setEdgePair(null); setShuffleHighlight(c); }}
                      style={{
                        display: "flex", alignItems: "center", gap: 8,
                        background: "none", border: "none", cursor: "pointer",
                        padding: "6px 8px", borderRadius: SHAPE.radiusSm,
                        fontFamily: "inherit", textAlign: "left", width: "100%",
                      }}
                      onMouseEnter={e => e.currentTarget.style.background = T.surface2}
                      onMouseLeave={e => e.currentTarget.style.background = "none"}
                    >
                      <span style={{
                        flex: 1, minWidth: 0, fontSize: 13, color: T.textSecondary,
                        overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                      }}>{c.passage}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Global search results */}
        {globalResults && (
          <div>
            <div style={{ fontSize: 12, color: T.textTertiary, marginBottom: 14 }}>
              {globalResults.length} result{globalResults.length !== 1 ? "s" : ""} for "{globalSearch}"
            </div>
            {globalResults.length === 0 ? (
              <div style={{ textAlign: "center", padding: "40px 0", color: T.textTertiary, fontSize: 13 }}>No highlights match your search.</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {globalResults.slice(0, visibleCount).map(h => {
                  const col = HIGHLIGHT_COLORS.find(c => c.id === h.color) || HIGHLIGHT_COLORS[0];
                  const isEditing = editingId === h.id;
                  return (
                    <div key={h.id} style={CARD_WRAP_STYLE}>
                      <CardItem
                        h={h}
                        col={col}
                        reviewEntry={reviews[h.id]}
                        isEditing={isEditing}
                        editNote={isEditing ? editNote : ""}
                        allExistingTags={allExistingTags}
                        T={T}
                        onEditStart={hs.editStart}
                        onEditChange={setEditNote}
                        onEditSave={hs.editSave}
                        onEditCancel={hs.editCancel}
                        onUpdateTags={hs.updateTags}
                        onTagClick={hs.tagClickGlobal}
                        onDelete={hs.deleteCard}
                      />
                    </div>
                  );
                })}
                {globalResults.length > visibleCount && showMoreBtn(globalResults.length)}
              </div>
            )}
          </div>
        )}

        {/* Filter + sort bar */}
        {!globalResults && (buckets.length > 0 || untagged.length > 0) && (
          <div style={{ display: "flex", gap: 8, marginBottom: 18, alignItems: "center" }}>
            <div style={{ flex: 1, position: "relative" }}>
              <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"
                style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: T.textTertiary, pointerEvents: "none" }}>
                <circle cx="6.5" cy="6.5" r="4.5"/><path d="M10 10l3.5 3.5"/>
              </svg>
              <input
                value={filterQuery}
                onChange={e => setFilterQuery(e.target.value)}
                placeholder="Filter themes…"
                style={{
                  width: "100%", boxSizing: "border-box",
                  background: T.surface, border: `1px solid ${T.border}`, borderRadius: SHAPE.radiusSm,
                  padding: "9px 12px 9px 30px", fontSize: 13, color: T.text, fontFamily: "inherit",
                  outline: "none", transition: "border-color .12s",
                }}
                onFocus={e => e.target.style.borderColor = T.accent}
                onBlur={e => e.target.style.borderColor = T.border}
              />
            </div>
            <button
              onClick={() => setSortAZ(v => !v)}
              title={sortAZ ? "Sort by count" : "Sort A→Z"}
              aria-label={sortAZ ? "Sort by count" : "Sort A→Z"}
              aria-pressed={sortAZ}
              onMouseEnter={e => e.currentTarget.style.background = T.surface2}
              onMouseLeave={e => e.currentTarget.style.background = "transparent"}
              style={{
                width: 44, height: 44, padding: 0, display: "flex", alignItems: "center", justifyContent: "center",
                background: "transparent", border: "none", borderRadius: 999, cursor: "pointer",
                color: sortAZ ? T.accent : T.textSecondary, flexShrink: 0, transition: "background .12s, color .12s",
              }}
            ><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 7h10M4 12h7M4 17h4"/><path d="M18 5v14M15 16l3 3 3-3"/></svg></button>
            <button
              onClick={() => setMapView(v => !v)}
              title={mapView ? "Switch to grid view" : "Switch to map view"}
              aria-label={mapView ? "Switch to grid view" : "Switch to map view"}
              aria-pressed={mapView}
              onMouseEnter={e => e.currentTarget.style.background = T.surface2}
              onMouseLeave={e => e.currentTarget.style.background = "transparent"}
              style={{
                width: 44, height: 44, padding: 0, display: "flex", alignItems: "center", justifyContent: "center",
                background: "transparent", border: "none", borderRadius: 999, cursor: "pointer",
                color: mapView ? T.accent : T.textSecondary, flexShrink: 0, transition: "background .12s, color .12s",
              }}
            ><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5L9 4z"/><path d="M9 4v13.5M15 6.5V20"/></svg></button>
            {highlights.length > 0 && (
              <button
                onClick={shuffleSpotlight}
                title="Spotlight a random highlight"
                aria-label="Spotlight a random highlight"
                onMouseEnter={e => e.currentTarget.style.background = T.surface2}
                onMouseLeave={e => e.currentTarget.style.background = "transparent"}
                style={{
                  width: 44, height: 44, padding: 0, display: "flex", alignItems: "center", justifyContent: "center",
                  background: "transparent", border: "none", borderRadius: 999, cursor: "pointer",
                  color: T.textSecondary, flexShrink: 0, transition: "background .12s, color .12s",
                }}
              ><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7h3.5c2 0 3.5 1.2 4.5 3l2 4c1 1.8 2.5 3 4.5 3H21"/><path d="M3 17h3.5c1.3 0 2.4-.6 3.2-1.6M13.5 8.6C14.3 7.6 15.4 7 16.5 7H21"/><path d="M18 4l3 3-3 3M18 14l3 3-3 3"/></svg></button>
            )}
          </div>
        )}

        {/* Empty state / bucket grid — hidden during global search */}
        {!globalResults && buckets.length === 0 && untagged.length === 0 ? (
          <div style={{ textAlign: "center", padding: "60px 24px" }}>
            <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" style={{ color: T.textTertiary, opacity: 0.45, marginBottom: 14 }}><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h8M6 13h5"/></svg>
            <div style={{ fontSize: 16, fontWeight: 700, color: T.text, marginBottom: 8, letterSpacing: "-.01em" }}>No cards yet</div>
            <div style={{ fontSize: 13, color: T.textTertiary, lineHeight: 1.7, maxWidth: 320, margin: "0 auto 20px" }}>
              Open any article, select a passage to highlight, then add theme tags like "stoicism" or "leadership" to build your knowledge map.
            </div>
            <button onClick={() => setShowNewCard(true)} style={{
              background: T.accentSurface, color: T.accent, border: `1px solid ${T.accent}44`,
              borderRadius: SHAPE.radiusSm, padding: "9px 20px", cursor: "pointer", fontSize: 13, fontWeight: 600,
              fontFamily: "inherit",
            }}>+ Create your first card</button>
          </div>
        ) : !globalResults ? (
          <>
            {mapView ? (
              <ThemeGraph
                highlights={highlights}
                activeTag={lastTheme}
                onSelectTheme={tag => { setLastTheme(tag); setSelectedTheme(tag); setCardSearch(""); }}
                onSelectEdge={(a, b) => setEdgePair({ a, b })}
              />
            ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {allExistingTags.length > 0 && (
                <button onClick={() => setManageOpen(true)} style={{ alignSelf: "flex-end", minHeight: 44, padding: "0 14px", background: "none", border: `1px solid ${T.border}`, borderRadius: SHAPE.radiusSm, color: T.textSecondary, fontSize: 14, fontFamily: "inherit", cursor: "pointer" }}>Manage tags</button>
              )}
              {manageOpen && (
                <div onClick={() => { setManageOpen(false); setManageTag(null); }} style={{ position: "fixed", inset: 0, zIndex: 900, background: "rgba(0,0,0,.45)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
                  <div onClick={e => e.stopPropagation()} role="dialog" aria-label="Manage tags" style={{ background: T.card, color: T.text, borderRadius: `${SHAPE.radiusCard}px ${SHAPE.radiusCard}px 0 0`, width: "100%", maxWidth: 480, maxHeight: "80vh", overflowY: "auto", padding: 16, boxShadow: SHAPE.shadowFloatUp }}>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8 }}>
                      <div style={{ fontSize: 16, fontWeight: 600 }}>Manage tags</div>
                      <button onClick={() => { setManageOpen(false); setManageTag(null); }} style={{ minHeight: 44, minWidth: 44, background: "none", border: "none", color: T.textSecondary, fontSize: 14, fontFamily: "inherit", cursor: "pointer" }}>Done</button>
                    </div>
                    {manageTags.map(tag => (
                      <div key={tag} style={{ borderTop: `1px solid ${T.border}` }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 44 }}>
                          <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere", fontSize: 15, paddingLeft: (tag.split("/").length - 1) * 16 }}>#{tag}</span>
                          <button onClick={() => { setManageTag(manageTag?.tag === tag ? null : { tag, mode: "rename" }); setManageInput(tag); }} style={{ minHeight: 44, minWidth: 44, background: "none", border: "none", color: T.accent, fontSize: 14, fontFamily: "inherit", cursor: "pointer" }}>Edit</button>
                          <button onClick={() => {
                            const subs = manageTags.filter(t => t !== tag && matchesTag(t, tag)).length;
                            const extra = subs ? ` and its ${subs} sub-tag${subs !== 1 ? "s" : ""}` : "";
                            applyTagChange(tag, null, `Delete tag #${tag}${extra} from all cards? The cards themselves are kept.`);
                          }} style={{ minHeight: 44, minWidth: 44, background: "none", border: "none", color: T.danger, fontSize: 14, fontFamily: "inherit", cursor: "pointer" }}>Delete</button>
                        </div>
                        {manageTag?.tag === tag && (
                          <div style={{ display: "flex", gap: 8, paddingBottom: 10 }}>
                            <input value={manageInput} onChange={e => setManageInput(e.target.value)} list="manage-tag-options" aria-label="New tag name" placeholder="New name, or existing tag to merge" style={{ flex: 1, minHeight: 44, padding: "0 12px", borderRadius: SHAPE.radiusSm, border: `1px solid ${T.border}`, background: T.bg, color: T.text, fontSize: 16, fontFamily: "inherit" }} />
                            <button onClick={() => {
                              const to = normalizeTag(manageInput);
                              if (!to || to === tag) return;
                              const merging = manageTags.includes(to);
                              applyTagChange(tag, to, merging ? `Merge #${tag} into #${to}? All cards tagged #${tag} will use #${to}.` : null);
                            }} style={{ minHeight: 44, padding: "0 14px", borderRadius: SHAPE.radiusSm, border: "none", background: T.accent, color: "#fff", fontSize: 14, fontFamily: "inherit", cursor: "pointer" }}>{manageTags.includes(normalizeTag(manageInput)) && normalizeTag(manageInput) !== tag ? "Merge" : "Rename"}</button>
                          </div>
                        )}
                      </div>
                    ))}
                    <datalist id="manage-tag-options">{manageTags.map(t => <option key={t} value={t} />)}</datalist>
                  </div>
                </div>
              )}
              {(() => {
                const DOTS = ["#65D5C4", "#F2C462", "#EE9A8E", "#A99BE0"];
                const cardStyle = { background: T.card, borderRadius: SHAPE.radiusCard, boxShadow: "0 1px 2px rgba(0,0,0,.05)", border: "none" };
                // Only standalone tags are featured, so parents and children stay together in the list.
                const busiest = new Set(themeTree.filter(n => !n.depth && !n.hasChildren).sort((a, b) => b.cards.length - a.cards.length).slice(0, 3).filter(n => n.cards.length > 1).map(n => n.tag));
                const rowBtn = { display: "flex", alignItems: "center", gap: 12, width: "100%", background: "none", border: "none", padding: 0, cursor: "pointer", textAlign: "left", fontFamily: "inherit", color: T.text };
                const open = t => { setLastTheme(t); setSelectedTheme(t); };
                const countEl = (n, due) => (
                  <span style={{ fontSize: 14, color: T.textTertiary, flexShrink: 0 }}>
                    {due > 0 && <span style={{ color: T.accent, marginRight: 8 }}>{due} due</span>}{n}
                  </span>
                );
                const featured = buckets.map((b, i) => [b, i]).filter(([[t]]) => busiest.has(t));
                const rest = buckets.map((b, i) => [b, i]).filter(([[t]]) => !busiest.has(t));
                return (
                  <>
                    {featured.map(([[theme, cards], i]) => {
                      const q = cards.find(c => c.passage) || cards[0];
                      const dueCount = cards.filter(c => dueSet.has(c.id)).length;
                      return (
                        <button key={theme} onClick={() => open(theme)} style={{ ...cardStyle, padding: "18px 20px", cursor: "pointer", textAlign: "left", fontFamily: "inherit", display: "block", width: "100%" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                            <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: "50%", background: DOTS[i % 4], flexShrink: 0 }} />
                            <span style={{ flex: 1, minWidth: 0, fontSize: 17, fontWeight: 600, color: T.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{theme}</span>
                            {countEl(cards.length, dueCount)}
                          </div>
                          {q?.passage && (
                            <div style={{ marginTop: 12 }}>
                              <div style={{ fontFamily: "var(--reader-font-family)", fontSize: 18, lineHeight: 1.45, color: T.text, display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{q.passage}</div>
                              {q.article_title && <div style={{ fontSize: 13, color: T.textTertiary, marginTop: 8 }}>{q.article_title}</div>}
                            </div>
                          )}
                        </button>
                      );
                    })}
                    {(rest.length > 0 || untagged.length > 0) && (
                      <div style={{ ...cardStyle, padding: "6px 20px" }}>
                        {rest.map(([[theme, cards], i], k) => {
                          const { name, depth } = themeTree[i];
                          return (
                          <div key={theme} style={{ borderTop: k === 0 ? "none" : `1px solid ${T.border}`, margin: "0 -4px", padding: "0 4px" }}>
                            <button onClick={() => open(theme)} aria-label={depth ? `Open theme ${theme}, ${cards.length} card${cards.length !== 1 ? "s" : ""}` : undefined} style={{ ...rowBtn, minHeight: 48, paddingLeft: depth * 24 }}>
                              <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: "50%", background: DOTS[i % 4], flexShrink: 0 }} />
                              <span style={{ flex: 1, minWidth: 0, fontSize: 16, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
                              {countEl(cards.length, cards.filter(c => dueSet.has(c.id)).length)}
                            </button>
                          </div>
                          );
                        })}
                        {untagged.length > 0 && (
                          <div style={{ borderTop: rest.length ? `1px solid ${T.border}` : "none", margin: "0 -4px", padding: "0 4px" }}>
                            <button onClick={() => open("__untagged__")} style={{ ...rowBtn, minHeight: 48 }}>
                              <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: "50%", background: T.border, flexShrink: 0 }} />
                              <span style={{ flex: 1, fontSize: 16, fontWeight: 500, color: T.textSecondary }}>Untagged</span>
                              {countEl(untagged.length, 0)}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}

// ── Review status chip helper ─────────────────────────────────
function reviewChip(entry, T) {
  const today = new Date().toISOString().slice(0, 10);
  if (!entry) return { label: "New", color: T.textTertiary, bg: T.surface2 };
  if (entry.next_review <= today) return { label: "Due", color: T.accent, bg: T.accentSurface };
  const days = Math.round((new Date(entry.next_review) - new Date(today)) / 86400000);
  const label = days < 7 ? `In ${days}d` : days < 30 ? `In ${Math.round(days / 7)}w` : `In ${Math.round(days / 30)}mo`;
  return { label, color: T.textTertiary, bg: T.surface2 };
}

// ── Card item component ───────────────────────────────────────
const CardItem = memo(function CardItem({ h, col, isEditing, editNote, allExistingTags, reviewEntry, T, onEditStart, onEditChange, onEditSave, onEditCancel, onUpdateTags, onTagClick, onDelete, allHighlights, onOpenCard, selectMode = false, isSelected = false, onToggleSelect }) {
  const [hovered, setHovered] = useState(false);
  const chip = reviewChip(reviewEntry, T);
  const isImg = (h.passage || "").startsWith("[IMAGE]: ");
  const imgUrl = isImg ? h.passage.slice(9) : null;
  const connectedCards = useMemo(
    () => (isEditing && allHighlights ? relatedHighlights(h, allHighlights, 3) : []),
    [isEditing, h, allHighlights]
  );

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClickCapture={selectMode ? (e) => { e.preventDefault(); e.stopPropagation(); onToggleSelect && onToggleSelect(h.id); } : undefined}
      style={{
        background: T.card, borderRadius: SHAPE.radiusMd,
        border: `1px solid ${isEditing ? T.accent : hovered ? T.borderStrong || col.border + "55" : T.border}`,
        overflow: "hidden", transition: "border-color .15s",
        position: "relative", cursor: selectMode ? "pointer" : "default",
      }}
    >
      {/* Passage — tinted with highlight color, left accent border */}
      <div style={{
        padding: "18px 20px 16px",
        paddingLeft: selectMode ? 46 : 20,
        background: col.bg + "55",
        borderLeft: `3px solid ${col.border}`,
        position: "relative",
      }}>
        {selectMode && (
          <div aria-hidden="true" style={{
            position: "absolute", top: 14, left: 14, zIndex: 2,
            width: 20, height: 20, borderRadius: 6,
            border: `1.5px solid ${isSelected ? T.accent : T.border}`,
            background: isSelected ? T.accent : T.surface,
            display: "flex", alignItems: "center", justifyContent: "center",
            transition: "background .12s, border-color .12s",
          }}>
            {isSelected && (
              <svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke={T.accentText} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 8.5l3.5 3.5L13 4"/>
              </svg>
            )}
          </div>
        )}
        {isImg ? (
          <img src={imgUrl} alt="Saved image" loading="lazy"
            style={{ width: "100%", borderRadius: 8, maxHeight: 220, objectFit: "cover", display: "block", marginBottom: 4 }}
            onError={e => { e.target.style.display = "none"; }}
          />
        ) : (
        <div style={{
          fontSize: 16, color: T.text, lineHeight: 1.72,
          fontFamily: "var(--reader-font-family)",
          fontStyle: "italic", fontWeight: 400,
          WebkitFontSmoothing: "antialiased",
          paddingRight: 36,
        }}>
          "{h.passage}"
        </div>
        )}

        {/* Delete — top-right of passage, hover reveal */}
        <button
            onClick={() => onDelete(h.id)}
            title="Delete card"
            aria-label="Delete card"
            style={{
              position: "absolute", top: 10, right: 10,
              background: T.surface2, border: "none", borderRadius: 6,
              width: 28, height: 28, cursor: "pointer",
              display: "flex", alignItems: "center", justifyContent: "center",
              color: T.textSecondary, transition: "background .12s, color .12s, opacity .12s",
              opacity: hovered ? 1 : 0, pointerEvents: hovered ? "auto" : "none",
            }}
            onMouseEnter={e => { e.currentTarget.style.background = T.danger + "22"; e.currentTarget.style.color = T.danger; }}
            onMouseLeave={e => { e.currentTarget.style.background = T.surface2; e.currentTarget.style.color = T.textSecondary; }}
          >
            <TrashIcon />
          </button>
      </div>

      {/* Annotation + tags + footer */}
      <div style={{ padding: "14px 20px 16px" }}>
        {/* Annotation editor */}
        {isEditing ? (
          <textarea
            autoFocus
            value={editNote}
            onChange={e => onEditChange(e.target.value)}
            onBlur={() => onEditSave(h)}
            onKeyDown={e => { if (e.key === "Escape") onEditCancel(); if (e.key === "Enter" && e.metaKey) onEditSave(h); }}
            placeholder="Your annotation in your own words…"
            style={{
              width: "100%", boxSizing: "border-box", fontSize: 13, color: T.text,
              background: T.surface, border: `1px solid ${T.accent}`, borderRadius: SHAPE.radiusSm,
              padding: "9px 11px", marginBottom: 12, lineHeight: 1.6, resize: "vertical",
              fontFamily: "inherit", outline: "none", minHeight: 72,
            }}
          />
        ) : (
          <div
            role="button"
            tabIndex={0}
            aria-label={h.note ? `Edit annotation: ${h.note}` : "Add annotation"}
            onClick={() => onEditStart(h)}
            onKeyDown={e => { if (e.key === "Enter" || e.key === "F2") { e.preventDefault(); onEditStart(h); } }}
            title="Click to annotate"
            style={{
              fontSize: 13, borderRadius: SHAPE.radiusSm, padding: h.note ? "9px 11px" : "8px 11px",
              marginBottom: 12, lineHeight: 1.6, cursor: "text", minHeight: 38,
              color: h.note ? T.textSecondary : T.textTertiary,
              background: h.note ? T.surface : "transparent",
              border: `1px ${h.note ? "solid" : "dashed"} ${h.note ? T.border : T.border + "88"}`,
              fontStyle: h.note ? "normal" : "italic",
              transition: "background .12s",
            }}
          >
            {h.note || <span style={{ opacity: .55 }}>+ Add annotation…</span>}
          </div>
        )}

        {/* Tags — hidden in select mode: bulk tagging goes through the bottom bar instead,
            and TagsInput's own keydown/focus handling isn't blocked by onClickCapture. */}
        {!selectMode && (
          <TagsInput
            tags={h.tags || []}
            onAdd={tag => onUpdateTags(h, [...new Set([...(h.tags || []), tag])])}
            onRemove={tag => onUpdateTags(h, (h.tags || []).filter(t => t !== tag))}
            allTags={allExistingTags}
            onTagClick={onTagClick}
          />
        )}

        {/* Connected cards — only when expanded */}
        {isEditing && connectedCards.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: T.textTertiary, textTransform: "uppercase", letterSpacing: ".05em", marginBottom: 8 }}>
              Connected cards
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {connectedCards.map(c => (
                <button
                  key={c.id}
                  onClick={() => onOpenCard(c)}
                  style={{
                    display: "flex", alignItems: "center", gap: 8,
                    background: "none", border: "none", cursor: "pointer",
                    padding: "6px 8px", borderRadius: SHAPE.radiusSm,
                    fontFamily: "inherit", textAlign: "left", width: "100%",
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = T.surface2}
                  onMouseLeave={e => e.currentTarget.style.background = "none"}
                >
                  <span style={{
                    flex: 1, minWidth: 0, fontSize: 13, color: T.textSecondary,
                    overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                  }}>{c.passage}</span>
                  {c.tags?.[0] && (
                    <span style={{
                      flexShrink: 0, display: "inline-flex", alignItems: "center",
                      padding: "2px 7px", borderRadius: 20,
                      background: T.accentSurface, color: T.accent,
                      fontSize: 11, fontWeight: 500,
                    }}>#{c.tags[0]}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Footer: source link + review chip */}
        {(h.article_title || chip.label) && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 10 }}>
            {h.article_title ? (
              <a
                href={h.article_url || "#"}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: "inline-flex", alignItems: "center", gap: 4,
                  fontSize: 11, color: T.textTertiary, textDecoration: "none",
                  overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
                  flex: 1, minWidth: 0, transition: "color .12s",
                }}
                onMouseEnter={e => e.currentTarget.style.color = T.accent}
                onMouseLeave={e => e.currentTarget.style.color = T.textTertiary}
              >
                <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 2.5h4.5V7M9.5 6.5l4-4M7 3H3.5A1 1 0 0 0 2.5 4v8.5A1 1 0 0 0 3.5 13.5H12A1 1 0 0 0 13 12.5V9"/></svg>
                {h.article_title}
              </a>
            ) : <span />}
            <span style={{
              fontSize: 10, fontWeight: 700, letterSpacing: ".04em",
              padding: "3px 9px", borderRadius: 20, flexShrink: 0,
              background: chip.bg, color: chip.color, marginLeft: 8,
            }}>{chip.label}</span>
          </div>
        )}
      </div>
    </div>
  );
});
