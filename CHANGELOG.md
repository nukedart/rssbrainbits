# Feedbox Changelog

All notable changes documented here.
Format: `## [Unreleased]

## [2.1.12] — 2026-12-31 23:24

- [Security] Delete account now runs on the server and removes the sign-in record and all user data
- [Security] summarize and admin-stats only accept browser requests from the app's own address
- [Security] AI routes on the Worker are limited to 30 requests a minute per user
- [Security] Admin rights and plan come only from app_metadata; users could previously grant themselves both (needs migration 20261228000001 and redeployed functions)
- [Security] Free-plan limits (10 feeds, 2 folders, 3 smart feeds, 5 AI summaries a day) are now enforced by the server, plus a daily ceiling on all AI calls; usage counts can't be reset or raised for another user
- [Security] The feed proxy needs a signed-in user, re-checks every redirect, only returns feed, page and data content, and caps response size
- [Security] With the Worker configured, feed addresses are no longer sent to third-party proxies; some sites that block Cloudflare may stop loading
- [Security] Feed HTML is decoded in an inert document, and non-web feed links are dropped
- [Security] Build tools upgraded (vite 8, vitest 5, lighthouse 13); npm audit is clean
- [Fix] A failed save or delete now shows a message instead of looking like it worked, including account data deletion
- [Fix] Stripe webhook finds paying users beyond the first page; billing portal reads the customer ID where the webhook saves it
- [Security] Deploys run the tests first; the automated improvement commands open pull requests instead of pushing live

## [2.1.11] — 2026-12-27 00:09

- [Feature] "Load full article" button in the reader when only the feed's version is showing, with a message if the site gives nothing more

## [2.1.10] — 2026-12-19 00:42

- [Feature] Nested tags: name a tag like `philosophy/stoicism` to group it under a parent; opening, renaming or deleting the parent includes its sub-tags

## [2.1.9] — 2026-12-18 09:34

- [Polish] Removed the outer capsule around the Unread/Saved/All tabs (Inbox and Feeds screen) for a more minimal look

## [2.1.8] — 2026-12-18 04:34

- [Nav] Bottom bar: the highlight now slides between tabs, matching the Unread/Saved/All control
- [Polish] Mobile Feeds screen: compact one-line header (more feeds visible); tabs are ordered Unread, Saved, All like the Inbox

## [2.1.7] — 2026-12-17 23:43

- [UX] Inbox: Unread/Saved/All now use the same centered sliding control as the Feeds screen

## [2.1.6] — 2026-12-17 23:38

- [Polish] Mobile Feeds screen: Saved uses the same bookmark icon as the rest of the app, "Archive" is now "History" to match the page it opens, and the back and add buttons are full 44px tap targets

## [2.1.5] — 2026-12-17 23:37

- [UX] Mobile Feeds screen: Saved/Unread/All are one centered control with a sliding highlight; the Saved tab no longer lists the same page twice

## [2.1.4] — 2026-12-17 23:32

- [Nav] Mobile: Saved is now in the More menu (it was only reachable through the feed drawer), and the More tab stays highlighted on Saved and Manage Feeds

## [2.1.3] — 2026-12-17 23:31

- [Feature] Today now shows a highlight streak (consecutive days with a highlight) in place of the review-session count, with a nudge when today has none yet
- [Fix] Reading-progress saves now surface Supabase errors (they were silently swallowed, so the caller's error handler never ran)

## [2.1.2] — 2026-12-17 16:44

### Changes since v2.1.1

---

- [Security] Worker AI routes (/summarize, /ask, /tags) now verify the caller's Supabase session (fail-closed; needs SUPABASE_URL/SUPABASE_ANON_KEY Worker secrets - see cloudflare-worker/SETUP.md) so strangers can no longer spend the Anthropic/OpenAI key; the app now sends its session token on those calls
- [Security] Worker proxy SSRF check rewritten: blocks the whole 172.16-31 range, 169.254.x cloud metadata, CGNAT, 0.x, IPv6 loopback/ULA/link-local, IPv4-mapped IPv6 and numeric/hex IP hosts (was a handful of string prefixes)
## [2.1.1] — 2026-12-17 15:44

### Changes since v2.1.0
- Perf: faster article loading, saved articles stored on-device
- Saved: rebuild as a single Feedly/Reeder-style reader list
- Inbox: compact pill buttons for Unread / Saved / All filter
- Reeder Phase 1: media session, new-items pill, header tap-to-top, shortcuts, item menu

---

- [Feature] Share Target: once the PWA is installed, "Feedbox" appears in the phone/desktop share sheet; sharing a link from any app saves it to Saved (and caches it offline) and opens the Saved page. Handles apps that put the link in the text field and ignores non-http(s) links
- [Perf] Articles: the Cloudflare Worker is now tried first (with an immediate second attempt if the first stalls or fails) and the three public proxies are only used if it is still silent after 2.5s. Before, every article open and every feed refresh raced all four, and a single Worker hiccup meant waiting out the slowest dead proxy (up to 10s) before an error. Also stops sending every article URL you read to three third-party services in the normal case
- [Perf] Reader: the reader UI and Readability chunks are warmed when the browser is idle after the Inbox paints, so the first article open no longer downloads them cold
- [Feature] Saved: saved and read-later articles are now stored on the device and never expire (they used to be swept after 7 days like any cache). They open instantly (~1ms from IndexedDB instead of a network round trip) and work offline; articles you had already saved are backfilled the next time you open Saved
- [UX] Saved: rebuilt as one conventional reader list (Feedly/Reeder style) - source and age, title, excerpt, quiet Today / Yesterday / This week / Earlier headers - replacing the mixed card grid, list and "clear your backlog" nag
- [UX] Saved: remove button is always reachable on touch (was hover-only), removals can be undone, and a failed delete restores the row instead of silently dropping it
- [Feature] Saved: search by title, source or excerpt (shown once the list passes 6 items)
- [Fix] Saved: excerpts now show (the page read a field the data never had); the source-pill row is gone
- [UX] Inbox: Unread / Saved / All filter is now a compact pill group (24px, 12px text, content-width) instead of a full-width bar
- [Feature] Podcasts: lock-screen, Control Center, headset and media-key controls via the Media Session API (play/pause, skip back 15s / forward 30s, scrub, next in queue, episode title and artwork)
- [UX] Inbox: the "new articles" bar is now a small sticky "↑ N new" pill that only appears when items arrived above your scrolled reading position, and clears itself when you reach the top
- [UX] Inbox: tapping the header (title or empty header space) scrolls the list to the top
- [Feature] Inbox: keyboard shortcuts G (top), V (open original), X (select), Shift+A (mark all read), Shift+R (refresh), ? (shortcut list)
- [Fix] Inbox: keyboard shortcuts no longer fire on Cmd/Ctrl/Alt chords (Cmd+R in the reader toggled read; Cmd+A opened Add feed), and J/K now advance the cursor repeatedly in the list
- [UX] Inbox: long-press (touch) or right-click (desktop) on an item opens an actions menu - read/unread, bookmark, read later, play episode, open original, copy link, share, select. Multi-select is now reached via "Select…" in that menu (or X); long-press no longer starts it directly

## [2.1.0] — 2026-10-18 08:58

### Changes since v2.0.1

---

- [UX] Inbox: filter tabs reordered Unread, Saved, All and made more compact (34px tall, 13px text)
- [UX] Inbox: Unread tab now lists unread articles directly (feeds list moved to All); Saved tab shows saved articles instead of the feeds list
- [Feature] Cards: Manage tags sheet - rename, merge or delete a tag across all highlights
- [Feature] Settings: Export all highlights as one Markdown or Obsidian file, grouped by article
- [UX] Onboarding: new skippable "How Feedbox works" step (Highlight, Note + tag, Review)
- [Polish] Off-scale border radii snapped to the 6/10/14/16 scale across 12 files; Inbox mobile title gutter aligned to 16px; onboarding radii and padding aligned
- [Fix] Obsidian export: quote and escape YAML title, source and tags so odd characters cannot break frontmatter

## [2.0.1] — 2026-10-17 22:09

### Changes since v2.0.0

---

- [UX] Inbox: added a Saved tab next to Unread and All in the filter bar
- [UX] Bottom nav: larger icons (28px), bigger active pill and count badges for easier tapping

## [2.0.0] — 2026-10-17 08:09

### Changes since v1.46.508
- Changelog: launch snapshot, desktop panes, dialog hook, What's new
- Desktop rows: keep meta on one line (ellipsis on source) in the 400px list
- One-time What's new in Feedbox 2.0 card
- Desktop: fixed 400px list pane beside the reader (>=900px)
- Startup: seed feeds/folders/smart feeds from local snapshot so the Inbox paints before Supabase returns
- Dialogs: shared useDialog hook (focus trap, Escape, focus restore) for sheets and modals
- Changelog and agent log for 2.0
- Reader: hide bottom toolbar while the Aa sheet is open so Theme row is reachable
- Inbox: batched merges, cancellation, stable keys, read/saved sync fix, revalidated feeds swap in
- Cards: deferred search, memoized cards, paged lists
- App shell: stale-chunk reload, overlay error boundary, SW asset caching, ref-driven edge swipe
- Feed cache: stale-while-revalidate, indexed eviction with quota recovery, body timeout, idle pre-cache
- Review: queue and retry failed rating saves with a notice
- Reader: hoist BionicSpan, memoize read-aloud tokens
- Auth: stable user identity across token refresh, survive getSession failure
- Inbox: lighter segmented pill, feed title no longer truncates on mobile
- Modals: 2.0 sheet/card styling, 48px inputs, Escape to close
- Saved: large title, 44px targets, inset hairlines
- Settings/History/Sources: 2.0 titles and cards, collapsible More themes
- Admin page: keep the Admin title
- Admin stats, More sheet, Login: 2.0 title, card and hairline language
- Reader: mobile bottom toolbar and hero image under title
- Cards: sort/map/shuffle become quiet 44px icon buttons
- Mobile rows: Reeder-style source line, unread dot, 2-line excerpt, optional 72px thumb
- Reader: Aa sheet gets Mono typeface, theme dots, Escape/click-away, 44px targets
- Inbox: segmented Unread/All pill and quieter date section headers
- Add Feedbox 2.0 redesign developer handoff pack
- Reader: match refined iPhone mockups (back chevron, meta above title)
- Reader: iPhone 17 Pro safe-area insets and 26px gutters
- v1.46.514
- Reader redesign: text sheet, highlight pill, new palette, dock hidden in reader
- v1.46.513
- Unify card radius to 16 across Cards, Today, Feeds picker
- Inbox rows: remove unread circle, image left, mobile list on rounded card
- Save design mockups to docs/mockups
- v1.46.512
- Minimal layout: Inbox header, Review flashcard, changelog
- WIP: minimal layout for Inbox header and Review page (under review)
- Minimal layout for Cards page
- Minimal layout for Today page
- Minimal navigation: 4-item dock + More, slim desktop rail by default
- v1.46.511
- Restyle desktop sidebar and Feeds picker for the minimal redesign
- v1.46.510
- Migrate existing users to Paper/Slate once
- v1.46.509
- Minimal Paper/Slate themes, dock nav, calmer feed rows and reader typography

---

- [UX] Mobile reader matches refined mockups: chevron back button, "Source · Author · min" meta above a 30px serif title
- [UX] Reader fits iPhone 17 Pro: clears the Dynamic Island (safe-area top), 26px text gutters, bottom safe-area padding
- [Feature] Feedbox 2.0 — minimal redesign ("Things 3 + Procreate, with Reeder 5 ideas"): Paper (light) and Slate (dark) are the primary themes; the older six sit behind "More themes" in Settings
- [UX] Reader: Aa sheet now has Serif/Sans/Mono, size, width, spacing, bionic and four theme dots; mobile bottom toolbar (prev, next, save, highlight, Aa, share); hero image sits under the title and is skipped when the article has none
- [UX] Inbox: Reeder-style dense rows (source line with favicon, unread dot, 17px title, 2-line excerpt, 72px thumbnail only when there is an image), quieter date section headers, Unread/All segmented pill
- [UX] Cards, Review, Saved, Settings, Admin, More sheet, Login and the Add/Folder/Smart-feed modals restyled to the large-title, rounded-card, hairline language; Cards sort/map/shuffle are quiet 44px icon buttons
- [Fix] Read and saved state now loads from Supabase on mount (an early return skipped it), so articles read on another device no longer show as unread here
- [Perf] Feed cache is now stale-while-revalidate: stale feeds paint instantly and the fresh copy swaps in when it lands, so the 30-minute refresh actually refreshes (it was a no-op for up to 4h)
- [Perf] Inbox refresh batches merges (one sort/render per ~300ms instead of one per feed), keys rows by URL so rows no longer remount when the list shifts, and cancels superseded refreshes
- [Perf] Reader: bionic mode no longer remounts every word, and read-aloud only re-renders the previous and current word
- [Perf] Cards: deferred search, memoized card rows, first 50 cards with "Show more"
- [Perf] Feed cache writes no longer parse every cached feed (indexed eviction), recover from a full localStorage, and the fetch timeout now covers the response body; background article pre-caching waits for idle and pauses when the tab is hidden or on data saver
- [Fix] Auth: token refreshes keep the same user object (no redundant queries or feed re-merge), and a corrupted session token no longer leaves the app stuck on the loading screen
- [Fix] A tab opened before a deploy reloads once instead of crashing when a lazy chunk 404s; lazy modals have their own error boundary; the service worker caches built assets for offline use; edge-swipe no longer re-renders the app every frame
- [Fix] Review: failed rating saves are queued and retried (with a "Couldn't save — will retry" notice) instead of being lost silently
- [Perf] Launch: feeds, folders and smart feeds are snapshotted per user in localStorage, so the Inbox paints cached articles before Supabase answers and no longer flashes the empty/onboarding state
- [UX] Desktop: with an article open (>=900px) the list is a fixed 400px column beside the reader (three panes with the rail); row meta stays on one line
- [UX] Sheets and modals share one dialog hook: Tab is trapped, Escape closes only the top dialog, focus returns to what opened it
- [Feature] One-time "What's new in Feedbox 2.0" card with a shortcut to the theme picker


## [1.46.514] — 2026-10-13 11:35

### Changes since v1.46.513
- Reader redesign: text sheet, highlight pill, new palette, dock hidden in reader

---

- [UX] Reader redesign for iPhone: the bottom dock tucks away while reading; the toolbar is Aa, listen, save, more at 44px (Share moves into the ⋯ menu); Aa opens a bottom sheet with a slider, full-word Font/Width/Spacing segments and a standard Bionic switch; the highlight popover is a dark pill with round dots, a note button and a define button; Summarize is a compact pill and the RSS-preview notice is a quiet line.
- [UX] Highlight palette is now amber, teal, rose and violet (existing highlights keep their ids: yellow→amber, green→teal, blue→rose, purple→violet) and in-text highlights use soft translucent tints that read on light and dark themes.
## [1.46.513] — 2026-10-13 11:27

### Changes since v1.46.512
- Unify card radius to 16 across Cards, Today, Feeds picker
- Inbox rows: remove unread circle, image left, mobile list on rounded card
- Save design mockups to docs/mockups

---

- [Polish] One 16px card radius across Cards, Today and the Feeds picker (was a mix of 16/18/20); the mobile Feeds picker now sits on the same inset rounded card as the Inbox list.
- [UX] Inbox rows (iPhone PWA + desktop): removed the unread circle and desktop dot — unread is now a semibold title, read is regular and muted; 64px thumbnail sits on the left with a 12px radius; hairlines start at the text; the mobile list now sits on the same 16px rounded card as desktop.
- [Nav] Minimal navigation: the mobile dock is now Inbox, Cards, Review, Today and More (Feeds moved to a button in the Inbox header, Saved lives in the feeds drawer), and the desktop sidebar starts as a slim icon rail with the Feedbox tile (click it to expand; the choice is remembered).
- [UX] Large-title page headers on Inbox, Cards, Review and Today, with quiet text-tab filters, 44px stroke icon actions and a centered 720px column on desktop; lists sit on rounded cards.
- [UX] Cards: theme cards with a colored dot, count and a representative quote; Review: one large flashcard with a progress bar and a pill rating row; Today: calm stat row and stacked cards.

## [1.46.512] — 2026-10-12 18:49

- [Polish] Desktop now follows the minimal redesign: the Feeds picker is a centered rounded list with larger favicons, 16px names and plain unread numbers instead of pills; the sidebar uses quieter sentence-case section labels, 14px items, lighter folder weights and plain-number badges.

## [1.46.511] — 2026-10-12 17:50

- [Fix] The Paper/Slate redesign now applies once to existing users (their saved theme kept hiding it); light/dark preference is preserved and they can switch back in Settings → Appearance.

## [1.46.510] — 2026-10-12 14:56

## [1.46.509] — 2026-10-12 14:52

### Changes
- Minimal Paper/Slate themes, dock nav, calmer feed rows and reader typography
- v1.46.508
- v1.46.507
- v1.46.506
- v1.46.505
- Log native v0.11.2 AI summary card polish
- Log native v0.11.1: fix root cause of Inbox/Cards navigation failures
- Log native v0.11.0 iPhone deploy — device caught up
- Log native v0.11.0 /orchestrate security pass
- Log native v0.10.0/v0.10.1: highlights/Cards edit + subscribe-save fix

---

- [Polish] New minimal "Paper" (light) and "Slate" (dark) themes, inspired by Things 3 and Procreate, built from the Feedbox mark's teal and charcoal; they are now the default for new users and the sidebar light/dark toggle. Mobile nav becomes a dark charcoal dock with a mint active state in these themes.
- [UX] Mobile article rows: open-circle unread marker, calmer 17px medium-weight titles, hairline separators, larger meta text; thumbnails are kept and the preview text is hidden when an image shows.
- [UX] Reader: larger lighter article title, a "N min left" label while scrolling, and a Tight/Comfortable/Loose line-spacing setting.

## [version] — YYYY-MM-DD`

## [1.46.508] — 2026-08-28 15:41

- [Perf] Feed refresh no longer fires every feed at once — fetches now run through a 6-wide concurrency pool, so a 20–40 feed refresh stops overwhelming the shared CORS proxies (which were rate-limiting and cascading into slow `rss2json` fallbacks). Items still stream into the list as each feed resolves.
- [Perf] The optional private Cloudflare proxy is now raced alongside the three public proxies instead of being awaited first with a 4s timeout — a slow or cold Worker no longer adds up to 4 seconds of dead wait before the fallbacks even start.
- [Perf] The `rss2json` last-resort feed fetch now uses a 6s timeout instead of stacking a second full 10s wait on top of a failed proxy race — a dead or blocked feed fails in ~16s instead of ~20s.
- [Perf] Tapping an article now shows a full-screen reader skeleton immediately instead of a blank screen while the reader chunk downloads, and that chunk is now prefetched during idle time after the inbox loads — the first article open of a session feels instant instead of like a dead tap.
- [Perf] AI tag suggestions in the reader (Pro) are now deferred to idle time instead of firing the moment article content loads, so they no longer compete with the article fetch for bandwidth.

## [1.46.507] — 2026-08-25 10:40

- [Fix] Highlight notes could be permanently deleted by a single misclick with zero confirmation — the reader's Delete button now requires a second "Confirm delete" tap before removing a highlight and its annotation, matching the two-step pattern already used elsewhere in the app.
- [Fix] Smart Feed deletion had the same single-click, no-confirmation gap — now requires "Delete" → "Confirm delete", matching the pattern Folders already use.
- [Fix] Saving a Folder or Smart Feed could create a duplicate record if the Save button was double-clicked (or Enter pressed then Save clicked) before the previous save finished — both modals now lock and show "Saving…" while a save is in flight.

## [1.46.506] — 2026-08-22 10:35

