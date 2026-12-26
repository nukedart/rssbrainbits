import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDialog } from "../../src/hooks/useDialog.js";
import { COLORS, colorOf, initial, themeName, tileFor, toTag } from "./lib/format.js";

const P = {
  inbox: <><path d="M4 13l2.5-8h11L20 13v6H4z" /><path d="M4 13h5l1.5 2.5h3L15 13h5" /></>,
  cards: <><rect x="4" y="8" width="16" height="12" rx="2" /><path d="M7 4.5h10" /></>,
  review: <><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" /><path d="M19.5 3.5v4h-4" /></>,
  notes: <><path d="M5 4h14v10l-5 6H5z" /><path d="M19 14h-5v6M9 9h6" /></>,
  options: <><path d="M4 7h9M17 7h3M4 17h3M11 17h9" /><circle cx="15" cy="7" r="2" /><circle cx="9" cy="17" r="2" /></>,
  plus: <path d="M12 5v14M5 12h14" />, close: <path d="M6 6l12 12M18 6L6 18" />,
  down: <path d="M6 9l6 6 6-6" />, left: <path d="M14.5 6l-6 6 6 6" />,
  back: <path d="M11 7l-5 5 5 5M18 7l-5 5 5 5" />, forward: <path d="M13 7l5 5-5 5M6 7l5 5-5 5" />,
  bookmark: <path d="M7 4h10a1 1 0 0 1 1 1v15l-6-4-6 4V5a1 1 0 0 1 1-1z" />,
  pen: <><path d="M5 16l9.5-9.5 4 4L9 20H5z" /><path d="M13 21h7" /></>,
  refresh: <><path d="M4.5 12a7.5 7.5 0 0 1 13-5.1L19.5 9" /><path d="M19.5 4v5h-5M19.5 12a7.5 7.5 0 0 1-13 5.1L4.5 15" /><path d="M4.5 20v-5h5" /></>,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4 4" /></>,
  export: <path d="M12 15V4M8 7.5L12 4l4 3.5M6 12v8h12v-8" />,
  play: <path d="M8 5.5v13l10-6.5z" fill="currentColor" />, pause: <path d="M8 6h3v12H8zM14 6h3v12h-3z" fill="currentColor" strokeWidth="1" />,
};
export const Icon = ({ name, size = 24, fill }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[name]}</svg>
);
export const IconButton = ({ name, label, size, fill, className = "", ...rest }) => (
  <button type="button" className={`icon-btn ${className}`} aria-label={label} title={label} {...rest}><Icon name={name} size={size} fill={fill} /></button>
);

export const Tile = ({ name, small }) => {
  const [bg, fg] = tileFor(name);
  return <span className={small ? "tile small" : "tile"} style={{ background: bg, color: fg }} aria-hidden="true">{initial(name)}</span>;
};

export function Ring({ value = 0, done }) {
  return (
    <svg className={done ? "ring done" : "ring"} width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
      <circle className="ring-edge" cx="12" cy="12" r="10" strokeWidth="2" />
      {!done && value > 0 && <circle className="ring-pie" cx="12" cy="12" r="3.5" fill="none" strokeWidth="7" strokeDasharray={`${Math.max(value, 6) / 100 * 21.99} 22`} transform="rotate(-90 12 12)" />}
      {done && <path className="ring-tick" d="M7.5 12.4l3 3 6-6.4" fill="none" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />}
    </svg>
  );
}

export const Head = ({ title, detail, children }) => (
  <header className="head"><div className="head-row"><h1>{title}</h1><div className="head-actions">{children}</div></div>{detail && <p className="detail">{detail}</p>}</header>
);
export const Empty = ({ title, children }) => <div className="empty"><h2>{title}</h2><p>{children}</p></div>;
export const Dot = ({ color }) => <span className="dot" style={{ background: colorOf(color).css }} aria-hidden="true" />;

export function Sheet({ title, onClose, children, action }) {
  const ref = useRef(null);
  useDialog(ref, { onClose });
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, []);
  return createPortal(
    <div className="scrim" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}>
        <div className="sheet-head"><h2>{title}</h2><div className="head-actions">{action}<IconButton name="close" label="Close" onClick={onClose} /></div></div>
        {children}
      </section>
    </div>,
    document.body,
  );
}

export const Choice = ({ label, options, value, onChange }) => (
  <div className="choices" role="radiogroup" aria-label={label}>
    {options.map(([id, name]) => <button key={id} type="button" role="radio" aria-checked={value === id} className="choice" onClick={() => onChange(id)}>{name}</button>)}
  </div>
);

export const ColorPicker = ({ value, onChange }) => (
  <div className="color-row"><span>Color</span><div role="radiogroup" aria-label="Color">
    {COLORS.map(c => <button key={c.id} type="button" role="radio" aria-checked={value === c.id} aria-label={c.name} className="swatch" onClick={() => onChange(c.id)}><span style={{ background: c.css }} /></button>)}
  </div></div>
);

// Pick from existing themes or type a new one.
export function ThemePicker({ value, onChange, known }) {
  const [text, setText] = useState("");
  const all = [...new Set([...value, ...known])].slice(0, Math.max(value.length, 8));
  const toggle = t => onChange(value.includes(t) ? value.filter(x => x !== t) : [...value, t]);
  const add = () => { const t = toTag(text); if (t && !value.includes(t)) onChange([...value, t]); setText(""); };
  return (
    <fieldset className="themes"><legend>Theme</legend>
      {all.length > 0 && <div className="chips">{all.map(t => <button key={t} type="button" className="chip" aria-pressed={value.includes(t)} onClick={() => toggle(t)}>{themeName(t)}</button>)}</div>}
      <div className="new-theme"><input value={text} onChange={e => setText(e.target.value)} aria-label="New theme" placeholder="New theme, such as Craft"
        onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); add(); } }} onBlur={add} />
        <button type="button" className="quiet" disabled={!toTag(text)} onMouseDown={e => e.preventDefault()} onClick={add}>Add</button></div>
    </fieldset>
  );
}

// A delete that asks once, in place.
export function DeleteButton({ what, onConfirm }) {
  const [asking, setAsking] = useState(false);
  return asking
    ? <span className="confirm"><button type="button" className="quiet" onClick={() => setAsking(false)}>Keep</button><button type="button" className="danger" autoFocus onClick={onConfirm}>Delete {what} for good</button></span>
    : <button type="button" className="danger" onClick={() => setAsking(true)}>Delete {what}</button>;
}

export function Toast({ toast, onHide }) {
  return <div className="toast-wrap" role="status">{toast && <div className="toast"><span>{toast.text}</span>{toast.undo && <button type="button" onClick={() => { onHide(); toast.undo(); }}>Undo</button>}</div>}</div>;
}
