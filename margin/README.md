# Margin

A separate web app for reading feeds, keeping cards and writing small notes, in Murmur's visual style.
"Margin" is a working name. It uses the same Supabase account and data as Feedbox, and shares its
data code in `../src/lib`. The Feedbox build and deploy don't include it.

```bash
npm run margin:demo    # sample data, no account needed (port 5174)
npm run margin:dev     # your real account; needs .env.local
npm run margin:build   # writes margin/dist
```

`VITE_BASE_PATH` sets the path it is served from (default `/`).

## Before it goes live

1. Add its address to Supabase, Authentication, URL Configuration, Redirect URLs. Sign-in returns there.
2. Make sure the `notes` table exists (`supabase/migrations/20260324000001_notes_table.sql`).
   Without it, notes are kept on the device and the app says so.
3. Host `margin/dist`. It isn't deployed anywhere yet.

## Layout

- `src/api.js` real data, `src/api.demo.js` sample data (`--mode demo` picks the second)
- `src/store.jsx` app state and saves, `src/player.jsx` read-aloud
- `src/screens/` one file per screen, `src/sheets.jsx` the pop-up sheets
- `src/styles.css` Murmur's tokens, then components
- Tests: `../src/test/margin.test.js`
