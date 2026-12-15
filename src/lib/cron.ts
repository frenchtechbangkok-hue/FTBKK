import { env } from 'cloudflare:workers';

/** The daily jobs run at 02:00 UTC = 09:00 Asia/Bangkok. */
export const DAILY_HOUR_UTC = 2;

/** Minutes between two cron runs (the cron in wrangler.jsonc fires every 5 minutes). */
export const CRON_EVERY_MINUTES = 5;

/** Whether this run is the one that does the daily jobs (the first run of 02:00 UTC). */
export const isDailyRun = (now: Date) =>
  now.getUTCHours() === DAILY_HOUR_UTC && now.getUTCMinutes() < CRON_EVERY_MINUTES;

/**
 * Whether a newsletter, social media post or scheduled event email is waiting: one small query
 * instead of the three jobs' own, so the 287 runs a day with nothing to send stay at a fraction of
 * a millisecond of CPU (the Workers Free plan allows 10 ms per cron run).
 */
export async function somethingDue(now: Date, db: D1Database = env.DB) {
  const t = Math.floor(now.getTime() / 1000);
  const row = await db
    .prepare(
      `SELECT EXISTS (SELECT 1 FROM social_posts WHERE status = 'scheduled' AND scheduled_at <= ?1)
          OR EXISTS (SELECT 1 FROM newsletters
                     WHERE (status = 'scheduled' AND scheduled_at <= ?1) OR status = 'sending')
          OR EXISTS (SELECT 1 FROM event_emails WHERE status = 'scheduled' AND send_at <= ?1)
        AS due`,
    )
    .bind(t)
    .first<{ due: number }>();
  return !!row?.due;
}

/**
 * Whether a phone with the app's "New to review" notifications on has something new since its
 * last notification (lib/app-push.ts): one small query, like somethingDue. False before the app's
 * tables exist (migration 0058).
 */
export async function appPushDue(db: D1Database = env.DB) {
  try {
    const row = await db
      .prepare(
        `SELECT EXISTS (SELECT 1 FROM app_devices d
           WHERE d.push_token IS NOT NULL AND d.notify_waiting = 1 AND (
             EXISTS (SELECT 1 FROM members WHERE status = 'active' AND reviewed_at IS NULL
                     AND confirmed_at > d.notified_until)
             OR EXISTS (SELECT 1 FROM submissions WHERE status = 'new' AND created_at > d.notified_until)
             OR EXISTS (SELECT 1 FROM organisations WHERE status = 'pending'
                        AND submitted_at > d.notified_until)
             OR EXISTS (SELECT 1 FROM org_changes WHERE status = 'pending'
                        AND created_at > d.notified_until)
             OR EXISTS (SELECT 1 FROM claims WHERE status = 'pending' AND created_at > d.notified_until)
             OR EXISTS (SELECT 1 FROM membership_applications WHERE status = 'pending'
                        AND created_at > d.notified_until)
           )) AS due`,
      )
      .first<{ due: number }>();
    return !!row?.due;
  } catch {
    return false;
  }
}

/**
 * Scheduled jobs. The cron fires every 5 minutes (wrangler.jsonc): newsletters and social media
 * posts and scheduled emails to an event's registrants go out at their time, the rest once a day at 09:00 Bangkok. Each job is isolated so one
 * failure doesn't stop the others. Returns whether a newsletter was sent (its web version and
 * the newsletter pages change), so the edge cache is cleared (src/worker.ts).
 */
export async function runScheduled(_env: Env, now: Date): Promise<boolean> {
  const dailyRun = isDailyRun(now);
  // Most runs have nothing to do: one query decides, the jobs and their logs are skipped.
  const due = dailyRun || (await somethingDue(now));
  const push = await appPushDue();
  if (!due && !push) return false;
  const { cronJobs } = await import('./cron-jobs');
  const jobs = cronJobs(now, dailyRun, { scheduled: due, push });
  let sentNewsletter = false;
  for (const [name, job] of jobs) {
    try {
      const result = await job();
      if (name === 'newsletters' && result && Object.keys(result).length) sentNewsletter = true;
      console.log(`[cron] ${name}`, JSON.stringify(result));
    } catch (e) {
      console.error(`[cron] ${name} failed`, e);
    }
  }
  return sentNewsletter;
}
