import { useTheme } from "../hooks/useTheme";
import { SHAPE } from "../lib/tokens";

function TabIcon({ tabKey, color }) {
  if (tabKey === "saved") return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 2h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1.5.87L8 11.5l-4.5 2.37A1 1 0 0 1 2 13V3a1 1 0 0 1 1-1z"/>
    </svg>
  );
  if (tabKey === "unread") return (
    <svg width="16" height="16" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6" fill={color} /></svg>
  );
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round"><path d="M4 6h12M4 10h12M4 14h8"/></svg>
  );
}

// One capsule; the highlight slides to the active tab, which also shows its label.
export default function SegmentedTabs({ tabs, value, onChange, label }) {
  const { T } = useTheme();
  return (
    <div role="tablist" aria-label={label} style={{ position:"relative", display:"grid", gridTemplateColumns:`repeat(${tabs.length}, 92px)`, padding:3, background:T.surface2, borderRadius:SHAPE.radiusPill }}>
      <span aria-hidden="true" style={{
        position:"absolute", top:3, bottom:3, left:3, width:92,
        borderRadius:SHAPE.radiusPill, background:T.accentSurface,
        transform:`translateX(${tabs.findIndex(t => t.key === value) * 100}%)`,
        transition:"transform .22s cubic-bezier(.22,.68,0,1)",
      }} />
      {tabs.map(tab => {
        const isActive = value === tab.key;
        const color = isActive ? T.accent : T.textTertiary;
        return (
          <button
            key={tab.key}
            role="tab"
            onClick={() => onChange(tab.key)}
            aria-label={tab.label}
            aria-selected={isActive}
            style={{
              position:"relative", display:"flex", alignItems:"center", justifyContent:"center", gap:6,
              height:38, padding:0, background:"none", border:"none", cursor:"pointer",
              color, fontFamily:"inherit", WebkitTapHighlightColor:"transparent",
            }}
          >
            <TabIcon tabKey={tab.key} color={color} />
            {isActive && <span style={{ fontSize:12, fontWeight:700 }}>{tab.label}</span>}
          </button>
        );
      })}
    </div>
  );
}
