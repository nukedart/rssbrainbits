import { useMemo, useState } from "react";
import { signOut, isDemo } from "@api";
import { useStore } from "./store.jsx";
import { cleanUrl } from "./lib/format.js";
import { setPref, usePrefs } from "./prefs.js";
import { Choice, ColorPicker, DeleteButton, Sheet, ThemePicker, Tile } from "./ui.jsx";

export function useThemes() {
  const { highlights, notes } = useStore();
  return useMemo(() => {
    const n = {};
    [...highlights, ...notes].forEach(x => (x.tags || []).forEach(t => { n[t] = (n[t] || 0) + 1; }));
    return Object.keys(n).sort((a, b) => n[b] - n[a]);
  }, [highlights, notes]);
}

const FAILED = "That didn't save. Check your connection and try again.";

export function CardSheet({ card, onClose }) {
  const { saveCard, removeCard } = useStore();
  const known = useThemes();
  const [note, setNote] = useState(card.note || "");
  const [tags, setTags] = useState(card.tags || []);
  const [color, setColor] = useState(card.color || "blue");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async fn => { setBusy(true); setError(""); try { await fn(); onClose(true); } catch { setError(FAILED); setBusy(false); } };
  return (
    <Sheet title={card.id ? "Card" : "New card"} onClose={() => onClose(false)}>
      <blockquote className="passage">{card.passage}</blockquote>
      <label className="field">In your own words
        <textarea rows="3" value={note} onChange={e => setNote(e.target.value)} placeholder="What does this change for you?" /></label>
      <ThemePicker value={tags} onChange={setTags} known={known} />
      <ColorPicker value={color} onChange={setColor} />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="sheet-foot">
        {card.id ? <DeleteButton what="card" onConfirm={() => run(() => removeCard(card.id))} /> : <span />}
        <button type="button" className="primary" disabled={busy} onClick={() => run(() => saveCard({ ...card, note: note.trim(), tags, color }))}>Save card</button>
      </div>
    </Sheet>
  );
}

function NoteForm({ note, onDone }) {
  const { saveNote, removeNote, notesOnDevice } = useStore();
  const known = useThemes();
  const [body, setBody] = useState(note?.body || "");
  const [tags, setTags] = useState(note?.tags || []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async fn => { setBusy(true); setError(""); try { await fn(); onDone(); } catch { setError(FAILED); setBusy(false); } };
  return (
    <>
      <label className="field">Note<textarea rows="5" autoFocus value={body} onChange={e => setBody(e.target.value)} placeholder="A line is enough" /></label>
      <ThemePicker value={tags} onChange={setTags} known={known} />
      {notesOnDevice && <p className="detail">Notes are kept on this device for now, so they won't show up on your other devices.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="sheet-foot">
        {note?.id ? <DeleteButton what="note" onConfirm={() => run(() => removeNote(note.id))} /> : <span />}
        <button type="button" className="primary" disabled={busy || !body.trim()} onClick={() => run(() => saveNote({ id: note?.id, body: body.trim(), tags }))}>Save note</button>
      </div>
    </>
  );
}
export const NoteSheet = ({ note, onClose }) => <Sheet title="Note" onClose={onClose}><NoteForm note={note} onDone={onClose} /></Sheet>;

function FeedForm({ onDone }) {
  const { addFeedUrl } = useStore();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    const url = cleanUrl(text);
    if (!url) { setError("Enter a web address, such as example.com."); return; }
    setBusy(true); setError("");
    try { await addFeedUrl(url); onDone(); } catch (err) { setError(err.message || FAILED); setBusy(false); }
  }
  return (
    <form onSubmit={submit}>
      <label className="field">Site or feed address
        <input autoFocus inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck="false" value={text} onChange={e => setText(e.target.value)} placeholder="example.com" /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="sheet-foot"><span /><button type="submit" className="primary" disabled={busy || !text.trim()}>{busy ? "Looking for the feed" : "Add feed"}</button></div>
    </form>
  );
}
export function AddSheet({ start = "feed", onClose }) {
  const [kind, setKind] = useState(start);
  return (
    <Sheet title="Add" onClose={onClose}>
      <Choice label="What to add" value={kind} onChange={setKind} options={[["feed", "Feed"], ["note", "Note"]]} />
      {kind === "feed" ? <FeedForm onDone={onClose} /> : <NoteForm onDone={onClose} />}
    </Sheet>
  );
}

export function FeedsSheet({ filter, onFilter, onClose }) {
  const { user, feeds, articles, read, feedErrors, removeFeed, isReadable } = useStore();
  const { appearance } = usePrefs();
  const [editing, setEditing] = useState(false);
  const unread = useMemo(() => { const m = {}; articles.forEach(a => { if (!read.has(a.url)) m[a.feedId] = (m[a.feedId] || 0) + 1; }); return m; }, [articles, read]);
  const pick = id => { onFilter(id); onClose(); };
  const shown = feeds.filter(isReadable), other = feeds.length - shown.length;
  return (
    <Sheet title="Feeds" onClose={onClose} action={shown.length > 0 && <button type="button" className="text-btn" onClick={() => setEditing(e => !e)}>{editing ? "Done" : "Edit"}</button>}>
      <ul className="feed-list">
        {!editing && <li><button type="button" className="feed-row" aria-pressed={!filter} onClick={() => pick(null)}><span className="feed-name">All feeds</span></button></li>}
        {shown.map(f => (
          <li key={f.id}>{editing
            ? <div className="feed-row"><Tile small name={f.name || f.url} /><span className="feed-name">{f.name || f.url}</span><RemoveFeed onConfirm={() => removeFeed(f)} /></div>
            : <button type="button" className="feed-row" aria-pressed={filter === f.id} onClick={() => pick(f.id)}><Tile small name={f.name || f.url} />
              <span className="feed-name">{f.name || f.url}{feedErrors[f.id] && <small>Couldn't refresh</small>}</span><span className="mono">{unread[f.id] || ""}</span></button>}</li>
        ))}
      </ul>
      {other > 0 && <p className="detail">{other} podcast or video {other === 1 ? "feed stays" : "feeds stay"} in Feedbox for now.</p>}
      <h3>Appearance</h3>
      <Choice label="Appearance" value={appearance} onChange={v => setPref({ appearance: v })} options={[["system", "System"], ["light", "Light"], ["dark", "Dark"]]} />
      <div className="sheet-foot account"><span className="detail">{isDemo ? "Sample data" : user.email}</span>{!isDemo && <button type="button" className="quiet" onClick={() => signOut().catch(() => {})}>Sign out</button>}</div>
    </Sheet>
  );
}
function RemoveFeed({ onConfirm }) {
  const [asking, setAsking] = useState(false);
  return asking ? <><button type="button" className="quiet" onClick={() => setAsking(false)}>Keep</button><button type="button" className="danger" autoFocus onClick={onConfirm}>Remove</button></>
    : <button type="button" className="danger" onClick={() => setAsking(true)}>Remove</button>;
}
