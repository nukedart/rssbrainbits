-- OPTIONAL — not required by the current code. NOT applied; run it yourself in the Supabase SQL editor.
--
-- Today saved articles are kept on the device (IndexedDB, pinned). This adds room to ALSO keep the
-- extracted article in the database so a saved item opens instantly on a second device, and so
-- saved rows can have a thumbnail (the Saved page shows one when `image` is present).
--
-- The app does not read or write these columns yet. Wiring that up is a follow-up (the save/unsave
-- calls in src/lib/supabase.js would store the fields below and the Saved page would select them).
-- RLS is unchanged: the existing "own saved ..." policies on `saved` already cover new columns.

ALTER TABLE saved
  ADD COLUMN IF NOT EXISTS image              TEXT,
  ADD COLUMN IF NOT EXISTS content_html       TEXT,
  ADD COLUMN IF NOT EXISTS content_text       TEXT,
  ADD COLUMN IF NOT EXISTS content_fetched_at TIMESTAMPTZ;
