import { useState, useEffect } from "react";
import { useTheme } from "../hooks/useTheme";
import { SHAPE, BRAND } from "../lib/tokens";

// ── Icons ──────────────────────────────────────────────────────
const ListIcon   = ({ size, sw }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 4.5h12M2 8h12M2 11.5h12"/>
  </svg>
);
const InboxIcon  = ({ size, sw }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
    <rect x="1.5" y="1.5" width="13" height="13" rx="2.5"/><path d="M1.5 10h3l1.5 2.5h4L11.5 10h3"/>
  </svg>
);
const TodayIcon  = ({ size, sw }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="3" width="12" height="11" rx="2"/><path d="M5 1.5v3M11 1.5v3M2 7h12"/>
  </svg>
);
const CardIcon   = ({ size, sw }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
    <rect x="1.5" y="3" width="13" height="10" rx="2"/><path d="M4 7h8M4 10h5"/>
  </svg>
);
const ReviewIcon = ({ size, sw }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
    <path d="M13.5 8a5.5 5.5 0 0 1-9.9 3.3M2.5 8a5.5 5.5 0 0 1 9.9-3.3"/>
    <path d="M11.5 4.5l.9-2.1 2.1.9"/><path d="M4.5 11.5l-.9 2.1-2.1-.9"/>
  </svg>
);
const SavedIcon = ({ size, sw, filled }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 2h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1.5.87L8 11.5l-4.5 2.37A1 1 0 0 1 2 13V3a1 1 0 0 1 1-1z"/>
  </svg>
);
const MoreIcon = ({ size, sw }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
    <circle cx="3.5" cy="8" r="1"/><circle cx="8" cy="8" r="1"/><circle cx="12.5" cy="8" r="1"/>
  </svg>
);