- [UX] Save/unsave, mark-all-read, delete-feed, and save-for-later/read-later now update instantly instead of waiting on the network round-trip — the icon, badge, or toast reacts the moment you tap, with the change quietly rolled back only if the request actually fails. Mark-all-read also can no longer be double-fired by a fast repeat click while the previous call is still in flight. Same treatment applied to the reader's save toggle and to Manage Feeds' move-to-folder action (which now also can't be double-fired mid-request).

## [1.46.505] — 2026-08-22 10:32

- [UX] Plain Inbox now lands on a feed picker (pick a source, then see its items) instead of jumping straight to a merged "All Items" list — matches the "browse by feed" mental model rather than dumping everything at once. Shows each feed's favicon and live unread count; tapping one drills in, with a back chevron to return to the picker. Re-entering the Inbox tab always resets back to the picker.

## [1.46.504] — 2026-08-18 19:32

- [UX] Rebuilt the mobile feed picker as a full-screen "Feeds" page instead of a bottom sheet — big title with a synced-at timestamp, a Starred/Unread/All segmented filter at the bottom that recomputes every count above it (unread from live counts, starred from your Saved items, all from cached article totals), and Folders/Feeds sections that collapse independently. Folders are now drill-down only (tap to open) rather than expanding inline. Swipe-to-mark-read and swipe-to-unsubscribe on feed rows are unchanged.

## [1.46.503] — 2026-08-17 21:24

- [Fix] Manage Feeds page was completely crashed for every user — a "Fresh Feeds" stat tile referenced `freshCount`, which was computed internally but never returned from its `useMemo`, throwing a `ReferenceError` on every render. Fixed by returning it.
- [Fix] Cards header undercounted your highlights — it only counted highlights that had at least one theme tag, silently excluding "Untagged" ones, so "2 highlights · 2 themes" could be shown while 6 highlights actually existed. Now shows the true total.
- [Fix] Article text and highlight quotes sometimes rendered literal HTML entities (e.g. `&#8217;`) instead of the actual character (’) — RSS/Atom feeds' full article text skipped the entity-decode step that the short preview text already had. Extracted a shared `decodeHtmlEntities` helper and applied it everywhere `fullText` is built.
- [Feature] Read Aloud — the article reader can now speak articles aloud via the browser's native Web Speech API, with the currently-spoken word highlighted live as it plays. Play/Pause/Stop controls sit next to the existing Aa font menu; long articles are queued in sentence-sized chunks (Chrome silently drops single utterances past ~15s); word highlighting uses the theme's accent color, kept visually distinct from saved highlight colors; playback stops cleanly on article switch, unmount, or Stop. No new dependencies.

## [1.46.502] — 2026-08-14 11:40

- [Nav] Mobile now has a direct path to Manage Feeds — previously it was only reachable through a link buried in Settings that disappeared entirely once you had zero feeds, unlike desktop's always-visible "Sources" sidebar item. Added a "Manage Feeds" row to the mobile More sheet, carrying the same feed-error count badge desktop's Sources item shows.

## [1.46.501] — 2026-08-13 11:38

- [Nav] Browser tab title now updates correctly on Manage Feeds, History, and the legacy Notes→Cards redirect — these three reachable pages were missing from `PAGE_TITLES` and silently fell back to the generic "Feedbox" title instead of e.g. "Manage Feeds — Feedbox", losing tab/history clarity.

## [1.46.500] — 2026-08-13 06:48

- [Fix] Article reading no longer randomly stalls mid-scroll. A tap-to-select-sentence gesture in the highlight toolbar only tracked touch distance at release, so a momentum-scroll flick that happened to land the finger within 15px of where it started (common with rubber-banding) was misread as a stationary tap — it force-selected the nearest sentence and popped a floating toolbar over the article, eating the next touch. Now any real finger movement during the touch (tracked via `touchmove`) cancels the tap-to-select path entirely.
- [Feature] Inbox view options, Reeder-style — six new list-display controls in the existing Display sheet (mobile) and View options popover (desktop): Display favicons, Grayscale favicons, Dim archived articles, Sort order (Newest/Oldest/Unread-first/Smart — replaces the old standalone Smart-sort toggle), Group by (None/Date/Feed), and list Font style (Serif/Sans-serif, matching the reader's own font choices). All persist across reloads alongside the existing Image/Preview/Text-size prefs.

## [1.46.499] — 2026-08-07 13:03

- [Polish] The Feedbox brand mark now appears in the sidebar's expanded header too, next to the "Feedbox" wordmark — previously it only showed up when the sidebar was collapsed, so the top-left corner of the app went bare in the default (expanded) state.

## [1.46.498] — 2026-08-06 22:04

- [Polish] Folder/tag colors are now consistent everywhere — three separate hardcoded color maps (Sidebar, Manage Feeds, and an inline duplicate) had drifted so the same folder could show a different teal/amber depending on which page you were on. Centralized into one `FOLDER_COLORS` export in `tokens.js`.
- [Polish] Bottom nav bar no longer risks spilling past its rounded pill edge on narrow phones (320px, e.g. iPhone SE) — trimmed 1px/side of icon padding to keep all 7 tabs within the pill's max width.
- [UX] Modal/drawer close buttons (Folder, Smart Feed, Highlights drawer, PWA install banner) bumped from 28–32px to a full 44×44px tap target, meeting iOS/WCAG minimum touch-target guidance.
- [Fix] Crash-recovery screen now respects your actual theme instead of always rendering dark — previously hardcoded to the Nocturne palette regardless of Light/Cream/Sepia/etc. selection.

## [1.46.497] — 2026-08-06 11:56

- [UX] Login regains a passwordless email magic-link option alongside the existing GitHub/Google buttons. This supersedes the 2026-06-23 OAuth-only simplification (v1.46.443) — magic link returns as an additive option, not the exclusive path. The new native app shares this same sign-in flow (see `native/CHANGELOG.md`).
- [Polish] Real Feedbox brand mark everywhere — favicon, PWA/app icons (192/512/apple-touch), and the sidebar's collapsed-state glyph now use the actual logo (traced from the official artwork) instead of a generic RSS-arc icon. Added `BRAND` tokens (`src/lib/tokens.js`) for the mark's fixed teal/ink colors, decoupled from the six theme accent palettes.
- [Fix] Login screen showed stale "BrainBits" branding (wrong app name, purple gradient "BB" mark) instead of Feedbox — replaced with the real logo mark and correct name.
- [Perf] Cheaper floating chrome and safer graph layout. The backdrop blur on fixed surfaces (bottom nav, podcast mini-players, reader popovers) drops from 20px to a visually near-identical 14px, roughly halving the per-frame GPU filter cost while scrolling on low-end devices. The theme map's force layout now adapts its iteration count to graph size (full quality under ~60 themes, capped work above), preventing O(n²) jank for large tag vocabularies. Audit note: list windowing, lazy pages/fonts, and preconnects were verified already in place from earlier perf rounds — no other wins met the evidence bar.
- [UX] Review is no longer a quiz — Readwise-style daily review process (concept only, our own design). The reveal-answer step is gone: each card shows its passage, your annotation, and tags immediately; you move through with "Next →" or "↻ Show again soon" (the SM-2 scheduling underneath is unchanged — Next grows the interval, Show-again resets it). Mastered and the "In your own words" nudge are always visible. Keyboard (Space/Enter/→ = next, ←/J = again) and swipe work immediately, with guards so typing a note or pressing Enter on a focused button never accidentally advances the card.

## [1.46.496] — 2026-08-05 15:19

- [Fix] Podcast feeds published as Atom (not RSS 2.0) now show up as podcasts — audio enclosures, iTunes duration, and the play button were previously only detected on RSS 2.0 items, so any Atom-based podcast feed rendered as a regular article with no play affordance.
- [Feature] Continuous podcast playback — playing an episode now queues the rest of that show's episodes already loaded in your feed. The player shows "Up next" and a Next button, and auto-advances to the next episode when one finishes, instead of stopping.
- [Feature] Full "Up Next" queue view — tapping the "Up next" line in the podcast player now opens the whole queue instead of just naming one episode. From there you can jump straight to any episode, reorder the queue with up/down controls, or remove an episode you don't want to hear, on both mobile and desktop.

## [1.46.495] — 2026-07-23 15:11

- [Perf] Article reading is smoother on long pieces — the reading-progress bar is now painted directly instead of re-rendering the whole reader on every scroll frame (it previously fired a state update ~100 times over a long article). Only the scroll-to-top button, which appears once past 8%, still uses React state. Verified in a headless browser: the bar tracks scroll and survives re-renders without resetting.
- [Perf] Removed ~120 lines of dead, unreferenced code from the data layer and utilities — 10 exported functions with zero call sites anywhere (leftover Notes-feature queries, an unused export-all helper, and a few orphaned helpers). Smaller, leaner backend surface with no behavior change.

## [1.46.494] — 2026-07-23 02:44

- [UX] Reverted the text labels under the bottom-nav icons (added in 1.46.492) — back to the cleaner icon-only pill, restoring the original icon spacing.

## [1.46.493] — 2026-07-20 02:34

- [Polish] Smoother sheets and drawers — scrollable areas inside the Feeds drawer, highlights drawer, mobile search overlay, article reader, and transcript panel now contain their overscroll, so hitting the end of a list no longer rubber-bands or scroll-chains the page behind the overlay.
- [Polish] Bottom nav pill no longer overshoots its intended margins on 320px-wide screens (a flexbox min-content edge case introduced with the new labels) — trimmed icon-chip padding by 1px per side; verified by headless-browser measurement (280px rendered vs. 288px cap).
- [Feature] Customizable swipe actions — Settings → Reading now lets you choose what swiping an article row left or right does: Mark read, Save for later, Bookmark, or Off. Defaults match the previous fixed behavior; swipe hints and animations follow whichever action you pick. (Reeder's signature swipe feature, previously hardcoded.)
- [Perf] Installed-app background refresh — the service worker has long had a periodic-sync handler that nothing ever activated; the app now registers it at boot (6-hour interval, Chromium installed-PWA only, silently unavailable elsewhere), a first step toward feeds arriving without the app open.
- [Perf] Long Inbox lists now skip rendering work for off-screen rows via CSS content-visibility — the zero-dependency version of list virtualization.

## [1.46.492] — 2026-07-20 01:01

- [UX] Mobile bottom nav now shows a small text label under each icon (Feeds, Inbox, Today, Saved, Cards, Review, More), matching the standard native tab bar convention — previously icon-only. Kept the existing floating blurred-pill treatment; verified at a 320px viewport that all 7 labels fit without clipping or wrapping.

## [1.46.491] — 2026-07-19 19:04

- [UX] Reeder-style swipe polish. Article-row swipes (mark read / save) now give a light haptic tap the instant the swipe crosses its action threshold, not just on a button press. Feed rows in the Feeds drawer now support swipe-right to unsubscribe (with a confirm guard), alongside the existing swipe-left to mark all read — both directions now give the same threshold haptic.
- [Fix] History is now reachable — a fully-built History page existed but had no route; "History" in the mobile More menu silently showed the Inbox instead, and desktop had no way to reach it at all. Both are now wired up.
- [Fix] Removed a stray duplicate lockfile and three orphaned files with zero references anywhere in the app: two leftovers from the article-level-notes feature removed in an earlier release, and a legacy Home page superseded by Today.

## [1.46.490] — 2026-07-19 18:15

- [Feature] "Add a source" now finds feeds from a bare website name, not just a full URL — typing `nytimes.com` (no `https://`) now triggers the same feed auto-discovery as pasting the full address, instead of silently failing. Also added an inline hint when discovery genuinely finds no feed, instead of leaving the input with no feedback at all.

## [1.46.489] — 2026-07-19 02:47

### Changes since v1.46.488
- Add bulk operations to Cards (select, bulk delete, bulk tag)
- Debounce Inbox search and stop unrelated save/unsave refilters
- Fix hidden reader menus and rework article formatting for readability

---

## [1.46.488] — 2026-07-17 12:12

- [Fix] Article reader's "Aa" font-preferences panel and the desktop "···" menu were sometimes invisible — both were absolutely-positioned inside the header's auto-hide wrapper, which clips anything taller than the collapsed header via `overflow:hidden`. Both now position themselves against the viewport directly, so they always render fully regardless of header state.
- [UX] Reading line-width now scales in `ch` (character) units instead of fixed pixels, so line length stays in the ~60-85 character comfort range regardless of font size — previously, larger font sizes silently narrowed the effective line length.
- [UX] Article body now renders real paragraphs (with proper spacing) instead of one flat text block, matching the paragraph rhythm already used in the translated-text view — makes longer articles noticeably easier to scan, across plain, bionic-reading, and highlighted text.
- [Perf] Inbox search no longer re-runs the full filter/sort pipeline on every keystroke — the search term is now debounced (150ms) before it feeds the item list, so typing stays smooth on larger inboxes. Also split the item-filtering memo so saving/unsaving an article no longer forces an unrelated full recompute of the main feed view (it was only needed for the "Saved" filter, but the dependency was shared across both).
- [Feature] Bulk operations on Cards — a new "Select" mode in the theme-detail view lets you multi-select highlight-cards and bulk-delete or bulk-add a tag across all of them at once (mirrors the same multi-select bar pattern already used in the Inbox), closing one of the biggest gaps vs. Readwise's library management as your card count grows.

- [Feature] Connected cards on Review — revealing a flashcard now surfaces up to 3 related cards (same connection engine as Cards/Theme Map: shared tags + shared source) as a read-only trail beneath the tags, extending the notecard traversal to the spaced-repetition flow. Rows are intentionally non-interactive — Review is a linear queue, so no navigation away mid-session.

- [UX] Reeder-style mobile menus, round 1. Article "···" menu now opens as a full-width bottom sheet on mobile instead of a small anchored dropdown (desktop unchanged). New "More" tab on the bottom nav pill opens a dedicated sheet for History/Stats/Settings, replacing the inline quick-nav row that used to live inside the Feeds drawer. Individual feed rows in the Feeds drawer now support swipe-left to reveal a "Mark read" action, reusing the existing mark-all-read handler already wired to desktop Sidebar.

- [Fix] Crash screen now respects your actual theme. `ErrorBoundary`'s fallback palette compared against capitalized theme names ("Light", "Distilled") that never matched the real lowercase values in storage, so every crash rendered dark regardless of theme — Light/Cream/Sepia readers saw a jarring dark error screen. Now correctly maps all 6 themes (Nocturne, Distilled, Light, Cream, Ink, Sepia) from the real token values.

- [Perf] Inbox filtering/sorting no longer re-parses article dates on every keystroke. The "today"/"catch-up" filters and both sort comparators in `InboxPage`'s item list were calling `new Date(...)` per item on every recompute even though a precomputed timestamp (`_ts`) already existed on each item — switched to reading `_ts` directly. Also fixed a related gap where retrying a single failed feed built new items without `_ts`, which would have sunk those items to the bottom of the list and hidden them from date-filtered views.

## [1.46.487] — 2026-07-15 15:06

- [UX] Theme map polish — your last-visited theme's node is highlighted on the map, and edges are now tappable (keyboard-accessible): tap the connection between two themes to preview the cards they share, then tap a card to open it in the spotlight browser.

- [Feature] Theme map — the Zettelkasten "map of ideas". New Map/Grid toggle on the Cards page renders your themes as a connection graph: nodes sized by card count, edges weighted by how often themes co-occur on the same card, tap a node to open that theme. Powered by a zero-dependency deterministic force layout (`src/lib/graphLayout.js`, unit-tested incl. multi-word tags and layout determinism) — no d3, no bundle growth. Keyboard-accessible nodes.

## [1.46.486] — 2026-07-14 12:08

- [Feature] Zettelkasten backlinks in theme lists — expanding a card now shows its Connected cards inline (up to 3, same connection engine), and tapping one opens the spotlight browser on that card for onward traversal. Computed only for the one expanded card, so long theme lists pay zero cost.

## [1.46.485] — 2026-07-14 09:52

- [Feature] Virtual Zettelkasten — the card system now builds knowledge connections from what you read. New pure connection engine (`src/lib/zettel.js`, fully unit-tested): cards relate by shared themes (weighted double) and shared source. The Shuffle spotlight becomes a graph browser — every card shows its **Connected cards**, tap to traverse idea neighborhoods. Theme views gain a **Related themes** trail (co-occurring tags, tap to jump). Review adds the synthesis ritual: revealed cards without an annotation show an "In your own words" nudge that opens the existing note flow — highlight is the front of the card, your own words are the back. All client-side; no schema change.

- [Feature] Readwise-inspired card system upgrades (concepts only — no Readwise assets or branding). **Shuffle** on the Cards page spotlights one random highlight in a modal ("Show another" to keep drawing) for serendipitous resurfacing. **Mastered** action on Review retires a card you know cold (~10 years out, no schema change) while counting as a completed review for streaks. **Cards per review session** setting (5/10/20/50) in Settings → Reading; this replaces the internal never-configurable daily quota of 5 as the single session-size control (legacy key honored as fallback, new default 10).

## [1.46.484] — 2026-07-14 07:37

- [UX] Reeder-style refresh, round 3 — the pages layer. Cards, Review, Today, Home, Read Later, and the secondary pages (History/Saved/Settings/Manage Feeds) join the SHAPE system: flat hairline `radiusCard` surfaces with no resting shadows (the Review flashcard keeps the one intentional float shadow — it's a literal card), `radiusSm` controls, `accentSurface` hover/active states everywhere, pill progress bars, and iOS-style grouped settings sections. Cards-page theme tiles trade their colored hover glow for the app-standard accent wash; Read Later grid drops its hover lift for the same. Labels normalized to 11px/.05em uppercase across all pages.

- [UX] Reeder-style refresh, round 2 — the chrome layer. All modals (Add feed, Smart feed, Folder), mobile sheets (feed drawer, search overlay), the podcast mini-players, reader panels (selection toolbar, highlights drawer, note panel), and shared primitives (Card/Button/Input, search dropdown) now sit on the shared `SHAPE` scale: `radiusCard` surfaces, `radiusSm` controls, unified float shadows, and `accentSurface` active/touch states. Podcast mini-players match the floating nav pill (translucent card + blur) with zero playback-logic lines touched. New directional shadow tokens (`shadowFloatUp`/`shadowFloatLeft`) so bottom sheets and side drawers cast shadows the physically correct way. Design language only — no Reeder assets, icons, or trademarks copied; all colors remain our own theme tokens.

- [UX] Reeder-style UI refresh across the core screens. New shared `SHAPE` scale in `tokens.js` (radii, row spacing, floating-chrome blur/shadow) so all components round and space consistently. Feed list rows get roomier padding, `radiusMd` thumbnails, a uniform 8px accent unread dot, and quieter snippet text. The mobile bottom nav is now a detached floating pill with translucent blurred background (deliberately reinstating the blur removed in 1.46.482 — it is the signature of the Reeder look this refresh targets). Sidebar active states unify on a rounded `accentSurface` pill with calmer label colors and larger section headers. Reader body line-height tightens to 1.68 with all toolbar buttons, popovers, and article images aligned to the shared radius scale. Also fixes a latent bug where the bottom-nav border never rendered (`hexToRgba` was fed an `rgba()` string, producing an invalid color).

## [1.46.483] — 2026-07-13 09:59

- [Perf] Podcast episodes took a noticeable moment to start playing after tapping play — from either the feed-list mini-player or the full-reader view — because the DNS/TCP/TLS handshake to the podcast host only began at the moment of the click. `FeedItem` now preconnects to a podcast's audio host as soon as its episode is visible in the feed list (deduped per origin), so that handshake is already warm by the time the user taps play, for both playback paths.

## [1.46.482] — 2026-07-12 15:15

- [Polish] Flattened the Cards page "New Card" modal backdrop — removed `backdrop-filter: blur(6px)` in favor of a plain dim overlay (slightly darker to compensate), consistent with the bottom-nav and reader-header simplification.

## [1.46.481] — 2026-07-12 15:13

- [Polish/Perf] Flattened the article reader's header bar — removed `backdrop-filter: blur(14px)` in favor of a solid background, matching the bottom-nav simplification.

## [1.46.480] — 2026-07-12 15:11

- [Polish/Perf] Flattened the mobile bottom nav pill — removed the frosted-glass `backdrop-filter: blur(24px) saturate(180%)` effect (expensive to composite on every scroll/frame it's visible) in favor of a solid, calmer surface with a softer shadow.

## [1.46.479] — 2026-07-12 15:08

- [Perf] Every visible feed row was re-rendering on any InboxPage state change (search, scroll, filters) regardless of whether its own data changed — `FeedItem`'s `memo()` was silently defeated because `onClick`/`onSave`/`onReadLater`/`onMarkRead` were fresh closures created per-item on every render. Introduced a memoized `FeedItemRow` wrapper with stable per-item callbacks (via a latest-handler ref, same pattern already used elsewhere in this file) — `memo()` now actually skips unaffected rows. No change in click behavior, verified by tracing every branch (multi-select, card vs. list open routing, mark-read toggle, long-press) against the original.

## [1.46.478] — 2026-07-11 23:24

- [Perf] Mobile feed rows stripped HTML tags and whitespace from the article description via two regex `.replace()` calls on every render, unmemoized. Now cached via `useMemo`, keyed on the actual inputs.

## [1.46.477] — 2026-07-11 23:23

- [Perf] Feed list items (`FeedItem.jsx`) recomputed reading time by splitting the full article text on every render, unmemoized. Now cached via `useMemo`, keyed on the article text — only recomputes when the underlying content actually changes.

## [1.46.476] — 2026-07-11 21:23

- [Fix] Reverted all 5 podcast performance changes from v1.46.471–475 (`PodcastPlayer.jsx`, `fetchers.js`) — user reported podcast playback broken (tapping play does nothing) after that run. Restored to the pre-run baseline (v1.46.470) while the actual cause is isolated; static review of the diffs didn't find an obvious bug, so this may turn out to be unrelated, but rolling back first restores a known-working state.

## [1.46.475] — 2026-07-10 23:34

- [Perf] Podcast player's seek bar showed "0:00" total duration until the browser finished loading real audio metadata over the network — even though the RSS feed's iTunes duration tag already gave us the real runtime for free (already shown in feed list rows). The seek bar now seeds its duration display from that known value immediately, and only defers to real metadata once it actually loads.

## [1.46.474] — 2026-07-10 23:31

- [Perf] RSS 2.0 item parsing (`parseRSSItem` in `fetchers.js`) was walking each item's full DOM subtree twice per item — once inside image extraction, once for the iTunes podcast duration/creator fallback. Both now share a single subtree walk, roughly halving per-item DOM traversal work during every feed refresh.

## [1.46.473] — 2026-07-10 23:29

- [Fix] Desktop podcast mini-bar's progress strip was pinned at `width: 0%` while only its `transform: scaleX()` was being updated every 500ms — scaling a zero-width element never produces visible width, so the progress indicator silently never appeared on desktop. Matched it to the mobile version's `width: 100%` + `transformOrigin: left` pattern so the existing RAF-driven transform actually has something to scale.

## [1.46.472] — 2026-07-10 23:28

- [Perf] Podcast position-save timer was writing the same playback position to localStorage every 10 seconds even while paused, for as long as the player stayed mounted (potentially indefinitely). Now skips the write while paused, since the position isn't moving.

## [1.46.471] — 2026-07-10 23:25

- [Perf] Podcast player's seek bar and mini-bar progress strip were driving continuous `requestAnimationFrame` loops (up to 60 callbacks/sec) for the entire time a podcast was loaded — including while paused, backgrounded, or minimized, which is most of a typical session. Both loops now stop the moment playback pauses and resume on the next play event, eliminating wasted CPU/battery wake-ups.

## [1.46.470] — 2026-07-10 21:28

- [Fix] Removed a stray orphaned `)}` left over from a past refactor in `CardsPage.jsx` — the delete button on card items used to be conditionally rendered on hover, then switched to always-mounted with an inline opacity toggle, but the old closing tokens were never cleaned up. JSX tolerates a bare `}` as literal text instead of failing the build, so this was silently rendering a stray `)` character next to the delete button on every card, and triggering an esbuild warning on every single build.

## [1.46.469] — 2026-07-10 18:43

- [Fix] v1.46.468's lockfile regen wasn't the real fix — `vitest ^4.1.2` requires `vite ^6/^7/^8` as a peer, which pulled in a nested `vite@8.1.0` + `esbuild@0.28.1` that npm's dependency graph never fully resolved into the lockfile, so `npm ci` kept failing in GitHub Actions (Node 22) even after regenerating. Pinned `vitest` and `@vitest/coverage-v8` to `^3.2.7`, the last major line compatible with our `vite@5.3.1`, removing the mismatched nested tree entirely. This is what actually broke production deploys since v1.46.466.

## [1.46.468] — 2026-07-10 17:58

- [Fix] Regenerated package-lock.json to match package.json — a stale lock file (missing esbuild@0.28.1 and other entries, left over from a prior `npm audit fix --force` attempt) made `npm ci` fail in GitHub Actions, silently breaking the last two production deploys (v1.46.466, v1.46.467) even though local builds succeeded

## [1.46.467] — 2026-07-10 16:07

- [UX] Hardware/gesture back button now closes the open article, feed drawer, search overlay, and modals instead of exiting the app — added a shared back-button stack (`src/lib/backStack.js`, `useBackButtonClose` hook) with no prior popstate handling anywhere in the app
- [Fix] Inputs below 16px (tag input, add-source URL/nickname/podcast search, inline feed/folder rename) no longer trigger iOS Safari's auto-zoom on focus
- [Fix] PWA manifest no longer locks orientation to portrait — tablets can rotate; splash screen background/theme color corrected to match the app's actual dark theme instead of a stale unused color

## [1.46.466] — 2026-06-26 23:25

### Changes since v1.46.465

---

## [1.46.466] — 2026-06-26 23:21

- [Security] Remove XSS vulnerability: eliminate dangerouslySetInnerHTML, always use safe HighlightedText component for rendering
- [Security] Add feed URL validation: whitelist http/https only, reject javascript:/data: URLs
- [Security] Clarify Anthropic API key handling docs: keys must stay server-side (Edge Functions), never bundle in frontend
- [Security] Generate comprehensive security audit report (SECURITY_AUDIT.md): 5 issues identified, 3 remediated in this release

## [1.46.465] — 2026-06-26 22:23

- [Polish] Standardize "Mark all read" button border radius to 8px for design system consistency

## [1.46.464] — 2026-06-26 22:20

- [Fix] Inbox filter toggle buttons now show keyboard focus outline for better WCAG accessibility

## [1.46.463] — 2026-06-26 16:42

- [Polish] Remove last 🔖 emoji from AddModal Save button label — complete emoji removal pass

## [1.46.462] — 2026-06-26 15:34

- [Nav] Sidebar active state matches BottomNav icon-pill design — consistent active indicator across desktop and mobile

## [1.46.461] — 2026-06-26 14:44

- [Polish] Replace 🏷️ ✍️ 📝 emoji tab icons in Notes empty states and 😵‍💫 in ErrorBoundary with SVGs

## [1.46.460] — 2026-06-26 14:42

- [Polish] Replace ⚠️ and 📡 emoji in ContentViewer article-error and RSS-fallback states with SVGs

## [1.46.459] — 2026-06-26 14:41

- [Polish] Replace ✍️, 🕑, ⚠️ emoji in Highlights drawer, History empty state, and ErrorBoundary with SVG icons

## [1.46.458] — 2026-06-26 14:39

- [Polish] Replace 📡 and 📁 emoji empty states in Manage Feeds with theme-aware SVGs

## [1.46.457] — 2026-06-26 14:38

- [Perf] TodayPage Queue rows pre-populate from shared localStorage caches (reviews + saved) — skeletons gone on repeat visits

## [1.46.456] — 2026-06-26 09:10

- [UX] Bottom nav: remove text labels, increase icon size 20→22px and pill padding for a cleaner icon-only tab bar

## [1.46.455] — 2026-06-26 08:54

- [UX] Bottom nav active state: icon pill background (iOS-style), labels 9→10px, badge positions adjusted — active page is now immediately obvious at a glance

## [1.46.454] — 2026-06-26 07:21

- [Polish] Replace emoji icons in Inbox and Cards empty states with theme-aware SVGs — consistent rendering across all platforms and themes

## [1.46.453] — 2026-06-26 07:17

- [Perf] Review page now starts instantly on repeat visits by reading from the shared highlights/review localStorage cache written by the Cards page — queue appears without waiting for Supabase


## [1.46.452] — 2026-06-26 07:15

- [Polish] Today page Queue now shows skeleton rows while loading instead of misleading "No cards due" / "Nothing saved" false empty states


## [1.46.451] — 2026-06-26 07:11

- [Perf] Cards page now loads instantly on repeat visits via stale-while-revalidate localStorage cache for highlights and review state

## [1.46.450] — 2026-06-26 06:51

- [Perf] Saved page now loads instantly on repeat visits via stale-while-revalidate localStorage cache; also excludes unused search_vector column from Supabase query to reduce payload size

## [1.46.449] — 2026-06-25 16:10

- [Nav] Cards moved before Review in Sidebar and BottomNav — matches the natural read→highlight→Cards→Review journey and reflects product priority

## [1.46.448] — 2026-06-24 13:11

- [Polish] Unified "Saved" bookmark icon between Sidebar and BottomNav — desktop and mobile now show the same icon shape for the same page

## [1.46.447] — 2026-06-24 10:09

- [Fix] Podcast player now shows loading spinner immediately on play instead of waiting for the browser's `waiting` event — eliminates the 1–3s "frozen" gap before buffering feedback appears

## [1.46.446] — 2026-06-24 09:47

### Changes since v1.46.445

---

## [1.46.445] — 2026-06-23 23:24

### Changes since v1.46.443

---

## [1.46.444] — 2026-06-23 23:23

- [Fix] Removed dead email/magic-link auth functions from supabase.js and useAuth.jsx — these were unused after the LoginPage OAuth-only simplification

## [1.46.443] — 2026-06-23 16:59

- [UX] Login page simplified to OAuth-only (GitHub + Google) — removes email/password and magic-link forms, reducing auth surface area and login friction

## [1.46.442] — 2026-06-15 08:02

- [UX] Removed History nav item and Catch-Up smart filter — keeps nav to essential views only (Inbox, Today, Cards, Review, Saved)

## [1.46.441] — 2026-06-15 07:50

- [Fix] Highlighting: selected text now shows a clear yellow highlight (rgba 55% opacity) across all article rendering modes (HTML, bionic, plain text); previously the selection was 27% opacity blue and invisible in dark mode, and missing entirely in non-HTML paths
- [Fix] Highlighting: SelectionToolbar now flips below the selection when there isn't enough room above the viewport top, preventing it from clipping off-screen
- [Fix] Reader header: reset headerVisible, headerAccRef, and scrollTop to 0 when switching articles — previously the auto-hide state from a previous article persisted into the next, making the back button appear hidden behind the hero image

## [1.46.440] — 2026-06-15 07:39

- [Perf] Pre-compute sort timestamp (_ts) per feed item so mergeAndSort compares numbers instead of constructing Date objects on every comparison — eliminates ~11k Date allocations per full feed load
- [Perf] Folder filter now uses a Set for O(1) feedId lookup instead of Array.includes O(n)
- [Fix] analytics.js: replaced unnecessary dynamic import of supabase with static import — removes build warning and eliminates one async tick per track() call

## [1.46.439] — 2026-06-14 10:57

- [Feature] iPad layout: sidebar expands to 180px with labels and full feed list on tablet (768–1023px), replacing the unusable 52px icon-only state; article split-pane narrows list to 280px on tablet so the article view has adequate width

## [1.46.438] — 2026-06-14 10:11

- [UX] Remove decorative per-row border dividers in inbox list — FeedItem padding and hover background already separate items; the border was adding chrome that competed with content

## [1.46.437] — 2026-06-12 15:16

- [Feature] Offline reading: articles are silently pre-cached to IndexedDB after each feed load (up to 20 recent items, rate-limited to 1/3s); ContentViewer falls back to cached content when offline, with no code change required in the reader

## [1.46.436] — 2026-06-11 22:57

- [Feature] Smart sort: "Smart" toggle in inbox toolbar re-ranks articles by keyword relevance to your highlight history; interest profile extracted automatically from your highlights and cached locally

## [1.46.435] — 2026-06-11 22:52

- [Feature] Image highlighting: click any image in the article reader to save it as a highlight; thumbnail appears in Highlights drawer and Cards; hover glow indicates images are clickable

## [1.46.434] — 2026-06-11 22:46

- [Feature] Chat with highlights: inside any theme on CardsPage, an "Ask" input lets you ask Haiku questions about that theme's highlights; answer appears inline below the input

## [1.46.433] — 2026-06-11 22:42

- [Feature] Article translation: overflow menu → "Translate to English" calls Haiku to translate article body in-place; Original/Translated toggle pills appear above the text

## [1.46.432] — 2026-06-11 22:38

- [Feature] Bulk select: long-press any feed item to enter multi-select mode, then tap to select/deselect items; action bar at bottom offers "Mark read", "Save all", and "Cancel"

## [1.46.431] — 2026-06-11 22:30

- [Feature] Inline word/term lookup: select any text in the reader and tap "?" in the highlight toolbar to get a 2-sentence AI explanation inline, without leaving the article

## [1.46.430] — 2026-06-11 22:26

- [UX] Catch-up swipe-to-dismiss: in Catch-Up mode on mobile, swiping right now flies the article card off-screen before marking it read, giving tactile feedback that the item is cleared

## [1.46.429] — 2026-06-11 22:21

- [Feature] AI tag suggestions in highlight NotePanel: when a highlight is opened for annotation, Haiku suggests up to 5 relevant theme tags based on the passage text; click any chip to apply instantly

## [1.46.428] — 2026-06-11 22:18

- [Feature] Reading activity heatmap: 12-week GitHub-style calendar grid on Reading Stats page, color-coded by daily article count; hover each cell to see date and count

## [1.46.427] — 2026-06-11 22:14

- [Feature] Feed health indicator: ManageFeeds now shows "⚠ No posts in 60+ days" warning on dormant feeds, computed from cached item dates; hover to see exact last-post date

## [1.46.426] — 2026-06-11 22:11

- [Feature] Export highlights to Obsidian: new "Copy for Obsidian" menu item in the article overflow menu generates YAML frontmatter + blockquote highlights with [[wikilink]] tags, ready to paste directly into an Obsidian note

## [1.46.425] — 2026-06-11 22:00

### Changes since v1.46.424

---

## [1.46.424] — 2026-06-11 21:58

- [Feature] Muted keywords: add/remove keywords in Settings > Muted Keywords; articles whose title or description match any muted keyword are hidden from all feeds; persisted to localStorage with live sync across tabs

## [1.46.423] — 2026-06-10

- [UX] ManageFeeds tab (Feeds/Collections) and filter type (All/YouTube/Podcasts/Articles) buttons now have aria-pressed

## [1.46.422] — 2026-06-10

- [UX] InboxPage display sheet image-position and view-mode toggle buttons now report current selection via aria-pressed

## [1.46.421] — 2026-06-10

- [UX] Clear search × buttons in SearchBar and CardsPage now have aria-label="Clear search"

## [1.46.420] — 2026-06-10

- [UX] InboxPage card-size buttons (S/M/L) now have descriptive aria-labels and aria-pressed; Settings theme buttons now have aria-pressed

## [1.46.419] — 2026-06-10

- [UX] Feed list action buttons (move to folder ⤴, error !, remove ×) in InboxPage now have aria-labels

## [1.46.418] — 2026-06-10

- [UX] TagsInput remove-tag × button and NotesPage dismiss-AI-Distill ✕ button now have aria-labels

## [1.46.417] — 2026-06-10

- [UX] NotesPage grid/list view toggle buttons now have aria-label and aria-pressed for screen reader state announcements

## [1.46.416] — 2026-06-10

- [UX] Icon-only close/remove buttons (HighlightsDrawer tag ×, NotePanel tag ×, ArticleNotesPanel ✕) now have aria-labels

## [1.46.415] — 2026-06-10

- [UX] Transcript highlight picker buttons (color swatches + cancel) now have aria-labels for screen reader accessibility

## [1.46.414] — 2026-06-10

- [UX] Podcast player buttons (play/pause, skip back/forward, playback rate, sleep timer) now have aria-labels for screen reader accessibility

## [1.46.413] — 2026-06-10

- [Nav] Dynamic document.title updates on navigation — screen readers announce the page name when switching between Inbox, Cards, Review, etc.

## [1.46.412] — 2026-06-10

- [UX] NotesPage sort select + ReadLaterPage URL input: final aria-label gaps closed

## [1.46.411] — 2026-06-10

- [UX] CardsPage + ContentViewer + ReviewPage: aria-label on search, passage, annotation, and ask-article inputs — completes accessibility sweep of all form fields

## [1.46.410] — 2026-06-10

- [UX] HighlightsDrawer + ArticleNotesPanel: aria-label on theme tag input and note title/body fields

## [1.46.409] — 2026-06-10

- [UX] NotesPage: aria-label on note-edit textarea, note title, and note body — screen readers announce purpose for all three writing fields

## [1.46.408] — 2026-06-10

- [UX] SecondaryPages: aria-label on Articles/feed select, daily digest time input, and delete-account confirmation input

## [1.46.407] — 2026-06-10

- [Perf] CardsPage: delete button hover uses opacity transition instead of padding-right — eliminates layout reflow on hover

## [1.46.406] — 2026-06-10

- [Perf] ReviewPage + InboxPage: replace width-based progress bar transitions with transform:scaleX — GPU-composited; replace unread dot width/height with transform:scale

## [1.46.405] — 2026-06-10

- [Perf] ContentViewer reading progress bar: replace right% transition with transform:scaleX — eliminates layout reflow on every scroll event

## [1.46.404] — 2026-06-10

- [Perf] PodcastPlayer SeekBar thumb: replace width/height transition with transform:scale — GPU-composited, eliminates layout reflow on drag start/end

## [1.46.403] — 2026-06-10

- [UX] MobileSearchOverlay: add aria-label to search input — explicit label supplements the role=search landmark

## [1.46.402] — 2026-06-10

- [UX] Onboarding: add role=dialog + aria-modal + aria-label — screen readers announce the welcome dialog when it opens for new users

## [1.46.401] — 2026-06-10

- [UX] SmartFeedModal + FolderModal: wire up visual labels to inputs via htmlFor/id — screen readers now read "Name" and "Keywords" labels when fields are focused

## [1.46.400] — 2026-06-10

- [UX] AddModal: add aria-label to URL input, podcast search, and feed nickname — screen readers announce field purpose instead of relying on placeholder

## [1.46.399] — 2026-06-10

- [UX] NotePanel: connect "Your note" and "Theme" labels to their fields via htmlFor/id — screen readers now announce the field purpose when focused

## [1.46.398] — 2026-06-10

- [UX] SearchBar: add aria-label, aria-haspopup, aria-expanded, aria-controls linking input to results listbox — screen readers now announce when search results appear

## [1.46.397] — 2026-06-10

- [UX] TagsInput: add aria-label, aria-autocomplete, aria-expanded — screen reader users can navigate tag suggestions

## [1.46.396] — 2026-06-10

- [UX] Spinner: add role="status" aria-label="Loading" — screen readers now announce loading states app-wide

## [1.46.395] — 2026-06-10

- [Polish] index.css: add global font-family:inherit for button/input/textarea/select — CSS baseline reset; guards against browser default font on any future form elements

## [1.46.394] — 2026-06-10

- [Polish] useTheme: set --accent CSS variable so article body links/blockquotes/highlights use the active theme accent color instead of hardcoded blue

## [1.46.393] — 2026-06-10

- [Perf] PodcastPlayer SeekBar: fill bar RAF loop converted from style.width to style.transform scaleX() — GPU-composited seek updates

## [1.46.392] — 2026-06-10

- [Perf] PodcastPlayer mini progress bar: switch RAF loop from style.width to style.transform scaleX() — eliminates layout recalculation every 500ms during playback

## [1.46.391] — 2026-06-10

- [Perf] OPMLImport + ContentViewer TTS: convert progress bar animations from width% to transform:scaleX() — GPU-composited, no layout reflow

## [1.46.390] — 2026-06-10

- [UX] AddModal "Browse popular feeds" + SmartFeedModal "Pick feeds": add aria-expanded for screen reader disclosure state

## [1.46.389] — 2026-06-10

- [UX] ContentViewer overflow menu: add aria-label, aria-expanded, aria-haspopup on trigger; role=menu/menuitem on items

## [1.46.388] — 2026-06-10

- [UX] InboxPage source filter: add aria-expanded, aria-haspopup, role="listbox", and aria-selected on options

## [1.46.387] — 2026-06-10

- [UX] InboxPage mobile toolbar: add aria-label to Search/Unread-filter/Display buttons; add aria-pressed to Unread toggle

## [1.46.386] — 2026-06-10

- [UX] MobileFeedDrawer quick-nav (History/Stats/Settings): add aria-current so screen readers announce active page state

## [1.46.385] — 2026-06-10

- [UX] InboxPage Unread/All filter: add aria-pressed so screen readers announce current selection state

## [1.46.384] — 2026-06-10

- [Perf] index.html: add preconnect for fonts.googleapis.com and fonts.gstatic.com — removes TCP/TLS latency when loading Cormorant Garamond for editorial themes (Cream, Ink, Sepia)

## [1.46.383] — 2026-06-10

- [UX] MobileFeedDrawer: add aria-label and aria-current to FeedRow and FolderSection buttons; add aria-expanded to folder toggle

## [1.46.382] — 2026-06-10

- [UX] Sidebar: add aria-label to Edit Folder button (was title-only, invisible to screen readers)

## [1.46.381] — 2026-06-10

- [UX] Sidebar: add aria-label and aria-current to FeedRow and FolderSection navigation buttons — screen readers can now announce feed names and current page state

## [1.46.380] — 2026-06-10

- [UX] BottomNav/Sidebar: add aria-current="page" to Feeds button and smart feed rows; add aria-label to Sidebar catch-up and smart feed buttons

## [1.46.379] — 2026-06-10

- [Nav] MobileFeedDrawer: add built-in Catch Up item to Smart Feeds section — was in desktop sidebar but missing from mobile feed drawer

## [1.46.378] — 2026-06-10

- [Nav] Sidebar: expose Stats to all users (was admin-only on desktop; mobile drawer showed it to everyone) — closes desktop/mobile navigation parity gap

## [1.46.377] — 2026-06-10

- [Nav] Sidebar: add History to desktop library nav — History was accessible on mobile (drawer quick-nav) but had no entry point on desktop, breaking navigation parity

## [1.46.376] — 2026-06-10

- [Perf] index.html: add preconnect for Supabase origin — eliminates TCP/TLS handshake latency on the auth check that fires on every page load

## [1.46.375] — 2026-06-10

- [Perf] ContentViewer: inject loading="lazy" decoding="async" into all article body images via HTML post-processing — defers every in-article image fetch until it scrolls into view
- [Perf] FeedItem/AddModal: remaining favicon and podcast artwork images get decoding="async"

## [1.46.374] — 2026-06-10

- [Perf] FeedItem progress bars: use transform:scaleX() instead of width animation — GPU-composited transition eliminates layout reflow on read-progress updates in feed lists

## [1.46.373] — 2026-06-10

- [Perf] Add loading="lazy" decoding="async" to all favicon/thumbnail images in list contexts; decoding="async" only on immediately-visible avatars — defers off-screen image fetches and unblocks main thread from sync image decode

## [1.46.372] — 2026-06-10

- [UX] Sidebar/MobileFeedDrawer/InboxPage/SecondaryPages: add aria-label to icon-only buttons that had only title attributes — complete screen reader label coverage

## [1.46.371] — 2026-06-10

- [UX] PodcastPlayer sleep timer buttons: add aria-label to both mini and expanded player variants

## [1.46.370] — 2026-06-10

- [UX] PodcastPlayer SeekBar: update aria-valuenow in RAF loop — screen readers now report live playback position

## [1.46.369] — 2026-06-10

- [UX] InboxPage SourceItem: add role=button, tabIndex, onKeyDown, aria-label, aria-pressed — desktop source list keyboard-navigable

## [1.46.368] — 2026-06-10

- [UX] NotesPage tag spans: add role=button, tabIndex, onKeyDown, aria-label — keyboard users can filter notes by tag

## [1.46.367] — 2026-06-10

- [UX] MobileSearchOverlay result rows: add role=button, tabIndex, onKeyDown, aria-label — keyboard users can select search results

## [1.46.366] — 2026-06-10

- [UX] PodcastPlayer SeekBar: add role=slider, tabIndex, onKeyDown (Arrow±5s, Home, End) — keyboard users can seek in podcasts

## [1.46.365] — 2026-06-10

- [UX] CardsPage annotation editor: add role=button, tabIndex, onKeyDown (Enter/F2) — keyboard users can add/edit card annotations without a mouse

## [1.46.364] — 2026-06-10

- [Perf] App.jsx + SecondaryPages.jsx: remove redundant dynamic imports of supabase.js (already statically imported) — eliminates Vite mixed-import warning and reduces bundler overhead

## [1.46.363] — 2026-06-10

- [UX] ReviewPage passage card: add role=button, tabIndex, onKeyDown — keyboard users can reveal note with Enter/Space

## [1.46.362] — 2026-06-10

- [UX] ContentViewer highlight marks: add role=button, tabIndex, onKeyDown, aria-label — keyboard users can navigate to highlights and add notes by pressing Enter

## [1.46.361] — 2026-06-10

- [UX] FeedItem ListItem+CardItem: add role=button, tabIndex, onKeyDown, aria-label — every inbox article is now keyboard-navigable

## [1.46.360] — 2026-06-10

- [UX] SecondaryPages EditableName: add tabIndex, role=button, onKeyDown (Enter/F2) — keyboard users can rename feeds without a mouse

## [1.46.359] — 2026-06-10

- [UX] HomePage BriefingRow, ArticleRow, featured article cards: add tabIndex, onKeyDown, aria-label — keyboard users can now navigate home screen articles with Enter/Space

## [1.46.358] — 2026-06-10

- [UX] ReadLaterPage Card and ListRow: add role=button, tabIndex, onKeyDown, aria-label — keyboard users can now open saved articles with Enter/Space

## [1.46.357] — 2026-06-10

- [UX] AnalyticsPage: tab bar gets role=tablist+tab+aria-selected; AI provider cards get aria-pressed — proper tab/toggle semantics

## [1.46.356] — 2026-06-10

- [UX] HighlightsDrawer export buttons: add aria-label; ContentViewer Share button aria-label reflects feedback state — screen readers announce copy/share outcomes

## [1.46.355] — 2026-06-10

- [UX] Sidebar footer: Settings gets aria-label+aria-current; theme toggles get aria-pressed; shortcuts button gets aria-expanded — complete ARIA coverage of the sidebar footer

## [1.46.354] — 2026-06-10

- [UX] MobileFeedDrawer: bottom sheet gets role=dialog + aria-modal + aria-label — mobile feed navigation correctly treated as a dialog

## [1.46.353] — 2026-06-10

- [UX] OPMLImport modal: add role=dialog + aria-modal + aria-label — screen readers treat the OPML import panel as a modal dialog

## [1.46.352] — 2026-06-10

- [UX] CardsPage "New card" modal: add role=dialog + aria-modal + aria-label — screen readers treat the card creation panel as a modal dialog

## [1.46.351] — 2026-06-10

- [UX] InboxPage: display sheet gets role=dialog+aria-modal; toast + OPML progress get role=status+aria-live — screen readers announce toasts and modal state

## [1.46.350] — 2026-06-10

- [UX] NotePanel + ArticleNotesPanel: add role=dialog + aria-modal + aria-label to bottom-sheet panels — screen readers treat annotation panels as modal dialogs

## [1.46.349] — 2026-06-10

- [UX] SelectionToolbar: role=toolbar + aria-label on color swatches — highlight action accessible to screen readers

## [1.46.348] — 2026-06-10

- [Polish] OPMLImport checkbox checkmark: color="#fff" → T.accentText — readable in Distilled theme (light blue accent)

## [1.46.347] — 2026-06-10

- [UX] NotesPage NoteCard: note-display div gets role=button + tabIndex + keyboard handler — keyboard users can now edit notes

## [1.46.346] — 2026-06-10

- [Polish] BottomNav CountBadge: color="#fff" → T.accentText — badge text readable in Distilled theme (light blue accent)

## [1.46.345] — 2026-06-10

- [UX] PodcastPlayer VolumeSlider: role=slider + aria-valuemin/max/now + arrow key support — keyboard-accessible volume control with screen reader semantics

## [1.46.344] — 2026-06-10

- [UX] InboxPage folder picker: menu items div+onClick → button with role=menuitem; container gets role=menu — keyboard-accessible "move to folder" dropdown

## [1.46.343] — 2026-06-10

- [UX] Sidebar FeedContextMenu: add role=menu, role=menuitem, aria-label — screen readers correctly identify the feed action menu and its items

## [1.46.342] — 2026-06-10

- [UX] SearchBar: result rows converted from div+onClick to button; container gets role=search, panel gets role=listbox — full keyboard-accessible search

## [1.46.341] — 2026-06-10

- [UX] PodcastPlayer: mini-player title/source expand area converted from div+onClick to button with aria-expanded — keyboard accessible

## [1.46.340] — 2026-06-10

- [UX] NotesPage: NoteCard and NoteListRow converted from div+onClick to proper button/role=button — notes are keyboard-navigable; article re-read link is now a semantic button

## [1.46.339] — 2026-06-10

- [UX] TagsInput: suggestion dropdown items converted from div+onClick to button with role=option — suggestions are keyboard-selectable

## [1.46.338] — 2026-06-10

- [UX] Onboarding: feed selection cards converted from div+onClick to button with aria-pressed — keyboard accessible, first-run flow works without a mouse

## [1.46.337] — 2026-06-10

- [UX] SecondaryPages Toggle: add role=switch + aria-checked + tabIndex + keyboard support (Space/Enter) — screen readers now announce switches correctly

## [1.46.336] — 2026-06-10

- [UX] HighlightsDrawer: highlight rows get role="button" tabIndex + onKeyDown for keyboard-accessible navigation to highlights

## [1.46.335] — 2026-06-10

- [UX] TodayPage: Feed Pulse and Reading Log rows were non-semantic div+onClick elements — converted to buttons for keyboard accessibility and correct semantics

## [1.46.334] — 2026-06-10

- [Polish] LoginPage: replace isDark?"#0e1117":"#fff" with T.accentText on logo + 2 submit buttons — correct text contrast across all 6 themes

## [1.46.333] — 2026-06-10

- [Polish] SecondaryPages "New Collection" hover: replace hardcoded #fff with T.accentText for correct contrast in teal/blue/amber themes

## [1.46.332] — 2026-06-10

- [Nav] MobileFeedDrawer quick-nav pills: replace redundant Today/Saved (already in bottom pill) with History and Stats, exposing pages with no other mobile entry point

## [1.46.331] — 2026-06-10

- [Perf] MobileFeedDrawer: drag handle gets touch-action:pan-x so browser compositor handles horizontal natively while JS handles the vertical dismiss gesture

## [1.46.330] — 2026-06-10

- [Perf] FeedItem SwipeRow: add touch-action:pan-y — browser can optimize vertical scroll handling without JS overhead, removing swipe jank on iOS

## [1.46.329] — 2026-06-10

- [Polish] SecondaryPages: folder row move-up/down, color picker, delete, and collapse buttons get aria-label/aria-expanded — Manage Feeds page fully keyboard accessible

## [1.46.328] — 2026-06-10

- [Polish] ContentViewer: font size range input now has aria-label="Font size" and aria-valuetext announcing the value in px

## [1.46.327] — 2026-06-10

### Changes since v1.46.326

---

## [1.46.326] — 2026-06-10

- [Polish] ContentViewer: reader prefs width buttons (N/M/W) and font buttons now have aria-label + aria-pressed — screen readers announce selection state

## [1.46.325] — 2026-06-10

- [Perf] Sidebar: pre-group feeds by folder_id into a Map (useMemo) instead of re-running feeds.filter() per folder on every render

## [1.46.324] — 2026-06-10

- [Polish] HighlightsDrawer: role="dialog" + aria-modal + aria-labelledby + Close aria-label — screen readers announce this side panel as a dialog

## [1.46.323] — 2026-06-09

- [Polish] AddModal: role="dialog" + aria-modal + aria-labelledby; MobileSearchOverlay: role="search" on search bar row

## [1.46.322] — 2026-06-09

- [Polish] FolderModal + SmartFeedModal: add role="dialog", aria-modal="true", aria-labelledby, and aria-label="Close" — screen readers now announce these as dialogs

## [1.46.321] — 2026-06-09

- [Polish] ReviewPage: progress bar now has role="progressbar" + aria-valuenow/min/max — screen readers announce review progress correctly

## [1.46.320] — 2026-06-09

- [Polish] FeedItem: star button color uses T.amber.text theme token instead of hardcoded #F59E0B — consistent amber tint across all three themes

## [1.46.319] — 2026-06-09

- [Perf] useBreakpoint: track breakpoint category string instead of raw pixel width — eliminates unnecessary re-renders in 10+ components on every resize event

## [1.46.318] — 2026-06-09

- [Polish] App: replace main content div with <main> landmark; add aria-label="Main navigation" to Sidebar nav and BottomNav — improves screen reader landmark navigation

## [1.46.317] — 2026-06-09

- [Perf] MobileFeedDrawer: wrap FeedRow in memo with smart comparator — prevents row re-renders when navigating between feeds

## [1.46.316] — 2026-06-09

- [Polish] ReadLaterPage, InboxPage: add missing aria-labels to "Save article URL" and "mark scrolled-past read" buttons; aria-expanded on save toggle

## [1.46.315] — 2026-06-09

- [Polish] CardsPage: aria-label on export, sort toggle (aria-pressed), and delete card buttons

## [1.46.314] — 2026-06-09

- [Perf] MobileFeedDrawer: memoize uncategorized feeds and totalUnread — avoids recomputation during drag-to-dismiss gestures

## [1.46.313] — 2026-06-09

- [Polish] Sidebar: aria-label + aria-pressed on theme toggle buttons; aria-label on smart feed edit button

## [1.46.312] — 2026-06-09

- [Perf] ManageFeedsPage: memoize feed stats and filtered lists — avoids repeated localStorage reads (getCachedFeed/cacheAge) on every render

## [1.46.311] — 2026-06-09

- [Polish] ArticleNotesPanel: replace hardcoded #F87171 delete hover with T.danger; add aria-label to delete button — consistent across all themes

## [1.46.310] — 2026-06-09

- [Polish] NotesPage: replace hardcoded #F87171 delete hover color with T.danger token; add aria-label to delete button in NoteEditor — consistent across all themes

## [1.46.309] — 2026-06-09

- [Polish] InboxPage: add aria-label to mark-all-read, search, and view-options buttons — improves screen reader and voice control accessibility

## [1.46.308] — 2026-06-09

- [Polish] ContentViewer: add aria-label to 5 icon-only buttons (prev/next, expand, reading prefs, open original, back to top) — improves screen reader and voice control accessibility

## [1.46.307] — 2026-06-09

- [Perf] HomePage: memoize dateLabel, topSources, totalUnread, and folder unread map — eliminates redundant re-computation on every render

## [1.46.306] — 2026-06-09

- [UX] Remove window.confirm from "mark all read" — marking as read is reversible, toast provides sufficient feedback, eliminating the extra click

## [1.46.305] — 2026-06-09

- [Polish] ContentViewer article date: shows "2h ago" / "3d ago" for recent articles instead of full date — consistent with FeedItem list display

## [1.46.304] — 2026-06-09

- [UX] ContentViewer close button gets `aria-label="Close article"` — improves screen reader and keyboard navigation accessibility

## [1.46.303] — 2026-06-09

- [Fix] Toast timer now clears on rapid successive calls — prevents early dismissal when two actions fire within 2 seconds

## [1.46.302] — 2026-06-09

- [Polish] NotesPage article-link row: `rgba(0,0,0,.06)` → `T.surface` — invisible background on dark themes fixed

## [1.46.301] — 2026-06-09

- [Polish] Theme selector circle border in Settings uses `T.border` — was `rgba(0,0,0,0.12)` which disappears on dark themes

## [1.46.300] — 2026-06-09

- [Polish] CardsPage delete button hover now uses `T.danger`/`T.surface2` — was hardcoded `#fee2e2`/`#ef4444` which broke on dark and sepia themes

## [1.46.299] — 2026-06-09

- [Perf] Lazy-load `@mozilla/readability` inside `fetchArticleContent` — cuts fetchers chunk from 55 KB to 22 KB; Readability (~34 KB) only loads when a user opens an article

## [1.46.298] — 2026-06-09

- [Nav] Reordered mobile bottom nav to match desktop sidebar: Inbox → Today → Saved → Review → Cards — eliminates the Today/Review position inconsistency between mobile and desktop

## [1.46.297] — 2026-06-09

- [Perf] Memoized filtered list and time-bucket groups in ReadLaterPage — skips item re-filtering on every re-render; only reruns when items or active source changes

## [1.46.296] — 2026-06-09

- [Perf] Memoized feedPulse sort+map, dateLabel, and oldestSaved in TodayPage — skips feed list iteration on every re-render; only reruns when feeds or counts change

## [1.46.295] — 2026-06-09

- [Perf] Memoized `HighlightedText` token/segment computation — bionic text split and highlight interval matching now run only when text or highlights change, not on every scroll re-render

## [1.46.294] — 2026-06-09

- [Perf] Memoized `injectHtmlHighlights` result — skips full-article regex replacement on every scroll/state re-render; only reruns when article HTML or highlight list changes

## [1.46.293] — 2026-06-09

- [Perf] Memoized AI summary bullet parsing in `SummaryBlock` — skips text splitting and regex chain on every ContentViewer re-render; only recomputes when summary changes

## [1.46.292] — 2026-06-09

- [Perf] Memoized reading-time calculation and favicon URL in ContentViewer — eliminates full article text split and URL parse on every scroll/highlight re-render

## [1.46.291] — 2026-06-09

- [Perf] Memoized `uncategorized`, `PRIMARY_NAV`, `LIBRARY_NAV` arrays in Sidebar — prevents recreation on every re-render (shortcuts popup, context menu, folder expand)

## [1.46.290] — 2026-06-09

- [Perf] `dateBucket` now accepts a pre-computed `todayTs` — eliminates 2× `new Date()` per list item (120+ allocations saved per render with a full page of articles)

## [1.46.289] — 2026-06-09

- [Perf] Memoized `unreadCount` in InboxPage — skips O(n) item filter on renders caused by cursor movement, modal state, and other non-data interactions

## [1.46.288] — 2026-06-09

- [Perf] Memoized `FeedRow` in Sidebar with a smart comparator — skips re-renders on shortcuts popup / context menu open; only re-renders rows whose active state actually changes

## [1.46.287] — 2026-06-09

- [Perf] Memoized `parseYouTubeUrl` result in ContentViewer — avoids repeated URL parsing on scroll, highlight, and TTS re-renders

## [1.46.286] — 2026-06-09

- [Nav] Sidebar now shows review due-count badge — matches the BottomNav badge that mobile users already see; desktop users can now see pending reviews at a glance

## [1.46.285] — 2026-06-09

- [Perf] Memoized `filteredItems` and `feedColorMap` in InboxPage with `useMemo` — skips repeated filter/sort passes on re-renders caused by UI state changes (modal opens, focus shifts) that don't affect the item list

## [1.46.284] — 2026-06-09

- [Perf] Removed unused `lucide-react` dependency — was listed in package.json but never imported; removes 2.1MB from node_modules and one package from security audit surface

## [1.46.283] — 2026-06-09

- [Perf] Removed dead CSS from index.css: `@keyframes slideDown`, `pulse`, `itemIn`, `itemEnter`, `fadeInUp`, plus unused `.feed-item-enter`, `.tb-btn`, and `.feed-list` stagger classes — none were referenced in any JSX

## [1.46.282] — 2026-06-09

- [Perf] Fixed missed `transition:"all"` (no-space variant) — 14 more instances in Sidebar, CardsPage, LoginPage, InboxPage, SecondaryPages; 0 `transition: all` remaining in any format across the entire codebase

## [1.46.281] — 2026-06-09

- [Perf] Completed full codebase elimination of `transition: all` — final 11 instances in Onboarding, FolderModal, SmartFeedModal, HighlightsDrawer, OPMLImport, ArticleNotesPanel, NotesPage; zero `transition: all` remaining app-wide

## [1.46.280] — 2026-06-09

- [Perf] Moved 6 inline `@keyframes` from ReviewPage, LoginPage, and MobileSearchOverlay into `index.css` — eliminates `<style>` DOM injection on every render; reused global `spin` keyframe for login spinner

## [1.46.279] — 2026-06-09

- [Perf] Completed targeted-transition sweep across all primary-screen components: FeedItem card icon, AnalyticsPage provider selector and tab buttons — all `transition: all` now replaced with specific properties

## [1.46.278] — 2026-06-09

- [Perf] SecondaryPages: replaced 7× `transition: all` with targeted property lists across Settings, Manage Feeds, and History

## [1.46.277] — 2026-06-09

- [Perf] CardsPage: replaced 4× `transition: all` with targeted property lists on color picker, save, sort, and delete buttons

## [1.46.276] — 2026-06-09

- [Perf] InboxPage toolbar: replaced 8× `transition: all` with targeted property lists — reduces style recalculation on every hover in the highest-traffic page

## [1.46.275] — 2026-06-09

- [Perf] ContentViewer toolbar: replaced 11× `transition: all` with targeted property lists — browser no longer watches every CSS property on each hover in the reader

## [1.46.274] — 2026-06-09

- [Nav] Escape key now restores keyboard cursor to the article that was just closed — was snapping to a different position
- [Nav] Sidebar shortcut labels corrected: L = "Read later" (was "Save article"), S = "Save" (was "Star")

## [1.46.273] — 2026-06-09

- [Fix] slideInUp keyframe moved to index.css — was defined only inside MobileFeedDrawer, so Display Settings sheet on InboxPage had no animation before the feed drawer was ever opened

## [1.46.272] — 2026-06-09

- [Nav] BottomNav now re-appears after closing an article in Today, Saved, and History pages — was permanently hidden until scroll

## [1.46.271] — 2026-06-09

- [Polish] Swipe hint colors: both Read and Save hints now use a soft 20%-opacity wash with action-matched text color — amber hint was invisible in light mode

## [1.46.270] — 2026-06-09

- [Fix] FeedItem.jsx missing useRef import — caused crash on any page that renders feed items

## [1.46.269] — 2026-06-09

- [Polish] Page transitions now use a subtle scale (0.97→1) in addition to fade — gives a native-feel "settle into place" motion on every page switch

## [1.46.268] — 2026-06-09

- [Perf] Moved fb-article-body CSS from inline JSX style tag to index.css — ContentViewer chunk -2.7 kB, no DOM re-injection on every article open

## [1.46.267] — 2026-06-09

- [Nav] BottomNav now auto-hides on scroll-down in Today and Saved pages — was only working in Inbox and Cards

## [1.46.266] — 2026-06-09

- [Fix] Reading progress bar on list items now updates immediately when you close an article — was showing stale cached value until page re-mounted

## [1.46.265] — 2026-06-09

- [UX] BottomNav Inbox/Review badges show actual count (99+ cap) instead of a plain dot — users see unread count at a glance without opening the page

## [1.46.264] — 2026-06-09

- [Perf] Added preconnect hints for RSS proxy services (corsproxy.io, allorigins.win, codetabs.com, rss2json.com) — TCP+TLS connections established during JS parse so first feed fetch is 100–300ms faster

## [1.46.263] — 2026-06-09

- [Perf] Session-level article content cache — re-opening an article or swiping back to it is instant (no proxy re-fetch); capped at 50 entries

## [1.46.262] — 2026-06-09

- [Perf] Articles now show RSS content instantly on open while full reader view loads in background — eliminates the loading skeleton for most articles
- [Perf] Readability moved to static import — eliminates 90KB download waterfall on first article click each session
- [Perf] Removed redundant auto-retry fetch on thin content (was making a second identical network request)

## [1.46.261] — 2026-06-09

- [Polish] MobileThumb shows skeleton shimmer while image loads instead of blank solid color — visible in slow network / lazy-load viewport entry

## [1.46.260] — 2026-06-09

- [UX] Swipe gestures on feed list rows — swipe right to mark read/unread, swipe left to save for later; implemented via direct DOM manipulation (no re-renders during drag)

## [1.46.259] — 2026-06-09

- [Polish] Read-progress bar added to MobileThumb — partial-read indicator now shows on mobile list rows, matching desktop list and card views

## [1.46.258] — 2026-06-09

- [Polish] BottomNav now shows 9px text labels below each icon — improves discoverability for first-time users; replaces the active-dot indicator (color + weight now signals active state)

## [1.46.257] — 2026-06-09

- [UX] Scroll position now saved to sessionStorage per feed view — navigating away and back restores exactly where you were in the list

## [1.46.256] — 2026-06-09

- [UX] Respect prefers-reduced-motion — all CSS animations and transitions collapse to near-instant for users with Reduce Motion enabled in iOS Accessibility settings

## [1.46.255] — 2026-06-09

- [UX] Mobile toolbar icon buttons (search, unread toggle, display) bumped from 36×36 to 44×44px — meets iOS HIG minimum touch target, reduces mis-taps

## [1.46.254] — 2026-06-09

- [Polish] Active tab dot indicator below the active BottomNav icon — clearer active state beyond color alone, especially in light mode

## [1.46.253] — 2026-06-09

- [UX] Haptic feedback on feed item action buttons (save, star, mark read) via navigator.vibrate — silently ignored on desktop/unsupported devices

## [1.46.252] — 2026-06-09

- [Perf] Add willChange: transform to BottomNav pill — promotes the element to a GPU layer so scroll-direction hide/show animations are composited instead of repainted

## [1.46.251] — 2026-06-09

- [Perf] Add decoding="async" to ListThumb and MobileThumb image elements — browser decodes images off the main thread, reducing scroll jank on image-heavy feeds

## [1.46.250] — 2026-06-09

- [UX] Mobile feed image default bumped from 72px to 96px; slider ceiling raised from 96→120px for larger phones

## [1.46.249] — 2026-06-08

- [Nav] Reading Log rows in Today page are now clickable — tap/click any item to re-open it in the article reader, completing the "every row is navigable" pattern across the Today dashboard

## [1.46.248] — 2026-06-08

- [Fix] Podcast expanded panel on mobile now sits at bottom 144px (above the 80px mini-bar) and spans full viewport width — previously it overlapped the mini-bar at the same 80px baseline

## [1.46.247] — 2026-06-08

- [Fix] Podcast mini-player no longer overlaps BottomNav on mobile — bottom raised to 80px (above nav pill) and width expands to full viewport width minus margin

## [1.46.246] — 2026-06-08

- [Perf] Removed duplicate shimmer/skeleton CSS block from index.css (22 lines) — first block was overridden by identical second block; --sk-base/--sk-shine variables also removed as dead code

## [1.46.245] — 2026-06-08

- [Perf] Removed first duplicate @keyframes pulse from index.css — the scale-based definition was dead code overridden by the opacity-only definition below it

## [1.46.244] — 2026-06-08

- [Fix] Saved page: removed double-DELETE when unsaving via ContentViewer — onUnsave now updates local state only since ContentViewer already calls unsaveItem on the DB

## [1.46.243] — 2026-06-08

- [Polish] Feed Pulse rows in Today page now highlight on hover (matching QueueRow behavior) — makes click targets visually obvious

## [1.46.242] — 2026-06-08

- [Perf] Saved page card and list images now use loading="lazy" decoding="async" — off-screen images defer loading until scrolled into view, reducing initial page paint cost

## [1.46.241] — 2026-06-08

- [Polish] Saved page cards now show 2-line description snippet below the title when available, making the reading queue more scannable without opening each article

## [1.46.240] — 2026-06-08

- [Nav] Feed Pulse bars in Today page now navigate directly to the tapped feed (was always going to Inbox); feedId preserved through the chart data pipeline

## [1.46.239] — 2026-06-08

- [Feature] Rebuilt Saved page — standalone ReadLaterPage with source filter pills, time-bucketed groups (Today/This Week/Older), 3-column card grid with large images on desktop, compact list rows on mobile, hover-reveal delete; old inline component removed from SecondaryPages

## [1.46.238] — 2026-06-08

- [Feature] Persistent podcast mini-player — desktop player replaced from blocking full-screen modal to a floating mini-bar (bottom-right, 360px) that stays visible while navigating; click title or chevron to expand full controls above the bar; × to dismiss; mobile mini-bar already persisted, RAF progress strip now runs on desktop too

## [1.46.237] — 2026-06-08

- [Feature] Today page redesigned as a power-user command center — replaces the Flipboard magazine grid with three sections: Your Queue (review cards due, saved backlog, inbox unread with direct CTAs), Feed Pulse (bar chart of which feeds have most unread), and Reading Log (articles read today). Bundle shrinks from 20 kB to 9 kB gz.

## [1.46.236] — 2026-06-08

- [Polish] FeedItem read-state fade cut from 250–300ms to 150ms — marking items read feels 2× more responsive across list, card, and mobile views

## [1.46.235] — 2026-06-08

- [Polish] Page transition simplified — replaced scale(0.96→1)+opacity animation with a pure opacity fade, duration cut from 180ms to 100ms; navigation feels instantaneous, removes a GPU composite layer

## [1.46.234] — 2026-06-08

- [Perf] Lazy-load @mozilla/readability inside fetchArticleContent — removes ~34 kB (11 kB gz) from the InboxPage initial load; Readability now only fetched when a user opens an article

## [1.46.233] — 2026-06-01

- [Nav] Review icon in bottom nav now shows a due-cards dot badge when highlights are waiting for review — same habit-forming signal as the Inbox unread dot

## [1.46.232] — 2026-06-01

- [Fix] Reading streak now correct for heavy readers — switched from limit(500) to a 366-day date filter in getReadingStats so users reading 3+ articles/day no longer see their streak cut off at ~167 days
- [Perf] Lazy-load MobileSearchOverlay in InboxPage — InboxPage chunk now 15 kB gz (down from 21 kB gz at session start, -30% total)
- [Fix] Remove unused getAllHighlightsWithNotes export from supabase.js

## [1.46.231] — 2026-06-01

- [Fix] Validate Cloudflare Worker proxy response with looksLikeBlockPage — bot-challenge HTML pages no longer pass through as feed content; Worker now correctly falls back to public proxies when the target blocks it

## [1.46.230] — 2026-06-01

- [Perf] Lazy-load AddModal and OPMLImport inside InboxPage — cuts the primary landing chunk from 21 kB to 16 kB gz; both components now load only on first user interaction

## [1.46.229] — 2026-06-01

- [Perf] Add row limits to getSaved (200), getAllHighlights (500), and getHighlightReviews (200) to cap Supabase egress cost and prevent slowdowns as user data grows; highlight reviews now order by next_review ascending so due cards surface first

## [1.46.228] — 2026-06-01

- [Fix] Bottom nav always reappears on page navigation — previously a scroll-hidden nav would stay hidden when switching to Inbox, making it look like a different nav

## [1.46.227] — 2026-06-01

- [UX] Review session summary: "Got it / Again" split badges appear on the done screen — closes the SRS feedback loop so every session ends with a score
- [Polish] Cards theme tiles: 4px color stripe at top of each tile makes themes visually distinct at a glance — the map of ideas is now immediately scannable
- [Feature] Reader: tap any sentence on mobile to auto-select it for highlighting — no more fighting iOS text selection; a single tap picks the sentence, toolbar appears
- [Feature] Smart feed "Catch up" always visible in sidebar — surfaces unread articles older than 7 days so nothing ages out unseen
- [Nav] Mobile bottom nav: single consistent nav pill (Feeds · Inbox · Saved · Today · Cards · Review) on every screen — inbox filter actions (Search, Unread toggle, Display) moved into the main toolbar row alongside the title, no second bar

## [1.46.226] — 2026-05-31

- [Fix] Bookmark save was only updating savedUrls set, not savedItems list — the ★ Saved filter showed nothing after bookmarking from reader; fixed via handleViewerSave/handleViewerUnsave helpers that keep both in sync
- [Fix] ★ Saved filter now refreshes from Supabase every time it's activated — no more stale in-memory list from mount
- [Fix] Saved filter empty state shows "Nothing saved yet" instead of "Fetching articles…"
- [Nav] Saved (readlater) tab added to mobile BottomNav with filled bookmark icon — first-class navigation alongside Inbox, Today, Cards, Review
- [Fix] ReadLaterPage ContentViewer now shows bookmark as filled and unsaving removes the item from the list immediately

## [1.46.225] — 2026-05-31

- [UX] Mobile search rebuilt as MobileSearchOverlay — purpose-built full-screen modal, search bar pinned at top with safe-area padding, results scroll inline (no floating dropdown), 2-line title clamp, favicon fallback SVG, bottom padding clears BottomNav pill

## [1.46.224] — 2026-05-31

- [UX] Mobile search: Spotlight-style full-screen overlay replaces cramped inline toolbar search; blurred backdrop, input at 18% from top, Cancel button below; toolbar title/hamburger stay visible behind it
- [Fix] SearchBar input font bumped to 16px to prevent iOS auto-zoom on focus

## [1.46.223] — 2026-05-31

- [Nav] Mobile bottom nav: remove label-reveal animation entirely — icon + accent colour is sufficient; pill is shorter and less animated
- [Nav] Inbox unread badge: replace number count with a 6px accent dot — less noise, consistent with filter bar's dot style

## [1.46.222] — 2026-05-31

- [UX] Review page: remove 1px divider between passage and revealed answer — padding gap is sufficient
- [UX] Review page: "No annotation" dead end replaced with inline "+ Add annotation" dashed button; saves directly to Supabase without leaving the review session
- [UX] Review page: swipe hint "← swipe to rate →" on mobile after first reveal, disappears permanently after first swipe
- [Polish] Review page: empty state ○ character replaced with BookOpen SVG icon — consistent across all devices

## [1.46.221] — 2026-05-31

- [UX] Tags bar — removed borderBottom divider and redundant "TAGS" uppercase label; the TagsInput widget is self-explanatory, border was double chrome competing with content

## [1.46.220] — 2026-05-28

- [Polish] Mobile touch targets — hamburger 36→44px, Add button 34→44px, search clear ×→22px; all meet 44px Apple HIG minimum
- [Polish] List row tap feedback — brief surface highlight on touchstart; unread dot 6→7px; read-item opacity 0.50→0.48
- [Fix] Toast position now uses env(safe-area-inset-bottom) so it clears the BottomNav pill on notched iPhones
- [Polish] Search result rows now have touch feedback; clear button correctly resets live search too

## [1.46.219] — 2026-05-28

- [Fix] Today page mobile — snap deck now uses position:absolute scroll container so card height:100% resolves correctly; date header + stat pills added above deck; skeleton shimmer replaces bare spinner; last card margin accounts for new BottomNav position; streak/review badges moved to stat pills, removed from individual cards; cards rounded with 18px radius and backdrop-blur source pill

## [1.46.218] — 2026-05-28

- [Fix] Saved articles rebuilt — reads directly from Supabase on mount instead of filtering RSS feed items; saved items appear instantly without waiting for feeds to load, and articles that have aged out of RSS feeds are no longer lost
- [Nav] Bottom nav minimised — icons 20px with thinner strokes, tighter padding, no background on active state (accent colour only), softer pill border and shadow
- [UX] Display sheet sliders — larger 28px thumb with active scale feedback, 5px track for easier dragging on mobile

## [1.46.217] — 2026-05-28

- [Nav] Bottom nav label reveal fixed — each icon expands to show its label when active and collapses cleanly when not; removed horizontal padding jitter by using fixed button sizing with minWidth; uppercase tracked labels with smoother cubic-bezier transition; filter bar action buttons now reserve label space for visual consistency

## [1.46.216] — 2026-05-28

- [UX] List skeleton redesigned to match Reeder-style row layout — 72px image placeholder + title (2 lines) + preview (2 lines) + source, staggered shimmer with 3 cycling width patterns
- [UX] Article loading skeleton replaces spinner — hero image → title → byline → two paragraphs, mirrors actual layout so content feels instant
- [UX] Reader typography — richer blockquote (accent border + tinted background), first paragraph slightly enlarged, inline images get soft shadow, hr narrows to 60% width, selection highlight uses accent colour, reading time shown in byline

## [1.46.215] — 2026-05-28

- [UX] Search bar — clean pill shape, no border at rest, accent ring on focus, Cancel button on mobile
- [UX] Bottom nav — icon-only by default on all items; active item reveals its text label with a smooth expand animation; UNREAD replaced with a dot indicator (count badge when inactive, label when active)
- [UX] Mobile toolbar — hamburger ☰ button opens feeds drawer; Settings icon removed from toolbar

## [1.46.214] — 2026-05-28

- [UX] Display settings sliders — replace Standard/Large text size buttons with smooth range sliders for Image Size (44–96px) and Text Size (14–22px); live "Aa" preview reflects current font size; Image Size slider hidden when images are set to None; Preview Lines also uses a slider

## [1.46.213] — 2026-05-28

- [UX] Rebuild mobile bottom navigation from scratch — single context-aware element: inbox pages show Reeder-style filter bar (Search | ★ Saved | ● UNREAD | ≡ Display | ✓ Mark read) via custom event bus; all other pages show standard nav tabs; eliminates two-competing-bars layout bug and restores correct scroll padding

## [1.46.212] — 2026-05-28

- [UX] Mobile bottom bar rebuilt Reeder-style: Search | ★ Saved | ● UNREAD pill | ≡ Display | ✓ Mark read — tap ★ to filter inbox to saved articles, tap UNREAD pill to toggle unread-only; tap again to return to All

## [1.46.211] — 2026-05-28

- [UX] Article reader: swipe right from body = previous article; swipe left = next; edge swipe right = back — full gesture navigation with no buttons needed
- [UX] Reader toolbar streamlined on mobile — prev/next arrows and source name removed (source is in article header now); desktop toolbar unchanged
- [UX] Mobile bottom action bar: persistent bar above bottom nav with Search, Unread/All toggle, Display settings, and Mark Read — most-used controls now in the thumb zone
- [UX] Feeds drawer: "Saved" row with bookmark icon added below "All Unread" for one-tap access
- [UX] Pull-to-refresh: arc indicator fills as you pull (rotates to show progress), spins when refresh is in flight

## [1.46.210] — 2026-05-28

- [Feature] Mobile list view display settings sheet — tap the sliders icon to set image position (Left/Right/None), preview lines (0–4), and text size (Standard/Large); all settings persist across sessions
- [UX] Article reader redesigned Reeder-style: hero image is now full-bleed with no text overlay; title, source (with favicon), and date·author appear cleanly in the content column below the image

## [1.46.209] — 2026-05-28

- [UX] Mobile list items redesigned Reeder-style: image moves to left side (72px square placeholder always shown), preview text (2 lines) between title and source/time row — more info at a glance
- [UX] Feed list shows date section headers ("Today", "Yesterday", day name, or date) grouping items in list view — both mobile and desktop
- [UX] Mobile Feeds drawer upgraded: 36px rounded-rect favicons, "All Unread" total row at top with count, "Feeds" title cleaner and larger
- [Polish] inspo images/ folder added to .gitignore

## [1.46.208] — 2026-05-27

- [Fix] Today: review streak now shows the spaced-repetition streak (not article-reading streak) — the meaningful habit metric
- [Fix] Today: "cards due" count now reads from Supabase highlight_reviews (was reading stale localStorage format after migration)
- [Fix] Reading time now uses full article content from RSS feed instead of the truncated description excerpt — estimates are accurate
- [Feature] Settings: OPML import — paste in an OPML file from Feedly, Reeder, or any RSS reader to batch-add all subscriptions; progress shown inline

## [1.46.207] — 2026-05-27

- [Feature] Cards: Export all highlights to Markdown grouped by theme — works with Obsidian and any PKM tool, downloads as a dated .md file
- [Feature] Cards: Global search across all highlights and notes (cross-theme) — replaces bucket grid while active, click a tag to jump into that theme
- [Feature] Sidebar: right-click any feed → "Mark all as read" — instantly dims read items in the inbox without a reload

## [1.46.206] — 2026-05-27

- [UX] Right-click any feed in the desktop sidebar to unsubscribe — inline confirmation prevents accidental removal, menu portal avoids clipping, flips near viewport edges

## [1.46.205] — 2026-05-26

- [UX] Mobile: removed per-item swipe actions (left/right swipe on feed rows) — gesture was fighting with scroll and the new screen-level nav swipe
- [Feature] Mobile: drag right from the left edge of the screen to open the nav/feed drawer — works on any page, 28px activation zone, subtle drag preview

## [1.46.204] — 2026-05-26

- [Fix] Feed scroll: items no longer disappear mid-scroll when marked read — readUrls snapshot is frozen at session/filter start (Reeder-style), so the list stays stable while scrolling; visual read-dimming still updates live

## [1.46.203] — 2026-05-26

- [Feature] Review: Readwise-style daily quota (default 5 cards/day, caps each session) — progress bar says "X of 5 today" so the goal feels achievable
- [Feature] Review: streak counter persisted in localStorage — consecutive days reviewed shown large on the completion screen to reinforce the daily habit

## [1.46.202] — 2026-05-26

- [Feature] Review page rebuilt: slide-card transitions (exit left/right), source visible before reveal, 6px progress bar, full-width "Show Answer" button, renamed ratings to "Again" / "Got it", keyboard shortcuts (Space=reveal, ←/J=Again, →/K=Got it)
- [Feature] Cards page rebuilt: theme tiles show large 44px count number instead of accent bar + avatar; CardItem passage tinted with highlight color + left accent border; review chip moved to card footer row

## [1.46.201] — 2026-05-26

- [Feature] Add source modal gains a Podcasts tab — search Apple Podcasts by name, see artwork/artist/episode count, subscribe in one tap
- [UX] Mobile feed drawer: folders now collapsed by default for a cleaner initial state; tap the chevron to expand
- [Fix] Settings accessible on mobile — added Settings chip to the mobile feed drawer quick-nav (was missing from BottomNav)
- [Fix] Auto-mark-read cascade: gated IntersectionObserver on real scroll events — layout shifts from items disappearing no longer trigger a chain of spurious mark-reads
- [Fix] Read items reappearing on login: readUrls state now seeds from localStorage synchronously on first render, so the unread filter is accurate before Supabase responds
- [Polish] Read items fade to 48% opacity with 300ms transition instead of abrupt color change — Reeder-style gentle dimming
- [Polish] Per-feed color dot in list rows — shows folder color as a 6px circle next to the source name, giving instant feed identity at a glance
- [Polish] Typography tightened: title lineHeight 1.28 (from 1.35), fontWeight 600/400 (unread/read), antialiasing enabled — measurably crisper feel
- [Feature] Unread count badge in toolbar is now tappable — marks all items scrolled above the current position as read in one tap

## [1.46.200] — 2026-05-26

- [Feature] Review page rebuilt Anki-style: passage shown first, tap to reveal annotation, then binary Know / Don't Know rating — forces active recall instead of passive reading
- [Feature] Spaced repetition schedule now persists to Supabase (highlight_reviews table) — survives clearing localStorage, syncs across devices; auto-migrates existing localStorage data on first load
- [Feature] Cards page shows per-card review status chip (Due / In Xd / New) and "X due" badge on theme tiles — connects Cards and Review at a glance
- [Polish] Card items: removed left color stripe for a cleaner, flush layout
- [Fix] Scroll direction detection rebuilt with accumulated-delta algorithm (60px threshold) — BottomNav and reader header no longer flicker on trackpad or fast mobile scroll
- [Perf] FeedItem wrapped in React.memo with custom comparator — skips re-renders when only callbacks change; module-level caches for favicon URLs, source placeholders, and reading progress
- [UX] Mobile feed rows: tighter padding, smaller thumbnail (72px), lighter title weight, reading time removed — closer to Reeder iOS density

## [1.46.199] — 2026-05-24

- [Fix] Highlight color picker in reader now uses HIGHLIGHT_COLORS from SelectionToolbar — fixes "pink" ID mismatch with stored "purple", eliminating silent data inconsistency
- [Polish] Save button hover in reader uses T.danger from token system; removed stale "#ef4444" hardcoded fallback
- [Perf] Reader hero image gets loading="eager" decoding="async" for non-blocking decode; podcast/video thumbnail gets loading="lazy" decoding="async"

## [1.46.198] — 2026-05-23

- [Feature] Cards & Tags first-class: CardsPage rebuilt with TagsInput autocomplete, left color stripe, hover-reveal delete, search within theme; bucket tiles get accent bar + colored count pill + source count
- [Polish] TagsInput: accent-colored pill borders, clickable tags navigate to filtered view

## [1.46.197] — 2026-05-23

- [Fix] Saving broken: saveItem never set is_read_later=true so saved articles never appeared on Saved page — fixed across saveItem, ContentViewer, and InboxPage
- [Fix] Save button in reader was one-way (disabled after saving) — now a proper toggle; save state persists when navigating between articles
- [Fix] isSaved prop missing from list-view FeedItem — star icon never showed as filled in list mode
- [Polish] Reader readability: larger default font (19→20px), wider column (660→690px), more paragraph spacing, better heading margins, cleaner blockquotes, more image breathing room

## [1.46.196] — 2026-05-23

- [Nav] Mobile: Settings gear button added to top toolbar — previously inaccessible on mobile
- [UX] Mobile top toolbar: height 62→72px, icon buttons 30→40px tap targets, title 17→20px, icons 14→18px
- [Polish] Unread count badge: filled accent background (was ghost/surface), larger on mobile (13px, more padding) — easier to read at a glance

## [1.46.195] — 2026-05-23

- [Polish] BottomNav icons: strokeWidth reduced (inactive 1.7→1.2, active 2.2→1.7) — lighter, less visually heavy
- [UX] List items larger on all sizes: mobile rows taller (9px→14px padding, title 18→20px, thumb 92→104px); desktop lg/md/sm all get more vertical space and bigger thumbnails; default cardSize lg

## [1.46.194] — 2026-05-23

- [Nav] Sidebar: split nav into two grouped clusters (Inbox/Today vs Saved/Review/Cards) with a hairline divider; added "Smart" and "Feeds" section labels to the feed tree — improves visual hierarchy and reduces clutter

## [1.46.193] — 2026-05-23

- [Feature] Dedicated Appearance section in Settings with 6-theme swatch picker — sidebar restored to simple Light/Dark toggle only for quick access

## [1.46.192] — 2026-05-22

- [Feature] Three new themes from design handoff: Cream (editorial light — cream/charcoal/sage), Ink (warm editorial dark), Sepia (amber warm)
- [Feature] Cormorant Garamond loaded on demand only when Cream/Ink/Sepia active — zero font load penalty on default themes
- [Polish] Theme picker replaced with color swatches in Settings and Sidebar — shows all 6 themes as palette circles with accent dots

## [1.46.191] — 2026-05-22

- [Fix] Auto-mark-read cascade: fontWeight was changing 600→400 on mark-read, causing item height shift, which triggered more intersection events — fixed by using fixed fontWeight:500 (color+opacity still signals read state)
- [Fix] Auto-mark-read debounce: observer now queues URLs and flushes after 200ms idle — fast scrolling batches into one update instead of per-pixel re-renders; added rootMargin:-20px buffer to prevent edge-of-viewport false triggers

## [1.46.190] — 2026-05-22

- [Polish] List items: hairline borderBottom separator between rows — adds visual rhythm on the new white background
- [Polish] Read items fade to 50% opacity row-wide — unread items pop forward without any extra decoration on them
- [Polish] Toolbar: hairline bottom border added — clean visual division between header and list (no extra chrome)
- [Polish] Light theme card token: #fff → #FAFAFA — elevated surfaces (popovers, cards) now visually distinct from the page background
- [Polish] BottomNav shadow: theme-aware — heavy drop shadow on dark, soft 2px blur on light (matches iOS native tab bar)

## [1.46.189] — 2026-05-22

- [Perf] Remove all Google Fonts (Poppins, Cormorant Garamond, Merriweather) — eliminates 2 network preconnects + 1 CSS @import; pages render with no font flash
- [Polish] UI font switched to system stack (-apple-system / SF Pro Text) everywhere — native Mac/iOS feel, zero load time
- [Polish] Reader font switched to ui-serif (New York on Apple, Georgia elsewhere) — beautiful native serif with no download
- [Polish] Light theme refreshed: bg white (#fff), surfaces iOS-grey (#F2F2F7 / #E5E5EA), borders rgba(0,0,0,0.08) — crisp and clean instead of warm parchment

## [1.46.188] — 2026-05-22

- [Polish] List view: remove per-item fadeInUp animation (fired on every filter change — pure CPU overhead with no UX value)
- [Polish] Default cardSize changed from "lg" back to "md" — large thumbnails made rows feel heavy; users can still toggle up
- [Polish] Tighten list item row padding across all sizes (md: 11→8px vertical, lg: 15→13px) — more items visible, less visual bulk

## [1.46.187] — 2026-05-22

- [Fix] New-articles banner count now decrements accurately: tracks which URLs arrived from background refresh, only counts down when those specific items are read; resets to 0 when switching source, folder, or filter

## [1.46.186] — 2026-05-22

- [Polish] Sidebar header: corrected brand name from "Feed Box" to "Feedbox" — consistent with product name throughout the app

## [1.46.185] — 2026-05-22

- [Fix] Desktop list view: restored thumbnail layout (ListThumb with cardSize control); default cardSize changed to "lg" for large images out of the box
- [Fix] Auto-mark-read on scroll now decrements the "N new articles" banner count so it updates as you read through new items
- [Feature] Removed AI Daily Digest button and DigestModal component — cleans up toolbar and removes dead AI dependency

## [1.46.184] — 2026-05-22

- [Perf] PodcastPlayer: throttle SeekBar and mini-bar RAF loops from 60fps to 2fps (500ms) — 120× less CPU during playback; drag seek still responds immediately via event handlers
- [Perf] PodcastPlayer: switch `preload="metadata"` → `preload="auto"` — browser buffers audio on player mount so pressing play is near-instant
- [UX] PodcastPlayer: auto-play when episode is set — clicking "Play episode" now starts immediately, no second tap on mini-bar required

## [1.46.183] — 2026-05-22

- [Feature] Desktop list view: Bazqux-style compact single-line rows (dot + fixed source column + title + date) — replaces thumbnail-heavy layout; ~32px row height fits 3–4× more articles on screen
- [Feature] Infinite scroll on both list and card views — renders 60 items initially, auto-loads 40 more when within 300px of the bottom; keyboard J/K also expands when near end of loaded items
- [Polish] Desktop default view changed from card grid to compact list

## [1.46.182] — 2026-05-22

### Changes since v1.46.180
- v1.46.181

---

## [1.46.181] — 2026-05-22

- [Fix] ReviewPage rating buttons: increase bottom padding to clear fixed BottomNav pill on mobile — buttons were partially obscured behind the pill on devices without safe-area insets

## [1.46.180] — 2026-05-19

- [Polish] Today desktop MagazineTile hero + medium: dark overlay and white text now conditional on hasImage — no-image tiles use T.text/T.textTertiary in Light and Distilled themes

## [1.46.179] — 2026-05-19

- [Perf] BottomNav: replace lucide-react List/Inbox with inline SVGs — removes the only lucide-react usage, consistent icon weight with Sidebar

## [1.46.178] — 2026-05-16

- [Polish] Today mobile cards: no-image cards now use theme-native text/badge colors instead of white-on-dark-overlay — readable in Light and Distilled themes

## [1.46.177] — 2026-05-15

- [Feature] Today mobile redesign — replace custom swipe/gesture engine with CSS scroll-snap; browser handles all touch physics; no more "zip through" or gesture jank; cards snap one-at-a-time (scrollSnapStop: always); remove bottom Prev/Next strip; chevron hint + 10px peek of next card; safe-area-aware height clears BottomNav pill

## [1.46.176] — 2026-05-15

- [Fix] Today mobile — two-phase slide transition (card exits off-screen, new card enters from opposite side); navigatingRef lock stops rapid swipes stacking; nav strip bottom padding clears the fixed BottomNav pill; 60px drag + 0.5px/ms flick thresholds

## [1.46.175] — 2026-05-15

- [Fix] Today mobile swipe — replace setState-per-frame drag with imperative ref transforms and passive:false touchmove listener; add velocity-based flick detection; stop propagation on nav strip so buttons don't trigger swipes

## [1.46.174] — 2026-05-15

- [Feature] Today page Flipboard redesign — mobile gets full-screen swipeable cards (drag up/down to navigate, tap to read, streak + review-due overlays); desktop gets a magazine tile grid (2/3 hero + 2 stacked medium tiles + 3-col small grid) replacing the uniform card grid

## [1.46.173] — 2026-05-15

- [Fix] Vitest test suite restored — switched to node environment and removed jest-dom setup that caused 60s worker startup timeout in vitest 4.x; all 17 tests now pass in ~13s

## [1.46.172] — 2026-05-15

- [Feature] Today page StatPills are now interactive — "cards due" navigates to Review, "saved" navigates to Read Later; decorative CTAs now deliver on their visual promise

## [1.46.171] — 2026-05-15

- [UX] Today page mobile article list: replaced cramped 2-column card grid with full-width rows (thumbnail left, title right) — 14px font and full-width tap targets replace the previous 12px/170px-wide cards

## [1.46.170] — 2026-05-15

- [Nav] Today page added to mobile BottomNav (replaces center Add FAB) — Today was completely unreachable on mobile; Add Feed is already accessible from the Inbox header

## [1.46.169] — 2026-05-14

- [Polish] BottomNav Cards and Review icons replaced with same custom SVGs as Sidebar — CreditCard (payment icon) and RefreshCw (generic refresh) were semantically wrong; now mobile/desktop icon language is consistent

## [1.46.168] — 2026-05-14

- [Fix] Podcast player: play button no longer spins forever — loading state now driven by audio events (playing/pause/waiting/canplay/error) instead of loadedmetadata alone; optimistic play response on tap
- [Perf] Podcast player: eliminated all React re-renders during playback — seekbar and mini-bar progress strip now update via requestAnimationFrame with direct DOM writes; localStorage position saves moved from every timeupdate to a 10s interval

## [1.46.167] — 2026-05-08

- [Feature] Cards bucket view: filter bar to search themes by name + A→Z / count sort toggle

## [1.46.166] — 2026-05-08

- [Feature] New card button on Cards page — create a card directly without highlighting in an article; passage, annotation, color, and comma-separated tags supported

## [1.46.165] — 2026-05-08

### Changes since v1.46.164

---

## [1.46.164] — 2026-05-08

- [Nav] BottomNav now auto-hides on scroll-down in TodayPage and CardsPage — consistent with Inbox, chrome recedes across all primary mobile screens

## [1.46.163] — 2026-05-07

- [UX] Reader top bar now auto-hides on scroll-down and reappears on scroll-up — chrome recedes while reading, maximizing content area on mobile

## [1.46.162] — 2026-05-07

- [UX] Add touch feedback (opacity + scale) to Review rating buttons — tapping "Forgot/Got it/Easy" now feels immediately responsive on mobile, matching BottomNav and other touch elements

## [1.46.161] — 2026-04-17

- [Feature] Article list image size toggle — tap the photo icon in mobile list view to cycle through hidden/small/large thumbnails; removes forced "no image" on mobile so users can scan article images at their preferred size

## [1.46.160] — 2026-04-17

- [Feature] Today page visual revamp — magazine-style grid layout with HeroCard, 2/3-col ArticleGrid, horizontal StatPills, and compact PageHeader; improves at-a-glance content scanning on both mobile and desktop

## [1.46.159] — 2026-04-17

- [Nav] Sidebar folders default to collapsed — removed auto-expand-all on load; expand state persisted to localStorage so preference is remembered across sessions

## [1.46.158] — 2026-04-17

- [Feature] Podcast player revamp (Pocket Casts-style): mobile gets a mini-bar above BottomNav (tap to expand full-screen); draggable seekbar with thumb; volume slider; episode position saved/restored per episode; artwork scales with play state; desktop modal wider with volume control

## [1.46.157] — 2026-04-17

- [UX] Reader toolbar: Save and Share converted to icon-only buttons — reduces text clutter, consistent with the existing external-link icon button; Save icon fills solid when saved

## [1.46.156] — 2026-04-17

- [UX] Today page source group headers: remove borderBottom divider and article count — whitespace separates groups; count was redundant chrome

## [1.46.155] — 2026-04-17

- [Polish] Sidebar Analytics/Admin active state: T.surface → T.accentSurface — was the only nav item that didn't highlight when selected

## [1.46.154] — 2026-04-17

- [UX] Reader toolbar: add external-link icon button to open original article in new tab — promoted from overflow menu, always one tap away

## [1.46.153] — 2026-04-17

- [Polish] BottomNav Inbox unread badge → dot — matches sidebar dot indicator; consistent mobile/desktop treatment

## [1.46.152] — 2026-04-17

- [UX] Reader title is now a clickable link to the original article — opens in new tab; useful for Slickdeals and paywalled articles where the extracted content is incomplete

## [1.46.151] — 2026-04-17

- [Polish] Sidebar unread counts → dot indicators — removes number anxiety; a dot cleanly signals "has unread" without cluttering the nav; consistent with collapsed sidebar behavior

## [1.46.150] — 2026-04-17

- [Feature] Today page: replace AI morning brief with a 3-widget dashboard (Reading Streak, Review Due, Saved count) — no API calls on load; data from existing localStorage SM-2 schedule + Supabase count queries

## [1.46.149] — 2026-04-12

- [Polish] Remove duplicate `borderLeft` from ContentViewer root — all split-view parents already own this border; in split mode the divider was double-width (2px), in full-screen mode a 1px line appeared at the absolute screen edge; serves the "no decorative chrome" principle

## [1.46.148] — 2026-04-12

- [Polish] Card hover border replaced with background elevation (T.surface2) — eliminates the border-flash on hover; hover state now communicated through a calm background lift rather than a hard outline, per "no decorative chrome" principle

## [1.46.147] — 2026-04-11

- [UX] BottomNav auto-hides on scroll-down and reappears on scroll-up — content first principle; the floating nav pill now clears the full viewport while reading, sliding back in on upward scroll via the existing `fb-nav-dir` event

## [1.46.146] — 2026-04-11

- [Polish] Mobile source label fontWeight 500→400 — fixes hierarchy inversion where read-item source appeared heavier than its own dimmed title; title now always dominates by weight

## [1.46.145] — 2026-04-10

- [Polish] Fix desktop list-view action button panel backdrop — was `T.bg` (page background), now matches the row's hover/selected state (`T.surface` / `T.accentSurface`); eliminates visible dark/light "floating island" artefact on hover (no decorative chrome principle)

## [1.46.144] — 2026-04-10

- [Polish] Reduce desktop list medium-row padding 13px → 11px — follows v1.46.143 description removal; rows now carry title+metadata only (2 lines), so the prior padding left excess white space; tighter rows show ~1 more article above the fold (content-first principle)

## [1.46.143] — 2026-04-09

- [Polish] Remove description excerpt from default (md) desktop list view — titles are now the sole dominant element, reducing per-row visual noise and improving headline scan speed; excerpt preserved at lg size for power users

## [1.46.142] — 2026-04-09

- [Nav] Collapsed sidebar active folder now uses T.accentSurface — was T.surface (same as hover), making active folder indistinguishable when sidebar is collapsed

## [1.46.141] — 2026-04-09

### Changes since v1.46.135
- v1.46.139
- v1.46.139
- v1.46.138 — Feature: AI morning brief on Today page
- v1.46.136
- v1.46.136

---

## [1.46.140] — 2026-04-09

- [Polish] Mobile list title clamp 3 → 2 lines — matches desktop behavior; reduces row height from ~144px to ~120px so one extra article fits above the fold; content-first principle applied
- [UX] Reduce mobile feed row vertical padding 14px → 11px — saves 6px per item, shows ~1 more article above the fold without scrolling

## [1.46.138] — 2026-04-08

### Changes since v1.46.135
- v1.46.136
- v1.46.136

---

## [1.46.137] — 2026-04-08

- [Polish] Remove border from skeleton cards — actual FeedItem cards render borderless by default; matching the skeleton to the loaded state eliminates decorative chrome and smooths the loading-to-content transition
- [Feature] Today page: AI morning brief — generates a 2–3 sentence conversational summary of the day's headlines across your feeds; cached in localStorage by date so it only calls the API once per day (~$0.0013/day); shows animated loading dots while generating

## [1.46.135] — 2026-04-08

- [Fix] Mark-read now optimistically updates local state before the Supabase write — sidebar feed counts and unread filter update instantly on scroll/open instead of after a 100–400ms network round-trip


## [1.46.134] — 2026-04-08

### Changes since v1.46.127
- v1.46.131
- v1.46.132
- v1.46.131
- v1.46.129 — Fix: AI settings work via Supabase Edge Function
- v1.46.128
- v1.46.128

---

## [1.46.133] — 2026-04-08

- [Fix] getReadUrls now scoped to last 90 days — previously hit Supabase's default 1000-row cap, causing items read >1000 articles ago to reappear as unread; 90-day window covers all realistic RSS item ages and keeps the query fast

## [1.46.132] — 2026-04-08

- [Polish] Replace 5 hardcoded iOS hex colors in swipe action buttons with theme tokens (T.accent, T.success, T.warning, T.surface2, T.accentText) — swipe actions now adapt to all three themes; eliminates jarring iOS blue/orange/green in Light (parchment) and Nocturne (sage) themes

## [1.46.131] — 2026-04-07

- [Polish] Remove decorative borders from inactive sidebar footer icon buttons (theme toggles, keyboard shortcut) — transparent border in rest state reduces visual noise; active accent border retained for state clarity

## [1.46.130] — 2026-04-06

### Changes since v1.46.127
- v1.46.128
- v1.46.128

---

## [1.46.128] — 2026-04-06

- [Polish] Inbox toolbar title: 14px → 17px with tighter letter-spacing — establishes one dominant heading per screen
- [Fix] AI summarization now routes through Supabase Edge Function (reads provider + API keys from admin panel app_config/app_secrets) — admin panel AI Settings now actually work; Cloudflare Worker is kept as fallback
- [Fix] Supabase summarize edge function now tracks usage in ai_usage table after each successful call — AI usage metrics in admin panel now populate correctly

## [1.46.127] — 2026-04-06

- [Fix] YouTube thumbnails: check media:thumbnail before media:content (YouTube's media:content is a Flash embed URL, not an image); add yt:videoId fallback to construct i.ytimg.com/vi/ID/hqdefault.jpg directly
- [Fix] Feed image extraction: DOMParser replaces regex-only approach in rss2json path — handles lazy-load src variants; also checks item.enclosures array for image types (fixes Slickdeals and similar)
- [Fix] Image parser: content:encoded checked before description for HTML image extraction — full post HTML has better images than excerpts

## [1.46.126] — 2026-04-06

- [UX] Remove borderBottom from reader top bar — blur+background already separates header from content; border was decorative chrome anchoring the eye away from the article


## [1.46.125] — 2026-04-06

### Changes since v1.46.118
- v1.46.121
- v1.46.123
- v1.46.122
- v1.46.121
- v1.46.119
- v1.46.120
- v1.46.119

---

## [1.46.124] — 2026-04-06

- [Nav] Sidebar active nav item now uses T.accentSurface background (matching mobile BottomNav) — previously used T.surface which was identical to hover, making active page indistinguishable at a glance

## [1.46.123] — 2026-04-06

- [Polish] Replace card-view hover drop shadow with a subtle border token — removes decorative chrome, aligns with the flat background-color hover pattern already used in list view

## [1.46.122] — 2026-04-05

- [Polish] Remove decorative boxShadow from list-item hover action tray — T.bg background already contrasts with the hovered row; shadow was decorative chrome adding visual weight to every article hover

## [1.46.121] — 2026-04-05

- [Polish] Read article titles on mobile now use T.textTertiary instead of T.textSecondary — matches desktop, strengthens unread/read hierarchy so unread items pop instantly when scanning the inbox

## [1.46.120] — 2026-04-04

- [Polish] Remove decorative border from unselected card-view items — card gap + borderRadius already define shape; only selected cards keep the accent border as functional selection indicator

## [1.46.119] — 2026-04-04

- [Polish] Remove decorative boxShadow from active Unread/All toggle pill — active state is already communicated by T.bg background and font-weight 600; toolbar reads calmer without the depth layer
- [Fix] Read-on-scroll: pass `root: listRef.current` to IntersectionObserver so it tracks the scroll container boundary, not the viewport; items now correctly mark read when scrolled past the top
- [Fix] Inbox sort: guaranteed newest-first across all filter modes with safe date handling for items missing dates

## [1.46.118] — 2026-04-04

- [Polish] BottomNav pill larger: button padding 8→11px, icons 21→24px, Add circle 36→42px, labels 10→11px

## [1.46.117] — 2026-04-04

- [Nav] Feeds pill button now stays active on Today and Saved pages — previously the pill showed no active item when navigating to those pages via the Feeds drawer

## [1.46.116] — 2026-04-04

- [Polish] Page transitions upgraded from plain fadeIn to fadeInScale (0.96→1 scale + fade) — every navigation feels spatial and intentional instead of just appearing

## [1.46.115] — 2026-04-04

- [UX] SwipeRow now handles onTouchCancel — interrupted swipes (OS gesture, call, notification) snap back instead of staying stuck mid-swipe

## [1.46.114] — 2026-04-04

- [UX] Remove reading time footer row from sm card size — dead space on mobile 2-column grid where description is already hidden; md/lg cards keep it

## [1.46.113] — 2026-04-04

- [Polish] Active BottomNav tab now shows a subtle accentSurface background pill — makes current page unambiguous vs color-only differentiation

## [1.46.112] — 2026-04-04

- [Nav] Restore Today and Saved access on mobile — added compact pill buttons in Feeds bottom sheet after removing the full nav row list in v1.46.106

## [1.46.111] — 2026-04-04

- [Polish] Card items now have a 1px border + 14px radius + subtle hover shadow — defines cards clearly across all themes, especially Light/Distilled where card-bg contrast is low

## [1.46.110] — 2026-04-04

- [Fix] Auto-mark-read on scroll was broken — IntersectionObserver was being recreated on every read (because readUrls was a dependency), which disconnected all observations; fixed by keeping readUrls in a ref so the observer stays stable

## [1.46.109] — 2026-04-04

- [Polish] AddModal polished: header with RSS icon + title separated by a divider, larger input with focus ring glow, detected type shown as a small uppercase accent badge, deeper shadow and tighter border radius

## [1.46.108] — 2026-04-04

- [Nav] Add button restored to pill nav (5 items)
- [Polish] AddModal redesigned — no heavy header, X button replaces Cancel, input is the hero, detected type shown as a slim accent label, single full-width action button

## [1.46.107] — 2026-04-04

### Changes since v1.46.106

---

## [1.46.106] — 2026-04-04

- [Nav] Removed Add button from pill nav — 4-item pill (Feeds, Inbox, Cards, Review) is cleaner and more balanced
- [Nav] Feeds bottom sheet now focused purely on feed browsing — removed duplicate nav rows (Inbox, Today, Cards, Review, Settings) that were redundant with the pill

## [1.46.105] — 2026-04-04

- [Polish] Floating pill nav sits closer to screen edge (16→8px) and button items are slightly larger (10→12px vertical padding)

## [1.46.104] — 2026-04-03

- [Nav] Floating pill nav is always visible (removed scroll-hide); mobile toolbar taller (62px); feed scroll area extends to screen bottom with just enough padding to clear the pill

## [1.46.103] — 2026-04-03

- [Nav] BottomNav is now a floating pill — centered, lifted off the bottom edge with rounded corners and a deep shadow instead of a full-width bar

## [1.46.102] — 2026-04-03

- [Nav] Replaced hand-rolled SVG icon components in BottomNav with lucide-react icons (List, Inbox, CreditCard, RefreshCw, Plus) — declarative NAV_ITEMS array, active state via strokeWidth, all existing behavior preserved

## [1.46.101] — 2026-04-03

- [Nav] BottomNav now always reappears after closing an article on mobile — dispatches "up" event on ContentViewer close so a hidden nav never stays hidden after returning to the list

## [1.46.100] — 2026-04-03

- [Polish] Review page now uses the same highlight color definitions as Cards page — yellow/green/blue/purple strips match between the two views for visual consistency

## [1.46.99] — 2026-04-03

- [Perf] Lazy-load fuse.js (6.6 kB gz) on first search keystroke instead of statically with InboxPage — browser no longer fetches the fuzzy-search library until the user actually searches

## [1.46.98] — 2026-04-03

- [Polish] Search match highlight now uses the theme accent color (`T.accent` at 33% opacity) instead of a hardcoded teal — matches correctly in all three themes (sage in Nocturne, periwinkle in Distilled, forest green in Light)

## [1.46.97] — 2026-04-03

- [Polish] Today hero card no longer fades to 65% opacity when read — the "✓ Read" badge on the image already signals read state; now only the title dims to T.textTertiary, keeping the hero image crisp

## [1.46.96] — 2026-04-03

- [Polish] Remove decorative border from inactive source filter button — button reads clearly through its surface background; accent border preserved only when a filter is active (functional signal). Principle: no decorative chrome.

## [1.46.95] — 2026-04-03

- [Polish] Today page read items no longer fade the whole row at 50% opacity — images keep full presence, only the title dims to T.textTertiary; matches InboxPage's color-based read state pattern

## [1.46.94] — 2026-04-03

- [Polish] Card view source labels muted from T.accent to T.textSecondary (weight 600→500) — matches the list view fix from v1.46.90, giving card view the same calm hierarchy where titles are the focal point

## [1.46.93] — 2026-04-03

- [Fix] Podcast episodes in card view no longer show a misleading "X min read" estimate alongside the real audio duration — mirrors the existing guard already in list view

## [1.46.92] — 2026-04-03

- [Polish] Remove borderTop hairline from BottomNav — backdrop-filter blur already separates the nav from content; removing the hard edge makes the nav feel like a floating glass surface (Reeder/iOS style) rather than a boxed element. Serves "No decorative chrome" principle.
## [1.46.91] — 2026-04-02

- [Feature] Podcast episodes now open in the right panel (desktop) / full-screen (mobile) like articles — centered album art, inline play/pause/skip/seek controls, playback rate, sleep timer, and AI summary embedded directly in ContentViewer; clicking a podcast item no longer opens a separate modal

## [1.46.90] — 2026-04-02

- [Polish] Mute mobile list item source labels from T.accent to T.textSecondary (weight 600→500) — serves "Calm hierarchy" principle; titles become the clear focal point, the accent unread dot gains meaning as the sole accent signal, and the list reads quieter matching Reeder's visual style

## [1.46.89] — 2026-04-01

- [Polish] Remove decorative borderTop from CardItem hover action bar — T.surface background already creates contrast against T.card; eliminating the border makes the hover state softer per "No decorative chrome" principle

## [1.46.88] — 2026-04-01

- [Polish] Increase mobile list item vertical padding from 11px to 14px — serves "Generous whitespace" principle; every Inbox row gains 6px of breathing room between entries, making the list feel calmer and more deliberate

## [1.46.87] — 2026-03-31

- [Polish] Replace hardcoded sage-green rgba in reading-progress bars with T.accent token — bars in both list-view thumbnails and card-view now match the theme accent (periwinkle in Distilled, forest green in Light) instead of always showing Nocturne's sage green

## [1.46.86] — 2026-03-31

- [Fix] RSS content fallback in reader — when article fetch is blocked (Cloudflare, CORS, paywalls) or returns thin content (<200 chars), reader now shows the RSS feed's own content:encoded/description with a "📡 RSS preview" banner and "read full article ↗" link — same pattern used by Reeder/NetNewsWire
- [Fix] Detect Cloudflare challenge pages in fetchArticleContent and throw immediately instead of parsing garbage HTML
- [Fix] Add site-specific DOM selectors for slickdeals.net (deal body) and alternativeto.net (app description)

## [1.46.85] — 2026-03-31

- [Feature] Add Spotify & Apple Podcast link support — paste any open.spotify.com/show or open.spotify.com/episode URL; app fetches show title via Spotify oEmbed then searches iTunes for the RSS feed automatically. Also adds Overcast, Pocket Casts, and Castro URL detection. Shows "Spotify Podcast" chip in AddModal while resolving.

## [1.46.84] — 2026-03-31

- [Feature] Redesign PodcastPlayer — desktop: centered glassmorphic modal (440px, album art header, fade-to-card gradient); mobile: full-screen sheet with blurred artwork background, large controls, "Now Playing" label

## [1.46.83] — 2026-03-31

- [Polish] Standardise BottomNav active label fontWeight to 600 across all tabs — was 700 for standard tabs vs 600 for Feeds tab; reduces visual jump and unifies active state

## [1.46.82] — 2026-03-31

- [Polish] Add Open Graph and Twitter Card meta tags to index.html — improves share link previews and SEO score

## [1.46.81] — 2026-03-31

- [Polish] Remove decorative 1px boxShadow divider from Inbox toolbar — serves no functional purpose (whitespace already separates toolbar from list); reduces visual chrome on the most-used screen per the "no decorative chrome" principle

## [1.46.80] — 2026-03-31

- [Feature] Persist AI summaries in localStorage keyed by article URL — summaries now survive reader close/reopen and load instantly without re-generating

## [1.46.79] — 2026-03-31

- [Polish] Scale list-view feed items ~10% larger — mobile thumbnail 84→92px, mobile title 16→18px, desktop thumbnail 72×54→80×60px, desktop title md 15→17px / lg 17→19px, row padding increased proportionally

## [1.46.78] — 2026-03-31

- [Polish] Remove "Smart" and "Feeds" 9px uppercase section labels from Sidebar — add-buttons remain with tooltips; visual distinction between smart/regular rows is sufficient

## [1.46.77] — 2026-03-30

- [Polish] Reduce mobile list-item vertical padding 13px → 10px — matches skeleton loader padding (eliminating height-shift on load) and shows ~1 extra item above the fold

## [1.46.76] — 2026-03-30

- [Polish] Remove decorative divider between Sidebar nav and feed tree — whitespace already creates visual separation; reduces chrome per no-decoration principle

## [1.46.75] — 2026-03-30

- [Fix] RSS image extraction: skip data: URI placeholders from lazy-load libraries; check data-src/data-lazy-src/data-original fallback attributes; scan all imgs in description (not just first); fixes blank thumbnails on SlickDeals and other sites using lazy-loading in RSS descriptions

## [1.46.74] — 2026-03-30

- [Polish] Fade-in animation on page navigation — adding `key={page}` to the page wrapper remounts it on navigation, triggering a 150ms opacity fadeIn; pages feel spatial rather than instant

## [1.46.73] — 2026-03-30

- [Nav] BottomNav hides on scroll-down and reappears on scroll-up — gives back 54px of content while reading the feed list; resets on page navigation

## [1.46.72] — 2026-03-30

- [UX] Remove borderBottom from skeleton loading rows — skeletons now match the no-divider treatment of real feed items, eliminating the border flash on content load

## [1.46.71] — 2026-03-30

- [Perf] Lazy-load PWAInstallBanner — removes it from the eager main bundle; it fires only on `beforeinstallprompt`, so most users never trigger it

## [1.46.70] — 2026-03-30

- [Perf] Add canonical link to index.html — missing `<link rel="canonical">` was causing Lighthouse SEO score of 0.91; should bring it to 1.0

## [1.46.69] — 2026-03-30

- [Perf] Lazy-load LoginPage — removes it from the eager main bundle; authenticated returning users never load this chunk, trimming ~3–5 kB gz from TTI

## [1.46.68] — 2026-03-30

- [Polish] Remove borderBottom divider from mobile list-view items — whitespace alone separates rows (matches desktop); reduces visual noise on the most-used screen per "no decorative chrome" principle

## [1.46.67] — 2026-03-30

- [Nav] Add Review to mobile BottomNav (replacing Today) — Review is a primary screen per product vision but was inaccessible on mobile; reorders nav to match Inbox → Cards → Review priority

## [1.46.66] — 2026-03-30

- [Fix] RSS image and description extraction — replaced unreliable CSS-escaped namespace selectors (media\\:content) with nodeName/localName iteration; description now falls back to content:encoded when description element is missing; fixes blank cards on BBC, WordPress, Substack, and most major feeds

## [1.46.65] — 2026-03-30

- [Feature] Articles-per-feed limit — default reduced to 20 (was 80), user-configurable to 10/20/50 in Settings → Reading; faster feeds, less noise

## [1.46.64] — 2026-03-30

- [Fix] isRSSUrl now matches query-param feed URLs like `?rss=1`, `?format=rss`, `?type=rss` — fixes Slickdeals and similar feeds being misdetected as articles

## [1.46.63] — 2026-03-30

- [Feature] Cards inline editing — click any annotation to edit it in place; tags get × remove buttons and an inline "+ tag" input; all changes saved optimistically to Supabase

## [1.46.62] — 2026-03-30

- [Polish] Added aria-label to ActionBtn in FeedItem — icon-only article action buttons (star, clock, read, external) now have proper accessible names for screen readers

## [1.46.61] — 2026-03-30

- [Perf] Removed HomePage from bundle — 32KB dead chunk eliminated; page had no nav entry since v1.46.34 and is unreachable; default route now falls to InboxPage

## [1.46.60] — 2026-03-30

- [Fix] Added missing UPDATE RLS policy on feeds table — folder assignment, feed renaming, and feed settings were all silently blocked by Supabase (requires running migration SQL in Supabase dashboard)

## [1.46.59] — 2026-03-30

- [Fix] Desktop now opens to Inbox instead of Home — Home has no sidebar nav entry so users were stranded on a page with no return path; Inbox is the correct primary destination on all screen sizes

## [1.46.58] — 2026-03-30

- [UX] Added global :focus-visible keyboard focus rings — every button and link now shows a 2px outline when navigated by keyboard; inline outline:none styles no longer suppress focus for keyboard users

## [1.46.57] — 2026-03-30

- [Nav] Floating FAB replaces sidebar Add Source button — Things 3-style fixed "+" on desktop bottom-right; smart feeds moved above feed list in sidebar; star icon turns yellow (filled) when an article is starred

## [1.46.56] — 2026-03-30

- [Nav] Removed "Add Source" pill button from sidebar bottom — + icon in Feeds header already handles this; moved theme toggles (Sun/Moon) inline with user row next to shortcuts button for a less cluttered footer

## [1.46.55] — 2026-03-30

- [Polish] Fixed ErrorBoundary crash screen hardcoded to Nocturne colors — reads theme from localStorage at render time so Light and Distilled users see correct background, text, and accent colors on error

## [1.46.54] — 2026-03-30

- [Feature] Added "Untagged" bucket to CardsPage — highlights saved without a theme tag were invisible; now appear as a dedicated bucket so no highlight is ever lost

## [1.46.53] — 2026-03-30

- [Polish] Fixed 7 hardcoded colors from /polish audit — FolderModal delete button, Sidebar error badge + hover, DigestModal error bg, SecondaryPages notification status + 2 hover buttons, AnalyticsPage save button now all use T.danger/T.accentText tokens across all three themes

## [1.46.52] — 2026-03-30

- [Feature] Readwise-style daily review — fixed critical bug (passage field was "text", showed undefined); 5-card daily sessions; swipe right = Got it / left = Forgot; tags + annotation shown on card; "Forgot / Got it / Easy" labels; serif passage typography; animated swipe feedback

## [1.46.51] — 2026-03-30

- [Fix] Highlight toolbar now uses `position: fixed` — was `absolute` which caused it to appear far below the selected text after scrolling, since the reader has its own scroll container (window.scrollY is always 0)

## [1.46.50] — 2026-03-30

### Changes since v1.46.49

---

## [1.46.49] — 2026-03-30

- [Nav] Replaced "Saved" with "Cards" in mobile BottomNav — Cards is now the primary output surface (notecard library); Saved is still reachable from the drawer

## [1.46.48] — 2026-03-30

- [Feature] Highlight → card in one action: selecting text and picking a color now immediately opens the card panel (passage + annotation + theme tag) instead of silently saving; NotePanel gains inline tag input so a complete notecard is created without leaving the reader

## [1.46.47] — 2026-03-30

- [Feature] Removed Notes — annotation is now highlight-first; per-highlight notes (NotePanel) remain as the "notecard back"; NotesPage and ArticleNotesPanel deleted from all nav surfaces and reader toolbar; legacy /notes route redirects to Cards

## [1.46.46] — 2026-03-30

- [Security] Removed all client-side AI API keys — deleted localStorage key storage, VITE env var paths, and direct browser calls to Anthropic/OpenAI; all AI features now route exclusively through the Cloudflare Worker (server-side secret); added /ask and /tags endpoints to the Worker

## [1.46.45] — 2026-03-30

- [Feature] "Ask about this article" Q&A in the AI Summary card — after summarizing, users can type any question and get a concise AI answer without leaving the reader

## [1.46.44] — 2026-03-29

- [Perf] Non-blocking Google Fonts load — changed from render-blocking `<link rel="stylesheet">` to `rel="preload"` + onload swap; eliminates the ~773ms render-blocking penalty Lighthouse flagged, improving FCP and LCP

## [1.46.43] — 2026-03-29

- [Perf] Lazy-load ContentViewer within InboxPage — static import was causing the 14 kB gz article reader chunk to download immediately on InboxPage load; now deferred until user first opens an article, reducing initial parse/exec work on the critical path

## [1.46.42] — 2026-03-29

- [Polish] Fixed hardcoded `#22C55E` on Today progress bar — 100% completion state now uses T.success token so it renders correctly on Distilled and Light themes

## [1.46.41] — 2026-03-29

- [UX] Added Review and Cards to MobileFeedDrawer nav — both pages were unreachable on mobile after being added to the Sidebar in v1.46.39; mobile users can now access the full notecard system (highlight → tag → review → browse cards)

## [1.46.40] — 2026-03-29

- [Polish] Fixed 8 remaining hardcoded `color:"#fff"` on T.accent elements — PRO badge, Upgrade button (PlanGate), Save folder button (FolderModal), Add keyword (SmartFeedModal), Add source icon (AddModal), Generate digest (DigestModal), Install app (PWAInstallBanner), Subscribe button (Onboarding) now all use T.accentText

## [1.46.39] — 2026-03-29

- [Feature] Cards page — theme-first browser for tagged highlights (Ryan Holiday notecard system); bucket view groups captures by theme with count, drill-in shows full card list with passage, note, source, and cross-theme tag links; accessible from Sidebar nav

## [1.46.38] — 2026-03-29

- [Feature] Notecard theme tagging on highlights — each highlight in the drawer now shows tag pills and a "+ theme" button to categorize captures by idea (e.g. "stoicism", "leadership") independent of the source article; the schema adds a `tags text[]` column to highlights (migration: `ALTER TABLE highlights ADD COLUMN IF NOT EXISTS tags text[] DEFAULT '{}'`)

## [1.46.37] — 2026-03-29

- [Polish] Fixed 4 remaining hardcoded `color:"#fff"` on T.accent-background elements in SecondaryPages — PRO plan badges (×2), the OPML Export button, and the Save article button now use T.accentText for correct contrast on all themes

## [1.46.36] — 2026-03-29

- [Polish] Added `dangerText` token to all three themes — Distilled's danger color (#ffb4ab, light pink) made white text unreadable; UI.jsx Button danger variant, InboxPage error badge, and SecondaryPages delete account button now use T.dangerText for correct contrast on every theme

## [1.46.35] — 2026-03-28

- [UX] Added "Start Reading" / "Continue Reading" CTA to Today header — launches a guided reading session from the first unread article using the existing next/prev queue; turns Today from a passive list into an actionable reading session

## [1.46.34] — 2026-03-28

- [Nav] Removed Home and History from Sidebar nav — cleaner 5-item list focused on daily workflow
- [Feature] Revamped Today view — replaced 3-column stat grid + source chips with a clean single-line stat; articles now grouped by source with section headers, giving a newspaper front-page feel

## [1.46.33] — 2026-03-28

- [Polish] Fixed hardcoded `color:"#fff"` on 5 remaining T.accent elements — ACTIVE badge and Save button in AnalyticsPage, Read badge in TodayPage, Save note button in NotesPage, and onboarding checkmark now all use T.accentText

## [1.46.32] — 2026-03-27

- [Feature] Spaced repetition Daily Review — new Review page surfaces highlights due for re-reading using SM-2 scheduling stored in localStorage; Again/Good/Easy buttons advance the schedule; accessible from Sidebar nav

## [1.46.31] — 2026-03-27

- [Feature] AI-suggested tags on article open — when content loads for a Pro user, Haiku suggests 3–5 tags shown as one-tap pills in the tags bar; clicking a pill instantly applies the tag

## [1.46.30] — 2026-03-27

- [Polish] Fixed hardcoded `color:"#fff"` on 3 accent buttons in InboxPage — "New articles" banner, Add Feed CTA, and Retry button now use T.accentText for correct contrast on all themes

## [1.46.29] — 2026-03-27

- [Polish] Fixed hardcoded `color:"#fff"` on 5 accent buttons in SecondaryPages — Add feed, PRO badge, Enable notifications, Export OPML, and Export All now use T.accentText for correct contrast on all themes

## [1.46.28] — 2026-03-27

- [UX] Improved TodayPage empty state — new users (no feeds) now see a setup prompt instead of confusing "no new articles" message; existing users with a quiet day see "Quiet day" with context

## [1.46.27] — 2026-03-27

- [UX] Moved Admin button directly below Sources in Sidebar — groups management tools together, separates admin actions from theme/settings controls

## [1.46.26] — 2026-03-27

- [UX] Added aria-label and aria-current to Sidebar nav items and collapse/expand toggle — collapsed sidebar was inaccessible to screen readers; title attribute alone is not announced by assistive tech

## [1.46.25] — 2026-03-27

- [UX] Added aria-label and aria-current to all BottomNav buttons — Add button was completely invisible to screen readers; nav tabs now correctly announce active page

## [1.46.24] — 2026-03-27

- [Polish] Fixed hardcoded `#e53e3e` on feed error badge in InboxPage — now uses T.danger token so it renders as theme-appropriate red/peach across all three themes

## [1.46.23] — 2026-03-27

- [Polish] Fixed hardcoded `#03210b` (Nocturne accentText) in NotesPage and ArticleNotesPanel — New Note and Save buttons now use T.accentText, correct on all three themes

## [1.46.22] — 2026-03-27

- [Polish] Replaced ⚙ emoji with SVG bar-chart icon on Sidebar admin analytics button — crisp on retina, consistent with the rest of the icon system

## [1.46.21] — 2026-03-27

- [Polish] Fixed hardcoded Nocturne accent color (#accfae) in NotesPage TagCard tag pills and divider — now uses T.accent/T.accentSurface/T.accentText tokens so tags render correctly on all three themes

## [1.46.20] — 2026-03-27

- [Polish] Fixed hardcoded `color:"#fff"` on MobileFeedDrawer Add Source button — use `T.accentText` token for correct contrast on Nocturne theme (sage accent needs dark text)

## [1.46.19] — 2026-03-27

- [Nav] Added "History" to Sidebar nav — page existed in router but was unreachable from any nav surface

## [1.46.18] — 2026-03-27

- [Nav] Added "Home" as first Sidebar nav item — dashboard page was the default desktop landing but had no return path once navigated away

## [1.46.17] — 2026-03-27

- [Polish] Replaced clock icon with bookmark icon for "Saved" in Sidebar — matches BottomNav's bookmark and the "Saved" label, consistent visual metaphor across desktop and mobile

## [1.46.16] — 2026-03-27

- [Nav] Fixed "All Items" label in MobileFeedDrawer — now reads "Inbox" to match Sidebar and BottomNav labels

## [1.46.15] — 2026-03-27

- [Polish] Fixed hardcoded `color: "#fff"` on BottomNav Add button and unread badge — now uses `T.accentText` token for correct contrast across all three themes (Nocturne accent is light sage, white text had ~1.5:1 contrast ratio)

## [1.46.14] — 2026-03-27

- [Nav] Added `onTouchCancel` to all BottomNav button types — fixes buttons getting stuck in a dimmed state when a scroll gesture cancels a tap

---

## [1.46.13] — 2026-03-27

- [Nav] Renamed sidebar label "All Items" → "Inbox" to match mobile nav label — consistent language across all screen sizes

---

## [1.46.12] — 2026-03-27

### Changes since v1.46.11

---

## [1.46.11] — 2026-03-27

### Changes since v1.46.10

---

## [1.46.10] — 2026-03-27

### Changes since v1.46.9

---

## [1.46.9] — 2026-03-27

### Changes since v1.46.8
- Restore and enhance standalone admin panel at public/admin/

---

## [1.46.8] — 2026-03-27

### Changes since v1.46.5
- v1.46.11 — /admin is a real URL via Vite multi-page build
- v1.46.10 — Admin panel direct URL + sidebar shortcut
- v1.46.9 — Admin panel API key inputs + secure server-side key storage
- v1.46.8 — Admin panel: dual AI provider (Claude Haiku / GPT-4o-mini), secure key management
- Add SWIFT_REBUILD.md — iOS/macOS universal app rebuild guide
- Add LAUNCH.md — Stripe config, production checklist, user acquisition playbook
- v1.46.7 — AI usage enforcement + landing page
- v1.46.6 — Readability, mobile swipe fix, hover action overlays

---

## [1.46.11] — 2026-03-27

### Changes since v1.46.10
- **`rss.brainbits.us/admin` is now a real URL** — Vite multi-page build generates `dist/admin/index.html` that loads the full React app pre-navigated to the admin panel
- Removed old standalone static admin page (`public/admin/index.html`) — replaced by the React-based admin panel
- Removed `/#admin` hash routing in favour of the dedicated page entry point
- `admin/index.html` sets `window.__FB_INITIAL_PAGE__ = "analytics"` before React mounts; App.jsx reads it to set the initial page

---

## [1.46.10] — 2026-03-27

### Changes since v1.46.9
- **`rss.brainbits.us/#admin` URL** — direct link to the admin panel now works; hash is set/cleared automatically when navigating in/out
- **Admin link in Sidebar** — admin users see an "Admin" shortcut at the bottom of the sidebar (above Settings); no longer need to dig through Settings to find it

---

## [1.46.9] — 2026-03-27

### Changes since v1.46.8
- **Admin AI Settings** — API key input fields added directly in the panel; keys stored in new `app_secrets` Supabase table (admin-only RLS, no browser/localStorage exposure)
- **Model picker** — shows KEY SET / NO KEY badge per provider; saving updates both the active provider and whichever keys were entered
- **`summarize` Edge Function** — rewired to read provider from `app_config` and API key from `app_secrets` (falls back to env secrets); now supports both Claude Haiku and GPT-4o-mini server-side
- **Supabase migration** — `app_secrets` table with admin-only read+write RLS policy
- All three Supabase deployments run: `admin-stats`, `summarize` (both `--no-verify-jwt`), and `app_secrets` migration

---

## [1.46.8] — 2026-03-27

### Changes since v1.46.7
- **Admin panel** — Analytics page now has tabs: Analytics and AI Settings
- **Dual AI provider support** — Admin can switch between Claude Haiku 4.5 (Anthropic) and GPT-4o-mini (OpenAI) from the admin panel; ~4× cheaper with GPT-4o-mini
- **Secure provider storage** — Active AI provider stored in Supabase `app_config` table (admin-only write, applies to all users); API keys remain exclusively in Cloudflare Worker / Supabase Edge Function secrets — never in DB or browser
- **AI usage tracking** — Admin AI Settings tab shows summaries today / 7d / 30d, unique users, and estimated cost at active model rates
- **admin-stats edge function** — Fixed 401 Invalid JWT by deploying with `--no-verify-jwt`; now returns AI usage totals alongside user/analytics data
- **Cloudflare Worker** — Extended to support OpenAI (`OPENAI_API_KEY` secret) alongside Anthropic; provider routed via request payload
- **Supabase migration** — `app_config` table + admin read policy for `ai_usage` (admins see all users' rows)
- **User settings** — Added OpenAI personal fallback key input alongside existing Anthropic key
- Admin panel label updated: "Analytics Dashboard" → "Admin Panel" with subtitle listing all sections

---

## [1.46.7] — 2026-03-25

### Changes since v1.46.6
- AI summary daily limit enforced for free users (5/day via `ai_usage` Supabase table + atomic RPC)
- Landing page added at `/landing.html` — hero, features grid, pricing comparison, footer
- Supabase migration: `ai_usage` table + `increment_ai_usage` RPC function

---

## [1.46.6] — 2026-03-25

### Changes since v1.46.5
- Readability integration, mobile swipe fix, and hover action overlay improvements (see v1.46.5)

---

## [1.46.5] — 2026-03-25

### Changes since v1.46.4
- Integrated `@mozilla/readability` into `fetchArticleContent` as the primary extraction path, with the existing manual DOM parser as fallback
- Fixed mobile feed list: first item no longer shows action buttons without swiping (cursor-based selection was incorrectly applied on mobile)
- Feed item hover actions no longer shift layout — action buttons now appear as absolute overlays (list: right-aligned pill, card: bottom bar) so text and formatting are unchanged
- Desktop action buttons use consistent icon set (Read/Unread, Save for later, Star, Open original) matching mobile swipe actions; card Play button now correctly calls `onPlayPodcast`

---

## [1.46.4] — 2026-03-25

### Changes since v1.46.3

---

## [1.46.3] — 2026-03-25

### Changes since v1.46.2

---

## [1.46.2] — 2026-03-25

### Changes since v1.46.1

---

## [1.46.1] — 2026-03-25

### Changes since v1.44.3
- v1.46.0 — mobile Reeder overhaul + Today dashboard + UX fixes
- v1.45.0 — Today page + article-linked notes

---

## [1.46.0] — 2026-03-25

### Mobile — Reeder-style overhaul
- **Feed drawer → bottom sheet** — slides up from the bottom with a drag handle to dismiss; rounded top corners, blur backdrop; Settings moved inside the sheet
- **Bottom nav** — replaced Settings tab with Today; new tab order: Feeds · Inbox · + · Today · Saved. Filled/outlined icon pair for active state (matches iOS SF Symbol convention)
- **Inbox toolbar** — on mobile shows only: title/badge, Unread/All toggle, Search, Add. AI digest, refresh (use pull-to-refresh), view picker, and source filter are hidden
- **Default view mode on mobile** — changed from cards to list (more readable, larger tap targets)
- **Add button** on mobile toolbar is slightly taller (34px) for easier tap

### Feed filter UX
- **3 tabs → 2 tabs** — removed "Read" tab, kept "Unread" (default) and "All". Read history lives in the History page
- **Default filter changed to "Unread"** — you see new articles immediately on open, not everything

### Today page — daily brief dashboard
- **Stats header** — 3 cards: total articles, unread count, estimated reading time remaining
- **Progress bar** — shows % read with "All done ✓" completion state in green
- **Source chips** — at-a-glance breakdown of which sources published today and how many
- **Hero article** — first unread article (preferring one with an image) featured prominently above the list
- **Article list** — compact items below the fold, unchanged in split-view desktop mode

### Read-on-scroll
- Changed from "mark when 90% visible" to **mark when item passes the top of the viewport** (bottom edge exits above the scroll window) — matches Reeder / Readwise Reader behaviour

### Folder persistence fix
- `setFeedFolder` now uses `.select().single()` so silent RLS failures are detected and thrown rather than silently swallowed
- Rollback on failure restores the original `folder_id` (was incorrectly setting `undefined`)

### Article parsing improvements
- **Site-specific selectors** for makeuseof.com, 9to5mac.com, 9to5google.com, electrek.co, appleinsider.com, macrumors.com, The Verge, Ars Technica, Wired, TechCrunch, Engadget — tried first before generic selectors
- **Noise removal** refactored to a single `querySelectorAll` call (was N×M loop) — measurably faster on long articles
- Added `author-box`, `bio-box`, `newsletter-signup`, `related-posts` selectors for WordPress / MakeUseOf cleanup

---

## [1.45.0] — 2026-03-25

### Added
- **Today page** — dedicated focused daily digest replacing the filtered inbox view. Shows a date header, reading progress bar (X / N read), and a clean editorial article list. Articles fade and show a ✓ when read. Desktop: split-pane list + inline reader. Mobile: full-screen reader on tap.
- **Article-linked notes** — notes can now be attached to the article you're reading. "Note" button in the ContentViewer toolbar opens an article notes panel (side drawer on desktop, bottom sheet on mobile) showing existing notes and a quick-create form. Notes panel auto-opens in create mode when empty.
- **Note count badge** — "Note" button in the article toolbar shows a count badge when notes exist on that article.
- **Article context in Notes library** — NoteCards linked to an article show a "From" chip with the article title and a Re-read ↗ link.
- **Article context in Note editor** — NoteEditor shows the source article title and a Re-read ↗ link at the top when the note is article-linked.
- **Notes table migration** — NotesPage detects if the `article_url`/`article_title` columns are missing and shows a one-click SQL migration prompt. Updated `SETUP_SQL` includes the new columns for fresh installs.

---

## [1.44.3] — 2026-03-24

### Changes since v1.44.2

---

## [1.44.2] — 2026-03-24

### Changes since v1.28.9
- v1.44.1 — fix list view M/L size: both were mapping to lg
- v1.44.0 — YouTube wider + transcript, folder hover actions, home stats, card polish
- v1.43.0 — podcast fix, mobile feed drawer, manage feeds polish
- v1.42.0 — Reeder-style folder sidebar + quick wins batch
- v1.41.0 — S/M/L restored, uniform list cards, favicon image placeholder
- v1.40.0 — fix inbox (getCachedFeed import) + Poppins/Cormorant/Merriweather fonts
- v1.39.0 — YouTube feed fix + instant cache render + drag size slider
- v1.38.0 — Source Dashboard: Collections tab + YouTube tag fix + color badges
- v1.37.0 — centered Add Source button + Latest/Unread/Read filter tabs
- v1.36.0 — YouTube channel support: folder, per-feed routing, proper subscribe
- move version to About section in Settings
- chore: fix .gitignore — remove node_modules, supabase/.temp, .DS_Store from tracking
- v1.36.0 — Source Dashboard, Add Source button, mobile/desktop UX + DB optimizations
- v1.35.0 — Notes Library + Editor + Supabase notes CRUD
- v1.34.0 — Notes page overhaul + mobile UX polish
- v1.33.0 — pill style tabs, folders fix, tags Pro gate
- v1.32.0 — fix Pro plan being wiped by OAuth re-login
- v1.31.0 — editorial reader redesign
- v1.30.0 — stitch view, API key restore, CF Worker style support, UX overhaul

---

## [1.41.0] — 2026-03-24

### Changed
- **S/M/L size buttons restored** — reverted drag slider back to the three-button S / M / L selector in View Options.
- **List view larger by default** — list items now use Merriweather for titles (md/lg sizes), font sizes bumped to 15px (M) / 17px (L). Descriptions shown in M and L list sizes.
- **List cards uniform height** — thumbnail slot always rendered in list view (md/lg), eliminating height variance between items with and without images.
- **Favicon placeholder in image slot** — when no article image is available, the list thumbnail shows the source favicon centered on the source color background. Falls back to the source initial letter if the favicon also fails.

---

## [1.40.0] — 2026-03-24

### Fixed
- **Inbox feeds broken** — `getCachedFeed` was called in the new cache pre-seed code but missing from the `feedCache` import, causing a `ReferenceError` that silently crashed the entire feed fetch loop. Added to import.

### Changed
- **Font system** — full typography overhaul across the app:
  - **Poppins** (geometric sans) replaces Inter for all UI chrome — nav, buttons, labels, badges, metadata
  - **Cormorant Garamond** (display serif) replaces Newsreader for brand name, article headlines in cards, notes titles, and editorial headings
  - **Merriweather** (text serif) replaces Noto Serif for reader body text, reader font preference, and reading view content

---

## [1.39.0] — 2026-03-24

### Fixed
- **YouTube feeds now load in inbox** — `type: "youtube"` was excluded from the feed fetch loop; feeds were added correctly but never appeared in the inbox. Fixed by including youtube alongside rss/podcast in the fetch filter.
- **Instant article rendering** — inbox now synchronously pre-seeds items from localStorage cache before any async work, eliminating the loading spinner for users with cached data. Fresh fetches update items in the background without blocking the UI.

### Changed
- **Size control is now a drag slider** — replaced the S/M/L buttons in the View Options menu with a smooth range slider. Shows the current size label (Small / Medium / Large) as you drag.

---

## [1.38.0] — 2026-03-24

### Added
- **Collections tab in Source Dashboard** — new "Collections" tab alongside the Feeds tab. Lists all folders with feed count, inline rename (click name), color picker (click the dot), delete with confirmation, and up/down reorder buttons. "New Collection" button in the tab header.
- **Folder management from dashboard** — edit folder name, color, and order without leaving the Source Dashboard. Changes propagate instantly to the sidebar.

### Changed
- **YouTube tagging fixed** — `feedType()` now correctly detects YouTube feeds by URL pattern (`youtube.com/feeds/videos.xml`) in addition to the `type` field, so legacy-added YouTube feeds show the correct badge and appear under the YouTube filter.
- **Type filter pills** — filter tabs (All / YouTube / Podcasts / Articles) use the same consistent pill style as the read filter. Empty filter results now show a "no sources found" message instead of empty space.
- **Type badges color-coded** — YouTube badge is red, Podcast badge is purple, RSS badge is neutral gray. Makes source type scannable at a glance.
- **Source Dashboard header** — pill-shaped Add Source button, subtitle now shows both source count and collection count.

---

## [1.37.0] — 2026-03-24

### Changed
- **Add Source button** — pill-shaped, fully centered in the sidebar (both expanded and collapsed states) with a subtle glow on hover. Consistent with modern nav aesthetics.
- **Read filter tabs** — replaced the two-state Latest / Unread toggle with a three-state pill: **Latest** (all articles), **Unread** (hide read), **Read** (only read articles). Lets you browse your reading history inline without leaving the inbox. Empty states updated for each mode.

---

## [1.36.0] — 2026-03-24

### Added
- **Source Dashboard** — completely redesigned Manage Feeds page. Full-width layout with stats bar (Total Subscriptions, Articles Loaded, Sync Health %, Fresh Feeds), stale-feed alert banner, filter pills (All / YouTube / Podcasts / Articles), "Sync All Sources" button, and feeds grouped by type (YouTube Channels, Podcasts, Article Feeds). Each group is collapsible with a subscription count.
- **Feed delete** — each feed row now has a delete button (trash icon) with a confirmation prompt. Removal propagates instantly to the sidebar and app state.
- **Add Source button in left nav** — prominent `+ Add Source` button added at the bottom of the sidebar above the theme toggle, opening the feed discovery modal from anywhere. Collapses to an icon when the sidebar is narrow.
- **Feed health per-row** — each source row shows last-sync time (color-coded: green = fresh, amber = stale, grey = not loaded) and a Full Content toggle.
- **Notes table** — Supabase `notes` table created via migration and is now live. Notes CRUD is fully operational.

### Changed
- **Mobile card view** — cards now render in a 2-column grid (was 1 column) at `"sm"` size on mobile, giving more density and smaller footprint.
- **Desktop list view** — list items automatically use `"lg"` size on desktop (larger thumbnails + font) for a more comfortable reading layout.

### Performance
- Added `feed_folders(user_id)` index — eliminates 1003 sequential scans per session.
- Added `smart_feeds(user_id)` index — eliminates 1159 sequential scans per session.
- Added `history(user_id, read_at DESC)` and `read_items(user_id, read_at DESC)` indexes for stats and streak queries.
- Added GIN index on `notes.tags` for future tag filtering.

---

## [1.35.0] — 2026-03-23

### Added
- **Notes Library** — full rewrite with dedicated notes CRUD (create, edit, delete standalone notes) + `notes` table in Supabase. Library shows both highlights and notes in a unified view.
- **Notes Editor** — focused full-screen note editor with large title, body textarea, tag chips, color picker, word count, and reading time. Accessible from the library or create button.
- **Supabase notes CRUD** — `getNotes`, `createNote`, `updateNote`, `deleteNote` functions added.

---

## [1.34.0] — 2026-03-23

### Added
- **Notes page — Tags tab** (Pro) — a third tab shows all tagged articles grouped by article, with tag chips that filter by tag on click. Tags and highlights share the same search bar.
- **Notes page — delete highlights** — each highlight card has a ✕ delete button (hover-revealed on desktop, always visible on mobile). Deletes immediately, no confirmation.
- **Notes page — inline note editing** — click any note to edit it inline with a textarea; Cmd/Ctrl+Enter saves, Esc cancels. Cards with no note show a "+ Add a note…" dashed button.
- **Notes page — Re-read button** — each article group header shows a "Re-read" button that opens the full ContentViewer over the Notes page, so you can re-read and re-highlight without leaving.
- **Notes page — article link** — ↗ shortcut on each article group opens in browser.
- **Mobile export bar** — on mobile, "Copy all as Markdown" and ↓ download buttons are shown at the bottom of the list instead of the toolbar.

### Changed
- **Bottom nav** — replaced "Home" with "Notes" so highlights are one tap away on mobile. Home is still reachable on desktop via the sidebar.
- **Mobile initial page** — app opens on Inbox (not Home) on mobile-width screens.

---

## [1.33.0] — 2026-03-23

### Changed
- **AI summary style tabs — pill design** — "Key Points / Brief / Detailed" tabs now match the "Summarize with AI" pill style: outlined pill shape (`border-radius: 100`), transparent background, accent color border + text when selected. Applied to both the pre-summary selector and the inline regenerate tabs inside the summary card.

### Fixed
- **Folders — inline creation** — ManageFeedsPage now shows a "+ Create folder" button when no folders exist, opening the folder editor directly (no longer sends users to the sidebar `+` button). Folder state sync fragility fixed — ManageFeedsCard now always mirrors the parent state regardless of count.
- **Article tags — Pro gate** — Article tags are now gated behind the Pro plan. Free users see an upgrade prompt instead of the tags input when they open the Tags panel.

---

## [1.32.0] — 2026-03-23

### Fixed
- **Pro plan persisting through OAuth logins** — plan was stored in `user_metadata`, which GitHub/Google OAuth overwrites on every login, silently reverting Pro users to Free. Plan is now stored in `app_metadata` (admin-only, never touched by OAuth providers). `getPlan` reads `app_metadata` first with `user_metadata` as fallback for any existing upgrades.
- **Stripe webhook updated** — `stripe-webhook` edge function now writes `plan` and `stripe_customer_id` to `app_metadata` instead of `user_metadata`.

> **To fix your account now:** run this in the Supabase SQL editor, then click "↺ Refresh account" in Settings:
> ```sql
> UPDATE auth.users SET raw_app_meta_data = raw_app_meta_data || '{"plan":"pro"}'
> WHERE email = 'your@email.com';
> ```

---

## [1.31.0] — 2026-03-23

### Changed
- **Article reader — editorial redesign** — full-bleed hero image (or atmospheric radial gradient when no image) with source label + title overlaid in white at the bottom of the hero. The image bleeds seamlessly into the page background via a linear gradient overlay.
- **"Summarize with AI" pill button** — pre-summary state is now a centered pill (`✦ SUMMARIZE WITH AI`) with style tabs (Key Points / Brief / Detailed) above it. Border and text shift to accent color on hover. Post-summary shows a clean card with inline style tabs for regenerating.
- **Frosted glass top bar** — reader top bar switched from solid background to `backdrop-filter: blur(14px)` with semi-transparent background, so the hero slightly bleeds behind it as you scroll.

---

## [1.30.0] — 2026-03-23

### Added
- **Saved page stitch view** — "Saved" list redesigned from a card grid to a vertical stitch layout: thumbnail on the left (72×54), title + description + source inline. Much easier to scan a long reading list.
- **AI Integration in Settings** — personal Anthropic API key input restored in Settings. Used only as a Tier 3 fallback when the app's built-in Cloudflare Worker and Supabase edge function are both unavailable. Key is stored locally in the browser, never sent to our servers.
- **CF Worker style support** — `/summarize` endpoint now accepts a `style` field (`keypoints` | `brief` | `detailed`) and selects the appropriate prompt and token limit accordingly.

---

## [1.29.0] — 2026-03-23

### Added
- **AI summary style options** — three modes before generating: **Key Points** (3–5 bullets, default), **Brief** (1–2 sentence TL;DR), and **Detailed** (6–8 bullets). A "↺ Regenerate" button appears on existing summaries to re-run with any style.
- **Auto-save on AI summary** — generating a summary automatically saves the article to your Saved list.
- **Sources dropdown in Inbox toolbar** — compact "All sources" pill filter replaces the left-panel feed list. Filters articles by feed without leaving the inbox view. Only appears when you have more than one feed.
- **Sources nav item** — new sidebar nav entry (replaces Stats) linking to Manage Feeds for full source control.
- **Reading Stats in Settings** — "View reading stats →" button added to Settings so stats remain accessible after moving them off the sidebar nav.
- **"↺ Refresh account" in Settings** — refreshes your Supabase session to pick up Pro plan status without needing to sign out and back in.

### Changed
- **"Read Later" renamed to "Saved"** — updated in sidebar nav, bottom nav, page title, toasts, action buttons, and keyboard shortcut labels for consistency.
- **Reader controls condensed** — the Aa reading preferences panel is now a compact floating dropdown attached to the Aa button (top-right) instead of a full-width bar below the header.
- **Add feed modal simplified** — tabs removed. Single clean input auto-detects RSS, YouTube, podcast, article, or X handle. "Browse popular feeds" moved to a collapsible section at the bottom.
- **Card size available in list view** — the S/M/L size selector in the view menu now applies to both card and list layouts (was card-only).
- **Article list panel wider** — desktop 3-pane layout: article list column increased from 380px → 420px when reading panel is open.
- **Mark all as read confirmation** — a confirmation prompt now appears before marking all articles read, showing the count.
- **"Distilled Workspace" label removed** — sub-label under the Feed Box logo in the sidebar is gone.
- **App version moved** — version string removed from the sidebar footer; it remains in Settings → Account.
- **Stats removed from sidebar nav** — Stats is now accessible via Settings only, freeing a nav slot for Sources.

### Fixed
- **AI summary error message** — no longer suggests adding an API key in Settings (the Cloudflare Worker handles authentication automatically).
- **Unused API Keys settings card removed** — the Anthropic API key input in Settings is removed; the backend worker handles all AI calls securely.

## [1.28.9] — 2026-03-22

### Added
- **Expand to full view** — inline reading panel (3-pane) now has an expand button (⤢) in the header. Clicking it opens the article as a full-screen overlay. The ← back button collapses it back to the split view without closing the article.
- **Favicons in list view** — source favicon now appears next to the source name in list view rows, matching card view.

### Changed
- **Collapsed sidebar icon centering** — smart feed and folder icons were left-aligned in collapsed mode; they are now correctly centred like all other nav icons.
- **Card images larger** — hero image height increased across all card sizes (md: 56% → 72% tall, lg: 44% → 63% tall) for a more editorial, image-forward look.
- **List view thumbnails scale with size** — S hides thumbnails, M shows 64×48px, L shows 88×66px. Previously the thumbnail was a fixed 52×40px regardless of size.
- **Feed parser block detection improved** — valid XML feeds (<?xml, <rss, <feed, <rdf:) are now whitelisted and bypass the Cloudflare-challenge detection entirely, preventing false positives on edge-case feeds.

## [1.28.8] — 2026-03-22

### Added
- **Home page 3-pane reading** — clicking any article on the Home page now opens an inline reading panel on desktop (same layout as the Inbox). The bento grid collapses to a slim article list at 380px; the reading panel fills the rest. Prev/next navigation and article position indicator both work. Mobile keeps the full-screen overlay.
- **Smart feeds — Match ANY / Match ALL** — when a smart feed has 2+ positive keywords, a toggle appears to choose whether articles must match ANY keyword (OR — the previous behaviour) or ALL keywords (AND). Existing smart feeds default to "any" with no behaviour change.

### Fixed
- **Smart feed match mode consistency** — the previous code comment said "AND logic" but the implementation was OR (`some()`). Both the comment and the behaviour are now correctly documented and controlled by the match_mode setting.

## [1.28.7] — 2026-03-21

### Performance
- **P8 — Code splitting** — bundle reduced from 628 KB (172 KB gzip) to ~110 KB initial load. Every page and modal is now a separate lazy chunk loaded on demand. Vendor libs (React, Supabase, Fuse.js) split into their own cacheable files.
  - Initial load: App shell + vendors ≈ 110 KB gzip (was 172 KB everything-at-once)
  - InboxPage, HomePage, SecondaryPages, NotesPage, AnalyticsPage each load only when navigated to
  - SmartFeedModal, FolderModal, PodcastPlayer, Onboarding load only when first opened

## [1.28.6] — 2026-03-21

### Fixed
- **Cloudflare-protected feeds now load** — sites like MakeUseOf, 9to5Mac, and XDA block the public CORS proxies via Cloudflare Bot Fight Mode. The fetcher now detects challenge/block pages and falls back to `rss2json`, which has publisher-level whitelisting and bypasses these restrictions.
- **Dead code removed** — `ReaderEmptyState` component cleaned up after the reading panel was made click-to-open.

## [1.28.5] — 2026-03-21

### Fixed
- **Reading panel appears only when an article is open** — the right panel on desktop no longer shows the empty-state placeholder at rest. The article list fills the full width until you click an article, then the 380px list + reading panel layout snaps in.

## [1.28.4] — 2026-03-21

### Added
- **Admin panel — user metrics** — Analytics page now calls the `admin-stats` edge function to show Total Users, Pro subscribers, MRR, new users in the last 30 days, and a recent signups table. Graceful fallback banner if edge function is unavailable.

### Changed
- **P7 — Editorial Nocturne typography** — article titles in the reading panel, feed item cards, and Home page rows now use the theme's serif font (`var(--reader-font-family)`). Distilled theme renders Newsreader; Nocturne renders Noto Serif.
- **Reading panel metadata** — source label is now uppercase with tight tracking; source + date displayed inline with a dot separator.

## [1.28.3] — 2026-03-21

### Added
- **P6 — Push notification permission** — new Notifications card in Settings lets users enable browser notifications with a single click. Shows permission state, provides a "Test" button, and explains PWA usage.
- **P6 — Background sync** — service worker now listens for background sync events (`feedbox-sync`, `periodicsync`) and tells the app to silently refresh feeds when the browser triggers a sync.
- **New articles banner** — after a background refresh, a green banner appears at the top of the article list showing the count of newly arrived articles. Click it to scroll to top.
- **P5 — Discover tab in Add modal** — "✦ Discover" tab offers 18 hand-curated feeds across 6 categories (Tech, AI, Design, News, Science, Business) — one click to subscribe.
- **P4 — Always-visible reading panel** — on desktop, the right reading panel is always present when feeds are loaded. Before selecting an article it shows a clean empty state with a keyboard shortcut cheatsheet. Article list locks to 380px width.
- **P4 — Desktop prev/next navigation** — ‹ and › buttons now appear in the reading panel header on desktop (not just mobile), with keyboard shortcut hints.
- **P4 — Article position indicator** — "3 of 47" shown below the source name in the reading panel header.
- **Dynamic version number** — app version is now injected from `package.json` at build time (via Vite `define`). The sidebar footer and Settings page always show the correct version without manual updates.

### Changed
- **Toolbar redesign** — "Latest" / "Unread" pill tabs replace the old toggle button. Search collapses to an icon; click to expand the search input. Red `!` badge replaces verbose error text for failed feeds (click for popover with per-feed retry).
- **Refresh icon** — replaced `↺` text character with a proper SVG icon.
- **Mark-all-read** — now an icon-only button (double-check SVG) to save toolbar space.

### Fixed
- **Folder persistence** — folder assignments now survive login/refresh. The inbox route in App.jsx now passes `feeds={feeds}` so InboxPage uses the centralized feeds state instead of re-fetching on every mount.

---

## [1.28.2] — 2026-03-21

### Added
- **Desktop prev/next navigation** — ‹ and › buttons appear in the reading panel header on desktop (not just mobile), with keyboard shortcut hints (`[` / `]`).
- **Article position indicator** — "3 of 47" shown below the source name in the reading panel so you always know where you are in the list.
- **✦ Discover tab in Add modal** — 18 hand-curated feeds across 6 categories (Tech, AI, Design, News, Science, Business). One click to subscribe with no URL needed.

---

## [1.28.1] — 2026-03-21

### Added
- **Toolbar — Latest / Unread pill tabs** — replaces the old toggle button. Cleaner, more readable.
- **Toolbar — search icon toggle** — search collapses to an icon by default; click to expand the full search input.
- **Toolbar — error badge** — red `!` badge replaces verbose error text for failed feeds. Click for a popover with per-feed retry buttons and a "Retry all" option.
- **Toolbar — SVG refresh icon** — replaces the `↺` text character.
- **Toolbar — icon-only mark-all-read** — double-check SVG button saves toolbar space.

### Fixed
- **Folder persistence** — folder assignments now survive login/refresh. The inbox route in App.jsx was missing `feeds={feeds}`, causing InboxPage to re-fetch and lose optimistic folder updates on every mount.

---

## [1.28.0] — 2026-03-21

### Added
- **3-pane reading layout** — on desktop, clicking any article opens a reading panel inline to the right (Feedly-style). Article list narrows to 380px; reading panel fills remaining space. Mobile keeps the full-screen overlay.
- **Manage Feeds page** — dedicated page (`Settings → Manage Feeds`) for renaming feeds, assigning to collections, and toggling full-content fetch. No longer embedded inside the Settings page.

### Changed
- **Settings — Appearance moved into Account card** — Dark/Light toggle is now two small icon buttons (Moon/Sun) in the top-right of the Account card. Separate "Appearance" card removed.
- **Analytics removed from sidebar** — Admin analytics link moved to the bottom of the Settings page (admin-only). Left nav is now the same for all users.
- **Read Later redesigned** — articles display as a card grid with thumbnails, title, source, and time-saved. Empty state improved. Remove button per card.

### Fixed
- **admin-stats edge function deployed** — resolves HTTP 401 on the Analytics Dashboard. The function was built but had never been deployed to Supabase.

---

## [1.28.0] — 2026-03-21

### Added
- **3-pane reading layout** — on desktop, clicking any article in the Inbox opens a reading panel inline to the right (Feedly-style). The article list narrows to 380px; the reading panel fills the remaining space. Mobile keeps the full-screen overlay as before.
- **Manage Feeds page** — dedicated page (`Settings → Manage Feeds →`) for renaming feeds, assigning to collections, and toggling full-content fetch. No longer embedded inside the Settings page.

### Changed
- **Settings — Appearance moved into Account card** — Dark/Light toggle is now two small icon buttons (Moon/Sun) in the top-right of the Account card. Separate "Appearance" card removed.
- **Analytics removed from sidebar** — Admin analytics link moved to the bottom of the Settings page (admin-only). Left nav is now the same for all users.
- **Read Later redesigned** — articles now display as a card grid with thumbnails, title, source, and time-saved. Empty state improved. Remove button per card.
- **admin-stats edge function deployed** — resolves HTTP 401 on the Analytics Dashboard. The function was built but had never been deployed to Supabase.

---

## [1.27.1] — 2026-03-21

### Changed
- **Collections sidebar unified** — smart feeds and folders merged into a single "Collections" section. Left icon differentiates type: funnel = smart feed, folder = collection. Edit pencil appears on hover for both types.
- **BottomNav add button** — solid SVG plus icon replaces plain "+" text character inside the accent square.
- **View options popover** — the ≡/⊞ + S/M/L button strip replaced by a single icon button that opens a compact popover with Layout (List/Cards) and Size (S/M/L) options. Works on mobile and desktop.

---

## [1.26.1] — 2026-03-21

### Changed — Phase 3: Simplification
- **BottomNav + Add button** — replaced Stats tab with a prominent accent-colored `+` square button in the centre. Tapping it navigates to Inbox and immediately opens the Add Feed modal. Stats remains accessible in the desktop sidebar and Settings.
- **Theme simplified to 2** — Settings appearance picker now shows only **Dark** (Distilled) and **Light**. Nocturne remains in the codebase as a legacy theme but is no longer advertised. Sidebar Sun/Moon toggle now correctly switches between Distilled and Light (previously incorrectly toggled Nocturne).
- **Collections always expanded** — sidebar collections (folders) now auto-expand on first load. Users can still collapse individual ones; they re-expand when new folders are added.

---

## [1.26.0] — 2026-03-20

### Fixed
- **Home page items now open** — tapping any card or article row on the Home page now opens the full reader. `ContentViewer` is now rendered locally within `HomePage` via internal `openItem` state (the `onOpenItem` prop was never being passed from `App.jsx`).
- **Inbox search no longer hijacks keyboard on mobile** — `SearchBar` was calling `inputRef.current?.focus()` on every mount, popping the mobile keyboard instantly when navigating to Inbox. Auto-focus on mount removed; programmatic focus still works via the `f` keyboard shortcut.
- **Stats page now shows data** — `getReadingStats` was using `.catch()` on Supabase query builders (which don't throw — errors come back in the result object). Replaced with proper `try/catch` blocks. Added localStorage fallback for all-time count so total reads appear even if the DB `read_at` column is missing. Error message simplified.
- **Folders renamed to Collections** — `FolderModal` title, field label; Sidebar section headers and button labels all updated to "Collection / Collections". DB/code internals unchanged.

### Changed
- **Save → Star** — "Save" action renamed to "Star" throughout: card action buttons (🔖 → ⭐), list-view hover actions, toast notification ("✓ Saved" → "⭐ Starred"), keyboard shortcut tooltip, onboarding card copy.
- **Sidebar nav simplified** — removed "Today" and "History" from desktop sidebar nav. Remaining items: Home · Inbox · Read Later · Notes · Stats. Settings remains in the footer.

---

## [1.25.4] — 2026-03-20

### Fixed
- **Mobile nav always visible** — `BottomNav` z-index raised to 600 (was 400), so it now renders above `ContentViewer` (500) and any other overlays. Navigation is always accessible on mobile.
- **Frosted-glass nav background** — background was computed via a broken string-replace hack that only worked for `rgb(…)` colors. All theme tokens use hex; added a proper `hexToRgba()` converter so the `backdrop-filter` blur now correctly shows through a semi-transparent nav bar.
- **Feed cards/items look squashed on mobile** — default view mode changed from `list` to `card`. New and returning users who haven't explicitly chosen a view will land in card view, which shows images and gives each item more breathing room.
- **Images missing in list view on mobile** — list-view rows now show a 52×42 thumbnail on the right side on mobile (same pattern as desktop `lg` size). Items without images degrade gracefully (no broken element).
- **Home page loading slowly / appearing stuck** — `HomePage` was re-fetching every subscribed feed from the network on every render. It now reads from the feed cache first (instant) and only fetches feeds that are missing from cache or stale, in the background.

---

## [1.25.3] — 2026-03-20

### Changed
- **Full UI revamp — "Distilled Workspace" design language** applied across all primary surfaces:
  - **Sidebar** — background now matches the body (`T.bg`), removing the hard visual boundary. Header replaced with "Feed Box" serif italic branding + "Distilled Workspace" uppercase subtitle. Nav items use rounded-pill active state with `T.surface` tonal lift (no accent-colored bg). "Smart Feeds" label renamed to "COLLECTIONS". Bottom bar cleaned up — no border-top, tighter padding.
  - **Feed list rows** — redesigned as Things 3-style "task rows": content-type icon (article / podcast / YouTube) in a small rounded tile that turns accent on hover; title at 14px/500 weight; source·time meta in `T.textTertiary`; right side shows source pill + unread dot at rest, ghost action buttons on hover. No bottom borders — rows float on `T.bg` with `12px` border-radius and tonal lift on hover.
  - **Card items** — border removed; tonal background lift on hover replaces border/shadow treatment (no-line rule).
  - **Inbox toolbar** — border-bottom replaced with subtle `boxShadow`; buttons restyled as pill-shaped ghost controls on `T.surface` background.
  - **Source panel** — border-right removed; uses `T.surface` background for tonal separation from the article list (`T.bg`).
- **Default theme** changed to `distilled` for new dark-mode users (system dark preference).
- **Version** bumped to `1.25.3`.

---

## [1.25.2] — 2026-03-20

### Added
- **Daily Briefing Home page** — new `Home` tab replaces `Unread` as the app's landing screen. Matches the "Distilled Workspace" editorial design exactly: serif italic mega-heading with today's date, bento grid layout (8-col featured card with hero image + 4-col two stacked secondary cards), and a "Latest Updates" editorial row list. Items are pulled live from all subscribed feeds, sorted by recency.
- **Home nav item** — sun icon added to both the desktop sidebar and mobile bottom nav; `Unread` nav item removed from both.

### Changed
- **Default landing page** changed from `inbox` to `home` — users land on the Daily Briefing on every app open.
- **Sidebar version** bumped to v1.25.2.

---

## [1.25.1] — 2026-03-20

### Added
- **Three-theme system** — Settings → Appearance now shows three interactive theme tiles:
  - *Nocturne* — sage-emerald `#accfae` on deep slate `#121416`, Noto Serif editorial font
  - *Distilled* — periwinkle-blue `#aac7ff` on near-black `#131315`, Newsreader serif font
  - *Light* — warm parchment `#f4f2ee`, darker sage accent
- **Follow X / Twitter** — new `𝕏 Follow` tab in the Add modal. Paste any `x.com/username` or bare `@handle` and it auto-routes through RSSHub RSS relay. X URLs pasted in the URL tab are also auto-detected.
- **Apple Podcasts search** — new `🎙 Podcasts` tab in the Add modal. Live search against the iTunes Search API (no account required), showing artwork, host, and episode count. One-tap follow.
- **YouTube chapter list** — timestamps in video descriptions are parsed and rendered as a clickable chapter list (links open the video at that point).
- **YouTube description panel** — expandable show/hide description below the video.
- **Podcast episode view** — opening a podcast item in the reader now shows: artwork + duration header, parsed chapter timestamps from show notes, expandable show notes with gradient fade. Article fetch is skipped for podcast items.
- **Newsreader font** — added to the Google Fonts preload; used automatically when the Distilled theme is active.

### Changed
- **PodcastPlayer redesigned** — glassmorphic backdrop-blur bar, gradient seek fill, SVG play/pause/skip icons with accent glow on the play button, 5 speed steps (1×→1.25→1.5→1.75→2×), sleep timer toggle with `💤` icon.

---

## [1.25.0] — 2026-03-20

### Changed
- **Editorial Nocturne theme** — complete UI redesign applying the "Midnight Editor" design system:
  - Color tokens: sage-emerald accent `#accfae`, deep slate surface hierarchy (`#121416` → `#1a1c1e` → `#1e2022`), ghost borders (no-line rule: borders at 20% opacity)
  - Fonts: Noto Serif (editorial/reader default) + Inter (functional labels), replacing DM Sans
  - Scrollbar: sage-emerald thumb on `surface-container-highest` track (3px thin)
  - Reader defaults to Noto Serif at 19px for long-form editorial feel
  - Card hover uses tonal background shift instead of shadow/border lift
  - All hardcoded legacy teal `#4BBFAF`, charcoal `#2F373B`, and DM Sans references replaced

---

## [1.24.8] — 2026-03-20

### Fixed
- **Feed fetch reliability** — multiple edge-case crashes and timeouts in the parallel feed fetcher stabilised. Proxy fallback path now retries with exponential back-off before surfacing an error badge.
- **Article deduplication** — items with matching URLs across multiple fetches are now deduplicated before being written to the list, preventing ghost duplicates on refresh.

---

## [1.24.7] — 2026-03-20

### Fixed
- **Admin panel 401 "Invalid JWT"** — edge function was creating an `anonClient` to validate the session token, which failed with the new `sb_publishable_` key format. Now uses `adminClient.auth.getUser(token)` directly, which works with any key format.
- **Refresh button did nothing** — was calling `setFeeds(prev => [...prev])` to re-trigger the feed effect, but that's a no-op when feed state is lifted to App.jsx. Now calls `fetchAllRef.current(true)` directly.
- **OPML import feeds silently dropped** — imported feeds were appended via `setFeeds()` (no-op with lifted state) instead of `onFeedAdded()`. Feeds now appear immediately after bulk import.
- **Mark All Read was N network requests** — replaced `Promise.all(N × markRead())` with a single batch upsert (`markAllRead()`), reducing API calls from N to 1.
- **Retry feed had redundant dynamic import** — `invalidateCachedFeed` was dynamically re-imported inside `handleRetryFeed` despite already being statically imported at the top of the file.
- **Version stuck at v1.24.1** — `Sidebar.jsx` had a hardcoded version constant that wasn't updated by `deploy.sh`. Now shows correct version.

---

## [1.24.6] — 2026-03-20

### Fixed
- **Admin panel crash on retry** — `showLoadError` was replacing the section DOM with `innerHTML`, so clicking Retry destroyed all render targets and caused a silent JS crash. Error state is now an overlay that preserves the DOM underneath.
- **Admin panel render errors** — `renderAll` now wrapped in try/catch; unexpected data shapes show a clear error instead of a blank spinner.

### Added
- **Admin panel version number** — shown in the sidebar footer (e.g. v1.24.6).

---

## [1.24.5] — 2026-03-20

### Added
- **Admin panel at rss.brainbits.us/admin/** — deployed to public directory so it's accessible without a separate server.
- **Admin panel error handling** — was an infinite spinner on any failure. Now has full try/catch with a direct Supabase query fallback (analytics + subscriptions load even if the edge function is down), a warning banner when running in fallback mode, and a detailed error card with actionable steps when both paths fail.
- **Admin panel auto-refresh** — reloads data every 5 minutes automatically.
- **Events-per-day chart fixed** — was rendering DAU data twice. Edge function now returns a separate `eventsChart` (total event volume per day) and the admin panel uses it correctly.

### Added (app — v1.24.4)
- **Compact search bar** — reduced padding and shorter placeholder "Search…".
- **Mobile toolbar cleanup** — hide-read toggle is now a `●`/`○` dot on mobile; toolbar gap tightened.
- **Card image placeholders** — cards without images now show a colorful gradient + large source initial (deterministic hue from source name) instead of a blank gray box.
- **PWA install banner revamp** — rounded card with app icon, star rating row, full-width install button (Android) or pill instruction (iOS).
- **Podcast sleep timer** — "ZZ" button sets a 30-minute sleep timer; shows countdown (e.g. "28m"); auto-pauses when time expires.
- **Podcast scrubber** — progress bar height increased from 3px to 6px for easier mobile tapping.

---

## [1.24.4] — 2026-03-20

### Changes since v1.24.3
- Intermediate deploy — see v1.24.5 for full notes.

---

## [1.24.3] — 2026-03-19

### Added
- **Onboarding flow** — New users with no feeds see a rich welcome screen instead of a blank inbox. Includes a 3-step how-it-works grid, a primary "Add your first feed" CTA, and 6 one-tap popular feed suggestions (Hacker News, The Verge, Wired, NASA, BBC News, TechCrunch).
- **Mark all read** — "✓ All" button appears in the article toolbar whenever there are unread items. Shows "✓" on mobile, "✓ All" on desktop. Marks everything in the current view in one action.
- **Share button** — "↑ Share" is now a visible button in the reader top bar, no longer buried in the ··· overflow menu. Uses the native share sheet on iOS/Android, falls back to clipboard copy on desktop.

### Fixed
- **Feed error retry on mobile** — The red error badge in the toolbar was a static label with no action. It is now a clickable "↺ N errors" button that retries all failed feeds immediately.
- **Mobile feed list** — Thumbnails hidden in list view (were consuming ~60px of title width on every row), article titles now wrap to 2 lines, rows taller for easier tap targets, article list has bottom padding so BottomNav no longer covers the last item.
- **Mobile toolbar** — View mode (List/Cards) and size (S/M/L) toggles hidden on mobile — toolbar now fits comfortably.
- **Sidebar version label** — Corrected from hardcoded v1.17.0 to current version.

---

## [1.24.0] — 2026-03-19

### Added
- **Subscription badge in Settings** — Account card now shows an ⚡ PRO or FREE pill badge next to the user's display name.
- **App version in Settings** — About card displays the current version, kept in sync with `package.json`.

---

## [1.23.0] — 2026-03-19

### Added
- **Admin panel** (`admin/index.html`) — Standalone single-file dashboard. No build step. Authenticates via Supabase, checks `is_admin`, then calls the new `admin-stats` Edge Function. Five sections: Overview, Users, Subscriptions, Analytics, Activity.
- **`admin-stats` Edge Function** — Admin-gated endpoint using service role to query `auth.users`, `subscription_events`, and `analytics_events`. Returns all dashboard data in a single call.
- **RLS policy** — Admin read access added to `subscription_events`.

---

## [1.22.0] — 2026-03-19

### Added
- **Custom analytics system** — Self-hosted event tracking backed by Supabase `analytics_events` table. No third-party services. Fire-and-forget `track()` helper used throughout the app.
- **Analytics dashboard** (`AnalyticsPage`) — Admin-only in-app dashboard showing MAU/WAU/DAU, 30-day charts, top events, and upgrade funnel.
- **Tracked events** — `article_opened`, `feed_added`, `feed_deleted`, `article_saved_for_later`, `opml_imported`, `ai_summary_triggered`, `article_highlighted`, `highlights_exported`, `search_performed`, `upgrade_initiated`, `plan_limit_hit`, `page_navigated`, `mark_all_read`.

---

## [1.21.0] — 2026-03-19

### Added
- Landing page full rewrite — new hero copy, 3-step How it Works section, star ratings on testimonials, OG/Twitter meta tags, mobile hamburger nav.
- Fixed all Stripe upgrade paths (PlanGate, Stats, Settings) — replaced mailto: links with real Stripe checkout.
- Security: removed `VITE_ANTHROPIC_API_KEY` from client bundle; key now stored only in localStorage.

---

## [1.20.0] and earlier

- polish: readable toggles, retry button, sticky reader controls, better errors
- perf: cap animations, faster proxy fallback, parallel feed discovery
- feat: polish AI summaries, fix stats, $9 Pro, bug fixes
- feat: Cloudflare proxy, Stripe billing, PWA install, Terms of Service

---

---

## [1.24.0] — 2026-03-19

### Added
- **Subscription badge in Settings** — Account card now shows an ⚡ PRO or FREE pill badge next to the user's display name, making plan status immediately visible.
- **App version in Settings** — About card now displays the current version (v1.24.0), kept in sync with `package.json`.

### Fixed
- **Mobile toolbar** — View mode (List/Cards) and size (S/M/L) toggles are now hidden on mobile, eliminating the squished 48px toolbar. The toolbar now fits comfortably: title, search, refresh, unread filter, and Add button.
- **FeedItem list titles on mobile** — Titles were single-line with `nowrap`, cutting off at the screen edge. On mobile they now wrap to 2 lines (WebkitLineClamp), making headlines fully readable.

---

## [1.23.0] — 2026-03-19

### Added
- **Admin panel** (`admin/index.html`) — standalone single-file dashboard. No build step. Authenticates via Supabase, checks `is_admin`, then calls the new `admin-stats` Edge Function. Five sections:
  - **Overview** — total users, MRR, DAU, new signups KPIs + DAU chart + upgrade funnel + recent signups table
  - **Users** — full user list with plan badge, signup date, last seen
  - **Subscriptions** — upgrade/cancellation counts (30d), net change, full event log
  - **Analytics** — MAU/WAU/DAU, top events ranked, events-per-day chart
  - **Activity** — live feed of recent analytics events with email + relative timestamp
- **`admin-stats` Edge Function** (`supabase/functions/admin-stats/index.ts`) — admin-gated endpoint using service role to query `auth.users`, `subscription_events`, and `analytics_events`. Returns all dashboard data in a single call.
- **`subscription_events_admin_policy.sql`** — RLS policy allowing admin reads on `subscription_events`.

### Setup required
1. Deploy the edge function: `supabase functions deploy admin-stats`
2. Run `supabase/migrations/subscription_events_admin_policy.sql` in the Supabase SQL editor
3. Open `admin/index.html` in a browser (or serve it statically alongside the landing page)

---

## [1.22.0] — 2026-03-19

### Added
- **Custom analytics system** — self-hosted event tracking backed by Supabase. No third-party analytics service. Events are stored in a new `analytics_events` table with per-row RLS (users can only write their own events; only admins can read all).
- **Analytics dashboard** (`AnalyticsPage`) — admin-only page (gated by `is_admin` in user_metadata) showing MAU/WAU/DAU KPIs, 30-day DAU and event bar charts, upgrade funnel, and top-events table.
- **Analytics sidebar link** — appears in the sidebar only for admin users. Navigate to it from the sidebar to view the dashboard.
- **15 tracked events**: `article_opened`, `ai_summary_triggered`, `article_highlighted`, `highlights_exported`, `article_saved_for_later`, `feed_added`, `feed_deleted`, `opml_imported`, `smart_feed_created`, `folder_created`, `search_performed`, `page_navigated`, `upgrade_initiated` (with surface tag: settings / stats / limit_gate), `plan_limit_hit`.

### Security
- **Removed `VITE_ANTHROPIC_API_KEY` from bundle** — `getAnthropicKey()` no longer falls back to a Vite env var, which was baking the key into the compiled JS at build time. The key is now only read from `localStorage` (user-provided via Settings). Pro users are served by the Cloudflare Worker and Supabase Edge Function, both holding the key server-side.

### Setup required
Run `supabase/migrations/analytics_events.sql` in your Supabase SQL editor, then set `is_admin: true` on your account:
```sql
UPDATE auth.users SET raw_user_meta_data = raw_user_meta_data || '{"is_admin":true}'
WHERE email = 'your@email.com';
```

---

## [1.21.0] — 2026-03-19

### Fixed
- **PlanGate upgrade** — replaced `mailto:` link with real Stripe checkout call. Every in-app limit prompt now routes directly to the payment flow.
- **StatsPage upgrade link** — same fix; the "Upgrade to Pro →" text in the Reading Stats plan badge now triggers Stripe checkout instead of opening an email client.
- **Free plan feed count** — landing page said "20 feeds" but `plan.js` caps at 10. Corrected to match.
- **Free trial duration** — landing page said "14-day free trial"; Stripe is configured for 7 days. Updated to "7-day free trial" throughout.
- **Copyright year** — updated from 2025 to 2026.

### Improved
- **Landing page — full rewrite** — new hero copy, "How it works" 3-step section, reader panel added to the app mockup, star ratings on testimonials, trial sub-note under Pro pricing card, OG/Twitter meta tags, improved footer with How it works link, and cleaner visual hierarchy throughout.
- **Landing page — mobile nav** — nav links were hidden on mobile with no fallback. Added hamburger button and a slide-down mobile menu with outside-click-to-dismiss.
- **Landing page — footer links** — Privacy and Terms now point to `/privacy.html` and `/terms.html`. Placeholder GitHub link removed.

---

## [1.20.0] — 2026-03-19

### Improved
- **Mobile unread toggle** — the "·" label (same dot for both states, completely ambiguous) is replaced with "Unread" / "All" on mobile and "Unread only" / "All articles" on desktop. State is now always readable at a glance.
- **Article error screen** — replaced the single "Open in browser" fallback with a two-button row: "↺ Retry" (re-runs the full fetch pipeline) and "Open in browser ↗". The error message now classifies the failure: proxy blocked, timeout, 404, 403/auth required, or parse error — instead of showing raw exception text.
- **Reader controls always visible** — the Aa font/size panel was rendered with `position: sticky` inside the scroll container, meaning it was only visible if you were near the top of the article. Moved to a pinned row in the fixed layout (between the toolbar and scroll area) so it's always on screen when open, regardless of scroll position. Slides in with a subtle `slideDown` animation.
- **Feed error messages** — the error tooltip in the sources sidebar now classifies failures instead of showing raw exception text: proxy blocked, invalid XML, timeout, 404 not found, 403 forbidden, or empty feed. Each case gets a plain-English one-liner.
- **Pro plan price** — `plan.js` internal price corrected from `$5/mo` to `$9/mo` to match all other surfaces.

---

## [1.19.0] — 2026-03-19

### Performance
- **Animation cap** — list and card view now only animate the first 20 items. Previously every item in a 100+ article list had a CSS animation applied, scheduling up to 100 simultaneous `fadeInUp` animations on every render. Items beyond index 20 render instantly with no animation overhead.
- **Faster proxy fallback** — the own Cloudflare Worker timeout was reduced from 10s to 4s. When the Worker is configured but unreachable, the public-proxy race now starts within 4s instead of waiting the full 10s. If the Worker is healthy, response time is unchanged.
- **Parallel feed auto-discovery** — the common feed path fallback (`/feed`, `/rss`, `/atom.xml`, etc.) previously probed each path sequentially; one slow or unresponsive path could stall discovery for several seconds. All 6 paths now race in parallel via `Promise.any` and the first valid feed wins immediately.

---

## [1.18.0] — 2026-03-19

### Fixed
- **Bug fixes from v1.17.0 audit** — six issues resolved:
  - **Reading progress debounce broken** — `handleScroll._last` was stored on a function object that gets recreated each render, resetting the counter and causing excessive Supabase writes. Replaced with `useRef` (`lastSavedProgressRef`) so the 5% threshold persists correctly across re-renders.
  - **Feed auto-discovery on every keystroke** — `AddModal` triggered `discoverFeed()` network requests without debouncing, firing on each character typed in a valid URL. Added 600ms debounce via `discoverTimerRef`.
  - **Fuse.js index rebuilt per keystroke** — `SearchBar` created a new `Fuse` instance inside the search effect, rebuilding the index on every keystroke. Moved to `useMemo` keyed on `allItems` — index now builds once per item list change.
  - **Toast overlaps BottomNav on mobile** — fixed `bottom: 80` hardcoded offset. Now `bottom: isMobile ? 72 : 24` so the toast clears the navigation bar on all screen sizes.
  - **Onboarding flash on new device** — returning users signing in on a fresh browser saw a brief flash of the onboarding overlay before their feeds loaded. Added `feedsLoaded` flag to `App.jsx`; onboarding now only renders after `getFeeds()` confirms feeds are truly empty.
  - **Stats 30-day chart always empty** — `getReadingStats` computed `perDay` from only the last 7 days of data, so the 30-day bar chart showed zeros for all older days. `perDay` now covers the full 30-day window.

### Improved
- **AI summaries** — new prompt instructs Claude to write in plain text only (no asterisks, no markdown bold). `SummaryBlock` in `ContentViewer` now parses bullet points and renders each as a styled list item with a teal `•` accent. Handles raw `**bold**` markers and `**Label**: text` patterns from older cached summaries gracefully. All three summary backends updated (Cloudflare Worker, Supabase Edge Function, direct browser fallback).
- **Reading Stats page** — added error state with a helpful migration hint when the `read_at` column is missing from `read_items`. `getReadingStats` no longer throws on schema errors — gracefully returns zeros and catches all Supabase failures.

### Changed
- **Pro subscription price** — updated from $5/month to **$9/month** across the Settings upgrade button and Edge Function setup comment. Landing page was already correct at $9.

---

## [1.17.0] — 2026-03-19

### Added
- **PWA icons** — generated 192×192, 512×512, and 180×180 (apple-touch-icon) PNGs from the existing favicon SVG. Manifest now includes a maskable icon variant for Android adaptive icons. Icons are cached by the service worker.
- **React Error Boundary** — `ErrorBoundary.jsx` wraps the entire app in `main.jsx`. Render crashes now show a styled recovery card ("Something went wrong" + Reload button + expandable error details) instead of a white screen. Uses hardcoded dark-theme styles so it works even if CSS fails to load.
- **Server-side AI summarization** — Cloudflare Worker now has a `POST /summarize` endpoint that calls Claude Haiku with the API key stored as a Worker secret (never exposed to the browser). Added matching Supabase Edge Function (`supabase/functions/summarize/index.ts`) as authenticated fallback. The front-end (`fetchers.js`) tries: Worker → Edge Function → direct browser call (dev only). This closes the security gap where the Anthropic API key was previously visible in client-side code.
- **Stripe Customer Portal** — new Supabase Edge Function (`create-portal-session/index.ts`) creates a Stripe Billing Portal session so Pro users can manage subscriptions, update payment methods, and cancel. PlanCard now has a "Manage billing & subscription" button that calls this function instead of linking to a hardcoded placeholder URL.

### Changed
- **Service Worker cache version** bumped from `feedbox-v1.15` to `feedbox-v1.17`. Icon files added to the app shell cache list.
- **Worker CORS headers** now allow `POST` method (needed for `/summarize`).
- **SETUP.md** rewritten with instructions for the new `/summarize` endpoint and `ANTHROPIC_API_KEY` secret setup.

### Security
- Anthropic API key is no longer required in browser-side Settings once the Cloudflare Worker is deployed with the `ANTHROPIC_API_KEY` secret. The `anthropic-dangerous-direct-browser-access` header is only used as a last-resort fallback for local development.

---

## [1.16.0] — 2026-03-19

### Added
- **Cloudflare Worker CORS proxy** — `cloudflare-worker/worker.js` is your own free proxy that replaces the dependency on `corsproxy.io`, `allorigins.win`, and `codetabs.com`. Includes SSRF protection (blocks private IPs), browser-like User-Agent header so feeds don't block it, 5-minute edge caching, and proper CORS headers locked to your domain. Free tier: 100,000 req/day — enough for ~5,000 daily active users. Set `VITE_PROXY_URL` in GitHub secrets and `.env.local` after deploying. Full setup guide in `cloudflare-worker/SETUP.md`. Public proxies remain as automatic fallback if the env var is not set.
- **Stripe billing** — two Supabase Edge Functions handle the full payment flow: `create-checkout` generates a Stripe Checkout session (called when user clicks Upgrade), `stripe-webhook` listens for `checkout.session.completed`, `customer.subscription.deleted`, and `customer.subscription.updated` and automatically sets `user.user_metadata.plan` to `"pro"` or `"free"`. Includes 7-day free trial, Stripe Customer Portal link for self-service cancellation, and a `subscription_events` audit log. Setup instructions in each function file.
- **PlanCard in Settings** — replaces the plain plan badge with a full card: current plan display, feature comparison table (feeds, smart feeds, folders, AI summaries, full-text fetch, stats, support), Stripe Checkout redirect button, 7-day trial callout, and success/cancelled banners on return from Stripe.
- **Service Worker** (`public/sw.js`) — enables PWA installability. Caches app shell for offline support, handles navigation fallback to `index.html`, and includes push notification scaffolding for future use. Registered in `main.jsx` on `load`.
- **PWA Install Banner** (`PWAInstallBanner.jsx`) — appears on mobile after 3 seconds (once, dismissible). On Android/Chrome uses the native `beforeinstallprompt` event for one-tap install. On iOS Safari shows manual Share → Add to Home Screen instructions. Skips if already installed as PWA. Stores dismissal in `localStorage`.
- **Terms of Service** (`public/terms.html`) — full terms covering acceptance, acceptable use, Pro billing (7-day trial, monthly $5, Stripe, refund policy within 7 days), user content ownership, third-party content, IP, disclaimers, liability cap, termination, and governing law (South Carolina). Linked from login footer and Settings.
- **Terms links** — Login page footer now shows Terms · Privacy. DataPrivacyCard in Settings links both.

### Changed
- **Proxy priority** — `fetchers.js` now tries `VITE_PROXY_URL` (your Cloudflare Worker) first. If it fails or is not configured, falls through to the public proxy race as before. Zero behaviour change until you set the env var.
- **GitHub Actions** — `deploy.yml` now passes `VITE_PROXY_URL` and `VITE_STRIPE_PUBLISHABLE_KEY` from repo secrets at build time.
- **`.env.example`** — documents `VITE_PROXY_URL` and `VITE_STRIPE_PUBLISHABLE_KEY` with setup notes.

### Infrastructure added
- `cloudflare-worker/worker.js` — deploy to Cloudflare Workers (free)
- `cloudflare-worker/wrangler.toml` — Wrangler config
- `cloudflare-worker/SETUP.md` — 5-minute deploy guide (Dashboard or CLI)
- `supabase/functions/create-checkout/index.ts` — Edge Function: creates Stripe Checkout session
- `supabase/functions/stripe-webhook/index.ts` — Edge Function: handles Stripe events
- `public/sw.js` — Service Worker
- `public/terms.html` — Terms of Service

---

## [1.15.0] — 2026-03-19

### Fixed
- **Folders not persisting feeds** — root cause was a schema ordering bug: `ALTER TABLE feeds ADD COLUMN folder_id UUID REFERENCES feed_folders(id)` ran before `feed_folders` was created, so the FK silently failed and the column was never added. Fixed in `supabase-schema.sql` — `feed_folders` table is now created first, then the `ALTER TABLE feeds` runs. Additionally, InboxPage's local `feeds` state has been lifted to App.jsx (`propFeeds` pattern) so folder assignments are never lost across page navigations — there is now a single source of truth.
- **Sidebar Stats icon parse error** — botched icon injection left a duplicate `Stats` key and a malformed `ReadLater:2` entry, causing a build-time esbuild error. Cleaned up Icons object.

### Added
- **Reading Stats page** — full standalone page (Sidebar + BottomNav "Stats" tab). Shows: 3-stat summary row (this week / all time / day streak), daily average, 30-day bar chart with today highlighted in teal, streak motivation card. Accessible from sidebar nav and mobile bottom nav.
- **Free / Pro tier system** — `src/lib/plan.js` defines `PLANS.free` (10 feeds, 3 smart feeds, 2 folders, 25 read-later, 5 AI summaries/day) and `PLANS.pro` (all unlimited). Plan is read from `user.user_metadata.plan` (set via Supabase dashboard). `PlanGate` component renders an upgrade prompt instead of the gated action. Feed add, smart feed create, and folder create are all gated. Settings shows a plan badge with feed usage count.
- **Article URLs → Read Later automatically** — pasting any article URL into Add modal now fetches the page metadata (title, source, description, image) and saves directly to Read Later instead of opening the reader. YouTube links still open inline. Toast confirms save.
- **Data export** — Settings → Data & Privacy → "Download all data" exports a JSON file containing history, saved, highlights, tags, and feeds. Works client-side, no server round-trip.
- **Account deletion** — Settings → Data & Privacy → type "delete my account" → confirms and permanently deletes all rows across all tables, then signs out. Irreversible.
- **Privacy Policy** — `public/privacy.html` — full policy covering data collected, third-party services (Supabase, Anthropic, CORS proxies, Google Favicons), retention, user rights (access, erasure, portability), cookies/localStorage, security, children, and contact. Linked from Settings and Login page footer.
- **Onboarding flow** — first-run overlay shown to new users with zero feeds. 16 curated feed suggestions across Tech, Science, News, Business, Design, Reads, Sports. Category filter pills, checkbox selection, "Subscribe to N feeds" bulk-adds. Dismissed permanently via localStorage `fb-onboarded`. Skippable.
- **Stats in Sidebar nav** — bar-chart SVG icon added to sidebar navigation between Notes and the bottom section.
- **Read Later in BottomNav** — mobile bottom nav now shows Inbox / Unread / Later / Stats / Settings. History moved to sidebar-only on mobile.
- **Mobile ContentViewer improvements** — ‹ › prev/next article buttons appear in the top bar on mobile (previously swipe-only). Back button enlarged to 38px touch target. Article body padding tightened for phone screens.
- **Upgrade CTA** — plan badge in Settings shows feed usage (`N/10 feeds used`) with mailto upgrade link. `PlanGate` inline upgrade prompt appears when limits are hit.
- **Schema: subscriptions audit table** — `subscription_events` table added to `supabase-schema.sql` for tracking plan changes.

### Changed
- **Article routing** — non-RSS, non-YouTube URLs added via AddModal now go to Read Later instead of opening the reader. This makes the Add flow more intentional: RSS = subscribe, article = save, YouTube = watch now.
- **Version text** — 9px / 0.45 opacity (carried from v1.14.0).

---

## [1.14.0] — 2026-03-19

### Added
- **Save article URLs for Read Later** — two entry points: (1) `AddModal` now shows a "⏱ Save for Later" button alongside "Open" when an article URL is detected; fetches title/meta before saving so the queue shows real titles. (2) `ReadLaterPage` has a persistent "+ Save an article URL for later…" bar at the top — paste any URL, hit Save or Enter. Both paths call `fetchArticleContent` for metadata then upsert to Supabase `saved`.
- **Read time on cards** — card view now shows estimated reading time (e.g. "3 min read") below the description. Podcast cards show duration instead. Uses the existing `readingTime()` helper.
- **Fuse.js fuzzy search** — `SearchBar` now runs an instant client-side fuzzy search over all in-memory feed articles (title × 0.6, description × 0.25, source × 0.1, author × 0.05, threshold 0.35) as you type. Results appear immediately with no network round-trip. Supabase history/saved results are still fetched in parallel and merged in, deduped by URL, capped at 20 total.
- **`F` keyboard shortcut** — press `F` from anywhere in the inbox to focus and select-all the search bar. Uses `forwardRef` + `useImperativeHandle` on `SearchBar` to expose `focusInput()`. Added to shortcuts popover.
- **Unread count persistence** — read URLs are now cached to `localStorage` under `fb-readurls-{userId}` and seeded immediately on mount so the unread badge survives a hard reload. Supabase is still the truth — its response merges in and overwrites the cache. `handleMarkRead` / `handleMarkUnread` keep the cache in sync on every toggle.
- **Feed Health dashboard upgrade** — `FeedHealthCard` in Settings now shows a 5-stat summary row (Total feeds, Fresh, Stale, Uncached, Articles), per-feed cache age ("2m ago", "Just now", "Not loaded"), item count from cache, and a ↺ per-feed force-refresh button that invalidates cache and re-fetches.

### Fixed
- **Duplicate style keys** — `NotesPage.jsx` had `borderRadius` and `borderLeft` declared twice in one object literal; `HighlightsDrawer.jsx` had `background` declared twice. Both cleaned up — last value was winning silently, now the intended value is kept.

### Changed
- **Version text** — sidebar version stamp reduced from 11px / 0.7 opacity to 9px / 0.45 opacity. More subtle, less visual noise.

---

## [1.13.3] — 2026-03-19

### Fixed
- **Card view items not showing** — hero image container used `aspectRatio` CSS which collapses to 0px height inside a flex/grid container when no image is present or the image hasn't loaded yet, causing cards to render with no visible height. Replaced with the reliable `position: relative` + `padding-bottom` percentage trick (56.25% for 16/9, 43.75% for 16/7, 75% for 16/12) with the `<img>` absolutely positioned inside. Cards now always have correct height regardless of image state.
- **Pull-to-refresh crash (mobile)** — `handlePTREnd` called `fetchAll(true)` but `fetchAll` is defined inside the `useEffect` closure, making it out of scope at the component level — a `ReferenceError` on every mobile pull-to-refresh. Added `fetchAllRef = useRef(null)` and assigned `fetchAllRef.current = fetchAll` inside the effect. PTR now calls `fetchAllRef.current?.(true)` safely.
- **Initial skeleton never shows** — `loadingItems` was initialised to `false`, so on first render before the fetch effect ran, the skeleton was hidden and the "Fetching articles…" empty state flashed immediately. Changed initial state to `true` so the skeleton shows from the very first render, disappearing only once real items arrive.

---

## [1.13.3] — 2026-03-19

### Fixed
- **Card view blank / items not rendering (critical)** — `SwipeRow` uses a render-prop pattern: `children` is a function that receives `{ swiped, close }`. On desktop (`isMobile=false`) it was returning `<>{children}</>` — passing the function as JSX rather than calling it, so both `CardItem` and `ListItem` rendered `undefined` on desktop. Fixed: desktop path now calls `children({ swiped: false, close: () => {} })` just like the mobile path does.
- **Card skeleton shows list rows during load** — when `viewMode` is `"card"`, the loading state was always rendering `SkeletonRow` (list-style rows). Now correctly renders `SkeletonList` with `viewMode="card"` so the card grid skeleton appears while feeds load.

---

## [1.13.2] — 2026-03-19

### Fixed
- **Left panel feed click doing nothing** — `SourceItem` had `draggable={!!feedId}` on the entire row div. On most browsers, making an element draggable suppresses click events since the browser assumes you might be starting a drag. Fixed by removing `draggable` from the row div entirely and replacing it with a dedicated drag handle (⠿ grip icon) that appears on hover, keeping click and drag completely separate.
- **Sidebar drag-drop missing** — folder rows in the sidebar nav were not wired as drag targets, and feed names inside expanded folders were not draggable. Both now support drag-to-folder: feed names get a drag handle on hover, and folder header rows highlight when a feed is dragged over them.
- **Podcast feeds excluded from feed list** — feeds saved with `type: "podcast"` were filtered out by `feeds.filter(f => f.type === "rss")`. Fixed to include both `"rss"` and `"podcast"` types.

### Added
- **Podcast URL detection** — new `isPodcastUrl()` in fetchers detects podcast-specific domains (Buzzsprout, Transistor, Anchor, Libsyn, Megaphone, Art19, Apple Podcasts, etc). `detectInputType()` now returns `"podcast"` for these URLs.
- **Podcast type in Add modal** — URLs detected as podcasts show a 🎙️ "Podcast Feed" type pill with "Episodes will appear in your inbox with a play button" description. Saved as `type: "rss"` internally since podcast feeds are RSS with audio enclosures. Nickname field shown for podcast URLs same as RSS.

---


## [1.13.1] — 2026-03-19

### Fixed
- **Feeds not showing on desktop (v1.12.0 regression)** — `pullRef` (used by pull-to-refresh) was declared but never attached to a DOM element, so `pullRef.current` was always `null`. `handlePTRStart` called `el.scrollTop` on null, throwing a TypeError that crashed the article list render on desktop. Fixed by attaching both `listRef` and `pullRef` to the article list scroll container via a combined callback ref, and guarding `scrollTop` with `|| 0`.
- **Mobile toolbar buttons squishing feed title** — the title area had `flexShrink:0` which prevented it from yielding space to the action buttons. Changed to `flexShrink:1` with `minWidth:0` and `overflow:hidden` so the title truncates gracefully instead of pushing buttons off-screen.

### Changed
- **Feed item title** — list view title increased from 13px to 15px, weight 500→600 for unread. More legible at a glance, makes unread items stand out clearly.
- **Sidebar width** — expanded state reduced from 220px to 200px. Slightly more compact, gives the article list more room.
- **Smart feed text indent** — feed names in the Smart Feeds section now have 4px left padding, creating a subtle visual indent relative to the "Smart Feeds" section heading above.

---


## [1.13.0] — 2026-03-19

### Fixed
- **Feeds not showing (v1.12.0 regression)** — two causes: (1) `normaliseUrl` was overwriting `item.url` with the normalised version, breaking `readUrls` Set matching since it stores original URLs. Fixed to use normalised URL only as the dedup Map key, keeping the original on the item. (2) Podcast `onClick` handler checked `item.isPodcast` without also checking `item.audioUrl`, so non-podcast articles that had a truthy `isPodcast` from a parse edge case wouldn't open the reader. Fixed to require both `isPodcast && item.audioUrl`.

### Added
- **Sidebar Smart Feeds revamp** — text left, colour dot right, pencil ✎ edit icon appears on hover. Cleaner and more consistent with macOS/iOS sidebar conventions.
- **Sidebar Folders revamp** — same layout: folder name + count left, colour square right, pencil ✎ edit icon on hover. Chevron ▶ for expand/collapse stays at far left. Feed names shown indented when folder is open.
- **Extra spacing** between the logo/toggle row and the main nav items. Breathing room makes the sidebar feel less dense.
- **Edit icon** added to `Icons` object in Sidebar (SVG pencil, 11px).

### Changed
- Smart feed and folder items no longer rely on invisible `···` overflow menus — the edit icon is always reachable on hover, more discoverable.

---


## [1.12.0] — 2026-03-19

### Added
- **Podcast mini-player** — sticky audio bar at the bottom of the screen. Podcast episodes detected via RSS `<enclosure>` audio tags get a ▶ play button in the feed list. Player has play/pause, -15s / +30s skip, playback speed (1×/1.25×/1.5×/2×), scrubbing progress bar, episode art, title, source, and elapsed/total time. Player persists across page navigation. Clicking a podcast item in the list opens the player instead of the article reader.
- **Duration badge** — podcast episodes show their duration (e.g. ▶ 45:32) in the article list row instead of reading time.
- **Client-side live search across unread** — typing in the search bar now instantly filters the in-memory article list (title, description, source, author) as you type, with no DB round-trip. Works across all filterModes including unread and today. Results update in real time.
- **Podcast fields in parser** — `audioUrl`, `audioDuration`, `isPodcast` now populated on all RSS items with audio enclosures (from v1.11.4, now surfaced in UI).

### Changed
- **Sidebar nav icons** — increased from 15px to 17px. More legible at all sizes.
- **Folder/Smart Feed rows left-aligned** — previously centred the dot icon in the 56px collapsed rail, making it visually disconnected from the nav icons above. Now left-aligned with consistent padding, matching the main nav visual rhythm.
- **Settings page centered** — content is now centred in the right pane (max-width 520px, margin auto). Previously left-aligned which looked unbalanced on wide screens.

---


## [1.11.4] — 2026-03-19

### Added
- **Global ErrorBoundary** — wraps all page content in `App.jsx`. Any uncaught render error now shows a recovery screen ("Something went wrong / Reload app") instead of a blank white page. Individual card failures in Settings are also guarded independently.
- **Database migrations helper** — new card in Settings → Database Migrations. Lists every required `ALTER TABLE` / `CREATE TABLE` statement with a one-click Copy button. Solves the problem of features silently not working because an older schema is missing a column.
- **OPML import progress** — bulk feed import now shows an animated toast at the bottom of the screen: spinner + "Importing feeds… X of Y done" + a progress bar. Dismissed automatically when complete.
- **Podcast fields in RSS parser** — `parseRSSItem` now detects audio enclosures and populates `audioUrl`, `audioDuration`, and `isPodcast: true` on each item. No UI yet (v1.12.0), but the data is ready.

### Fixed
- **Settings page redundant fetches** — `ManageFeedsCard` and `FeedHealthCard` were independently fetching `feeds` and `folders` from Supabase every time Settings was opened, even though App.jsx already has them in state. Both components now accept `feeds`/`folders` as props from `SettingsPage`, which receives them from `App.jsx`. Zero extra network requests on Settings open.
- **`onFeedUpdate` propagation** — renaming a feed or toggling "Always fetch full content" in Manage Feeds now propagates the change back up to `App.feeds` state via `onFeedUpdate` callback, so the sources panel and sidebar update immediately without a reload.

### Changed
- OPML import handler now accepts both a single feed object and an array (for bulk imports from OPMLImport component).

---


## [1.11.3] — 2026-03-19

### Fixed
- **Sidebar collapse toggle** — was positioned `right:-10` on an `overflow:hidden` container, causing it to be clipped mid-render. Moved into the logo row as an inline 22×22 button. No longer floats outside the sidebar bounds.
- **Settings / all secondary tabs blank** — `getReadingStats` crashed when the `read_items` table had no `read_at` column (older schema), which propagated and blanked the entire SettingsPage. Added per-card error guards (`failed` state) so one card failure never crashes the rest. `getReadingStats` now falls back gracefully when `read_at` is missing.
- **Nav completely dead (v1.11.1 regression)** — `import pkg from "../../package.json"` failed in production Vite builds; fixed in v1.11.2. Now uses hardcoded `APP_VERSION` constant.
- **Settings blank (v1.11.1/v1.11.2 regression)** — missing supabase imports (`getFeeds`, `getFolders`, `getReadingStats`, etc.) in SecondaryPages.jsx caused ReferenceError on mount; all imports now present.

### Changed
- **Shortcuts button** — moved back next to the user/settings avatar as a compact `⌘` symbol button (26×26px). Removed the full-width "⌘ Shortcuts" text button.
- **Version number** — increased from 10px/0.5 opacity to 11px/0.7 opacity. More legible.
- **Theme toggle buttons** — reduced height from 30px to 24px. Less visually heavy in the bottom bar.

---


## [1.8.0] — 2025-03-17

### Added
- **Progress bar** — always-visible 3px track at top of ContentViewer. Filled portion uses brand teal gradient. Track is always shown (empty = translucent surface); disappears only when progress is 0.
- **Scroll-to-top FAB** — circular ↑ button appears bottom-left of the article once you've scrolled past 8%. Uses `position: sticky` inside the scroll container so it stays in the viewport corner. Smooth scroll on click. Hover turns it teal.
- **Share fix** — `scrollContainerRef` is now correctly attached to the actual scrollable div (the inner flex container), so `handleScroll` fires on every scroll event. Previously the ref was attached to a non-scrolling wrapper.
- **Floating Aa panel** — font controls moved from a sticky sub-header into a floating card that uses `position: sticky; top: 12px` inside the scroll container. It scrolls with the page initially, then pins to the top of the viewport as you scroll past it. Has a × close button.
- **Folder / group feeds** — new `feed_folders` Supabase table. Sidebar shows a collapsible Folders section between Smart Feeds and the flex spacer. Each folder shows feed count and an expand/collapse chevron. "···" opens FolderModal to rename, recolor, or delete. Ungrouped feeds show directly without a folder.
- **FolderModal** — new component for create/rename/delete with 7 color swatches and keyboard support (Enter to save, Esc to close).
- **Smart feeds feed scoping** — SmartFeedModal now has a "Search scope" row: "All feeds" (default) or "Pick feeds" which opens a checkbox list of your subscribed feeds. Scoped smart feeds only match articles from the selected feeds. Stored as `feed_ids TEXT[]` on the `smart_feeds` table.

### Changed
- `matchesSmartFeed(item, def)` now accepts the full smart feed definition object and checks `feed_ids` before keyword matching
- `addSmartFeed` and `updateSmartFeed` now accept and persist `feed_ids`
- App.jsx loads `folders` and `feeds` from Supabase and passes them to Sidebar and SmartFeedModal
- Run updated `supabase-schema.sql` to add `feed_folders` table and `feed_ids` column to `smart_feeds`

---


## [1.7.0] — 2025-03-17

### Added
- **Auto-refresh feeds** — feeds silently re-fetch every 30 minutes via `setInterval` in InboxPage. A teal banner slides in at the top of the article list showing "↑ N new articles — tap to scroll up". Banner dismisses on tap or via the × button. New article detection uses a `prevItemUrlsRef` Set to diff against previously known URLs. Interval is cleared on component unmount.
- **Reading progress bar** — a 2px teal bar at the top of ContentViewer tracks scroll position (0–100%). Progress is persisted to a new Supabase `reading_progress` table (upsert on `user_id + article_url`) debounced to every 5% change. On re-opening an article, scroll position is restored after content loads.
- **Share button** — "Share" button in ContentViewer toolbar. On mobile uses the native Web Share API sheet (title + URL). On desktop falls back to clipboard copy with "✓ Link copied" feedback. Single handler, 20 lines.
- **RSS auto-discovery** — pasting any website URL into AddModal now silently fetches the page and scans for `<link rel="alternate" type="application/rss+xml">` tags. Shows a spinner while scanning, then a "📡 RSS feed found!" banner with the discovered URL. On submit, uses the discovered feed URL automatically. Falls back to trying common paths (`/feed`, `/rss`, `/atom.xml`) if no `<link>` tag exists.

### Changed
- New Supabase table: `reading_progress` — run the updated `supabase-schema.sql` to add it
- `fetchers.js` exports new `discoverFeed(pageUrl)` function

---


## [1.5.0] — 2025-03-17

### Added
- **OPML Export** — Settings → Data & Export → "↓ Export OPML" downloads all subscribed feeds as a valid OPML 2.0 file, importable into Reeder, NetNewsWire, Feedly, or any RSS reader
- **Bionic Reading mode** — toggle in the `Aa` reader controls panel. Bolds the first ~45% of every word to guide the eye and increase reading speed. Works with highlights simultaneously.
- **Font controls** (`Aa` button in article toolbar):
  - Font size slider: 14–22px, applied via `--reader-font-size` CSS variable
  - Line width: Narrow (520px) / Medium (660px) / Wide (780px), via `--reader-line-width`
  - Font family: Sans (DM Sans) / Serif (Playfair Display), via `--reader-font-family`
  - All preferences persisted to `localStorage`, applied on app boot via `initReaderPrefs()`
- **Highlight export to Markdown** — two locations:
  - "↓ MD" button in ContentViewer toolbar (copies current article highlights)
  - "Copy MD" + "↓ .md" buttons in HighlightsDrawer panel header
  - Format: article title → URL → each highlight as blockquote → note in bold
- **Notes page** — dedicated sidebar nav item (📋 Notes icon) showing all highlights + notes across every article you've read, grouped by article, searchable, filterable to notes-only, with "Copy all as MD" and "↓ .md" export for your entire reading library

### Changed
- `HighlightedText` in ContentViewer now accepts `bionic` prop — when enabled, each word renders as `<strong>first 45%</strong>rest` without breaking highlight overlays
- `HighlightsDrawer` now accepts `articleTitle` and `articleUrl` props for accurate export filenames and Markdown headers
- Reader body area now reads from `--reader-font-size`, `--reader-line-width`, `--reader-font-family` CSS variables instead of hardcoded values

---


## [1.4.2] — 2025-03-17

### Fixed
- **Critical: feeds showing spinning wheels** — Two compounding bugs caused all feeds to load but display nothing:
  1. `fetchRSSFeed` returned the raw cache envelope `{ data, isStale }` when serving from cache, but callers expected `{ title, items }` directly. Fixed by unwrapping `cached.data` before returning.
  2. InboxPage had a broken first-pass cache read using `require ? null : window.__fbCache` — `require` doesn't exist in the browser, so this evaluated to `null` every time and the entire cache population block silently failed.
- Rewrote the `fetchAll` loop in InboxPage — removed the duplicated broken cache logic (cache is already handled inside `fetchRSSFeed`), simplified to a clean `Promise.allSettled` that merges items as each feed resolves.
- Added guard: feeds with zero items after fetch now show an error rather than silently contributing nothing.

### Added
- Full CHANGELOG history retroactively documented for all versions (v1.0.0–v1.4.1)

---

## [1.4.1] — 2025-03-17

### Fixed
- **Critical: Vite build failure** — `summarizeContent` in `fetchers.js` had a stray `import` statement inside the function body (a JS syntax error caught by Vite's import analysis). Caused by a botched automated sed script that converted dynamic `await import()` calls to static imports but left orphaned lines inside the function body. Rewrote the function cleanly.

---

## [1.4.0] — 2025-03-17

### Added
- **Skeleton loading screens** — replaced the centered spinner with shimmer-pulse skeleton rows (list) and skeleton cards (card view) that match the current view mode and card size. Staggered fade-in animation on each item.
- **Staggered item animations** — list and card items animate in with `fadeInUp` (8px, fade) with 20ms staggered delay per item, capped at 240ms.
- Landing page at `landing/index.html` — full production sales page with app mockup, feature grid, testimonials, pricing tiers, CTA band, footer.

### Fixed
- Toolbar spacing — unified to `height: 52px`, `gap: 8px`, `padding: 0 14px`. View toggle and size toggle grouped with consistent `borderRadius: 8`, `padding: 3px`.
- View toggle and size toggle now sit in a single flex group (gap: 4) for visual coherence.

### Performance
- `Promise.any` proxy race — both `corsproxy.io` and `allorigins.win` race simultaneously from the start (previously had a 2s delay before starting fallback). Typical fetch time: 4–6s → 1–2s.
- Static imports for `getCachedFeed`, `setCachedFeed`, `getAnthropicKey` — removed dynamic `await import()` on every call which forced module re-evaluation each time.
- Timeout reduced from 7s to 6s.

---

## [1.3.2] — 2025-03-16

### Fixed
- Smart buckets showing black page — `smartFeedDef` was used inside `InboxPage` but was never declared in the component's props. Fixed by adding `smartFeedDef = null` to the function signature.
- S/M/L size toggle was only showing in card view (wrapped in `viewMode === "card"` condition). Removed condition — toggle always visible.
- List view `FeedItem` was not receiving `cardSize` prop — added it.
- List item now responds to `cardSize`:
  - S: 36×36px thumbnail, 12px title, 7px row padding
  - M: 60×44px thumbnail, 13px title, 10px row padding (default)
  - L: 96×64px thumbnail, 14px 2-line title, 14px row padding

---

## [1.3.1] — 2025-03-16

### Fixed
- **Critical: `smartFeeds is not defined` crash** — React's Rules of Hooks requires all `useState`/`useEffect` calls to appear before any conditional returns. The automated patch in v1.3.0 injected `smartFeeds` state declarations after the `if (user === undefined)` early return guard, causing the crash. Rewrote `AppShell` with all hooks unconditionally at the top.

---

## [1.3.0] — 2025-03-16

### Added
- **Smart Feeds** — keyword-based virtual feeds in the sidebar
  - Create buckets with name + multiple keywords + color dot
  - Articles matching any keyword auto-collected across all feeds (client-side filter)
  - Edit/delete via `···` menu in sidebar
  - Supabase `smart_feeds` table with RLS policies
- **Card sizes S / M / L** — segmented toggle when in card view
  - S: 180px min-width grid, 16/12 image ratio, 2-line title, no description
  - M: 260px, 16/9, 3-line title, 2-line description (default)
  - L: 340px, 16/7 cinematic, 4-line title, 4-line description
  - Preference persisted to `localStorage`

### Fixed
- Feedbox logo now theme-aware — white on dark mode (`brightness(10) saturate(0)`), teal-tinted on light mode (CSS filter chain)
- Sidebar nav spacing tightened — consistent `padding: 7px 10px`, `gap: 1px` between items, `borderRadius: 7`

### Changed
- Source panel hidden when viewing a Smart Feed (not relevant)
- View toggle buttons show tooltip labels

---

## [1.2.1] — 2025-03-16

### Added
- **OPML Import** — `↑` button in Sources column header
  - Parses flat and folder-organized OPML files
  - Preview list with checkboxes, select/deselect all, folder grouping by source reader
  - Per-feed progress bar during bulk import
  - Export instructions for Reeder, NetNewsWire, Feedly, Inoreader

### Fixed
- Feedbox logo path changed from relative `feedbox-logo.png` to `{import.meta.env.BASE_URL}feedbox-logo.png` — the relative path broke inside React components when not at the site root
- Logo light-mode filter improved for better rendering on light sidebar background

---

## [1.2.0] — 2025-03-16

### Added
- **Full-text auto-fetch** — after initial RSS fetch, if `bodyText` is under 300 characters (truncated feed), ContentViewer silently re-fetches the full article URL. Upgrades content only if the second fetch returns more text.
- **Search bar** in toolbar — debounced 280ms, searches `history` + `saved` tables
  - Queries ≥3 chars use Postgres full-text search (`websearch` mode)
  - Short queries fall back to `ilike`
  - Results show favicon, title with match highlighted in teal, source, relative date
  - Click result opens article in ContentViewer
- Supabase migration: `search_vector` tsvector columns + GIN indexes on `history` and `saved`

### Changed
- Keyboard shortcuts moved from sidebar inline list to `?` popover button next to user avatar
- Feedbox logo repositioned inside `<nav>` block, sitting flush above Inbox button

---

## [1.1.1] — 2025-03-16

### Changed
- Keyboard shortcut hint block removed from sidebar body
- New `?` button next to user avatar opens a fixed-position shortcuts popover (7 shortcuts in `<kbd>` style, outside-click dismiss)

---

## [1.1.0] — 2025-03-16

### Removed
- **TTS (Text-to-Speech) removed entirely** — `TTSPlayer.jsx` deleted, all word-span TTS infrastructure removed from `ContentViewer`, TTS settings card removed from Settings, `speechSynthesis` voice detection removed, CSS TTS classes removed

### Added
- **Unread view** — dedicated sidebar nav item (between Inbox and Today) showing only unread articles across all feeds, no toggle needed
- SVG icons throughout sidebar — Inbox, Today, Unread, ReadLater, History, Settings, Sun, Moon (replaced emoji labels)
- RSS-inspired favicon — teal radiating arcs on charcoal background
- `deploy.sh` — one-command deploy script with patch/minor/major version bumping, auto CHANGELOG entry from git log, build verification, commit + tag + push
- `sync.sh` — applies a zip from a Claude session to the local repo via rsync, preserving `.git/` and `.env.local`
- `CHANGELOG.md` — version tracking established

### Changed
- Version tracking: zip filenames and in-app Settings version match semver
- `v1.1.0` shown in Settings → About

---

## [1.0.0] — 2025-03-16

### Added
- Initial release — RSS reader with GitHub OAuth + Supabase backend
- Inbox, Today, Unread, Read Later, History, Settings pages
- Three-column desktop layout: Sidebar → Sources → Article list → Reader
- Card view and list view with toggle (persisted to `localStorage`)
- Article full-text reader — fetches article body with scored container selector
- YouTube embed support with iframe player
- AI summaries via Claude Haiku (Anthropic API)
- Highlights (4 colors) + Kindle-style notes
- Tags per article with autocomplete from existing tags
- Unread tracking — mark read/unread, per-feed unread counts in sidebar
- Read Later queue
- Reading history persisted to Supabase
- Keyboard shortcuts: J/K navigate, O open, R read/unread, L read later, S save, A add, Esc close
- CORS proxy with dual-proxy race (corsproxy.io + allorigins.win)
- localStorage cache for feeds (30 min fresh TTL, 4h stale)
- Feedbox branding — teal `#65D5C4` / charcoal `#2F373B` / gold `#AA8439` palette
- Feedbox logo with light/dark mode CSS filter adaptation
- Deployed to `rss.brainbits.us` via GitHub Pages + custom CNAME
- `DEPLOY.md` with full step-by-step setup guide
