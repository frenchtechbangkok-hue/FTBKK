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
 * Whether something arrived for the team's alerts (lib/alerts-send.ts) since the oldest alert of
 * a phone or of someone's gathered email: one small query, like somethingDue. Every run of the
 * job moves all the marks to now, so this stays false until something new arrives. False before
 * the tables exist (migrations 0058, 0059).
 */
export async function alertsDue(now: Date, db: D1Database = env.DB) {
  const t = Math.floor(now.getTime() / 1000);
  try {
    const row = await db
      .prepare(
        `WITH m AS (SELECT MIN(t) AS t FROM (
           SELECT COALESCE(notified_until, created_at) AS t FROM app_devices
             WHERE push_token IS NOT NULL
           UNION ALL SELECT COALESCE(emailed_until, updated_at) FROM alert_prefs))
         SELECT EXISTS (SELECT 1 FROM members, m WHERE status = 'active' AND reviewed_at IS NULL
                        AND confirmed_at > m.t)
           OR EXISTS (SELECT 1 FROM submissions, m WHERE status = 'new' AND created_at > m.t)
           OR EXISTS (SELECT 1 FROM organisations, m WHERE status = 'pending' AND submitted_at > m.t)
           OR EXISTS (SELECT 1 FROM org_changes, m WHERE status = 'pending' AND created_at > m.t)
           OR EXISTS (SELECT 1 FROM claims, m WHERE status = 'pending' AND created_at > m.t)
           OR EXISTS (SELECT 1 FROM membership_applications, m WHERE status = 'pending'
                      AND created_at > m.t)
           OR EXISTS (SELECT 1 FROM posts, m WHERE status = 'published' AND published_at > m.t
                      AND published_at <= ?1)
         AS due`,
      )
      .bind(t)
      .first<{ due: number }>();
    return !!row?.due;
  } catch {
    return false;
  }
}

/** Whether a source is due or an event page waits to be read (one small query, like somethingDue). */
export async function agendaDue(now: Date, db: D1Database = env.DB) {
  const t = Math.floor(now.getTime() / 1000);
  try {
    const row = await db
      .prepare(
        `SELECT EXISTS (SELECT 1 FROM agenda_sources WHERE status = 'active' AND next_check_at <= ?1)
             OR EXISTS (SELECT 1 FROM agenda_events WHERE status = 'pending')
             OR EXISTS (SELECT 1 FROM agenda_events WHERE status = 'published'
               AND image_url IS NOT NULL AND image_key IS NULL AND image_attempts < 3)
             OR EXISTS (SELECT 1 FROM agenda_events WHERE status IN ('review', 'published')
               AND admin_edited = 0 AND next_check_at <= ?1)
             OR EXISTS (SELECT 1 FROM agenda_events WHERE status IN ('review', 'published')
               AND admin_edited = 0 AND judged_at IS NULL) AS due`,
      )
      .bind(t)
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
  const push = await alertsDue(now);
  // Tech agenda: a source to read or an event page waiting (lib/agenda-run.ts).
  const agenda = await agendaDue(now);
  if (!due && !push && !agenda) return false;
  const { cronJobs } = await import('./cron-jobs');
  const jobs = cronJobs(now, dailyRun, { scheduled: due, push, agenda });
  let sentNewsletter = false;
  for (const [name, job] of jobs) {
    try {
      const result = await job();
      if (name === 'newsletters' && result && Object.keys(result).length) sentNewsletter = true;
      // An event went live on the Tech agenda: its pages are built again.
      if (name === 'tech-agenda' && (result as { published?: boolean })?.published)
        sentNewsletter = true;
      console.log(`[cron] ${name}`, JSON.stringify(result));
    } catch (e) {
      console.error(`[cron] ${name} failed`, e);
    }
  }
  return sentNewsletter;
}
