import { useState, useEffect, useMemo, useRef, lazy, Suspense } from "react";
import { useTheme } from "../hooks/useTheme";
import { useAuth } from "../hooks/useAuth";
import { useBreakpoint } from "../hooks/useBreakpoint.js";
import { getReadLater, addReadLater, removeReadLater } from "../lib/supabase";
import { saveArticleOffline, unsaveArticleOffline, backfillSavedOffline } from "../lib/fetchers";
import { Spinner } from "../components/UI";
import { groupByDate, filterSaved, relTime, sourceOf as srcOf } from "../lib/savedList";

const ContentViewer = lazy(() => import("../components/ContentViewer"));

function navDirScroll(e) {
  const el = e.currentTarget, top = el.scrollTop, delta = top - (el._lastTop ?? top);
  el._lastTop = top;
  if (top < 80) { el._acc = 0; window.dispatchEvent(new CustomEvent("fb-nav-dir", { detail: "up" })); return; }
  if (Math.abs(delta) < 1) return;
  el._acc = (el._acc ?? 0) + delta;
  if (el._acc > 60) { el._acc = 0; window.dispatchEvent(new CustomEvent("fb-nav-dir", { detail: "down" })); }
  else if (el._acc < -60) { el._acc = 0; window.dispatchEvent(new CustomEvent("fb-nav-dir", { detail: "up" })); }
}

function favicon(url) {
  try { return `https://www.google.com/s2/favicons?domain=${new URL(url).hostname}&sz=32`; }
  catch { return null; }
}

