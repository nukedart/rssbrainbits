# Security rollout

Nothing here has been run. Do the steps in order. The repository is public, so
**do not push the branch until steps 1–4 are done**: the commit explains the holes.

## 0. Before you start
- Take a database backup (Supabase dashboard → Database → Backups).
- Find your project ref (dashboard → Project Settings).

## 1. Look before changing (SQL editor, read-only)
```sql
-- Anyone who gave themselves admin or a plan the old way
SELECT email, created_at, raw_user_meta_data->>'is_admin' AS admin,
       raw_user_meta_data->>'plan' AS user_plan, raw_app_meta_data->>'plan' AS app_plan
FROM auth.users WHERE raw_user_meta_data ?| array['is_admin','plan'];

-- Every policy. Note any that mention user_metadata and are not replaced by the migration.
SELECT tablename, policyname, qual, with_check FROM pg_policies WHERE schemaname = 'public';

-- Has anyone changed AI settings or stored keys?
SELECT * FROM app_config;
SELECT key, updated_at FROM app_secrets;
```
An admin or plan you don't recognise means the hole was used. Treat the stored
AI keys and the user email list as exposed.

## 2. Rotate the AI keys
Create new Anthropic and OpenAI keys and revoke the old ones. Don't save the new
ones until step 4 is done.

## 3. Apply the migration
Paste all of `supabase/migrations/20261228000001_security_hardening.sql` into the
SQL editor and run it. If it errors, nothing is applied; stop there. Then:
```sql
-- You: admin, and Pro so the free limits don't apply to you
UPDATE auth.users SET raw_app_meta_data = raw_app_meta_data || '{"is_admin": true, "plan": "pro"}'
WHERE email = 'your@email.com';

-- Each other genuine Pro account from step 1 (check against Stripe)
UPDATE auth.users SET raw_app_meta_data = raw_app_meta_data || '{"plan": "pro"}'
WHERE email = 'customer@example.com';
```
Sign out and back in. Until step 5, the old app's AI usage counter still works.

## 4. Deploy the Edge Functions
```bash
git checkout security/hardening
supabase functions deploy summarize --no-verify-jwt --project-ref <ref>
supabase functions deploy stripe-webhook --no-verify-jwt --project-ref <ref>
supabase functions deploy admin-stats create-checkout create-portal-session --project-ref <ref>
```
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
- Stripe dashboard → Webhooks: resend a recent event and expect 200.
- Reload the app on your iPhone and repeat the first check.
