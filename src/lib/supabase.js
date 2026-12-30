import { createClient } from "@supabase/supabase-js";
import { normalizeTag, matchesTag, renameSubtree } from "./tags";

const SUPABASE_URL     = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ── Auth ──────────────────────────────────────────────────────
export async function signInWithGitHub() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "github",
    options: { redirectTo: window.location.origin + import.meta.env.BASE_URL },
  });
  if (error) throw error;
}

export async function signInWithGoogle() {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.origin + import.meta.env.BASE_URL },
  });
  if (error) throw error;
}

export async function signInWithMagicLink(email) {
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: window.location.origin + import.meta.env.BASE_URL },
  });
  if (error) throw error;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export function onAuthChange(callback) {
  return supabase.auth.onAuthStateChange((_event, session) => {
    callback(session?.user ?? null);
  });
}

// ── Feeds ─────────────────────────────────────────────────────
export async function getFeeds(userId) {
  const { data, error } = await supabase
    .from("feeds").select("*").eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

async function addFeedWrite(userId, feed) {
  // Validate feed URL format
  if (feed.url) {
    try {
      const url = new URL(feed.url);
      if (!['http:', 'https:'].includes(url.protocol)) {
        throw new Error("Feed URL must use http or https protocol");
      }
    } catch (e) {
      throw new Error("Invalid feed URL: " + (e.message || "malformed URL"));
    }
  }

  const { data, error } = await supabase
    .from("feeds").insert({ user_id: userId, ...feed }).select().single();
  if (error) throw error;
  return data;
}

async function updateFeedSettingsWrite(feedId, settings) {
  // settings: { name, fetch_full_content }
  const { data, error } = await supabase
    .from("feeds").update(settings).eq("id", feedId).select().single();
  if (error) throw error;
  return data;
}

async function deleteFeedWrite(feedId) {
  const { error } = await supabase.from("feeds").delete().eq("id", feedId);
  if (error) throw error;
}

// ── History ───────────────────────────────────────────────────
export async function getHistory(userId, limit = 50) {
  const { data, error } = await supabase
    .from("history").select("*").eq("user_id", userId)
    .order("read_at", { ascending: false }).limit(limit);
  if (error) throw error;
  return data;
}

export async function addToHistory(userId, item) {
  const { error } = await supabase.from("history").upsert(
    { user_id: userId, url: item.url, title: item.title, source: item.source, read_at: new Date().toISOString() },
    { onConflict: "user_id,url" }
  );
  if (error) throw error;
}

async function clearHistoryWrite(userId) {
  const { error } = await supabase.from("history").delete().eq("user_id", userId);
  if (error) throw error;
}

// ── Saved / Bookmarks ─────────────────────────────────────────
export async function getSaved(userId, limit = 200) {
  const { data, error } = await supabase
    .from("saved").select("*").eq("user_id", userId)
    .order("saved_at", { ascending: false }).limit(limit);
  if (error) throw error;
  return data;
}

async function saveItemWrite(userId, item) {
  const { error } = await supabase.from("saved").upsert(
    { user_id: userId, url: item.url, title: item.title, source: item.source,
      summary: item.summary || null, is_read_later: true, saved_at: new Date().toISOString() },
    { onConflict: "user_id,url" }
  );
  if (error) throw error;
}

async function unsaveItemWrite(userId, url) {
  const { error } = await supabase.from("saved").delete().eq("user_id", userId).eq("url", url);
  if (error) throw error;
}

// ── Highlights ────────────────────────────────────────────────
export async function getHighlights(userId, articleUrl) {
  const { data, error } = await supabase
    .from("highlights").select("*").eq("user_id", userId).eq("article_url", articleUrl)
    .order("position", { ascending: true });
  if (error) throw error;
  return data;
}

async function addHighlightWrite(userId, highlight) {
  const { data, error } = await supabase
    .from("highlights").insert({ user_id: userId, ...highlight }).select().single();
  if (error) throw error;
  return data;
}

async function updateHighlightNoteWrite(highlightId, note) {
  const { error } = await supabase.from("highlights").update({ note }).eq("id", highlightId);
  if (error) throw error;
}

async function updateHighlightTagsWrite(highlightId, tags) {
  const { error } = await supabase.from("highlights").update({ tags }).eq("id", highlightId);
  if (error) throw error;
}

export { normalizeTag };

// Rewrite tag `from` and its sub-tags across all of a user's highlights: to=normalized tag
// (rename/merge) or null (delete). Tags are deduplicated. Returns [{ id, tags }] for every changed highlight.
export async function replaceTagAcrossHighlights(userId, from, to = null) {
  const src = normalizeTag(from);
  const dst = to == null ? null : normalizeTag(to);
  if (!src || (to != null && !dst)) throw new Error("Invalid tag");
  // Array columns can't be prefix-matched (and a parent may have no exact rows), so scan in pages.
  const PAGE = 1000;
  const matches = [];
  for (let start = 0; ; start += PAGE) {
    const { data, error } = await supabase
      .from("highlights").select("id, tags").eq("user_id", userId)
      .order("id").range(start, start + PAGE - 1);
    if (error) throw error;
    matches.push(...(data || []).filter(h => (h.tags || []).some(t => matchesTag(t, src))));
    if ((data || []).length < PAGE) break;
  }
  const changed = [];
  for (const h of matches) {
    const next = renameSubtree(h.tags, src, dst);
    await updateHighlightTags(h.id, next);
    changed.push({ id: h.id, tags: next });
  }
  return changed;
}

async function deleteHighlightWrite(highlightId) {
  const { error } = await supabase.from("highlights").delete().eq("id", highlightId);
  if (error) throw error;
}

async function deleteHighlightsWrite(ids) {
  const { error } = await supabase.from("highlights").delete().in("id", ids);
  if (error) throw error;
}

// ── Article Tags ──────────────────────────────────────────────
export async function getArticleTags(userId, articleUrl) {
  const { data, error } = await supabase
    .from("article_tags").select("*").eq("user_id", userId).eq("article_url", articleUrl)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return data;
}

async function addArticleTagWrite(userId, articleUrl, articleTitle, tag) {
  const { data, error } = await supabase.from("article_tags")
    .upsert({ user_id: userId, article_url: articleUrl, article_title: articleTitle, tag },
      { onConflict: "user_id,article_url,tag" })
    .select().single();
  if (error) throw error;
  return data;
}

async function deleteArticleTagWrite(tagId) {
  const { error } = await supabase.from("article_tags").delete().eq("id", tagId);
  if (error) throw error;
}

export async function getAllTags(userId) {
  const { data, error } = await supabase.from("article_tags").select("tag").eq("user_id", userId);
  if (error) throw error;
  return [...new Set(data.map((r) => r.tag))].sort();
}

// ── User Notes ─────────────────────────────────────────────────
// ── Read Later ────────────────────────────────────────────────
export async function getReadLater(userId) {
  const { data, error } = await supabase
    .from("saved")
    .select("id,url,title,source,summary,saved_at,is_read_later")
    .eq("user_id", userId).eq("is_read_later", true)
    .order("saved_at", { ascending: false }).limit(500);
  if (error) throw error;
  return data;
}

async function addReadLaterWrite(userId, item) {
  const { error } = await supabase.from("saved").upsert(
    { user_id: userId, url: item.url, title: item.title, source: item.source,
      summary: item.summary || null, is_read_later: true, saved_at: new Date().toISOString() },
    { onConflict: "user_id,url" }
  );
  if (error) throw error;
}

async function removeReadLaterWrite(userId, url) {
  const { error } = await supabase.from("saved").delete().eq("user_id", userId).eq("url", url);
  if (error) throw error;
}

// ── Read / Unread tracking ────────────────────────────────────
export async function getReadUrls(userId) {
  // Only fetch read items from the last 90 days — RSS feeds never surface items
  // older than that, so tracking beyond 90d wastes bytes and hits Supabase's
  // default 1000-row response cap (which caused old items to reappear as unread).
  const since = new Date(Date.now() - 90 * 86400000).toISOString();
  const { data, error } = await supabase
    .from("read_items")
    .select("url")
    .eq("user_id", userId)
    .gte("read_at", since);
  if (error) throw error;
  return new Set(data.map((r) => r.url));
}

export async function markRead(userId, url, feedId = null) {
  const { error } = await supabase.from("read_items").upsert(
    { user_id: userId, url, feed_id: feedId, read_at: new Date().toISOString() },
    { onConflict: "user_id,url" }
  );
  if (error) throw error;
}

async function markAllReadWrite(userId, urls) {
  if (!urls?.length) return;
  const now = new Date().toISOString();
  const { error } = await supabase.from("read_items").upsert(
    urls.map(url => ({ user_id: userId, url, read_at: now })),
    { onConflict: "user_id,url" }
  );
  if (error) throw error;
}

export async function markUnread(userId, url) {
  const { error } = await supabase.from("read_items").delete()
    .eq("user_id", userId).eq("url", url);
  if (error) throw error;
}

// ── Search ────────────────────────────────────────────────────
// Searches history + saved tables using Postgres full-text search.
// Falls back to ilike for short queries (< 3 chars).
export async function searchItems(userId, query) {
  if (!query?.trim()) return [];
  const q = query.trim();

  // Use full-text search for longer queries, ilike for short ones
  const useFullText = q.length >= 3;

  const [historyRes, savedRes] = await Promise.all([
    useFullText
      ? supabase.from("history").select("*").eq("user_id", userId)
          .textSearch("search_vector", q, { type: "websearch" })
          .order("read_at", { ascending: false }).limit(30)
      : supabase.from("history").select("*").eq("user_id", userId)
          .ilike("title", `%${q}%`).order("read_at", { ascending: false }).limit(30),

    useFullText
      ? supabase.from("saved").select("*").eq("user_id", userId)
          .textSearch("search_vector", q, { type: "websearch" })
          .order("saved_at", { ascending: false }).limit(20)
      : supabase.from("saved").select("*").eq("user_id", userId)
          .ilike("title", `%${q}%`).order("saved_at", { ascending: false }).limit(20),
  ]);

  // Merge + deduplicate by URL, history first
  const seen = new Set();
  const results = [];
  for (const item of [...(historyRes.data || []), ...(savedRes.data || [])]) {
    if (!seen.has(item.url)) {
      seen.add(item.url);
      results.push({ ...item, _resultType: "history" });
    }
  }
  return results;
}

// ── Smart Feeds ───────────────────────────────────────────────
export async function getSmartFeeds(userId) {
  const { data, error } = await supabase
    .from("smart_feeds").select("*").eq("user_id", userId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data || []).map(sf => ({ ...sf, feed_ids: sf.feed_ids ?? null, match_mode: sf.match_mode ?? "any" }));
}

async function addSmartFeedWrite(userId, { name, keywords, color, feed_ids = null, match_mode = "any" }) {
  const payload = { user_id: userId, name, keywords, color };
  if (feed_ids?.length) payload.feed_ids = feed_ids;
  if (match_mode && match_mode !== "any") payload.match_mode = match_mode;
  const { data, error } = await supabase
    .from("smart_feeds").insert(payload).select().single();
  if (error) throw error;
  return data;
}

async function updateSmartFeedWrite(id, { name, keywords, color, feed_ids = null, match_mode = "any" }) {
  const payload = { name, keywords, color };
  payload.feed_ids = feed_ids?.length ? feed_ids : null;
  payload.match_mode = match_mode || "any";
  const { data, error } = await supabase
    .from("smart_feeds").update(payload).eq("id", id).select().single();
  if (error) throw error;
  return data;
}

async function deleteSmartFeedWrite(id) {
  const { error } = await supabase.from("smart_feeds").delete().eq("id", id);
  if (error) throw error;
}

// Match articles against a smart feed definition (client-side).
//
// Keyword syntax:
//   apple          — simple substring match (case-insensitive)
//   "apple watch"  — exact phrase match
//   -android       — exclusion: article must NOT contain this
//   AI OR ML       — OR logic between two terms
//
// Accepts either the full smartFeedDef object { keywords, feed_ids }
// or a plain keywords array for backwards compatibility.
export function matchesSmartFeed(item, defOrKeywords) {
  if (!defOrKeywords) return false;

  const keywords = Array.isArray(defOrKeywords) ? defOrKeywords : defOrKeywords.keywords;
  const feedIds  = Array.isArray(defOrKeywords) ? null : defOrKeywords.feed_ids;

  if (!keywords?.length) return false;

  // Feed scope check
  if (feedIds?.length && item.feedId && !feedIds.includes(item.feedId)) return false;

  const haystack = [item.title, item.description, item.source, item.author]
    .filter(Boolean).join(" ").toLowerCase();

  function termMatches(term) {
    const t = term.trim();
    if (!t) return false;

    // Exclusion: starts with -
    if (t.startsWith("-")) {
      const neg = t.slice(1).trim();
      if (!neg) return true;
      // Exact phrase exclusion: -"phrase"
      if (neg.startsWith('"') && neg.endsWith('"')) {
        return !haystack.includes(neg.slice(1,-1).toLowerCase());
      }
      return !haystack.includes(neg.toLowerCase());
    }

    // OR logic: "term1 OR term2"
    if (t.includes(" or ") || t.toUpperCase().includes(" OR ")) {
      return t.split(/\s+or\s+/i).some(part => termMatches(part.trim()));
    }

    // Exact phrase: "quoted phrase"
    if (t.startsWith('"') && t.endsWith('"')) {
      return haystack.includes(t.slice(1,-1).toLowerCase());
    }

    // Default: substring
    return haystack.includes(t.toLowerCase());
  }

  const matchMode  = Array.isArray(defOrKeywords) ? "any" : (defOrKeywords.match_mode || "any");
  const positives  = keywords.filter(kw => !kw.trim().startsWith("-"));
  const exclusions = keywords.filter(kw => kw.trim().startsWith("-"));

  // "all" mode: every positive keyword must match; "any" mode: at least one must match
  const posMatch = positives.length === 0
    ? true
    : matchMode === "all"
      ? positives.every(kw => termMatches(kw))
      : positives.some(kw => termMatches(kw));

  // Exclusions always apply regardless of mode
  const excMatch = exclusions.every(kw => termMatches(kw));

  return posMatch && excMatch;
}


// ── Reading stats ─────────────────────────────────────────────
export async function getReadingStats(userId) {
  let allTime = 0;
  let recentData = [];

  // Total all-time count
  try {
    const { count, error } = await supabase
      .from("read_items").select("url", { count: "exact", head: true })
      .eq("user_id", userId);
    if (!error && count != null) allTime = count;
  } catch {}

  // Fallback: count from localStorage if Supabase returned nothing
  if (allTime === 0) {
    try {
      const local = JSON.parse(localStorage.getItem(`fb-readurls-${userId}`) || "[]");
      allTime = local.length;
    } catch {}
  }

  // Fetch recent reads with timestamps for per-day chart + streak.
  // Use a date filter instead of limit so heavy readers don't get their
  // streak cut off at ~167 days (500 rows ÷ 3/day).
  try {
    const yearAgo = new Date(Date.now() - 366 * 86400000).toISOString();
    const { data, error } = await supabase
      .from("read_items").select("url, read_at")
      .eq("user_id", userId).gte("read_at", yearAgo)
      .order("read_at", { ascending: false });
    if (!error && data) recentData = data;
  } catch {}

  const weekAgo  = new Date(Date.now() - 7  * 86400000).toISOString();
  const monthAgo = new Date(Date.now() - 30 * 86400000).toISOString();

  // Only count rows that actually have a read_at timestamp
  const timedData = recentData.filter(r => r.read_at);
  const weekData  = timedData.filter(r => r.read_at >= weekAgo);

  // Reading streak — count consecutive days with at least one read
  let streak = 0;
  if (timedData.length) {
    const days = new Set(timedData.map(r => r.read_at.slice(0, 10)));
    const today = new Date().toISOString().slice(0, 10);
    let check = today;
    for (let i = 0; i < 365; i++) {
      if (days.has(check)) {
        streak++;
        const d = new Date(check + "T12:00:00");
        d.setDate(d.getDate() - 1);
        check = d.toISOString().slice(0, 10);
      } else break;
    }
  }

  // Articles per day — 30-day bar chart
  const perDay = {};
  timedData
    .filter(r => r.read_at >= monthAgo)
    .forEach(r => {
      const day = r.read_at.slice(0, 10);
      perDay[day] = (perDay[day] || 0) + 1;
    });

  return { thisWeek: weekData.length, allTime, streak, perDay };
}

export async function getAllHighlights(userId, limit = 500) {
  const { data, error } = await supabase
    .from("highlights").select("*").eq("user_id", userId)
    .order("created_at", { ascending: false }).limit(limit);
  if (error) throw error;
  return data;
}


// Creation times only, newest first — enough to compute the highlight streak.
export async function getHighlightDates(userId) {
  const { data, error } = await supabase
    .from("highlights").select("created_at").eq("user_id", userId)
    .order("created_at", { ascending: false }).limit(1000);
  if (error) throw error;
  return data.map(h => h.created_at);
}

export async function getHighlightReviews(userId, limit = 200) {
  const { data, error } = await supabase
    .from("highlight_reviews").select("*").eq("user_id", userId)
    .order("next_review", { ascending: true }).limit(limit);
  if (error) throw error;
  return data;
}

async function upsertHighlightReviewWrite(userId, highlightId, { ease, interval, next_review }) {
  const { error } = await supabase
    .from("highlight_reviews")
    .upsert(
      { user_id: userId, highlight_id: highlightId, ease, interval, next_review, reviewed_at: new Date().toISOString() },
      { onConflict: "user_id,highlight_id" }
    );
  if (error) throw error;
}

// ── Reading progress ──────────────────────────────────────────
export async function getReadingProgress(userId, articleUrl) {
  const { data } = await supabase
    .from("reading_progress").select("progress")
    .eq("user_id", userId).eq("article_url", articleUrl).single();
  return data?.progress ?? 0;
}

export async function setReadingProgress(userId, articleUrl, progress) {
  const { error } = await supabase.from("reading_progress").upsert(
    { user_id: userId, article_url: articleUrl, progress, updated_at: new Date().toISOString() },
    { onConflict: "user_id,article_url" }
  );
  if (error) throw error;
}

// ── Feed folders ──────────────────────────────────────────────
export async function getFolders(userId) {
  const { data, error } = await supabase
    .from("feed_folders").select("*").eq("user_id", userId)
    .order("position").order("name");
  if (error) throw error;
  return data || [];
}

async function addFolderWrite(userId, { name, color = "gray" }) {
  const { data, error } = await supabase
    .from("feed_folders").insert({ user_id: userId, name, color }).select().single();
  if (error) throw error;
  return data;
}

async function updateFolderWrite(id, updates) {
  const { data, error } = await supabase
    .from("feed_folders").update(updates).eq("id", id).select().single();
  if (error) throw error;
  return data;
}

async function deleteFolderWrite(id) {
  // Feeds in the folder become ungrouped (folder_id SET NULL via cascade)
  const { error } = await supabase.from("feed_folders").delete().eq("id", id);
  if (error) throw error;
}

async function setFeedFolderWrite(feedId, folderId) {
  const { data, error } = await supabase
    .from("feeds").update({ folder_id: folderId }).eq("id", feedId).select().single();
  if (error) throw error;
  if (!data) throw new Error("Feed folder update was blocked — check RLS policy.");
  return data;
}

// ── AI usage (daily rate limit for free users) ────────────────
// Returns today's summary count for the user.
export async function getAiUsageToday(userId) {
  const today = new Date().toISOString().slice(0, 10);
  const { data } = await supabase
    .from("ai_usage")
    .select("count")
    .eq("user_id", userId)
    .eq("date", today)
    .maybeSingle();
  return data?.count ?? 0;
}

// Atomically increments today's count (upsert).
// Returns the new count.
export async function incrementAiUsage(userId) {
  const today = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase.rpc("increment_ai_usage", {
    p_user_id: userId,
    p_date: today,
  });
  if (error) throw error;
  return data;
}

// ── App config (admin-controlled, server-side settings) ───────
// Read a config value. Returns null if key doesn't exist.
export async function getAppConfig(key) {
  const { data } = await supabase
    .from("app_config")
    .select("value")
    .eq("key", key)
    .maybeSingle();
  return data?.value ?? null;
}

// Upsert a config value. Admin-only via RLS.
async function setAppConfigWrite(key, value) {
  const { error } = await supabase
    .from("app_config")
    .upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw error;
}

// ── App secrets (admin-only API key storage) ──────────────────
// Keys are stored server-side, readable only by admin sessions.
// The summarize Edge Function reads them via service role.

export async function getAppSecret(key) {
  const { data } = await supabase
    .from("app_secrets")
    .select("value")
    .eq("key", key)
    .maybeSingle();
  return data?.value ?? null;
}

async function setAppSecretWrite(key, value) {
  if (!value?.trim()) {
    const { error } = await supabase.from("app_secrets").delete().eq("key", key);
    if (error) throw error;
  } else {
    const { error } = await supabase
      .from("app_secrets")
      .upsert({ key, value: value.trim(), updated_at: new Date().toISOString() }, { onConflict: "key" });
    if (error) throw error;
  }
}

// ── Failed writes are always reported ─────────────────────────
// Every write the user starts goes through here, so a failure can't look like success.
function reportsFailure(write) {
  return async (...args) => {
    try {
      return await write(...args);
    } catch (error) {
      if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("fb-write-error", { detail: error }));
      throw error;
    }
  };
}

