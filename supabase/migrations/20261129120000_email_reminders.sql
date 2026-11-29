-- Opt-in reminder emails (day 2 and day 7 after signup). Nothing is sent unless
-- the member turns this on; every email carries a one-click unsubscribe link.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS email_reminders BOOLEAN,
  ADD COLUMN IF NOT EXISTS email_reminders_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS email_unsub_token UUID NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS email_lifecycle_sent TEXT[] NOT NULL DEFAULT '{}';

CREATE UNIQUE INDEX IF NOT EXISTS profiles_email_unsub_token_key ON public.profiles (email_unsub_token);

-- Members choose; only the server records what was sent and owns the token.
GRANT UPDATE (email_reminders, email_reminders_at) ON public.profiles TO authenticated;

-- Daily at 07:00 UTC (10:00 in Turkey, 08:00 in Spain).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'send-lifecycle-email') THEN
    PERFORM cron.unschedule('send-lifecycle-email');
  END IF;
END $$;

SELECT cron.schedule(
  'send-lifecycle-email',
  '0 7 * * *',
  $job$
  SELECT net.http_post(
    url := 'https://ildknnvlhpipzakiadys.supabase.co/functions/v1/send-lifecycle-email',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'push_cron_secret')
    ),
    body := '{}'::jsonb
  );
  $job$
);