// ── Main page ─────────────────────────────────────────────────
export default function ReadLaterPage() {
  const { T }        = useTheme();
  const { user }     = useAuth();
  const { isMobile } = useBreakpoint();

  const [items,      setItems]      = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [openItem,   setOpenItem]   = useState(null);
  const [query,      setQuery]      = useState("");
  const [showAdd,    setShowAdd]    = useState(false);
  const [addUrl,     setAddUrl]     = useState("");
  const [addLoading, setAddLoad]    = useState(false);
  const [addError,   setAddError]   = useState("");
  const [toast,      setToast]      = useState(null); // { msg, undo? }
  const toastTimer = useRef(null);

  const cacheKey = user ? `fb-saved-${user.id}` : null;
  const persist = (next) => { if (cacheKey) try { localStorage.setItem(cacheKey, JSON.stringify(next)); } catch {} };

  function flash(msg, undo) {
    clearTimeout(toastTimer.current);
    setToast({ msg, undo });
    toastTimer.current = setTimeout(() => setToast(null), undo ? 6000 : 3000);
  }
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  useEffect(() => {
    if (!user) return;
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) { setItems(JSON.parse(cached)); setLoading(false); }
    } catch {}
    getReadLater(user.id).then(data => {
      setItems(data);
      persist(data);
      // Make everything already saved available offline / instant (newest first, politely paced).
      backfillSavedOffline(data);
    }).catch(() => {}).finally(() => setLoading(false));
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  // Remove with undo. A failed delete puts the row back instead of pretending it worked.
  function handleRemove(item) {
    const index = items.findIndex(i => i.url === item.url);
    if (index < 0) return;
    setItems(prev => { const next = prev.filter(i => i.url !== item.url); persist(next); return next; });
    if (openItem?.url === item.url) setOpenItem(null);
    const restore = () => setItems(prev => {
      if (prev.some(i => i.url === item.url)) return prev;
      const next = [...prev]; next.splice(Math.min(index, next.length), 0, item); persist(next); return next;
    });
    removeReadLater(user.id, item.url).then(
      () => {
        unsaveArticleOffline(item.url).catch(() => {});
        flash("Removed from Saved", async () => {
          restore();
          try { await addReadLater(user.id, item); saveArticleOffline(item.url).catch(() => {}); } catch { flash("Couldn't undo — try saving it again"); }
        });
      },
      () => { restore(); flash("Couldn't remove — try again"); }
    );
  }

  async function handleAddUrl() {
    if (!addUrl.trim()) return;
    setAddLoad(true); setAddError("");
    try {
      const url = addUrl.trim();
      let item = { url, title: url, source: (() => { try { return new URL(url).hostname; } catch { return url; } })() };
      try {
        const { fetchArticleContent } = await import("../lib/fetchers");
        const c = await fetchArticleContent(url);
        item = { url, title: c.title || url, source: new URL(url).hostname, summary: c.description, description: c.description, image: c.image };
      } catch {}
      await addReadLater(user.id, item);
      saveArticleOffline(url).catch(() => {});
      setItems(prev => {
        const next = [{ ...item, saved_at: new Date().toISOString(), is_read_later: true }, ...prev.filter(i => i.url !== item.url)];
        persist(next);
        return next;
      });
      setAddUrl(""); setShowAdd(false);
    } catch (err) {
      setAddError(err.message || "Failed to save article.");
    } finally { setAddLoad(false); }
  }

  const filtered = useMemo(() => filterSaved(items, query), [items, query]);
  const sections = useMemo(() => groupByDate(filtered), [filtered]);

  const gutter = isMobile ? 16 : 20;
  const column = { maxWidth: 720, margin: "0 auto", padding: `0 ${gutter}px`, width: "100%", boxSizing: "border-box" };

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", overflow: "hidden", position: "relative" }}>

      {/* ── Header ──────────────────────────────────────────── */}
      <div style={{ flexShrink: 0, paddingTop: isMobile ? "calc(env(safe-area-inset-top, 0px) + 40px)" : 32 }}>
        <div style={{ ...column, display: "flex", alignItems: "flex-start", gap: 8 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 36, fontWeight: 600, color: T.text, letterSpacing: "-0.02em", lineHeight: 1.1 }}>Saved</div>
            {!loading && items.length > 0 && (
              <div style={{ fontSize: 15, color: T.textTertiary, marginTop: 4 }}>
                {items.length} article{items.length !== 1 ? "s" : ""}
              </div>
            )}
          </div>
          <button
            onClick={() => setShowAdd(v => !v)}
            title="Save an article by URL" aria-label="Save an article by URL" aria-expanded={showAdd}
            style={{
              width: 44, height: 44, borderRadius: 999, border: "none", flexShrink: 0,
              background: showAdd ? T.accent : "transparent",
              color: showAdd ? T.accentText : T.textSecondary,
              cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
              WebkitTapHighlightColor: "transparent",
            }}
          >
            <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M8 2.5v11M2.5 8h11"/></svg>
          </button>
        </div>

        {/* Search — only worth showing once the list has some length */}
        {!loading && items.length > 6 && (
          <div style={{ ...column, paddingTop: 10 }}>
            <input
              value={query} onChange={e => setQuery(e.target.value)}
              placeholder="Search saved" aria-label="Search saved articles" type="search"
              style={{
                width: "100%", boxSizing: "border-box", height: 36, padding: "0 12px",
                border: "none", borderRadius: 10, background: T.surface2, color: T.text,
                fontSize: 14, fontFamily: "inherit", outline: "none",
              }}
            />
          </div>
        )}

        {showAdd && (
          <div style={{ ...column, paddingTop: 10 }}>
            <div style={{ display: "flex", gap: 8 }}>
              <input
                autoFocus value={addUrl} type="url" inputMode="url"
                onChange={e => { setAddUrl(e.target.value); setAddError(""); }}
                onKeyDown={e => {
                  if (e.key === "Enter") handleAddUrl();
                  if (e.key === "Escape") { setShowAdd(false); setAddUrl(""); setAddError(""); }
                }}
                placeholder="Paste an article URL…" aria-label="Article URL"
                style={{
                  flex: 1, minWidth: 0, height: 40, padding: "0 12px", fontSize: 14, fontFamily: "inherit",
                  background: T.bg, color: T.text, border: `1.5px solid ${T.accent}`, borderRadius: 10, outline: "none",
                }}
              />
              <button onClick={handleAddUrl} disabled={!addUrl.trim() || addLoading} style={{
                height: 40, padding: "0 16px", border: "none", borderRadius: 10, background: T.accent, color: T.accentText,
                fontSize: 14, fontWeight: 600, fontFamily: "inherit", cursor: "pointer",
                opacity: (!addUrl.trim() || addLoading) ? 0.5 : 1,
              }}>{addLoading ? "Saving…" : "Save"}</button>
            </div>
            {addError && <div role="alert" style={{ fontSize: 12, color: T.danger, marginTop: 8 }}>{addError}</div>}
          </div>
        )}
      </div>

      {/* ── List ────────────────────────────────────────────── */}
      <div onScroll={navDirScroll} style={{ flex: 1, overflowY: "auto", paddingBottom: isMobile ? "calc(88px + env(safe-area-inset-bottom, 0px))" : 48 }}>
        {loading && (
          <div style={{ display: "flex", justifyContent: "center", paddingTop: 80 }}><Spinner size={28} /></div>
        )}

        {!loading && items.length === 0 && <EmptyState T={T} />}

        {!loading && items.length > 0 && filtered.length === 0 && (
          <div style={{ textAlign: "center", padding: "56px 20px", fontSize: 14, color: T.textTertiary }}>
            No saved articles match “{query.trim()}”
          </div>
        )}

        {!loading && sections.map(sec => (
          <section key={sec.key} aria-label={sec.label} style={column}>
            <h2 style={{
              margin: 0, padding: "22px 0 4px", fontSize: 12, fontWeight: 600, letterSpacing: ".04em",
              textTransform: "uppercase", color: T.textTertiary,
            }}>{sec.label}</h2>
            {sec.items.map(i => <Row key={i.url} item={i} T={T} onOpen={setOpenItem} onRemove={handleRemove} />)}
          </section>
        ))}
      </div>

      {/* ── Toast (with Undo) ───────────────────────────────── */}
      {toast && (
        <div role="status" style={{
          position: "absolute", left: "50%", transform: "translateX(-50%)",
          bottom: isMobile ? "calc(80px + env(safe-area-inset-bottom, 0px))" : 24, zIndex: 30,
          display: "flex", alignItems: "center", gap: 14, padding: "10px 16px", borderRadius: 12,
          background: T.text, color: T.bg, fontSize: 14, boxShadow: "0 6px 20px rgba(0,0,0,.25)", animation: "fadeIn .15s ease",
        }}>
          <span>{toast.msg}</span>
          {toast.undo && (
            <button onClick={() => { const u = toast.undo; setToast(null); u(); }} style={{
              background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit",
              fontSize: 14, fontWeight: 700, color: T.accent,
            }}>Undo</button>
          )}
        </div>
      )}

      {/* ── Reader ──────────────────────────────────────────── */}
      {openItem && (
        <Suspense fallback={null}>
          <ContentViewer
            item={openItem}
            isSaved={true}
            onUnsave={() => { unsaveArticleOffline(openItem.url).catch(() => {}); setItems(prev => { const next = prev.filter(i => i.url !== openItem.url); persist(next); return next; }); setOpenItem(null); }}
            onClose={() => { setOpenItem(null); window.dispatchEvent(new CustomEvent("fb-nav-dir", { detail: "up" })); }}
          />
        </Suspense>
      )}
    </div>
  );
}

