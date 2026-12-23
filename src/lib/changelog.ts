/**
 * History > Change history: one entry per merged pull request, newest first. Each merge is a new
 * version of the site. Since November 2026 versions read YY.MM.XX: year, month, then the release
 * number within that month (26.11.01 is the first of November 2026). Older ones keep their
 * "1.N" (1.0 was the first full site). Every change adds its own entry at the top, in plain words for the team: what changes for
 * visitors or admins, not how it is built. test/changelog.test.ts checks the order.
 */
export interface Release {
  /** "YY.MM.XX" (XX counts the releases of that month, from 01); "1.N" before November 2026. */
  version: string;
  /** Merge day, Bangkok time (YYYY-MM-DD). */
  date: string;
  /** Pull request number on GitHub, when the change went through one. */
  pr?: number;
  title: string;
  summary: string;
}

export const REPO_URL = 'https://github.com/frenchtechbangkok-hue/FTBKK';

export const RELEASES: Release[] = [
  {
    version: '26.12.28',
    date: '2026-12-23',
    pr: 179,
    title: 'Phone app: simpler sign-in screen',
    summary:
      'The board app’s sign-in is shorter: your email, then the 6-digit code, which signs you in as soon as it is typed or filled from the email; the website admin address (french-tech-bangkok.com/admin) is shown at the bottom.',
  },
  {
    version: '26.12.27',
    date: '2026-12-22',
    pr: 178,
    title: 'Phone app: Tech agenda, messages with replies, post previews with pictures',
    summary:
      'The board app now has the Tech agenda (Events > Tech agenda: publish, hide or set aside the events found), a Messages tab with the contact-form messages you can answer by email right from the phone (the sending figures moved under it), and blog posts shown as on the blog, pictures included.',
  },
  {
    version: '26.12.26',
    date: '2026-12-16',
    pr: 176,
    title: 'Tech agenda: events abroad filed under Bangkok and empty listings dropped',
    summary:
      'Events from another country filed under Bangkok by their source (".NET Conf Torino"), events known only from a listing site with no organiser, and listing-only events abroad are dropped; every event is judged again and the waiting ones are read again now.',
  },
  {
    version: '26.12.25',
    date: '2026-12-16',
    pr: 175,
    title: 'Tech agenda: fewer wrong prices, less noise, publishes by itself',
    summary:
      'Prices now come only from ticket data or ticket lines of the page and are written one way (no more "$150" on free meetups); academic paper conferences, non-tech events and small events outside Thailand are dropped; the engine publishes what its checks confirm and keeps To review for real doubts.',
  },
  {
    version: '26.12.24',
    date: '2026-12-15',
    pr: 174,
    title: 'Ecosystem: block spam senders when rejecting',
    summary:
      'Each request to review in Ecosystem now has "Spam?" buttons that reject it without an email and block the address or its whole domain, along with their other open requests; blocked senders can no longer submit listings, claims, sign-ups or Tech agenda suggestions, the list is in Ecosystem > Blocked senders (to unblock), and @thereisnomoat.fyi is blocked already.',
  },
  {
    version: '26.12.23',
    date: '2026-12-15',
    pr: 173,
    title: 'Tech agenda: every loaded event checked again on its organiser page',
    summary:
      "The events loaded in December were read again on the organiser's own page: listing-site links replaced by the official one, missing prices and pictures (or logos) added, dates and venues corrected, and three doubtful events moved back to To review.",
  },
  {
    version: '26.12.22',
    date: '2026-12-15',
    pr: 172,
    title: 'Tech agenda: organiser links, better prices and pictures, double check, later updates',
    summary:
      "The Tech agenda now follows listing sites to the organiser's own page, finds prices on ticket pages, falls back to the event's logo when there is no photo, checks the date, venue and price on the page before publishing, and re-reads upcoming events so new details appear even after they are published.",
  },
  {
    version: '26.12.21',
    date: '2026-12-15',
    pr: 171,
    title: 'Tech agenda: a "Get notified" option is not a free ticket',
    summary:
      'When an Eventbrite page lists a $0 "Get notified" option next to paid tickets, the Tech agenda now shows only the paid prices ("Up to US$929.58" or "฿450 – ฿900") instead of a range starting at 0.',
  },
  {
    version: '26.12.20',
    date: '2026-12-15',
    pr: 170,
    title: 'Tech agenda filled: 76 events checked one by one',
    summary:
      'A one-time scouting run checked every upcoming event on its own page (date, venue, price, picture, speakers) and publishes 76 of them on the Tech agenda; two with unclear dates wait in review, and the pictures are copied over by the next runs. Prices now show as on the organiser\'s page, in its own currency, with the full range of tickets ("US$0 – US$929.58").',
  },
  {
    version: '26.12.19',
    pr: 169,
    date: '2026-12-15',
    title: 'Tech agenda: tech events in the region, found every morning',
    summary:
      'A new Tech agenda page under Resources lists tech events run by others in Bangkok, Thailand, Singapore, ASEAN and France, read every morning from over a hundred sources with Workers AI; the team reviews them and manages the sources in Website > Tech agenda.',
  },
  {
    version: '26.12.18',
    date: '2026-12-15',
    pr: 168,
    title: 'The phone app installs without Expo Go',
    summary:
      'Board members get the phone app as its own app, built from Xcode on an iPhone or installed from a download link on Android, instead of opening it in the Expo Go app.',
  },
  {
    version: '26.12.17',
    date: '2026-12-15',
    pr: 167,
    title: 'Each admin chooses their alerts: push, email or both',
    summary:
      "In Settings > My alerts (and in the phone app's Settings) each admin picks, for every alert (new member, listing to validate, contact message, new blog post, weekly summary, event tomorrow, event today), a push notification on their phone, an email, both or none; nothing changes until someone changes their choices.",
  },
  {
    version: '26.12.16',
    date: '2026-12-15',
    pr: 166,
    title: 'A phone app for the board',
    summary:
      'Board members can now approve new members and ecosystem listings, check people in at events by scanning their ticket, publish draft posts and see the emails sent from an iPhone or Android app, with a notification when something new is waiting; Settings > Mobile app says who can sign in.',
  },
  {
    version: '26.12.15',
    date: '2026-12-15',
    pr: 165,
    title: 'Listings to validate move to the top of the weekly summary',
    summary:
      'The team no longer gets an email for each new listing, claim, listing change or company membership application: the Monday weekly summary now starts with everything waiting for you, each listing on its own line with how long it has waited, and a link to where to act on each to-do.',
  },
  {
    version: '26.12.14',
    date: '2026-12-14',
    pr: 164,
    title: 'Automatic fallback to the other email service',
    summary:
      "When the chosen email service fails or is over its limit (such as Resend's free plan), the site now sends through the other one, except for a bad address; Settings > Email delivery has the switch and lists each fallback.",
  },
  {
    version: '26.12.13',
    date: '2026-12-14',
    pr: 163,
    title: 'Thai categories and a named owner for each listing',
    summary:
      'The Get listed form offers three new categories (Thai startups, Thai companies, Thai service providers) and asks for the first name, family name and own email of the person who owns the listing (info@ or contact@ addresses are refused); the name shows in the admin.',
  },
  {
    version: '26.12.12',
    date: '2026-12-11',
    pr: 162,
    title: 'Series links keep working after the first event',
    summary:
      'Once a series has only one event left to register for, its "one registration" page (for example /events/series/ft-exchange) now opens that event instead of a "page not found"; after the last event it opens the latest one.',
  },
  {
    version: '26.12.11',
    date: '2026-12-10',
    pr: 161,
    title: 'Write an event recap with AI',
    summary:
      'Blog posts has a new "Write an event recap with AI" button: pick a past event, say what to highlight and add the recording or its transcript if you have one, and the AI drafts a full recap article with the key insights, recap photos and slide pages, from the event description, speakers, slides, figures and the attendees in totals only (never their names), saved as a draft for you to check and publish.',
  },
  {
    version: '26.12.10',
    date: '2026-12-10',
    pr: 160,
    title: "Copy a listing's claim link to send it yourself",
    summary:
      'On a listing\'s admin page, next to "Invite someone to claim it", a Copy link button gives the claim link for that company so you can send it personally by email or WhatsApp, and the Renewal date field (and every other date field) no longer sticks out of its box on iPhones.',
  },
  {
    version: '26.12.09',
    date: '2026-12-08',
    pr: 159,
    title: 'Pages built with much less Worker CPU time',
    summary:
      "Pages cost Cloudflare far less computing time, to get the site back within the Workers Free plan's 10 ms a request: dates on a page no longer rebuild a formatter each time (the events page was spending most of its time there), blog posts, events and other texts are kept as ready HTML instead of loading the Markdown tools on every fresh Worker, the email and newsletter code is only loaded when needed, and the every-5-minutes check does one small query when nothing is due. Nothing changes on screen.",
  },
  {
    version: '26.12.08',
    date: '2026-12-04',
    pr: 158,
    title: 'Easier to read weekly summary',
    summary:
      "The Monday weekly summary is laid out for a quick read: three key figures at the top (new members, new registrations, things to do), clear This week / Coming up / To do headings, each part with its figure in bold and one bullet per member, event or post, to-do items marked in red, and the parts with nothing to report gathered in one short line. Settings > Weekly summary now shows a preview of the email with this week's real figures.",
  },
  {
    version: '26.12.07',
    date: '2026-12-04',
    pr: 157,
    title: 'Newsletters with a long subject send again, uncropped blog cover',
    summary:
      'A newsletter whose subject made a long web address stayed "Scheduled" and never went out (the database refused the check for a free address); that check now works for any length. The latest article at the top of the Blog page now shows its whole cover, as on the article itself, instead of cutting off its sides.',
  },
  {
    version: '26.12.06',
    date: '2026-12-04',
    pr: 156,
    title: 'No ticket for online events',
    summary:
      'The confirmation of an online event no longer shows a QR code "ticket" to show at the entrance: it shows the event cover instead, the reminder drops its "Show my ticket" link, and the ticket page of an online event only shows the place and the link to join.',
  },
  {
    version: '26.12.05',
    date: '2026-12-04',
    pr: 155,
    title: 'One registration for a whole event series',
    summary:
      "Events that share a series name of your own (type Other, such as FT Exchange) get a page at /events/series/<name> where people register once for all its coming events, each registration then working as if made on that event's page; event pages offer it next to the form, and posts can show event cards and buttons with {{event: slug}} and {{button: link | text}} lines.",
  },
  {
    version: '26.12.04',
    date: '2026-12-04',
    pr: 154,
    title: 'Join link later and calendar invitations',
    summary:
      'An online event can be saved before its link to join is known (the confirmation then says the link will follow by email); when the link is added, admins choose to email it to everyone registered now or at a set time, and the Email registrants tab can schedule any email and add a calendar invitation that Outlook and Gmail show as a meeting invite.',
  },
  {
    version: '26.12.03',
    date: '2026-12-02',
    pr: 153,
    title: 'Own sending service for bulk automatic emails',
    summary:
      'Settings > Email delivery has a fourth choice, "Bulk automatic emails", for the automatic emails that go to many people at once (the reminder the day before an event, the feedback request the day after, the notice when an event is cancelled and Invite to join), so they can use another service than the one-to-one automatic emails; until it is set they follow automatic emails as before.',
  },
  {
    version: '26.12.02',
    date: '2026-12-02',
    pr: 152,
    title: 'Member badge shows once on listings',
    summary:
      'On an Ecosystem listing the Member badge now comes only from "Company membership", so it no longer shows twice: the Badges box keeps Sponsor and Board, listings that had Member ticked by hand became member companies, and the badge goes away by itself when a membership lapses.',
  },
  {
    version: '26.12.01',
    date: '2026-12-02',
    pr: 151,
    title: 'Events with registration but no check-in',
    summary:
      'An event can now be marked "No check-in at this event": people still register, but nobody is counted as a no-show, the event stays out of show-up rates in the dashboards, contacts and members, its registrants count as attendees in recap figures and the weekly summary, and the check-in screens, ticket QR codes and check-in link in the day-before email are hidden for it.',
  },
  {
    version: '26.11.28',
    date: '2026-11-27',
    pr: 150,
    title: 'Speaker cards follow contact and member edits',
    summary:
      'A speaker added from Contacts now keeps up with their details: when the team edits their contact card or they edit their membership profile, the new name, job title, company or LinkedIn also show on their speaker card and on the event pages where they speak.',
  },
  {
    version: '26.11.27',
    date: '2026-11-27',
    pr: 149,
    title: 'Preview link for draft events',
    summary:
      'A draft event now has "Preview the page" and "Copy preview link" at the top of its admin page: the link opens the event page as it will look once published, and works for anyone who has it (no admin login), so it can be shared with speakers or partners; registration stays closed until the event is published and search engines never list it.',
  },
  {
    version: '26.11.26',
    date: '2026-11-27',
    pr: 148,
    title: 'Photos for speakers and contacts',
    summary:
      'Each speaker on an event now has a photo upload right in the Speakers section, also offered for the person being added; the photo goes on their Board and speakers card and on their contact card. Contacts get a Photo panel of their own, used when they are picked as a speaker, and a photo changed in one place shows in the other.',
  },
  {
    version: '26.11.25',
    date: '2026-11-27',
    pr: 147,
    title: 'Speakers picked from contacts tagged Speaker',
    summary:
      'When adding a speaker to an event, the list now also offers every contact or member tagged Speaker; picking one adds them to Board and speakers with their name, job title, company and LinkedIn, so they show on the event page like any other speaker and are never listed twice.',
  },
  {
    version: '26.11.24',
    date: '2026-11-27',
    pr: 146,
    title: 'Online events and live stream links',
    summary:
      'An event can now be "Online" with the link to join the webinar, and an event at a venue can have a "Link for online streaming"; the people registered get the link in their confirmation and reminder emails, on their ticket and in the calendar invite, while the public page only shows it for events with no registration.',
  },
  {
    version: '26.11.23',
    date: '2026-11-24',
    pr: 145,
    title: 'Less Worker CPU time: public pages cached an hour',
    summary:
      'Public pages are now kept an hour at Cloudflare (was one minute) and refreshed at once whenever something is saved in the admin or a form is sent, so the site builds far fewer pages and uses less CPU time; bots looking for WordPress or PHP files get a tiny "not found" instead of the full page.',
  },
  {
    version: '26.11.22',
    date: '2026-11-24',
    pr: 144,
    title: 'Monthly events line in the welcome email',
    summary:
      'In the "Welcome to the membership" email, "We are hosting monthly events, check and register to the next one!" now sits under the bold "Coming up next:" heading, before the list of next events.',
  },
  {
    version: '26.11.21',
    date: '2026-11-24',
    pr: 143,
    title: 'Tech Pulse editions chosen by a blog category',
    summary:
      'The Tech Pulse page now lists the blog posts in the new "Tech Pulse" category instead of every post with Tech Pulse in its title; the three existing editions are already in it, so to publish a new edition, tick the category on its blog post.',
  },
  {
    version: '26.11.20',
    date: '2026-11-24',
    pr: 142,
    title: '"Coming up next" in bold in the welcome email',
    summary:
      'In the "Welcome to the membership" email, the "Coming up next:" heading above the next events is now in bold; nothing to change in Admin > Automatic emails.',
  },
  {
    version: '26.11.19',
    date: '2026-11-24',
    pr: 141,
    title: 'Email to the team the day before each event',
    summary:
      'At 9:00 the day before each event, the team gets a reminder with the key figures (registered, waiting list, first time, new members), what attendees told us when registering with their names, and the link to the check-in page. Switch it off in Settings > General.',
  },
  {
    version: '26.11.18',
    date: '2026-11-24',
    pr: 140,
    title: 'Company, job title, sector and "how did you hear" required on sign-up',
    summary:
      'New members (Join page, event registration, claim link, Tech Pulse download) must now give their company, job title, at least one sector of interest and how they heard of us; the event registration form asks for company, job title and how they heard of us too.',
  },
  {
    version: '26.11.17',
    date: '2026-11-24',
    pr: 139,
    title: 'Social media posts on Instagram too',
    summary:
      'Scheduled social media posts about events and blog posts can now go to Instagram as well as LinkedIn and Facebook: the post is the share image with the text, sent through the same Facebook connection once the Instagram account is linked (Social media posts > Connected pages > How to connect Instagram).',
  },
  {
    version: '26.11.16',
    date: '2026-11-24',
    title: 'Contacts: "Not members" filter',
    summary:
      'Community > Contacts has a Membership filter (Members, Not members, Invited, not joined yet) that combines with the others, a line saying how many contacts match, and the search also looks in job titles.',
  },
  {
    version: '26.11.15',
    date: '2026-11-24',
    title: "Weekly summary: send me this week's, renewals and failed posts",
    summary:
      "Emails > Weekly summary has a Send me this week's summary button (today's real figures, only to you), and the summary now also lists membership renewals of the coming week and failed social media posts.",
  },
  {
    version: '26.11.14',
    date: '2026-11-24',
    pr: 135,
    title: 'A real weekly summary, no email for each new member',
    summary:
      'Every Monday at 9:00 the team gets one summary: what happened this week (new members, registrations, events held, posts, newsletters, messages, listings), what is coming up in the next 7 days and what is waiting (members to review, messages, drafts, directory, renewals). Settings > Weekly summary picks the parts. The email for each new member is gone.',
  },
  {
    version: '26.11.13',
    date: '2026-11-17',
    pr: 134,
    title: 'Newsletters dashboard: one newsletter in detail',
    summary:
      'Dashboards and insights > Newsletters can show one newsletter: its opens, clicks and visits against the 5 sent before it, unsubscribes, bounces, opens and clicks day by day after sending, and the pages people visited.',
  },
  {
    version: '26.11.12',
    date: '2026-11-17',
    pr: 133,
    title: 'Newsletter dashboard, a service per kind of email, people from a list',
    summary:
      'Reports is now Dashboards and insights, with a new Newsletters tab (opens, clicks, visits, list growth and each newsletter side by side); Settings > Email delivery picks Resend or Amazon SES separately for automatic emails, community emails and newsletters; and a newsletter People block can pick anyone from Board and speakers.',
  },
  {
    version: '26.11.11',
    date: '2026-11-17',
    pr: 132,
    title: 'Newsletters: build, schedule and measure',
    summary:
      'New Emails and social media > Newsletters page: build a newsletter from blocks (header, text, pictures, photo grid, key figures, percentage bars, people, event and blog cards, a whole event recap with its figures, photos, speakers, slides, video and partners, video, button, logos), preview it at computer and phone width, test it, then send it now or schedule it; each one shows its own sends, opens, clicks, website visits and unsubscribes, and can be published at /newsletters. Past event pages now open their recap with the figures: attendees, companies, feedback rating and speakers.',
  },
  {
    version: '26.11.10',
    date: '2026-11-16',
    pr: 131,
    title: 'Founded year accepts recent years',
    summary:
      'The "Founded (year)" field on ecosystem listings (admin, submit and manage forms) accepts any year from 1800 up to this year again, instead of refusing everything after 1970.',
  },
  {
    version: '26.11.09',
    date: '2026-11-13',
    pr: 130,
    title: 'Wix migration tools removed; clearer member counts',
    summary:
      'The move from Wix is complete, so the scripts that copied the Wix site and imported its guest lists are gone; old Wix links still redirect to their new pages and everything imported stays. Under the Members title, the count now shows how many active members are still to review (the same number as the To review tab) and calls the people who have not clicked their email link yet sign-ups waiting for confirmation.',
  },
  {
    version: '26.11.08',
    date: '2026-11-13',
    pr: 129,
    title: "Visits from the site's emails in the traffic report; help when emails show no opens",
    summary:
      'Links to the website in the site\'s emails now carry a small tag, so Reports > Website traffic shows how many visits came from emails (and from which email and to which page), next to Google, LinkedIn and the others in "Where visitors come from". Reports > Emails now warns when a provider reports deliveries but no opens and says which Resend or Amazon SES setting to turn on.',
  },
  {
    version: '26.11.07',
    date: '2026-11-13',
    pr: 128,
    title: 'Amazon SES counted in Reports > Emails; reports open on 30 days, by day',
    summary:
      "Emails sent through Amazon SES now go through the ft-bkk-site configuration set, so Reports > Emails counts their sends, deliveries, opens and clicks next to Resend's. Reports open on the last 30 days and show that period day by day (longer periods stay by week or month), and Settings > Email delivery describes Amazon SES by its cost instead of the old sandbox limits.",
  },
  {
    version: '26.11.06',
    date: '2026-11-09',
    title: "Fix: public pages now really kept at Cloudflare's edge",
    summary:
      'The edge cache added in 26.11.04 never kicked in: Cloudflare showed BYPASS on every page because the cache instruction was set too late in the page. Public pages are now marked as they leave the website, while member pages, tickets, forms with a link and anything an admin sees stay private.',
  },
  {
    version: '26.11.05',
    date: '2026-11-09',
    title: 'Old Wix links answered by Cloudflare',
    summary:
      "Links to the old Wix site (old posts, events and sponsor pages) are still sent to the right new page, and Cloudflare now remembers each of these redirects for a day, so repeat visits and search engines get them straight from Cloudflare's data centres without waking the website.",
  },
  {
    version: '26.11.04',
    date: '2026-11-09',
    title: "Faster pages with Cloudflare's edge cache",
    summary:
      "Public pages (home, events, blog, guides…) are now kept for a minute in Cloudflare's data centres and sent from the one nearest the visitor, refreshed in the background, so they open faster and the database is read far less. Admin, member pages, tickets, forms and anything personal are never kept; an edit in the admin shows on the site within about a minute.",
  },
  {
    version: '26.11.03',
    date: '2026-11-09',
    title: 'Write automatic emails in Markdown',
    summary:
      'In Automatic emails the message can now use Markdown: **bold**, headings, lists and links (with an Insert link button), and the preview updates as you type. The test email and every real email show the formatting; messages written in plain text look exactly as before.',
  },
  {
    version: '26.11.02',
    date: '2026-11-09',
    title: 'Set up Resend and Amazon SES from the admin',
    summary:
      'Settings > Email delivery has a new Setup section where the sender, the Resend and Amazon SES keys, the webhook secret, the configuration set and the other email settings are typed in directly, with the webhook addresses to copy and a button to make the SES notifications key; secrets are never shown again once saved, and no terminal is needed any more.',
  },
  {
    version: '26.11.01',
    date: '2026-11-09',
    title: 'See what registrants told us before an event',
    summary:
      'Registrations now has a "What attendees told us" box listing only the people who answered "Anything we should know, or something you\'re looking for?", with a CSV download and a filter to show just them in the list; each note also stands out under the person\'s name. From now on site versions read year.month.number (26.11.01).',
  },
  {
    version: '1.112',
    date: '2026-11-09',
    pr: 127,
    title: 'Email report shows Resend and Amazon SES',
    summary:
      "Reports > Emails now counts and lists both sending services side by side (emails sent, delivered, opened, clicked and the last update each one sent), so Resend's figures stay visible after the switch to Amazon SES, and the page explains what to set up when SES or Resend stops reporting.",
  },
  {
    version: '1.111',
    date: '2026-11-07',
    pr: 126,
    title: "Moved to La French Tech Bangkok's own accounts",
    summary:
      "The website now runs in La French Tech Bangkok's own Cloudflare account and GitHub organization instead of Eric's personal ones, with a new admin login and real anti-spam keys on the forms; the test address is now ft-bkk-site.frenchtechbangkok.workers.dev.",
  },
  {
    version: '1.110',
    date: '2026-11-05',
    pr: 125,
    title: 'Cloudflare usage report',
    summary:
      'Reports has a new Cloudflare usage tab showing how much of the Cloudflare plan the website uses (page requests, computing time, database and file storage), with bars that turn orange near a limit and red over it; pick Workers Free or Workers Paid on the page and the limits follow.',
  },
  {
    version: '1.109',
    date: '2026-11-05',
    pr: 124,
    title: 'Events with no registration',
    summary:
      'An event can now be set to "No registration needed": its page says to just come along (walk-ins welcome) instead of showing a form or "Registration is closed".',
  },
  {
    version: '1.108',
    date: '2026-11-03',
    pr: 123,
    title: 'General image when sharing the site',
    summary:
      'Sharing the home page or any page without its own picture on WhatsApp, LinkedIn or Facebook now shows the La French Tech Bangkok logo over the Bangkok skyline instead of the French Tech Connect visual; events and posts keep their own image.',
  },
  {
    version: '1.107',
    date: '2026-11-03',
    pr: 122,
    title: 'Test addresses need the admin login',
    summary:
      'The deploy guide now explains that test versions of the site (such as dev-ft-bkk-site) ask for the same email code as the admin, so only admins can see a version before it goes live.',
  },
  {
    version: '1.106',
    date: '2026-11-03',
    pr: 121,
    title: 'Test a new version before it goes live',
    summary:
      'Changes merged on GitHub no longer go live by themselves: each one first opens on a test address (dev-ft-bkk-site.edelattre.workers.dev), and goes live when it is promoted in Cloudflare > ft-bkk-site > Deployments, where an earlier version can also be put back in one click.',
  },
  {
    version: '1.105',
    date: '2026-11-03',
    pr: 120,
    title: 'How to connect LinkedIn and Facebook',
    summary:
      'Social media posts > Connected pages now says for each network whether it is connected and what is still missing, with a "How to connect" step-by-step guide for getting the page ID and token and adding them in Cloudflare.',
  },
  {
    version: '1.104',
    date: '2026-11-03',
    pr: 119,
    title: 'Preview a draft blog post',
    summary:
      'While a post is a draft or scheduled for later, the post editor has a "Preview the page" link that opens the post exactly as visitors will see it; only admins can open it and search engines never see it.',
  },
  {
    version: '1.103',
    date: '2026-11-03',
    pr: 118,
    title: 'Pick a board member as blog author',
    summary:
      'In the post editor, each author row has a "Pick a board member" list that fills in their name, French Tech role and LinkedIn (with their photo), and you can still type any other author by hand.',
  },
  {
    version: '1.102',
    date: '2026-11-03',
    pr: 117,
    title: 'Clearer Come work in France page',
    summary:
      'On Come work in France, the French Tech Visa section now presents it plainly as France\'s dedicated visa route for tech talent, with who it is for, and the official websites and Business France have their own section, "Official websites and support", after the steps to apply.',
  },
  {
    version: '1.101',
    date: '2026-11-03',
    pr: 116,
    title: 'Come work in France guide',
    summary:
      'The French Tech Visa guide becomes Come work in France: why France, the French Tech Visa, where to find a startup job and get help, with links to the English La French Tech website (the old address opens the visa section). Still offline until switched on in Settings > Guide pages.',
  },
  {
    version: '1.100',
    date: '2026-11-03',
    pr: 115,
    title: 'French Tech Visa guide',
    summary:
      'A new guide page, French Tech Visa, explains in English how to work, found a startup or invest in France with the Talent permit, and how to apply from Thailand; it stays offline until it is switched on in Settings > Guide pages.',
  },
  {
    version: '1.99',
    date: '2026-11-03',
    pr: 114,
    title: 'Choose the email service in the admin',
    summary:
      'Settings > Email delivery now has a Resend or Amazon SES choice with a "Use this service" button, so switching who sends the emails no longer needs a code change, and Resend\'s daily cap stops applying while Amazon SES sends.',
  },
  {
    version: '1.98',
    date: '2026-11-03',
    pr: 113,
    title: 'Simpler README',
    summary:
      'The project page on GitHub is short and clear again: what the site and the admin do, how to run and deploy it, with the full detail moved to a separate features page.',
  },
  {
    version: '1.97',
    date: '2026-11-03',
    pr: 112,
    title: 'Clearer admin',
    summary:
      'The admin menu is regrouped (Website, Settings for switches, History for the logs) with red numbers for what is waiting and a search box. Every page has the same header, buttons and empty lists, an event has the same tabs on all its screens, and everyday pages show a useful figure: event pace and show-up, who is coming, a summary per contact, quiet members, opens and clicks per community email, post views and listings to complete.',
  },
  {
    version: '1.96',
    date: '2026-11-03',
    pr: 111,
    title: 'Clearer reports',
    summary:
      'The four Reports tabs look alike: four main figures with trend lines on top, the rest in one panel, events as columns and a CSV on every tab. Events shows the coming events against the usual, when people register, the regulars and the companies that come most; Membership shows the net change, the renewal rate and the regulars who are not members yet.',
  },
  {
    version: '1.95',
    date: '2026-11-03',
    pr: 110,
    title: 'Clearer dashboard',
    summary:
      'The admin dashboard greets you, lists only what is waiting for the team, shows the last 7 days (visits, registrations, new members, emails), how full the next events are, the latest activity and the newest change to the site.',
  },
  {
    version: '1.94',
    date: '2026-11-03',
    pr: 109,
    title: 'Email plan usage',
    summary:
      'Reports > Emails shows how many emails went out today and this month against the Resend plan limits, with what is left.',
  },
  {
    version: '1.93',
    date: '2026-11-03',
    pr: 107,
    title: 'Easier Actions log',
    summary:
      'Each line of the Actions log is now a plain sentence with links, grouped by day, with who did it, an area label, the changed fields in words, and filters by area and by person.',
  },
  {
    version: '1.92',
    date: '2026-11-03',
    pr: 105,
    title: 'Email report',
    summary:
      'A new Emails tab in Reports shows how many emails were sent, delivered, opened and clicked, and how many bounced or were marked as spam.',
  },
  {
    version: '1.91',
    date: '2026-11-03',
    pr: 104,
    title: 'Change history',
    summary:
      'Settings > Change history now lists every version of the site with what it changed; the old list of admin edits is renamed Actions log.',
  },
  {
    version: '1.90',
    date: '2026-11-03',
    pr: 103,
    title: 'SES in Sydney',
    summary:
      "Emails go through Amazon SES in Sydney, and never fail when the blocked list can't be read.",
  },
  {
    version: '1.89',
    date: '2026-11-03',
    pr: 102,
    title: 'Amazon SES and bounce list',
    summary: 'Emails can go through Amazon SES or Resend, and addresses that bounced are skipped.',
  },
  {
    version: '1.88',
    date: '2026-11-03',
    pr: 101,
    title: 'Traffic report fix',
    summary: 'The traffic report works without needing to list the Web Analytics sites.',
  },
  {
    version: '1.87',
    date: '2026-11-03',
    pr: 100,
    title: 'Website traffic report',
    summary: 'A Website traffic tab in Reports, with visits from Cloudflare analytics.',
  },
  {
    version: '1.86',
    date: '2026-11-02',
    pr: 99,
    title: 'Old Wix links redirect',
    summary: 'Every address from the old Wix site now leads to its new page.',
  },
  {
    version: '1.85',
    date: '2026-11-02',
    pr: 98,
    title: 'Extra tickets in guest import',
    summary: 'The guest import counts extra tickets per order, also for people imported earlier.',
  },
  {
    version: '1.84',
    date: '2026-11-02',
    pr: 97,
    title: 'Gamescom AI talk imported',
    summary: 'The Gamescom AI talk of October 27, run on Wix, and its guests were imported.',
  },
  {
    version: '1.83',
    date: '2026-11-02',
    pr: 96,
    title: 'Guide pages switch',
    summary:
      'Each guide page has an online switch in Settings, and admins can preview a guide while it is offline.',
  },
  {
    version: '1.82',
    date: '2026-10-13',
    pr: 95,
    title: 'Admin dashboard',
    summary: 'The admin dashboard starts with quick actions, with icons.',
  },
  {
    version: '1.81',
    date: '2026-10-13',
    pr: 94,
    title: 'Tags and groups',
    summary:
      'Contacts and members get tags and groups, and a group can be the audience of a community email.',
  },
  {
    version: '1.80',
    date: '2026-10-13',
    pr: 93,
    title: 'Email the community',
    summary:
      'Email all contacts or a CSV list, write in Markdown with a live preview, and insert post or event cards.',
  },
  {
    version: '1.79',
    date: '2026-10-10',
    pr: 92,
    title: 'Better reports',
    summary:
      'Reports with a period picker, a view for one event, feedback results and membership insights.',
  },
  {
    version: '1.78',
    date: '2026-10-10',
    pr: 91,
    title: 'Add people to an event',
    summary: 'Add registrations by picking members, typing people in or importing a CSV.',
  },
  {
    version: '1.77',
    date: '2026-10-10',
    pr: 90,
    title: 'Check-in camera help',
    summary:
      'Help when the phone camera is blocked at check-in, a photo fallback, and no sideways scrolling on phones.',
  },
  {
    version: '1.76',
    date: '2026-10-10',
    pr: 89,
    title: 'Admin menu tidy-up',
    summary:
      'One Reports group, Settings split into sections, and an Emails and social media group.',
  },
  {
    version: '1.75',
    date: '2026-10-10',
    pr: 88,
    title: 'Join as an enterprise',
    summary: '"An enterprise" is added to the ways to join on Home and About.',
  },
  {
    version: '1.74',
    date: '2026-10-10',
    pr: 87,
    title: 'Private and unlisted events',
    summary:
      'A Select event type, private events reached by an invitation link, and unlisted events.',
  },
  {
    version: '1.73',
    date: '2026-10-10',
    pr: 86,
    title: 'Tighter home page',
    summary: 'Less space between the sections of the home page.',
  },
  {
    version: '1.72',
    date: '2026-10-10',
    pr: 83,
    title: 'Bring guests',
    summary:
      'People can bring up to 5 guests when they register, and guests are checked in with their host.',
  },
  {
    version: '1.71',
    date: '2026-10-10',
    pr: 85,
    title: 'SEO fields on posts',
    summary: 'Each blog post can have its own search title, description, keywords and share image.',
  },
  {
    version: '1.70',
    date: '2026-10-10',
    pr: 84,
    title: 'Tech Pulse for members',
    summary: 'Tech Pulse PDFs can be downloaded by members only, while membership is switched on.',
  },
  {
    version: '1.69',
    date: '2026-10-10',
    pr: 81,
    title: 'Board roles on About',
    summary: "Board cards on About show each person's French Tech responsibility.",
  },
  {
    version: '1.68',
    date: '2026-10-10',
    pr: 82,
    title: 'Directory first on Ecosystem',
    summary:
      'The Ecosystem page shows the directory first and partners below; the home carousel shows 20 organisations and scrolls slowly on its own.',
  },
  {
    version: '1.67',
    date: '2026-10-10',
    pr: 80,
    title: 'Nationality removed',
    summary: 'Nationality is no longer asked, stored or shown anywhere.',
  },
  {
    version: '1.66',
    date: '2026-10-10',
    pr: 79,
    title: 'Admin notifications',
    summary:
      'One list of people who get the team emails, an email when someone becomes a member, and a Send a test button.',
  },
  {
    version: '1.65',
    date: '2026-10-07',
    pr: 78,
    title: 'Expanding to Thailand guide',
    summary:
      "The Founder's Guide is now for startups, and a new Expanding to Thailand guide is for established companies.",
  },
  {
    version: '1.64',
    date: '2026-10-07',
    pr: 77,
    title: 'Event speakers',
    summary:
      '"Who\'s taking the stage" speaker cards on event pages, with each speaker\'s role and a short bio.',
  },
  {
    version: '1.63',
    date: '2026-10-07',
    pr: 76,
    title: 'Resources menu',
    summary: "The Founder's Guide is published in a new Resources menu, next to Tech Pulse.",
  },
  {
    version: '1.62',
    date: '2026-10-07',
    pr: 75,
    title: 'Editable partner groups',
    summary: 'Partner groups can be edited, and a Hospitality group was added.',
  },
  {
    version: '1.61',
    date: '2026-10-07',
    pr: 74,
    title: 'Share images and social posts',
    summary:
      'Ready-made share images for events and posts, and social media posts that can be scheduled.',
  },
  {
    version: '1.60',
    date: '2026-10-07',
    pr: 72,
    title: "Founder's Guide (hidden)",
    summary: "A first Founder's Guide page, not yet linked from the menu.",
  },
  {
    version: '1.59',
    date: '2026-10-07',
    pr: 73,
    title: 'Partners',
    summary:
      'Partner groups, a Partners section on the Ecosystem page and a Partners screen in the admin.',
  },
  {
    version: '1.58',
    date: '2026-10-07',
    pr: 71,
    title: 'LinkedIn icons aligned',
    summary: 'The LinkedIn icons on person cards line up.',
  },
  {
    version: '1.57',
    date: '2026-10-07',
    pr: 70,
    title: 'Home photos, partners and event covers',
    summary:
      'Choose each photo on the home page, edit the About us items, show partners on the home page, and default covers for Talk and Connect events.',
  },
  {
    version: '1.56',
    date: '2026-10-07',
    pr: 69,
    title: 'SEO fixes',
    summary:
      'Links, descriptions and structured data cleaned up for search engines, and preview addresses are kept out of Google.',
  },
  {
    version: '1.55',
    date: '2026-10-07',
    pr: 68,
    title: 'Find duplicate contacts',
    summary:
      'A Possible duplicates page lists contacts that look like the same person, to review and merge.',
  },
  {
    version: '1.54',
    date: '2026-10-07',
    pr: 67,
    title: 'Folding admin menu',
    summary: 'The admin menu groups fold and unfold, and remember how you left them.',
  },
  {
    version: '1.53',
    date: '2026-10-07',
    pr: 66,
    title: 'Clearer admin menu',
    summary:
      'A clearer admin menu, and the same header and filter chips on the Ecosystem, Events and Blog pages.',
  },
  {
    version: '1.52',
    date: '2026-10-07',
    pr: 65,
    title: 'Home header and numbers',
    summary:
      'The Bangkok skyline is back as the home header, and the key numbers show the mockup figures until they are set.',
  },
  {
    version: '1.51',
    date: '2026-10-07',
    pr: 64,
    title: 'New home page',
    summary:
      'The home page redesigned after the board mockup: big header, About us, key numbers, events, the directory carousel, news, community and partners.',
  },
  {
    version: '1.50',
    date: '2026-10-07',
    pr: 63,
    title: 'Tech Pulse and Thai pages',
    summary:
      'A Thailand Tech Pulse page with every edition and a page in Thai, both in the header menu.',
  },
  {
    version: '1.49',
    date: '2026-10-07',
    pr: 62,
    title: 'Emails from our own address',
    summary: 'Emails now come from noreply@mail.delattre.me instead of the test address.',
  },
  {
    version: '1.48',
    date: '2026-10-07',
    pr: 61,
    title: 'Past attendees recognised',
    summary:
      'Known past attendees get a "Welcome back" link to claim their membership, contacts can have several emails, and merging is done field by field.',
  },
  {
    version: '1.47',
    date: '2026-10-07',
    pr: 60,
    title: 'Team notes on listings',
    summary: 'The team can add private notes to ecosystem listings.',
  },
  {
    version: '1.46',
    date: '2026-10-07',
    pr: 59,
    title: 'Member filters and board reports',
    summary:
      'Filter and export members, see board reports, and members can cancel from their own page.',
  },
  {
    version: '1.45',
    date: '2026-10-06',
    pr: 58,
    title: 'New About page',
    summary: 'The /about page redesigned in the same style as /join.',
  },
  {
    version: '1.44',
    date: '2026-10-06',
    pr: 57,
    title: 'New Join page',
    summary: 'A redesigned /join page.',
  },
  {
    version: '1.43',
    date: '2026-10-06',
    pr: 56,
    title: 'Members-only events and renewals',
    summary:
      'Events can be for members only, past attendees are invited to claim a membership, memberships renew yearly, and the team can email the community.',
  },
  {
    version: '1.42',
    date: '2026-10-06',
    pr: 55,
    title: 'New members to review',
    summary:
      'New members get a simple "to review" marker so the board can follow newcomers, without blocking them.',
  },
  {
    version: '1.41',
    date: '2026-10-06',
    pr: 54,
    title: 'Simpler admin',
    summary:
      'Removed teams, roles, event checklists and review steps: anyone with admin access can do everything.',
  },
  {
    version: '1.40',
    date: '2026-10-06',
    pr: 52,
    title: 'Edit email wording',
    summary:
      'A screen to change the subject, text and button of every email the site sends, with a preview and a test send.',
  },
  {
    version: '1.39',
    date: '2026-10-06',
    pr: 53,
    title: 'Mark a contact as member',
    summary: 'A contact can be flagged as a member straight from Contacts.',
  },
  {
    version: '1.38',
    date: '2026-10-06',
    pr: 51,
    title: 'Merge duplicate contacts',
    summary: 'Two contacts that are the same person can be merged into one.',
  },
  {
    version: '1.37',
    date: '2026-10-06',
    pr: 50,
    title: 'Consistent membership wording',
    summary: 'Membership is named and shown the same way across the site and the admin.',
  },
  {
    version: '1.36',
    date: '2026-10-06',
    pr: 49,
    title: 'Free membership',
    summary:
      'Free individual membership: sign up on /join, confirm by email, a personal member page, and Members in the admin.',
  },
  {
    version: '1.35',
    date: '2026-10-06',
    pr: 48,
    title: 'Admin menu in groups and Join page',
    summary:
      'The admin menu is grouped by topic, and a new Join the community page explains how to take part.',
  },
  {
    version: '1.34',
    date: '2026-10-05',
    pr: 47,
    title: '"Delete my data"',
    summary: 'Anyone can ask for their data to be deleted, from the footer or the privacy page.',
  },
  {
    version: '1.33',
    date: '2026-10-05',
    pr: 46,
    title: 'Tags, newsletter consent and privacy',
    summary:
      'Contact tags, newsletter consent, check-in badges, a membership filter, a custom question on the registration form, and a PDPA privacy page.',
  },
  {
    version: '1.32',
    date: '2026-10-05',
    pr: 45,
    title: 'Six event features',
    summary:
      'Email all registrants, a code of conduct, event recaps, a feedback email after the event, speakers and sponsors on event pages.',
  },
  {
    version: '1.31',
    date: '2026-10-05',
    pr: 44,
    title: 'Bulk actions on contacts',
    summary: 'Select several contacts to copy their emails, export them or delete them.',
  },
  {
    version: '1.30',
    date: '2026-10-05',
    pr: 43,
    title: 'Better guest import',
    summary:
      'The guest import handles +1 check-ins, emoji in profiles, mistyped LinkedIn links and bilingual notes.',
  },
  {
    version: '1.29',
    date: '2026-10-05',
    pr: 42,
    title: 'Wix guest lists imported',
    summary: 'Guest lists of past Wix events can be imported into the event registrations.',
  },
  {
    version: '1.28',
    date: '2026-10-05',
    pr: 41,
    title: 'Manage contacts',
    summary:
      'Contacts can be created, edited, deleted and emailed, and the dashboard shows the total.',
  },
  {
    version: '1.27',
    date: '2026-10-05',
    pr: 40,
    title: 'Contacts',
    summary:
      'A Contacts page in the admin with everyone who ever registered, their history and a CSV export.',
  },
  {
    version: '1.26',
    date: '2026-10-05',
    pr: 39,
    title: 'README: check-in',
    summary: 'The project description covers the check-in shortcut and walk-ins.',
  },
  {
    version: '1.25',
    date: '2026-10-05',
    pr: 38,
    title: 'Check-in shortcut and walk-ins',
    summary: 'A /checkin shortcut for the door, and walk-in guests can be added on the spot.',
  },
  {
    version: '1.24',
    date: '2026-10-05',
    pr: 37,
    title: 'README update',
    summary: 'The project description now matches the site as it is.',
  },
  {
    version: '1.23',
    date: '2026-10-05',
    pr: 36,
    title: 'Home and About like the original',
    summary:
      'Home and About pages closer to the original site, with the charter colours and the official logo, plus admin fixes.',
  },
  {
    version: '1.22',
    date: '2026-10-04',
    pr: 35,
    title: 'Notes on messages',
    summary: 'The team can add notes to a message and see its history.',
  },
  {
    version: '1.21',
    date: '2026-10-04',
    pr: 34,
    title: 'Messages folders',
    summary: 'The contact form inbox has folders, replies, spam and blocked senders.',
  },
  {
    version: '1.20',
    date: '2026-10-04',
    pr: 33,
    title: 'Event dashboard and QR tickets',
    summary:
      'A dashboard per event, QR code tickets in the confirmation email and a faster check-in at the door.',
  },
  {
    version: '1.19',
    date: '2026-10-04',
    pr: 31,
    title: 'Ecosystem review',
    summary:
      'Ecosystem listing requests open on their own page, where the team can see the details, edit them and approve or reject.',
  },
  {
    version: '1.18',
    date: '2026-10-04',
    pr: 29,
    title: 'Wix buttons in posts',
    summary: 'Buttons from the old Wix posts now show as proper links instead of raw text.',
  },
  {
    version: '1.17',
    date: '2026-10-04',
    pr: 28,
    title: 'Fresh Wix copy',
    summary:
      'A fresh copy of the Wix content with full event text, real categories, PDFs and sponsor logos.',
  },
  {
    version: '1.16',
    date: '2026-10-04',
    pr: 26,
    title: 'Test emails before the domain move',
    summary:
      'Emails can be tested on the temporary workers.dev address before the site moves to its own domain.',
  },
  {
    version: '1.15',
    date: '2026-10-04',
    pr: 27,
    title: 'Registration counts',
    summary: 'The admin event lists show how many people registered again.',
  },
  {
    version: '1.14',
    date: '2026-10-04',
    pr: 25,
    title: 'Blog and admin fixes',
    summary:
      'Post authors, PDF attachments, a Files page in the admin, and old blog links that keep working.',
  },
  {
    version: '1.13',
    date: '2026-10-04',
    pr: 24,
    title: 'PDF downloads in posts',
    summary:
      'No more duplicated author line on posts, and PDF download buttons can be placed anywhere in a post with a tag.',
  },
  {
    version: '1.12',
    date: '2026-10-04',
    pr: 23,
    title: 'Sort admin lists',
    summary: 'Posts and events in the admin can be sorted by clicking a column header.',
  },
  {
    version: '1.11',
    date: '2026-10-04',
    pr: 22,
    title: 'Real blog categories, full event text',
    summary:
      'Blog posts use the real categories from Wix and event pages show their full text without a "Show more" button.',
  },
  {
    version: '1.10',
    date: '2026-10-04',
    pr: 21,
    title: 'Fuller Wix copy',
    summary:
      'The Wix copy now keeps the full event text, the real post categories and the PDF attachments.',
  },
  {
    version: '1.9',
    date: '2026-10-04',
    pr: 20,
    title: 'Design polish 2',
    summary: 'Categories on blog cards, a new About header and cleaner organisation pages.',
  },
  {
    version: '1.8',
    date: '2026-10-04',
    pr: 19,
    title: 'Design polish',
    summary:
      'Date blocks on events, the next event featured at the top, and lists that are easier to scan.',
  },
  {
    version: '1.7',
    date: '2026-10-04',
    pr: 18,
    title: 'Admin login fix',
    summary: 'The admin login works again after the Cloudflare Access team was renamed.',
  },
  {
    version: '1.6',
    date: '2026-10-04',
    pr: 17,
    title: 'Admin login fix and post categories',
    summary: 'Fixed the admin login and added categories to blog posts.',
  },
  {
    version: '1.5',
    date: '2026-10-04',
    pr: 16,
    title: 'Nicer blog articles',
    summary:
      'Redesigned blog articles, cleaned up the text imported from Wix, and a clearer message when someone without access opens the admin.',
  },
  {
    version: '1.4',
    date: '2026-10-04',
    pr: 15,
    title: 'Logo, favicon and photos',
    summary:
      'The official logo, browser icon, home photo and social share image from the Wix site.',
  },
  {
    version: '1.3',
    date: '2026-10-04',
    pr: 14,
    title: 'Old Wix content saved',
    summary:
      'Copied the content of the old Wix site (events, posts, organisations, people) so it could be imported.',
  },
  {
    version: '1.2',
    date: '2026-10-03',
    pr: 13,
    title: 'Admin login',
    summary: 'The admin is now behind a Cloudflare Access login, so only the team can open it.',
  },
  {
    version: '1.1',
    date: '2026-10-03',
    pr: 12,
    title: 'Setup guide: media storage',
    summary:
      'The setup guide now says to create the photo and file storage before the first deploy.',
  },
  {
    version: '1.0',
    date: '2026-10-03',
    pr: 11,
    title: 'The new website',
    summary:
      'First version of the new site on Cloudflare: Home, Ecosystem, Events, Blog and About pages, event registration, the ecosystem directory with its listing form, and the admin for posts, events, registrations and listings.',
  },
];
