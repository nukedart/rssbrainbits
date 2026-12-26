import { useMemo, useState } from "react";
import { useStore } from "../store.jsx";
import { plural, shortDate, themeName } from "../lib/format.js";
import { Head } from "../ui.jsx";
import { NoteSheet, useThemes } from "../sheets.jsx";

// A note's paper takes its color from its first theme, so notes on one idea look alike.
export function NoteGrid({ notes, onOpen }) {
  const { colorOfTheme } = useStore();
  return <ul className="note-grid">{notes.map(n => {
    const tag = n.tags?.[0];
    return <li key={n.id}><button type="button" className="note" style={tag ? { "--paper": colorOfTheme(tag)[0] } : undefined} onClick={() => onOpen(n)}>
      <span className="note-body">{n.body}</span><span className="note-meta"><span>{(n.tags || []).map(themeName).join(", ")}</span><span>{shortDate(n.updated_at)}</span></span></button></li>;
  })}</ul>;
}

function Composer() {
  const { saveNote } = useStore();
  const known = useThemes();
  const [body, setBody] = useState("");
  const [tag, setTag] = useState(null);
  const [state, setState] = useState("idle"); // idle | busy | failed
  async function save(e) {
    e?.preventDefault();
    if (!body.trim() || state === "busy") return;
    setState("busy");
    try { await saveNote({ body: body.trim(), tags: tag ? [tag] : [] }); setBody(""); setTag(null); setState("idle"); } catch { setState("failed"); }
  }
  return (
    <form className="composer" onSubmit={save}>
      <textarea aria-label="New note" placeholder="Write a small note" rows={body ? 3 : 1} value={body} onChange={e => setBody(e.target.value)} onKeyDown={e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save(e); }} />
      {body && <div className="composer-foot">
        <div className="chips scroll-x">{known.slice(0, 8).map(t => <button key={t} type="button" className="chip" aria-pressed={tag === t} onClick={() => setTag(x => (x === t ? null : t))}>{themeName(t)}</button>)}</div>
        <button type="submit" className="primary" disabled={!body.trim() || state === "busy"}>Save note</button></div>}
      {state === "failed" && <p className="error" role="alert">That didn't save. Check your connection and try again.</p>}
    </form>
  );
}

export default function Notes() {
  const { notes, notesOnDevice } = useStore();
  const [open, setOpen] = useState(null);
  const [theme, setTheme] = useState(null);
  const themes = useMemo(() => [...new Set(notes.flatMap(n => n.tags || []))].sort(), [notes]);
  const on = themes.includes(theme) ? theme : null;
  const shown = on ? notes.filter(n => n.tags?.includes(on)) : notes;
  return (
    <>
      <Head title="Notes" detail={notes.length > 0 ? plural(notes.length, "note") : "Thoughts that don't belong to an article."} />
      {notesOnDevice && <p className="notice">Notes are kept on this device until note syncing is turned on.</p>}
      <Composer />
      {themes.length > 1 && <div className="chips scroll-x filter" role="group" aria-label="Show notes by theme"><button type="button" className="chip" aria-pressed={!on} onClick={() => setTheme(null)}>All</button>{themes.map(t => <button key={t} type="button" className="chip" aria-pressed={on === t} onClick={() => setTheme(t)}>{themeName(t)}</button>)}</div>}
      <NoteGrid notes={shown} onOpen={setOpen} />
      {open && <NoteSheet note={open} onClose={() => setOpen(null)} />}
    </>
  );
}
