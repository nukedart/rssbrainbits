# Security rollout

Nothing here has been run. Do the steps in order. The repository is public, so
**do not push the branch until steps 1–4 are done**: the commit explains the holes.

## 0. Back up
The project lists no automatic backups. With Docker running, and the "Session pooler"
connection string from the dashboard's Connect button:
```bash
supabase db dump --db-url '<connection-string>' -f ~/feedbox-schema.sql
supabase db dump --db-url '<connection-string>' --data-only -f ~/feedbox-data.sql
```
Keep both files outside this repository.

## 1. Look before changing
Run `docs/sql/1-check.sql` in the SQL editor (read-only). An admin or plan you don't
recognise means the hole was used: treat the stored AI keys and the user email list
as exposed.

## 2. Rotate the AI keys
Create new Anthropic and OpenAI keys and revoke the old ones. Don't save the new
ones until step 4 is done.

## 3. Apply the database changes (SQL editor, in this order)
1. `supabase/migrations/20261103000001_client_errors.sql` (safe to re-run).
2. `supabase/migrations/20261228000001_security_hardening.sql`. If it errors, stop there.
3. `docs/sql/3-grant-access.sql`, with your address and real customers filled in.

Sign out and back in. Until step 5, the old app's AI usage counter still works.

## 4. Deploy the Edge Functions
```bash
git checkout security/hardening
supabase functions deploy summarize --no-verify-jwt --project-ref nmkwbsmdskqqgzsdxray
supabase functions deploy stripe-webhook --no-verify-jwt --project-ref nmkwbsmdskqqgzsdxray
supabase functions deploy admin-stats --no-verify-jwt --project-ref nmkwbsmdskqqgzsdxray
supabase functions deploy delete-account create-checkout create-portal-session --project-ref nmkwbsmdskqqgzsdxray
```
The live `stripe-webhook` currently requires a login token, which Stripe does not send,
so past payment events have probably been rejected. The command above fixes that.
Check Stripe for customers who paid but were never marked Pro.

Now save the new AI keys (Admin panel, `supabase secrets set`, and
`npx wrangler secret put` for the Worker).

## 5. Release the web app
Check first that the GitHub secret `VITE_PROXY_URL` is set. Without it the app
keeps using the public proxies.
```bash
git checkout main && git merge --ff-only security/hardening
npm ci && npm run deploy
```
Needs Node 22.19 or newer locally. Watch the GitHub Actions run go green.

## 6. Deploy the Worker (after the web app, never before)
```bash
cd cloudflare-worker
npx wrangler secret list      # must show SUPABASE_URL and SUPABASE_ANON_KEY
npx wrangler deploy
```
Without those two secrets every feed fails to load. Undo with `npx wrangler rollback`.

## 7. Check it worked
- Signed in: refresh feeds, open an article, summarize it, save and unsave it.
- `curl -i -H 'Origin: https://rss.brainbits.us' '<worker-url>?url=https://example.com'` returns 401.
- With a free test account: an 11th feed is refused.
- In that account's browser console, `supabase.auth.updateUser({ data: { is_admin: true } })`
  must not open the admin panel or make `app_secrets` readable.
- With a throwaway account: Settings → delete account, then confirm it cannot sign in.
- Stripe dashboard → Webhooks: resend a recent event and expect 200.
- Reload the app on your iPhone and repeat the first check.
