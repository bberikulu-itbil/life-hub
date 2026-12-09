-- Server-side agent scheduler. Store the same value in:
--   Supabase Edge Function secret: HUB_SCHEDULER_SECRET
--   Supabase Vault secret: hub_scheduler_secret
-- Then this job invokes the assistant every five minutes, even when no browser is open.
create extension if not exists pg_cron with schema extensions;
create extension if not exists pg_net with schema extensions;

do $$
begin
  perform cron.unschedule('hub-agent-scheduler');
exception when others then
  null;
end $$;

select cron.schedule(
  'hub-agent-scheduler',
  '*/5 * * * *',
  $job$
    select net.http_post(
      url := 'https://lcmnkcpkbkrktediyvpo.supabase.co/functions/v1/assistant',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-hub-scheduler-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'hub_scheduler_secret')
      ),
      body := '{"action":"scheduled_agents"}'::jsonb,
      timeout_milliseconds := 120000
    ) as request_id;
  $job$
);
