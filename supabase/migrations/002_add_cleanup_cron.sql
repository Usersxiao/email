-- Migration 002: Add pg_cron cleanup job (database-level TTL enforcement)
--
-- Prerequisites:
--   1. Enable pg_cron extension in Supabase Dashboard → Database → Extensions → pg_cron
--   2. Then run this migration in the SQL Editor
--
-- This creates a cron job that runs every minute and deletes emails (+ cascade to
-- attachments rows) older than 60 seconds directly in the database.
-- NOTE: pg_cron only deletes DB rows. Storage files are cleaned up by the
-- application-level cleanup (webhook lazy cleanup + Vercel cron endpoint).

SELECT cron.schedule(
    'cleanup-expired-emails',       -- job name (unique)
    '* * * * *',                    -- every minute
    $$
      DELETE FROM public.emails
      WHERE received_at < now() - interval '60 seconds';
    $$
);

-- To change TTL: unschedule and re-schedule with a different interval
-- SELECT cron.unschedule('cleanup-expired-emails');

-- To view scheduled jobs:
-- SELECT * FROM cron.job;

-- To view job run history:
-- SELECT * FROM cron.job_run_details ORDER BY start_time DESC LIMIT 20;
