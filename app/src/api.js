// Data layer: the existing Feedbox engine, plus the few queries this app adds.
import { supabase } from "../../src/lib/supabase.js";

export { signInWithGitHub, signInWithGoogle, signInWithMagicLink, signOut, onAuthChange,
  getFeeds, addFeed, deleteFeed, getReadUrls, markRead, markAllRead, markUnread, getReadLater, addReadLater, removeReadLater,
  addToHistory, getAllHighlights, addHighlight, deleteHighlight, getHighlightReviews, upsertHighlightReview,
  setReadingProgress } from "../../src/lib/supabase.js";
export { fetchRSSFeed, fetchArticleContent, discoverFeed } from "../../src/lib/fetchers.js";

export const isDemo = false;

export async function getUser() {
  const { data } = await supabase.auth.getSession();
  return data.session?.user ?? null;
}

export async function getAllProgress(userId) {
  const { data, error } = await supabase.from("reading_progress").select("article_url,progress")
    .eq("user_id", userId).order("updated_at", { ascending: false }).limit(500);
  if (error) throw error;
  return Object.fromEntries(data.map(r => [r.article_url, r.progress]));
}

export async function updateHighlight(id, { note, tags, color }) {
  const { error } = await supabase.from("highlights").update({ note, tags, color }).eq("id", id);
  if (error) throw error;
}

// ── Quick notes ───────────────────────────────────────────────
// Uses the `notes` table from supabase/migrations/20260324000001_notes_table.sql.
export async function getNotes(userId) {
  const { data, error } = await supabase.from("notes").select("*").eq("user_id", userId)
    .order("updated_at", { ascending: false }).limit(1000);
  if (error) throw error;
  return data;
}
export async function addNote(userId, note) {
  const { data, error } = await supabase.from("notes").insert({ user_id: userId, ...note }).select().single();
  if (error) throw error;
  return data;
}
export async function updateNote(id, patch) {
  const { data, error } = await supabase.from("notes")
    .update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).select().single();
  if (error) throw error;
  return data;
}
export async function deleteNote(id) {
  const { error } = await supabase.from("notes").delete().eq("id", id);
  if (error) throw error;
}
// True when the notes table was never created on this project.
export function isMissingTable(error) {
  return error?.code === "PGRST205" || error?.code === "42P01";
}
