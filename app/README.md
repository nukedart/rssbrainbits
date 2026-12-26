# Feedbox, new app

A fresh Feedbox interface for reading feeds, keeping cards and writing small notes. It uses the same
Supabase account and data as the current Feedbox and shares its data code in `../src/lib`.
The current Feedbox build and deploy don't include it.

```bash
npm run app:demo    # sample data, no account needed (port 5174)
npm run app:dev     # your real account; needs .env.local
npm run app:build   # writes app/dist
```

`VITE_BASE_PATH` sets the path it is served from (default `/`).

## Before it goes live

1. Add its address to Supabase, Authentication, URL Configuration, Redirect URLs. Sign-in returns there.
2. Make sure the `notes` table exists (`supabase/migrations/20260324000001_notes_table.sql`).
   Without it, notes are kept on the device and the app says so.
3. Vercel project `feedbox-app` (feedbox-app.vercel.app) builds it with the root `vercel.json`. Its settings need the three
   `VITE_` values and this branch as the production branch. Redeploy `cloudflare-worker/` so feeds load through our own proxy there.

## Layout

- `src/api.js` real data, `src/api.demo.js` sample data (`--mode demo` picks the second)
- `src/store.jsx` app state and saves, `src/player.jsx` read-aloud
- `src/screens/` one file per screen, `src/sheets.jsx` the pop-up sheets
- `src/styles.css` tokens, then components
- Tests: `../src/test/app.test.js`

## Design

Quiet paper and ink, with color saved for content. Each feed takes a color, and that color marks it in
the list, fills its lead article and runs across the top of the reader. Murmur is the inspiration for the
warmth, the Literata reading type and sentence-by-sentence listening; layout and brand are Feedbox's own.
