// The cron's jobs, loaded by runScheduled (lib/cron.ts) only when a run has something to do: they
// bring in the email, newsletter and social media code.
import { runDirectoryJobs } from './cron-directory';
import { isMonday, sendWeeklySummary } from './weekly-summary';
import { sendEventReminders, sendFeedbackRequests, weeklyBackup } from './cron-events';
import { runMemberRenewals } from './members';
import { getSettings } from './settings';
import { sendEventEveEmails } from './event-eve';
import { runSocialPosts } from './social';
import { runNewsletters } from './newsletters';
import { runScheduledEventEmails } from './event-email-send';
import { pruneMarkdownCache } from './markdown-cache';
import { runAgenda } from './agenda-run';
import { alertEventsToday, pushWeeklySummary, runNewAlerts } from './alerts-send';

type Job = [string, () => Promise<unknown>];

/**
 * The jobs of a run: those due every 5 minutes (when something is scheduled), the team's alerts
 * of what arrived (push and gathered emails, when something new arrived), plus the daily ones at
 * 09:00 Bangkok.
 */
export function cronJobs(
  now: Date,
  dailyRun: boolean,
  due: { scheduled: boolean; push: boolean; agenda?: boolean } = { scheduled: true, push: true },
): Job[] {
  const often: Job[] = due.scheduled
    ? [
        ['social-posts', () => runSocialPosts(now)],
        ['newsletters', () => runNewsletters(now)],
        // Emails to an event's registrants scheduled from its "Email registrants" page or event form.
        ['event-emails', () => runScheduledEventEmails(now)],
      ]
    : [];
  if (due.push) often.push(['alerts', () => runNewAlerts(now)]);
  // Tech agenda: up to two sources and three event pages per run, until nothing is due.
  if (due.agenda) often.push(['tech-agenda', () => runAgenda(now)]);
  const daily: Job[] = [
    ['event-reminders', () => sendEventReminders(now)],
    // The team's day-before email: key figures, notes and the check-in link (once per event).
    ['event-team-email', () => sendEventEveEmails(now)],
    ['event-feedback', () => sendFeedbackRequests(now)],
    ['directory', () => runDirectoryJobs(now)],
    // Its own job, so a failing directory step never holds back the Monday summary.
    ['weekly-summary', async () => (isMonday(now) ? sendWeeklySummary(now) : 'not Monday')],
    ['weekly-summary-push', async () => (isMonday(now) ? pushWeeklySummary(now) : 'not Monday')],
    // Yearly reconfirmation, only once membership is open (emails must reach everyone).
    [
      'member-renewals',
      async () => ((await getSettings()).memberSignupOpen ? runMemberRenewals(now) : 'off'),
    ],
    ['backup', () => weeklyBackup(now)],
    // HTML of texts edited long ago (lib/markdown-cache.ts).
    ['markdown-cache', () => pruneMarkdownCache()],
    // "Event today", by push and/or email as each admin chose.
    ['event-today', () => alertEventsToday(now)],
  ];
  return dailyRun ? [...often, ...daily] : often;
}
