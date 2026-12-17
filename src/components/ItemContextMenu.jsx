import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDialog } from "../hooks/useDialog";
import { useTheme } from "../hooks/useTheme";
import { SHAPE } from "../lib/tokens";

// Long-press (touch) / right-click (desktop) menu for a feed row.
// Mobile: bottom sheet. Desktop: popover at the pointer.
//
// A touch long-press leaves the finger down on the row while this mounts, and the
// browser then synthesises a click wherever the finger lifts — possibly on the
// backdrop or one of these buttons. Nothing here reacts to a click until the user
// has made a *new* pointer/key gesture inside the menu ("armed"), so releasing the
// original press can never dismiss the menu or trigger an action.

const I = (d) => (
  <svg width="18" height="18" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);
const Icons = {
  read:   I(<><circle cx="8" cy="8" r="6"/><path d="M5.5 8.2l1.8 1.8 3.2-3.6"/></>),
  unread: I(<><circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="2" fill="currentColor" stroke="none"/></>),
  save:   I(<path d="M4 2.5h8v11L8 10.5 4 13.5z"/>),
  later:  I(<><circle cx="8" cy="8" r="6"/><path d="M8 5v3.2l2 1.3"/></>),
  play:   I(<path d="M5.5 3.5l7 4.5-7 4.5z" fill="currentColor"/>),
  open:   I(<><path d="M9 2.5h4.5V7M13.5 2.5L7.5 8.5"/><path d="M12 9.5v3a1 1 0 01-1 1H3.5a1 1 0 01-1-1V5a1 1 0 011-1h3"/></>),
  copy:   I(<><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5V4a1.5 1.5 0 00-1.5-1.5H4A1.5 1.5 0 002.5 4v5A1.5 1.5 0 004 10.5h1.5"/></>),
  share:  I(<><path d="M8 10V2.5M5 5.2L8 2.5l3 2.7"/><path d="M3.5 8.5v4a1 1 0 001 1h7a1 1 0 001-1v-4"/></>),
  select: I(<><rect x="2.5" y="2.5" width="11" height="11" rx="2.5"/><path d="M5.5 8.2l1.8 1.8 3.2-3.6"/></>),
};

export default function ItemContextMenu({ menu, isRead, isSaved, isMobile, onClose, onToggleRead, onToggleSave, onReadLater, onPlay, onSelect, onCopyLink }) {
  const { T } = useTheme();
  const dialogRef = useRef(null);
  const armed = useRef(false);
  const { item, x, y } = menu;
  const [menuH, setMenuH] = useState(0);
  useDialog(dialogRef, { onClose });

  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function";
  const arm = () => { armed.current = true; };
  const act = (fn) => () => { if (!armed.current) return; onClose(); fn?.(); };

  const rows = [
    { id: "read",   label: isRead ? "Mark as unread" : "Mark as read", icon: isRead ? Icons.unread : Icons.read, run: onToggleRead },
    { id: "save",   label: isSaved ? "Remove bookmark" : "Bookmark", icon: Icons.save, run: onToggleSave },
    { id: "later",  label: "Read later", icon: Icons.later, run: onReadLater },
    item.isPodcast && item.audioUrl ? { id: "play", label: "Play episode", icon: Icons.play, run: onPlay } : null,
    { id: "open",   label: "Open original", icon: Icons.open, run: () => window.open(item.url, "_blank", "noopener,noreferrer") },
    { id: "copy",   label: "Copy link", icon: Icons.copy, run: onCopyLink },
    canShare ? { id: "share", label: "Share…", icon: Icons.share, run: () => navigator.share({ title: item.title, url: item.url }).catch(() => {}) } : null,
    { id: "select", label: "Select…", icon: Icons.select, run: onSelect },
  ].filter(Boolean);

  const rowBtn = (r, idx) => (
    <button key={r.id} role="menuitem" onClick={act(r.run)}
      style={{
        display: "flex", alignItems: "center", gap: isMobile ? 14 : 10, width: "100%",
        minHeight: isMobile ? 52 : 34, padding: isMobile ? "12px 16px" : "7px 14px",
        border: "none", borderTop: idx === 0 || !isMobile ? "none" : `1px solid ${T.border}`,
        background: "transparent", cursor: "pointer", fontFamily: "inherit", textAlign: "left",
        color: T.text, fontSize: isMobile ? 16 : 13, fontWeight: 500, letterSpacing: "-.01em",
        WebkitTapHighlightColor: "transparent", transition: "background .1s",
      }}
      onMouseEnter={e => { e.currentTarget.style.background = T.surface; }}
      onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}
    >
      <span style={{ display: "flex", color: T.textTertiary, flexShrink: 0 }}>{r.icon}</span>
      <span style={{ flex: 1 }}>{r.label}</span>
    </button>
  );

  const header = (
    <div style={{ padding: isMobile ? "4px 24px 10px" : "8px 14px 6px", borderBottom: isMobile ? "none" : `1px solid ${T.border}` }}>
      <div style={{ fontSize: isMobile ? 15 : 12, fontWeight: 600, color: T.text, lineHeight: 1.3, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{item.title}</div>
      {item.source && <div style={{ fontSize: isMobile ? 13 : 11, color: T.textTertiary, marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.source}</div>}
    </div>
  );

  let body;
  if (isMobile) {
    body = (
      <>
        <div onClick={() => { if (armed.current) onClose(); }}
          style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,.45)", backdropFilter: "blur(3px)", WebkitBackdropFilter: "blur(3px)", animation: "fadeIn .18s ease" }} />
        <div ref={dialogRef} role="menu" aria-label={`Actions for ${item.title}`}
          style={{
            position: "absolute", bottom: 0, left: 0, right: 0, background: T.card,
            borderTopLeftRadius: 24, borderTopRightRadius: 24, boxShadow: SHAPE.shadowFloatUp,
            animation: "slideInUp .25s cubic-bezier(.22,.68,0,1.12)",
            paddingBottom: "env(safe-area-inset-bottom, 20px)", maxHeight: "85vh", overflowY: "auto",
          }}>
          <div style={{ padding: "12px 0 8px", display: "flex", justifyContent: "center" }}>
            <div style={{ width: 40, height: 4, borderRadius: SHAPE.radiusPill, background: T.border }} />
          </div>
          {header}
          <div style={{ margin: "4px 16px 16px", border: `1px solid ${T.border}`, borderRadius: 18, overflow: "hidden", background: T.card }}>
            {rows.map(rowBtn)}
          </div>
        </div>
      </>
    );
  } else {
    const w = 220;
    const h = menuH || rows.length * 34 + 56;
    const left = Math.max(8, Math.min(x, window.innerWidth - w - 8));
    const top = Math.max(8, Math.min(y, window.innerHeight - h - 8));
    body = (
      <>
        <div onClick={() => { if (armed.current) onClose(); }} onContextMenu={e => { e.preventDefault(); onClose(); }} style={{ position: "absolute", inset: 0 }} />
        <div ref={el => { dialogRef.current = el; if (el && el.offsetHeight !== menuH) setMenuH(el.offsetHeight); }}
          role="menu" aria-label={`Actions for ${item.title}`}
          style={{
            position: "absolute", left, top, width: w, background: T.card, border: `1px solid ${T.borderStrong}`,
            borderRadius: 10, boxShadow: "0 8px 24px rgba(0,0,0,.18)", overflow: "hidden", animation: "fadeIn .12s ease", userSelect: "none",
          }}>
          {header}
          <div style={{ padding: "4px 0" }}>{rows.map(rowBtn)}</div>
        </div>
      </>
    );
  }

  return createPortal(
    <div onPointerDownCapture={arm} onKeyDownCapture={arm} style={{ position: "fixed", inset: 0, zIndex: 950 }}>
      {body}
    </div>,
    document.body
  );
}