// ── One row: source · age, title, excerpt (+ thumbnail when we have one) ──
function Row({ item, T, onOpen, onRemove }) {
  const fav = favicon(item.url);
  const excerpt = item.summary || item.description;
  return (
    <div className="fb-saved-row" style={{ display: "flex", alignItems: "flex-start", gap: 4, borderBottom: `1px solid ${T.border}` }}>
      <button
        onClick={() => onOpen(item)}
        style={{
          flex: 1, minWidth: 0, display: "flex", gap: 12, alignItems: "flex-start", textAlign: "left",
          padding: "14px 0", background: "none", border: "none", cursor: "pointer", fontFamily: "inherit",
          color: T.text, WebkitTapHighlightColor: "transparent",
        }}
      >
        <span style={{ flex: 1, minWidth: 0, display: "block" }}>
          <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: T.textTertiary, marginBottom: 5 }}>
            {fav && <img src={fav} alt="" width={14} height={14} loading="lazy" decoding="async" style={{ borderRadius: 3, flexShrink: 0 }} onError={e => { e.target.style.display = "none"; }} />}
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{srcOf(item)}</span>
            <span style={{ flexShrink: 0 }}>· {relTime(item.saved_at)}</span>
          </span>
          <span style={{
            display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden",
            fontSize: 16, fontWeight: 600, lineHeight: 1.35, letterSpacing: "-.01em", color: T.text,
          }}>{item.title || item.url}</span>
          {excerpt && (
            <span style={{
              display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden",
              fontSize: 14, lineHeight: 1.45, color: T.textSecondary, marginTop: 4,
            }}>{excerpt}</span>
          )}
        </span>
        {item.image && (
          <img src={item.image} alt="" loading="lazy" decoding="async" onError={e => { e.target.style.display = "none"; }}
            style={{ width: 72, height: 72, borderRadius: 10, objectFit: "cover", flexShrink: 0, background: T.surface2 }} />
        )}
      </button>
      <button
        className="fb-saved-act" onClick={() => onRemove(item)}
        aria-label={`Remove ${item.title || "article"} from Saved`} title="Remove from Saved"
        style={{
          width: 44, height: 44, marginTop: 8, flexShrink: 0, border: "none", background: "none", cursor: "pointer",
          color: T.textTertiary, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 999,
          WebkitTapHighlightColor: "transparent",
        }}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>
      </button>
    </div>
  );
}

// ── Empty state ───────────────────────────────────────────────
function EmptyState({ T }) {
  return (
    <div style={{ textAlign: "center", padding: "80px 24px", color: T.textTertiary }}>
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke={T.textTertiary} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: 16, opacity: 0.5 }}>
        <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
      </svg>
      <div style={{ fontSize: 16, fontWeight: 600, color: T.text, marginBottom: 8 }}>Nothing saved yet</div>
      <div style={{ fontSize: 14, lineHeight: 1.6, maxWidth: 300, margin: "0 auto" }}>
        Press <kbd style={{ background: T.surface2, border: `1px solid ${T.border}`, borderRadius: 4, padding: "1px 6px", fontSize: 12 }}>L</kbd> while reading, swipe an article left, or tap + to paste a link.
      </div>
    </div>
  );
}