function hexToRgba(hex, alpha) {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

const NAV_ITEMS = [
  { id: "inbox",     Icon: InboxIcon,  label: "Inbox"  },
  { id: "cards",     Icon: CardIcon,   label: "Cards"  },
  { id: "review",    Icon: ReviewIcon, label: "Review" },
  { id: "today",     Icon: TodayIcon,  label: "Today"  },
  { id: "more",      Icon: MoreIcon,   label: "More",   special: "more" },
];

function CountBadge({ count, T }) {
  const label = count > 99 ? "99+" : String(count);
  return (
    <span style={{
      position: "absolute", top: -5, right: label.length > 2 ? -2 : 1,
      minWidth: 17, height: 17,
      borderRadius: 99,
      background: T.accent,
      color: T.accentText,
      fontSize: 9,
      fontWeight: 700,
      lineHeight: "17px",
      textAlign: "center",
      padding: "0 3px",
      pointerEvents: "none",
    }}>
      {label}
    </span>
  );
}

const SLOT = 54; // button width: 28px icon + 12px padding + 1px either side
const MORE_PAGES = ["readlater", "manage-feeds", "history", "analytics", "settings"];

export default function BottomNav({
  active,
  onNavigate,
  onOpenFeeds,
  onOpenMore,
  unreadCount = 0,
  dueCount = 0,
}) {
  const { T: baseT, theme } = useTheme();
  // Paper/Slate: a dark charcoal dock with mint active state (Procreate-style)
  const dock = theme === "paper" || theme === "slate";
  const T = dock
    ? { ...baseT, card: BRAND.ink, border: "transparent", textSecondary: "#AEB7BB", textTertiary: "#8B949A", accent: BRAND.mint, accentSurface: "rgba(101,213,196,0.16)", accentText: "#0C2824" }
    : baseT;
  const [visible, setVisible] = useState(true);
  const [readerOpen, setReaderOpen] = useState(false);

  // The full-screen reader owns the whole screen — tuck the dock away while it's open
  useEffect(() => {
    function onReader(e) { setReaderOpen(!!e.detail); }
    window.addEventListener("fb-reader", onReader);
    return () => window.removeEventListener("fb-reader", onReader);
  }, []);

  // Always show nav when switching pages
  useEffect(() => { setVisible(true); }, [active]);

  useEffect(() => {
    function onNavDir(e) { setVisible(e.detail !== "down"); }
    window.addEventListener("fb-nav-dir", onNavDir);
    return () => window.removeEventListener("fb-nav-dir", onNavDir);
  }, []);

  const pillBase = {
    position: "fixed",
    bottom: `calc(${SHAPE.barInset}px + env(safe-area-inset-bottom, 0px))`,
    left: "50%",
    zIndex: 600,
    background: hexToRgba(T.card, dock ? 0.96 : 0.72),
    backdropFilter: SHAPE.blur,
    WebkitBackdropFilter: SHAPE.blur,
    transform: `translateX(-50%) translateY(${visible && !readerOpen ? "0" : "160px"})`,
    pointerEvents: readerOpen ? "none" : "auto",
    transition: "transform .3s cubic-bezier(.4,0,.2,1)",
    willChange: "transform",
    display: "flex",
    alignItems: "center",
    borderRadius: SHAPE.radiusPill,
    border: `1px solid ${T.border}`,
    boxShadow: SHAPE.shadowFloat,
    padding: "0 4px",
    width: "fit-content",
    maxWidth: "calc(100vw - 32px)",
  };

  // Index of the current tab, for the sliding highlight (-1 hides it)
  const activeIndex = NAV_ITEMS.findIndex(({ id }) =>
    id === "more" ? MORE_PAGES.includes(active)
    : id === "inbox" ? active === "inbox" || /^(folder|feed|smart):/.test(active)
    : id === active);

  const btnStyle = (isActive, isDisabled) => ({
    position: "relative", width: SLOT, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
    padding: "8px 1px",
    border: "none",
    background: "transparent",
    borderRadius: 8,
    color: isActive ? T.accent : isDisabled ? T.textTertiary : T.textSecondary,
    opacity: isDisabled ? 0.3 : 1,
    cursor: isDisabled ? "default" : "pointer",
    fontFamily: "inherit",
    WebkitTapHighlightColor: "transparent",
    transition: "color .14s",
    flexShrink: 0,
  });

  return (
    <nav aria-label="Main navigation" style={{ ...pillBase, padding: "0 6px" }}>
      <span aria-hidden="true" style={{
        position: "absolute", top: 8, left: 7, width: SLOT - 2, height: 44,
        borderRadius: 10, background: T.accentSurface,
        opacity: activeIndex < 0 ? 0 : 1,
        transform: `translateX(${Math.max(activeIndex, 0) * SLOT}px)`,
        transition: "transform .22s cubic-bezier(.22,.68,0,1), opacity .14s",
      }} />
      {NAV_ITEMS.map(({ id, Icon, label, special }) => {

        if (special === "feeds") {
          const isActive = active.startsWith("folder:") || active.startsWith("feed:") || active.startsWith("smart:") ;
          return (
            <button
              key="feeds"
              onClick={onOpenFeeds}
              aria-label="Open feeds"
              aria-current={isActive ? "page" : undefined}
              style={btnStyle(isActive, false)}
              onTouchStart={e => { e.currentTarget.style.opacity = "0.5"; }}
              onTouchEnd={e => { e.currentTarget.style.opacity = "1"; }}
              onTouchCancel={e => { e.currentTarget.style.opacity = "1"; }}
            >
              <span style={{ display: "flex", padding: "8px 12px" }}>
                <Icon size={28} sw={isActive ? 1.7 : 1.4} />
              </span>
            </button>
          );
        }

        if (special === "more") {
          const isActive = MORE_PAGES.includes(active);
          return (
            <button
              key="more"
              onClick={onOpenMore}
              aria-label="More"
              aria-current={isActive ? "page" : undefined}
              style={btnStyle(isActive, false)}
              onTouchStart={e => { e.currentTarget.style.opacity = "0.5"; }}
              onTouchEnd={e => { e.currentTarget.style.opacity = "1"; }}
              onTouchCancel={e => { e.currentTarget.style.opacity = "1"; }}
            >
              <span style={{ display: "flex", padding: "8px 12px" }}>
                <Icon size={28} sw={isActive ? 1.7 : 1.4} />
              </span>
            </button>
          );
        }

        const isActive = active === id || (id === "inbox" && (active.startsWith("folder:") || active.startsWith("feed:") || active.startsWith("smart:")));
        return (
          <button
            key={id}
            onClick={() => onNavigate(id)}
            aria-label={label}
            aria-current={isActive ? "page" : undefined}
            style={btnStyle(isActive, false)}
            onTouchStart={e => { e.currentTarget.style.opacity = "0.5"; }}
            onTouchEnd={e => { e.currentTarget.style.opacity = "1"; }}
            onTouchCancel={e => { e.currentTarget.style.opacity = "1"; }}
          >
            <span style={{ position: "relative", display: "flex" }}>
              <span style={{ display: "flex", padding: "8px 12px" }}>
                <Icon size={28} sw={isActive ? 1.7 : 1.4} filled={isActive} />
              </span>
              {id === "inbox" && unreadCount > 0 && !isActive && (
                <CountBadge count={unreadCount} T={T} />
              )}
              {id === "review" && dueCount > 0 && !isActive && (
                <CountBadge count={dueCount} T={T} />
              )}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
