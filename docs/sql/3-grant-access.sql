-- Run after the migration. Replace the addresses first.
-- You: admin, and Pro so the free limits don't apply to you.
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"is_admin": true, "plan": "pro"}'
where email = 'your@email.com';

-- Each genuine paying customer (check the list in Stripe, not only the database).
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"plan": "pro"}'
where email in ('customer@example.com');

-- Confirm: only the accounts you expect.
select email, raw_app_meta_data->>'is_admin' as admin, raw_app_meta_data->>'plan' as plan
from auth.users where raw_app_meta_data ?| array['is_admin','plan'];