export const addFeed = reportsFailure(addFeedWrite);
export const updateFeedSettings = reportsFailure(updateFeedSettingsWrite);
export const deleteFeed = reportsFailure(deleteFeedWrite);
export const clearHistory = reportsFailure(clearHistoryWrite);
export const saveItem = reportsFailure(saveItemWrite);
export const unsaveItem = reportsFailure(unsaveItemWrite);
export const addHighlight = reportsFailure(addHighlightWrite);
export const updateHighlightNote = reportsFailure(updateHighlightNoteWrite);
export const updateHighlightTags = reportsFailure(updateHighlightTagsWrite);
export const deleteHighlight = reportsFailure(deleteHighlightWrite);
export const deleteHighlights = reportsFailure(deleteHighlightsWrite);
export const addArticleTag = reportsFailure(addArticleTagWrite);
export const deleteArticleTag = reportsFailure(deleteArticleTagWrite);
export const addReadLater = reportsFailure(addReadLaterWrite);
export const removeReadLater = reportsFailure(removeReadLaterWrite);
export const markAllRead = reportsFailure(markAllReadWrite);
export const addSmartFeed = reportsFailure(addSmartFeedWrite);
export const updateSmartFeed = reportsFailure(updateSmartFeedWrite);
export const deleteSmartFeed = reportsFailure(deleteSmartFeedWrite);
export const upsertHighlightReview = reportsFailure(upsertHighlightReviewWrite);
export const addFolder = reportsFailure(addFolderWrite);
export const updateFolder = reportsFailure(updateFolderWrite);
export const deleteFolder = reportsFailure(deleteFolderWrite);
export const setFeedFolder = reportsFailure(setFeedFolderWrite);
export const setAppConfig = reportsFailure(setAppConfigWrite);
export const setAppSecret = reportsFailure(setAppSecretWrite);
