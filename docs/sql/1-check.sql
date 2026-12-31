-- Read-only. Paste into the Supabase SQL editor before changing anything.
select jsonb_pretty(jsonb_build_object(
  'flagged_accounts', (select jsonb_agg(jsonb_build_object(
      'email', email,
      'user_set', jsonb_build_object('admin', raw_user_meta_data->'is_admin', 'plan', raw_user_meta_data->'plan'),
      'server_set', jsonb_build_object('admin', raw_app_meta_data->'is_admin', 'plan', raw_app_meta_data->'plan')))
    from auth.users
    where raw_user_meta_data ?| array['is_admin','plan'] or raw_app_meta_data ?| array['is_admin','plan']),
  'users', (select count(*) from auth.users),
  'policies', (select jsonb_agg(jsonb_build_object('table', tablename, 'name', policyname, 'cmd', cmd, 'using', qual, 'check', with_check))
    from pg_policies where schemaname = 'public'),
  'tables', (select jsonb_agg(tablename) from pg_tables where schemaname = 'public'),
  'secrets_updated', (select jsonb_agg(jsonb_build_object('key', key, 'at', updated_at)) from app_secrets)
));
