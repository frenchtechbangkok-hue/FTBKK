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
import { pushEventsToday, pushNewToReview } from './app-push';

type Job = [string, () => Promise<unknown>];

/**
 * The jobs of a run: those due every 5 minutes (when something is scheduled), the phone app's
 * "New to review" notifications (when something new arrived), plus the daily ones at 09:00
 * Bangkok.
 */
export function cronJobs(
  now: Date,
  dailyRun: boolean,
  due: { scheduled: boolean; push: boolean } = { scheduled: true, push: true },
): Job[] {
  const often: Job[] = due.scheduled
    ? [
        ['social-posts', () => runSocialPosts(now)],
        ['newsletters', () => runNewsletters(now)],
        // Emails to an event's registrants scheduled from its "Email registrants" page or event form.
        ['event-emails', () => runScheduledEventEmails(now)],
      ]
    : [];
  if (due.push) often.push(['app-push', () => pushNewToReview(now)]);
  const daily: Job[] = [
    ['event-reminders', () => sendEventReminders(now)],
    // The team's day-before email: key figures, notes and the check-in link (once per event).
    ['event-team-email', () => sendEventEveEmails(now)],
    ['event-feedback', () => sendFeedbackRequests(now)],
    ['directory', () => runDirectoryJobs(now)],
    // Its own job, so a failing directory step never holds back the Monday summary.
    ['weekly-summary', async () => (isMonday(now) ? sendWeeklySummary(now) : 'not Monday')],
    // Yearly reconfirmation, only once membership is open (emails must reach everyone).
    [
      'member-renewals',
      async () => ((await getSettings()).memberSignupOpen ? runMemberRenewals(now) : 'off'),
    ],
    ['backup', () => weeklyBackup(now)],
    // HTML of texts edited long ago (lib/markdown-cache.ts).
    ['markdown-cache', () => pruneMarkdownCache()],
    // The phone app's "Event today" notification.
    ['app-push-events', () => pushEventsToday(now)],
  ];
  return dailyRun ? [...often, ...daily] : often;
}
