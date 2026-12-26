import { useState } from "react";
import { useStore } from "../store.jsx";
import { plural, shortDate, themeName } from "../lib/format.js";
import { Empty, Head } from "../ui.jsx";
import { NoteSheet } from "../sheets.jsx";

export default function Notes({ onAdd }) {
  const { notes, notesOnDevice } = useStore();
  const [open, setOpen] = useState(null);
  return (
    <>
      <Head title="Notes" detail={notes.length > 0 && plural(notes.length, "note")} />
      {notesOnDevice && <p className="notice">Notes are kept on this device until note syncing is turned on.</p>}
      {notes.length === 0 ? <Empty title="Write something small"><button type="button" className="primary" onClick={onAdd}>New note</button></Empty>
        : <ul className="card-list">{notes.map(n => (
          <li key={n.id} className="card-item"><button type="button" onClick={() => setOpen(n)}><span className="quote">{n.body}</span>
            <span className="note-meta">{(n.tags || []).map(themeName).join(", ") || "No theme"}<span className="mono">{shortDate(n.updated_at)}</span></span></button></li>))}</ul>}
      {open && <NoteSheet note={open} onClose={() => setOpen(null)} />}
    </>
  );
}
