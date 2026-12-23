# Feature reference

Everything the site and the admin do, in detail, with the files and tables behind each feature.
The [README](../README.md) has the short version; [admin.md](admin.md) explains the admin
screen by screen for the team.

## Public site

- **Speed and CPU time**: public pages are kept an hour at Cloudflare's edge and the whole edge
  cache is cleared whenever something is saved (admin edits, forms, the daily cron, a sent
  newsletter), so edits still show at once; bots probing for WordPress/PHP/.env files get a tiny
  404 before Astro. Pages built by the Worker are kept light (26.12.09): shared date formatters,
  Markdown texts stored as HTML in D1 (`markdown_cache`, so a fresh Worker rarely loads the
  Markdown parser), the email/cron code loaded only when used, and a cron run that has nothing to
  send does one query. Details and the Workers Free plan check in docs/deploy.md section 10.
- **Home**, after the board's mockup: a full-width photo hero (the Bangkok skyline until another
  is uploaded; words between \*stars\* in the heading show in red); "About us" with the first
  paragraph of About, the values, an arched photo and four items with icons (Connect talent,
  Support entrepreneurs, Accelerate collaborations, Shine internationally); a band of up to four key
  numbers typed in Site texts (the mockup's 300+, 120+, 50+ and 3 until then); the next four
  events (or the latest recaps when none is scheduled); the ecosystem directory as a navy carousel
  with category chips, showing 20 organisations picked at random for All and for each category,
  so it isn't always the same names, drifting slowly sideways in a loop (it stops under the
  pointer or keyboard focus, after a swipe or an arrow, off screen and with its pause button, and
  stays still for visitors who ask for reduced motion); the latest three posts; a community block with three
  photos and a link per "You can join us" card (An individual, A startup, A business partner, and
  An enterprise, added by migration 0038 and pointing to the company listing on `/join#directory`); "They support La French Tech Bangkok" (the partners ticked "Show on Home" in Ecosystem
  > Partners, with a link to all partners; migration 0031 turned the earlier list of Business
  > France, the Franco-Thai Chamber of Commerce, the Embassy of France, La French Tech and
  > Bpifrance into partner listings); and a red closing band with Contact us and Join. Each photo has its own
  > slot in Website > Page texts > Home, with built-in defaults (`lib/home.ts`).
- **Event covers**: French Tech Connect, French Tech Talk and French Tech Select events without a
  cover show a default image, set in Settings > Event covers (built-in images for Connect and Talk until then,
  none for Select; `lib/event-covers.ts`).
- **Private and unlisted events**: a private event takes registrations only from people who open
  its invitation link (`/events/<slug>?invite=<token>`, made in the admin; "New link" revokes the
  old one); everyone else sees "Registration is by invitation only". Members-only registration
  still applies on top. Any event can also be unlisted: its page works by direct link but it stays
  off the events page, home page, sitemap and welcome email, and gets `noindex` (migration 0038).
- **Event preview link**: a draft event gets a secret preview link
  (`/events/<slug>?preview=<token>`, `events.preview_token`, migration 0051), made the first time an
  admin opens the draft and shown as "Preview the page ↗" and "Copy preview link" in the event tabs.
  It is not behind Cloudflare Access, so it can be shared with speakers, sponsors or attendees
  before publishing. The page is the real event page from the last saved version, with a yellow
  _Preview_ band, registration closed ("Registration opens once this event is published", POSTs
  ignored), no calendar button, `noindex` and `private, no-store` (never kept at the edge). Without
  the token, or once the event is no longer a draft, the address behaves as usual (404 for a
  draft, the normal page once published).
- **Events with no registration**: an event can be information only ("No registration needed" in
  the admin, `events.no_registration`, migration 0042). Its page shows a "Walk-in welcome" label and
  "No registration needed: just come along" instead of the form or "Registration is closed", and
  nobody can register (`registrationState` returns `reason: 'none'`). The social post texts say
  "just come along" instead of "Register".
- **Events with no check-in**: an event can keep registration but skip check-in at the door ("No
  check-in at this event" in the event form's registration box, `events.no_check_in`, migration
  0052). Everyone registered then counts as having come and nobody as a no-show: the event has no
  show-up rate and stays out of the show-up rate, no-shows and average checked in of Dashboards
  and insights (`eventRows` sets `attended` to 0 and `showUp` to null, walk-ins included in
  "registered"); Contacts and Members never count a no-show there, even when a walk-in was added;
  the recap figures (event page and newsletter), the member reports, the "First time" and
  "Regular" badges (`earlierAttendance`), the weekly summary ("42 registered (no check-in)") and
  the day-after feedback email (to everyone registered) treat registrants as attendees. The
  check-in screens are hidden: the event is left out of the Check-in picker, its check-in page
  redirects to its registrations, "Check-in mode", "Check in" buttons, "Mark as checked in" boxes
  and the "Checked in" audience of Email registrants are hidden, the day-before email to the team
  drops its check-in paragraph and its button opens the registrations, and confirmations and
  reminders carry no ticket QR code.
- **Online events and live streams**: the event form's Venue box asks "Where does it take place?":
  **At a venue** (venue name, address, map link, plus an optional **Link for online streaming**) or
  **Online** (a required **Link to join online**, the webinar; no venue, address or map). Columns
  `events.online` and `events.online_url`, migration 0048. An online event is saved with "Online"
  as its venue, so cards, the share image, social texts and email placeholders say "Online". The
  link goes to the people registered, not the public page (`lib/event-online.ts`): the
  confirmation and seat-freed emails and the day-before reminder ("Join online" button for an
  online event; "Watch the live stream" link for a streamed one), the ticket page and the calendar
  invite (the link is the location of an online event). The waitlist email has no link. The event
  page shows "Online event" or "Also streamed online" and says the link is in the confirmation
  email (and on the ticket for a streamed one); only an event with no registration shows the link itself. Structured
  data uses `OnlineEventAttendanceMode` / `MixedEventAttendanceMode`.
- **No ticket for online events**: nobody checks people in at a webinar, so an online event's
  confirmation and seat-freed emails have no "Your ticket" QR code; they show the event's cover
  (its own, else the default for its type, linked to the event page) where the ticket would be.
  The reminder has no "Show my ticket" link, the event page and the member page don't mention a
  ticket, and the ticket page of an online event is titled "Your place" with the event, the link
  to join and the name, without QR code (`hasTicket` and `onlineCover` in `lib/registrations.ts`,
  `cover` in `EmailMessage`).
- **Link to join added later**: an online event can be saved without its link. Until the link is
  set, the confirmation, seat-freed and reminder emails carry a "Link to join: We will email you
  the link to join before the event." row (`linkToFollowDetails` in `lib/event-online.ts`) and the
  ticket page says the same. When editing an online event that has people registered, the form
  shows "When you add or change the link, email it to the N people registered": **Not now** /
  **Now, when I save** (the default while no link is saved) / **On** a Bangkok date and time, plus
  "Add a calendar invitation". Nothing is sent unless the saved event has a link. The email is
  the automatic email **Link to join an online event** (`event.join-link`, editable in Automatic
  emails, a bulk campaign for Email delivery) with a "Join online" button to the link as it is
  when the email goes out; it goes to everyone registered at that time, so people who registered
  before the link was known get it, and so do later registrants of a scheduled send. The same
  email can be sent or scheduled again from the "Link to join" box of Email registrants.
- **Scheduled emails and calendar invitations (Email registrants)**: an email to an event's
  registrants goes **Now** or **On** a Bangkok date and time. A scheduled one is a row of
  `event_emails` with `status = 'scheduled'` and `send_at` (migration 0054 adds `kind`, `status`,
  `send_at`, `calendar`, `error`); the cron (every 5 minutes, `runScheduledEventEmails` in
  `lib/event-email-send.ts`) claims it (scheduled -> sending), reads the audience at that moment
  and sends it, then marks it sent (with the count) or failed (with the reason; also when the event
  was cancelled or an online event still has no link). Scheduled emails show under "Sent" with
  **Call it off**. **Add a calendar invitation** attaches an iCalendar `METHOD:REQUEST` per person
  (`eventInvite` in `lib/registrations.ts`, `eventIcs` with `invite`): organizer = the contact email
  in Settings (where Yes / No answers land), the person as attendee (`RSVP=FALSE`), the email's
  message as the description, the event's link as the place of an online event, the same UID as
  the confirmation's calendar file and a SEQUENCE one above the invitations already sent, so
  calendars update one entry. With Amazon SES it is a `text/calendar; method=REQUEST` part next to
  the HTML plus `invite.ics` (`calendar` in `buildMime`), which Outlook and Gmail show as a meeting
  invite; Resend gets `invite.ics` as an attachment and sends these emails one by one (its batch
  API takes no attachments). Actions log: `schedule_registrants_email`, `cancel_scheduled_email`.

- **About**: the community, the board (each card shows the member's French Tech responsibility,
  such as President or Commission lead, instead of their company), "Speakers we've hosted" (everyone who spoke
  at a past event, most recent first), institutional partners, "You can join us" cards and the
  contact form. About opens with a navy hero and an "On this page" index of its sections, in the
  same style as `/join`. Texts are edited in the admin (Site texts).
- **Resources** menu in the header (a drop-down; flat in the mobile menu): Tech Pulse, the
  Founder's Guide, Expanding to Thailand and Come work in France.
- **Thailand Tech Pulse** at `/tech-pulse` (Resources menu): our quarterly report. The latest
  edition leads with a Download button, then every edition with its quarter, a link to the summary
  post and the PDF. Editions are the published blog posts in the "Tech Pulse" category; the
  PDF is the post's first PDF attachment (or the first PDF linked in its text). The introduction
  is edited in Site texts. While membership is open (Settings > Membership), the PDFs are for
  members, with the same steps as event registration: the Download buttons ask for an email; a
  member downloads at once (and the browser is remembered for a year, so next time the buttons
  download straight away); someone new fills the free membership form, and the confirmation email
  opens their member page with the download. Links to the report file itself (`/media/…` in the
  post, old bookmarks) go through the same check, so it can't be fetched directly. While
  membership is closed, the PDFs are free for everyone.
- **Founder's Guide** at `/founders-guide` (Resources menu, footer, sitemap, once online): for founders
  starting or growing a startup in Thailand. A "Where are you?" picker (testing an idea, remote
  work, setting up a company, hiring and raising) shows the visa, structure and next steps; then
  visas compared, company structures (BOI or a Thai partner), a first-year budget estimator, taxes
  at a glance, a setup checklist, hiring, money and culture tips, who can help and a FAQ.
- **Expanding to Thailand** at `/expand-to-thailand` (Resources menu, footer, sitemap, once online): for
  established tech companies, often French, opening an office or a business in Thailand. Market
  figures, a five-question chooser that suggests an entry model and highlights its card, seven
  entry models compared (sell from home, distributor, representative office, branch, BOI
  subsidiary, Thai partner, regional hub) with invoicing, ownership, capital and setup time, an
  18-month roadmap, visas for the people you send, selling tips, local and cross-border taxes, a
  launch checklist, who can help and a FAQ.
- **Come work in France** at `/come-work-in-france` (Resources menu, footer, sitemap, once online):
  an English adaptation of La French Tech's "Come work in France" and French Tech Visa pages, for
  people in Thailand who want to work, found a startup or invest in France. An "Official
  websites and support" section (after the application steps) with cards for Welcome by Business France, La French Tech,
  France-Visas and ANEF (each track also has a "Full details on Business France" button). Why France (figures
  from La French Tech), the French Tech Visa (key facts and benefits: 4-year renewable Talent
  permit, no separate work permit, family), a track picker (employees, founders, investors) with
  each track's conditions and residence status, the innovative company criteria and attestation,
  five steps to apply from Thailand, where to find a startup job and get help (La French Tech job
  board, Next40/120, Welcome by Business France, French Tech communities, our events), a
  checklist, a FAQ and the official sources. Content in `src/lib/work-in-france.ts` with its own
  "last checked" date; `/french-tech-visa` redirects to its visa section. Links to the Founder's
  Guide once that is online. Its switch is stored as `frenchTechVisaOnline` (the page's first
  name).
- Each guide has an **online** switch (Admin > Website > Guide pages), off by default so the board
  can check the content first. Offline, the page answers 404 to visitors and is left out of the
  Resources menu, footer, sitemap and the other guide; a logged-in admin sees it with a "Preview,
  not online" bar (`src/lib/guides.ts`).
- Both guides link to each other (once both are online), cite sources on every card and show a "last checked" date. Each
  checklist keeps its ticks in the browser (localStorage, one key per guide). Content is edited in
  code, not in the admin: shared visas, taxes, tips, helpers, sources and the date in
  `src/lib/thailand-guides.ts`; page content in `src/lib/founders-guide.ts` and
  `src/lib/expansion-guide.ts`; shared blocks in `src/components/guide/`.
- **Thai page** at `/th` (ภาษาไทย in the header menu, `lang="th"`): La French Tech Bangkok, La
  French Tech and the Mission French Tech, our role, objectives and activities, in Thai, with
  Contact us buttons to the About contact form. Each `## ` heading of its text becomes a numbered
  section listed in the hero. The text is edited in Site texts (a default Thai text is built in).
  Thai glyphs use Noto Sans Thai, downloaded only for Thai characters.
- **Join the community** at `/join`, opened by the header's button and linked from Home and the
  footer: a navy hero with a "Ways to join" index, the free membership (perks, three steps and the
  form side by side), the WhatsApp community, listing a company in the directory,
  ways to get involved (volunteer, host an event, become a partner, speak), the newsletter and the
  contact form. The WhatsApp group is for members, so its invite link is never shown publicly
  (not in the header, footer or Home): members get it in their welcome email and on their member
  page; until sign-up opens, people ask for it with the contact form's "Join the WhatsApp group"
  topic. Links like `/join?topic=host#contact` open the form with that topic picked. The page's
  texts are edited in Site texts.
- **Free individual membership** (shown on `/join` once Settings > "Open free individual
  membership" is ticked): email, name, profile type, company, job title, LinkedIn, sectors of
  interest, optional phone, how they heard of us, the
  code of conduct and privacy consent, and an optional newsletter box (Turnstile and rate limits).
  Company, job title, at least one sector (up to 5) and how they heard of us are **required**
  wherever someone becomes a member (`/join`, an event registration by a newcomer, the claim page,
  the Tech Pulse download), checked in the browser and again on the server; on their member page
  members may leave them empty (older members may not have them).
  We email a single-use `member_confirm` link (7 days); `/member/confirm` asks for one click and
  the member is **active** at once, then gets a welcome email with the WhatsApp invitation, the
  next three events and a button to their member page. Signing up again with a member's address
  just emails their page link, and the page says the same thing either way. The team sees new members
  in the weekly summary email (no email per new member) and in Members > To review (it never blocks them; the line under the Members title gives the same
  count next to the active members and the sign-ups still waiting for email confirmation), can add
  notes and can suspend a member. Membership runs a year
  (`renewal_due_at`): a daily cron job emails a one-click reminder 30 and 7 days before
  (`member_renew` link, `/member/renew`), then marks the member **lapsed** with a last email;
  a lapsed member renews in one click from that email or their member page.
- **Admin dashboard** (`/admin`, helpers in `src/lib/dashboard.ts`): a greeting with the admin's
  first name (from their member record) and the days to the next event; six quick-action tiles
  (create an event, write a post, email the community, check in guests, add an organisation, edit
  the home page); **Waiting for you**, a list that only shows what needs the team (directory queue
  with its oldest item, unread messages, members to review, social media posts that failed in the
  last 14 days, renewals in the next 30 days, draft posts) or "All clear"; **Last 7 days**
  (website visits from Cloudflare, loaded after the page by `/api/admin/dashboard-traffic`;
  registrations and new members with the change from the week before and a daily sparkline;
  emails sent this month against the plan) with the totals of members, contacts and listings;
  the next five events with a date block, days to go and a fill bar; **Latest activity**
  (registrations, new members, submitted listings, messages); and the latest Change history entry.
- **Reports** (`/admin/reports/events`, `/admin/reports/members`, loaded by `src/lib/reports.ts`):
  a period picker (last 30/90 days, 12 months, this or last year, all time, custom dates;
  `src/lib/report-period.ts`; last 30 days by default, charted and exported per day, up to
  four months per week, then per month or year) with changes against the previous period, an event type filter, a
  one-event view (`?event=`, compared with the usual for its type, registration pace, arrivals at
  the door, companies, feedback and comments), first-timers vs returning, member share, feedback
  ratings and comments, and CSV exports of what is shown (`/admin/reports/*.csv`). Figures are
  computed in memory (`src/lib/event-stats.ts`, `src/lib/member-reports.ts`); charts are
  server-rendered SVG, no chart library (`LineChart` draws per-event figures as columns with
  `bars`). All four tabs share one layout: four key-figure tiles styled like the dashboard
  (`Kpi`: change against the previous period and a sparkline), the other figures in one compact
  **More figures** panel (`MoreFigures`), then charts, breakdowns and tables, and CSV exports
  (`/admin/reports/{events,members,traffic,emails}.csv`). Events adds **Coming up** (the next
  five events with seats taken against the usual for their type at the same number of days
  before), **When people register** (days before the event, and the median), the most regular
  attendees and the companies that come most. Membership adds the net change (joined minus lapsed
  members who stayed out), the renewal rate (from the `member_lapsed` and `member_renew` entries
  of the actions log), joined and lapsed per day, week or month, the path from attendee to member and
  **Regulars who aren't members yet**. A member's joining date is `member_since` (renewing resets
  `confirmed_at`, which no longer counts as a new member).
- **Website traffic report** (`/admin/reports/traffic`, `src/lib/traffic.ts`): the third Reports
  tab reads Cloudflare's GraphQL Analytics API from the server (Cloudflare dashboards can't be
  embedded) with the Worker secret `CF_ANALYTICS_TOKEN` (Account Analytics: Read). Same period
  picker: visits, page views and pages per visit with changes against the previous period, a
  chart per day, week or month, most viewed pages, referrers, countries, devices and browsers (Web
  Analytics beacon, on while Settings has its token), Core Web Vitals for real visitors (LCP, INP,
  CLS at the 75th percentile with the share of good page views, as in Observatory), and the
  requests and errors the Worker served. The account is found from the token
  (or `CF_ACCOUNT_ID`) and the figures are those of the `SITE_URL` host (or of the Web Analytics
  site `CF_WEB_ANALYTICS_SITE_TAG`, or the one whose beacon token is in Settings when the token may
  list sites); long periods are split into the spans Cloudflare allows and clamped to what it keeps (about six
  months of visits, three of Worker requests). Each part loads on its own and shows its error.
- **Visits from the site's emails** (`src/lib/email-links.ts`, `src/lib/email-visits.ts`, table
  `email_visits`, migration 0044): mail apps send no referrer and Web Analytics drops query
  strings, so Cloudflare files a click in an email under "Direct or unknown". `renderEmail` adds
  `utm_source=ftbkk&utm_medium=email&utm_campaign=<email>` to every link to the public site in the
  HTML and text versions (not `/admin`, `/api`, `/media`, other sites, or links already carrying
  `utm_` tags). The campaign is the template key (`member.welcome`, set by `applyTemplate` and
  passed as `EmailMessage.campaign`), `event-<slug>` for Event > Email attendees,
  `community-<subject>` for Email the community, `newsletter-<id>` for a newsletter, `test` for
  test emails, else `other`. The same campaign also goes with every email as a provider tag
  (`campaign`: SES `EmailTags`, Resend `tags`; `campaignTag()` in `src/lib/email.ts`), comes back
  in their events and is kept in `email_messages.campaign` (migration 0045), so one newsletter's
  opens and clicks are exact. The newsletter's unsubscribe page is never tagged. The Worker
  (`src/worker.ts`, before Astro) counts a GET with those tags per UTC day, campaign and page
  (user agents that look like mail scanners or bots are not counted) and answers a 302 to the same
  address without the `utm_` tags, never cached, so every click reaches the Worker and the edge
  cache keeps one copy per page. Website traffic shows them in "Where visitors come from" as
  "Emails from this site" (taken out of "Direct or unknown", never below zero) and in a **From the
  site's emails** section: total, chart, which emails (event emails by their title) and which
  pages. It reads D1 only, so it shows even without the Cloudflare connection. Counted from
  26.11.08 on.
- **Cloudflare usage** (`/admin/reports/cloudflare`, `src/lib/cloudflare-usage.ts`): the fifth
  Reports tab compares what the Cloudflare account uses with its plan's limits, with the same token
  as the traffic report (no extra permission). The plan (Workers Free or Workers Paid) is picked on
  the page and stored in the `cloudflarePlan` setting (no migration; the change goes in the
  Actions log). One card per limit, each with bars that turn amber at 80% and red at the limit:
  Worker requests (Free: 100,000 a day, shown for today and the busiest of the last 30 days; Paid:
  10 million a month, this month and the month-end projection), CPU time (Free: the slowest 1% of
  requests against 10 ms per request, and requests stopped for exceeding it; Paid: 30 million ms a
  month), D1 rows read (5 million a day / 25 billion a month) and written (100,000 a day / 50
  million a month), D1 storage (5 GB in all, 500 MB / 10 GB per database), R2 storage (10 GB) and
  class A / class B operations (1 and 10 million a month). Daily charts of requests and rows read
  and written with the daily limit dashed on Free. A plan line says whether everything is within
  the plan, and gives the estimated bill on Paid ($5 plus overage at the list prices in
  `PLAN_LIMITS`) or, on Free, what Paid would cost for the same usage. Limits are account-wide
  and counted in UTC days and months, as Cloudflare does; queries read
  `workersInvocationsAdaptive`, `d1AnalyticsAdaptiveGroups`, `d1StorageAdaptiveGroups`,
  `r2OperationsAdaptiveGroups` and `r2StorageAdaptiveGroups`, and each product shows its own
  error if it fails.
- **Newsletter report** (`/admin/reports/newsletters`, `src/lib/newsletter-report.ts`): a
  Dashboards and insights tab (the admin menu group formerly called Reports) with the newsletters
  sent in the period: newsletters, open and click rates over the tracked ones (provider events
  tagged `newsletter-<id>`), website visits (`email_visits`) with the change against the previous
  period; subscribers today (the Newsletters audience count), list joins and leaves from
  `contacts.newsletter_at`, unsubscribes through each newsletter's link; a per-newsletter chart and
  table, and the pages opened from them. `?newsletter=<id>` shows one newsletter
  (`loadOneNewsletter`): its figures against the 5 sent before it, unsubscribes, bounces, spam,
  opens and clicks by day after sending (first 14 days) and its pages.
- **Email report** (`/admin/reports/emails`, `src/lib/email-metrics.ts`): the fourth Reports
  tab shows what happened to the emails the site sent, with the same period picker: emails sent,
  delivered, opened and clicked (rates against delivered), bounced and marked as spam, each with
  the change against the previous period, a chart per day, week or month, a **By provider** table that
  always lists Resend and Amazon SES (emails sent, delivered, opened, clicked in the period, the last
  update each one sent, and whether it is connected), so Resend's figures stay visible after the
  switch to SES and a webhook that went quiet shows, and a table per subject (one community email, one event's reminders…). Neither
  provider has a statistics API (Resend's email list only gives each email's latest status and
  keeps 30 days), so the figures come from their webhooks into the `email_messages` table
  (migration 0041; one row per email with the first time each step happened, no recipient
  address): Resend's webhook posts to `/api/resend-events`, checked against the Svix signature
  with the Worker secret `RESEND_WEBHOOK_SECRET`; Amazon SES events (through its configuration set
  `ft-bkk-site`, `SES_CONFIGURATION_SET` in `wrangler.jsonc`) arrive through the same SNS topic as its bounces, at `/api/ses-events`.
  Resend permanent bounces and spam complaints also go on the do-not-email list. A **plan usage** box
  compares the emails sent today and this month (UTC, recipients counted) with `EMAIL_DAILY_LIMIT`
  and `EMAIL_MONTHLY_LIMIT` (Resend Free: 100 and 3,000; empty with SES hides it). Figures start the
  day the webhook is set up; opens and clicks need tracking turned on for the sending domain.
- **Member admin and reports**: Members > All members filters on status, profile,
  sector, joined dates, events attended, no-show rate and newsletter, and exports the filtered
  list as CSV (`/admin/members.csv`, `src/lib/member-list.ts`). Reports > Membership
  (`/admin/reports/members`, `src/lib/member-reports.ts`) shows growth, profile type and sector,
  members at events, event-goers who became members and members' ratings.
  Members can cancel an upcoming registration or leave a waitlist from their member page
  (`cancelRegistration` in `src/lib/registrations.ts`, shared with the email cancel link).
- **Members-only events** (once membership is open): the registration box asks only for the
  email, the optional note and the photo notice. An active member is registered at once with the
  details of their membership. Any other email gets the free membership form in the same box;
  submitting it sends one email (`member.confirm-event`), and the click makes them a member and
  registers them (`members.pending_event_id`), then the member page says how it went. An email
  we already know (past registrations or a contact card) that isn't a member gets a "Welcome
  back" message instead and the `member.claim-event` email: a `member_claim` link whose
  `ref_id` is the event, to `/member/claim` prefilled from what we know, which makes them a
  member and registers them. While membership is closed, the full registration form works as
  before, with company, job title and how they heard of us required. While `EMAIL_FROM` is Resend's test sender, the Dashboard and Settings warn that emails
  only reach the Resend account owner.
- **Claim your membership**: in Contacts, tick people and **Invite to join** to email them a
  `member_claim` link (60 days) to `/member/claim`, a form prefilled from their contact card; the
  link proves the email, so the membership is active at once. Members and people invited in the
  last 30 days are skipped; the invitation date shows on the list.
- **Email the community** (`/admin/community-email`): one message to the active members, the
  newsletter subscribers, all contacts (minus those who said no to emails, with a PDPA note and
  the count without consent), the people in some **groups or tags** (same consent rule as all
  contacts; the count updates as boxes are ticked, and the history shows which ones), a list imported from a CSV file (email required, name optional,
  deduplicated and previewed before sending) or the contacts ticked in Contacts (**Email…**).
  The message is Markdown with a live preview of the real email, link and image buttons, and a
  picker that inserts published events and blog posts as cards (`{{event: slug}}`,
  `{{post: slug}}`, rendered with tables for email clients by `src/lib/email-markdown.ts`). Test
  send, duplicate guard, a warning when the audience exceeds the provider's daily cap
  (`EMAIL_DAILY_LIMIT`, 100 on Resend Free; ignored while SES sends) and the list of what was sent (`community_emails`).
- **Newsletters** (`/admin/newsletters`, `src/lib/newsletters.ts`, tables `newsletters` and
  `newsletter_sends`, migration 0045): richer emails built from **blocks**
  (`src/lib/newsletter-block-defs.ts` for what each block asks, `src/lib/newsletter-blocks.ts` for
  the checks and the table-based email HTML, `src/scripts/newsletter-builder.ts` for the builder):
  header (banner, small line, title, introduction), text (Markdown), picture, photo grid (2 or 3 a
  row), key figures, percentage bars, people (photo, name, role), event card (upcoming or past),
  blog post card, **event recap** (a past event's figures, first photos, speakers, slides, video,
  write-up and partner logos, each part ticked or not), picture and text, video (YouTube picture
  linked to it), button, logos and divider. Blocks are added anywhere, moved, duplicated, folded
  and removed; photo grids, people and logos can be filled from an event (its recap photos,
  speakers or partners, `/api/admin/newsletter-event`), and people cards can be picked one by one
  from Board and speakers (a drop-down grouped by board, institutional and speakers); pictures upload to R2 like the blog
  editor. A live preview (`/api/admin/newsletter-preview`) shows the real email at computer or
  phone width and lists what still stops sending. New newsletters start from a template (news,
  event recap, blank). Audience: newsletter subscribers (default), members, all contacts, or
  groups and tags; people who said no to emails are always left out. **Schedule** (Bangkok time) or
  **Send now**: the cron (every 5 minutes, `runNewsletters`) freezes the list in
  `newsletter_sends` when sending starts and sends in batches of 50, about 4 minutes per run, so a
  big list or an outage resumes where it stopped and nobody gets it twice (a lease on the row keeps
  two runs apart). A refused batch waits 30 minutes × the failures in a row, and the newsletter
  stops after 5 (Try again on its page). Each email carries a personal unsubscribe link
  (`/newsletters/unsubscribe?t=…`, GET shows a button) and one-click `List-Unsubscribe` headers
  (`/api/newsletter-unsubscribe`, POST, handled in `src/worker.ts` before Astro), which record
  "no" on the contact card and which newsletter it was. Once sent, the page shows its figures:
  sent, delivered, opened, clicked, bounced, spam, unsubscribed (tag `newsletter-<id>`) and the
  website visits from it with the pages visited. With "Publish it on the website" ticked, it gets
  a web version at `/newsletters/<slug>` ("View in your browser" in the email, `{name}` becomes
  "there") and is listed at `/newsletters` and in the sitemap. Deleting someone's data deletes
  their `newsletter_sends` rows.
- **Email delivery** (`/admin/email-delivery`): emails go through Resend or Amazon SES, picked
  on the page under **Sending service** for each kind of email (`emailKindOf()` in
  `src/lib/email.ts`: automatic emails, bulk automatic emails from the template keys in
  `BULK_CAMPAIGNS` (`event.reminder`, `event.join-link`, `event.feedback`, `event.cancelled`, `member.claim`),
  community emails from campaigns `community-…` and `event-…`, newsletters from `newsletter-…` or
  `kind: 'newsletter'`). Settings key `emailProvider` holds the automatic emails' service and
  `emailProviders` the bulk, community and newsletter ones (empty = the same as automatic emails), read by `emailProvider(env, kind)` in
  `src/lib/email.ts`; a batch is one kind; only services whose key is set are offered; `EMAIL_PROVIDER` in
  `wrangler.jsonc` is the default until a choice is saved, and the fallback if the chosen key is
  removed; each switch is in the Actions log). `EMAIL_DAILY_LIMIT` and `EMAIL_MONTHLY_LIMIT` only
  apply while Resend sends. SES messages are raw MIME signed with `aws4fetch` in `src/lib/ses.ts`,
  sent at `SES_SEND_RATE` per second. **Automatic fallback** (settings key `emailFallback`, on
  by default, the switch is in the Actions log): when the chosen service refuses an email for any
  reason except a bad address (`isRecipientError()`: a 400/422 about an invalid recipient), such
  as a network error, a 429 rate limit or quota (Resend's `daily_quota_exceeded`), a 5xx, a key
  that no longer works (401/403) or a paused SES account, `sendEmail()` tries the other service
  once and `sendEmailBatch()` sends the emails not sent yet through it (SES's `alsoSent` keeps the
  ones that went out in the same second from going twice). While `EMAIL_DAILY_LIMIT` or
  `EMAIL_MONTHLY_LIMIT` is set, an email or batch bigger than what Resend has left
  (`resendRoom()`, counted from Resend's events in `email_messages`) goes straight through Amazon
  SES, and Resend is never used as the fallback past its cap; Email the community then shows no
  daily cap. No fallback for a test send or when the other service has no key. Each fallback is a
  row in `email_fallbacks` (migration 0057: kind, campaign, subject, from and to service, the
  first service's error shortened, how many emails, whether the other service sent them), listed
  on the page (latest 30). Both functions return `provider`, the service that sent. The email
  reports stay right without more work: each provider reports its own emails
  (`email_messages.provider`). Test send through either provider. SES
  bounces and complaints arrive from SNS at `/api/ses-events?key=…` (handled in `src/worker.ts`
  before Astro), fill `email_suppressions` (migration 0040), and every send skips those
  addresses; the page lists them with a Remove button. **Setup** on the same page sets every
  email value from the admin (`src/lib/email-setup.ts`): `EMAIL_FROM`, `RESEND_API_KEY`,
  `RESEND_WEBHOOK_SECRET`, `EMAIL_DAILY_LIMIT`, `EMAIL_MONTHLY_LIMIT`, `AWS_SES_ACCESS_KEY_ID`,
  `AWS_SES_SECRET_ACCESS_KEY`, `AWS_REGION`, `SES_SEND_RATE`, `SES_CONFIGURATION_SET`,
  `SES_EVENTS_KEY` (with a Generate button) and `SES_EVENTS_TOPIC_ARN`, plus the Resend webhook
  and SNS subscription addresses to copy. Values live in the `email_setup` table (migration
  0043, kept out of `settings` because public pages read that one) and win over the Worker
  variable or secret of the same name, read through `emailEnv()`; an empty admin value falls back
  to the Worker's. Secrets are write-only (masked to their last four characters); the Actions log
  records the names of the changed settings only. Setup outside the admin: docs/deploy.md,
  section 6b.
- **Member page** at `/member?token=…` (a reusable `member` link, 30 days, sent in every member
  email; no passwords): membership dates, the WhatsApp button, their events (coming up and past),
  their profile to edit, and **Leave**, which deletes the member row (event history stays until
  they use My data). `/member` without a link offers **Send me my link**, and the footer links
  "My membership" while sign-up is open. Confirming a membership also creates the person's
  contact card (an existing one is left alone), so members show in Contacts (with a Member badge,
  a Membership line on their page and a Membership column in the CSV) and in My data, which lists
  the membership. Deleting a contact (in the admin or from My data) deletes their membership too.
  Active members count as members for member priority on events, like owners of member companies.
  The default privacy notice covers membership (migration 0023 updates the live text only if it
  was never edited).
- **Newsletter sign-up** on `/join` with double opt-in: name and email (Turnstile and rate limits)
  send a confirmation link (a single-use `newsletter` code in `magic_tokens`, valid 7 days); the
  `/newsletter` page asks for one click (so link scanners can't subscribe anyone) and records the
  consent, dated, on the person's contact card (created if needed).
- **Ecosystem**: a directory of French startups, companies, service providers, investors,
  incubators, schools and institutions in Thailand. Anyone can request a listing; owners manage
  it through one-time email links (no accounts) and confirm it once a year. Free membership with
  a Member badge, approved in the admin (the "company membership", separate from individual
  membership: Settings > "Accept company membership applications").
  The Member badge comes only from the listing's Company membership (`member_status = 'member'`);
  the Badges checkboxes hold Sponsor and Board only (`MANUAL_BADGES`, `listingBadges()` in
  `lib/directory.ts`), so a badge never shows twice. Migration 0053 turned hand-ticked "Member"
  badges into memberships and removed `member` from `organisations.badges`.
  The team can keep a private note on each listing (Ecosystem > All listings or the listing's
  page; `organisations.admin_notes`, never shown on the site), also shown in the review queue.
  "Founded (year)" is optional and accepts 1800 up to the current year, checked when the form is
  sent (not when the Worker starts, when its clock still reads 1970).
  On a listing's admin page, "Invite someone to claim it" emails the claim link
  (`/ecosystem/<slug>/claim`, `inviteToClaim()`), and "Or send the link yourself" shows the same
  link with a Copy button so the team can send it personally; either way the person verifies
  their email and the team approves the claim.
  Categories (`CATEGORIES` in `lib/directory.ts`, keys stored in `organisations.category`): French
  startups, French companies in Thailand, French-speaking service providers, Thai startups, Thai
  companies, Thai service providers, investors, incubators and coworkings, schools and
  universities, institutions.
  **Named owner**: the Get listed form (`/ecosystem/submit`) and the claim form ask for a required
  first name and family name and the person's own email; shared mailboxes (info@, contact@,
  sales@…, `SHARED_MAILBOXES`/`personalEmail` in `lib/forms.ts`) are refused. The name is saved as
  `organisations.owner_name` (migration 0056; an approved claim sets it when the listing had no
  named owner) and shows in To review ("Submitted by", "Current owners"), the listings table and
  the listing's admin page, where the team can edit it. The confirmation email greets the first
  name. Email verification and the moderator's approval are unchanged.
  **Blocked senders** (`lib/blocked-senders.ts`, table `blocked_senders`, shared with the contact
  form's Spam and block): each card in To review has "Spam?" buttons that reject the request
  with `decide({ block: 'address' | 'domain' })`. That adds the address or `@domain` (webmail
  domains only by address), emails nobody, and also rejects, silently, the sender's other open
  requests and unverified listings (`notify = false` on `rejectListing`, `decideChange`,
  `decideClaim`, `decideMembership`). `blockedBy()` is checked on `/ecosystem/submit`, the claim
  form, both email confirmations, `/ecosystem/manage`, `/join` (membership and newsletter) and
  `/tech-agenda/suggest`: the visitor sees the usual answer, nothing is saved or sent. Event
  registrations are not blocked. The list is under Admin > Ecosystem > Blocked senders (block,
  unblock; logged as `block_sender`/`unblock_sender`). Migration 0065 blocks @thereisnomoat.fyi
  and rejects its open listings and claims.
- **Partners**: any listing can be a partner of La French Tech Bangkok, in a partner group
  (institutional, corporate, investors and VCs, coworkings and venues, hospitality, experts, schools
  and universities, community and media by default; the admin can add, rename, reorder and remove
  groups, saved in `settings.partnerGroups`, defaults in `lib/directory.ts`), whatever its
  directory category. `/ecosystem` opens with a compact header and **All organisations** right
  under it, so listings show above the fold (on phones only the search shows, the other filters
  fold behind a "Filters" button). The **Partners** section (`#partners`, linked from the header's
  "Our partners" button) follows the directory: a logo wall per group, then a "Become a partner" call that opens the contact form on the Partnership topic. Partner
  listings carry a Partner badge and the directory has a Partner filter. Partners ticked "Show on
  Home" feed "They support La French Tech Bangkok" on Home, in their order: the directory is the
  only place partners are managed (Admin > Ecosystem > Partners, or the listing's page).
- **Events**: upcoming and past events with built-in registration: capacity, waitlist with
  automatic promotion, **guests** (a registrant can bring up to 5 anonymous guests, no names asked;
  each takes a seat and counts in every registration and attendance number, shows as "+2 guests"
  in Registrations, the CSV, check-in, the ticket and the member page, and in the confirmation
  email), an optional **"Anything we should know?"** question (dietary needs,
  accessibility, who they'd like to meet; shown to organisers in Registrations, the CSV, the
  check-in screen and the contact's event history), check-in flags people who aren't members and
  can enrol a walk-in as a member (they get the confirmation email), **admins can add registrants**
  themselves in Registrations (pick members, type someone in, or import a CSV with a downloadable
  template; `src/lib/add-registrants.ts`), confirmation email with a calendar invite, reminder the day before, QR
  ticket and cancel link, **speakers** (a "Who's taking the stage" section of cards with photo,
  role such as Keynote speaker, Moderator or Panelist, title, company, talk title, an optional short
  bio for the event and LinkedIn; picked from People, or from contacts and members tagged Speaker, who get a People card made from their contact card and membership profile (`people.contact_id` remembers the contact so they are never offered twice, and the card follows later edits of the contact card or membership profile, `src/lib/speaker-sync.ts`), and reused across events; a photo can be uploaded for each speaker right in the event's Speakers section and is saved on both the People card and the contact card, and contacts have their own photo (`contacts.photo_key`, Contacts > a contact > Photo) that their People card starts with and stays in step with), **hosts, sponsors and partners** with their logo (linked to
  their ecosystem listing or website, shown on the event page, "Hosted by" next to the venue, and
  named in the confirmation and reminder emails), and a **feedback email** the day after (one-click 1 to 5 rating, then
  an optional comment; results in the admin's Reports). Past events can show a **recap**: a
  photo gallery (with a lightbox), slides to download, the video (YouTube and Vimeo play on the
  page, cookie-free) and a card linking to the blog write-up. The recap opens with the event's
  **figures** (`src/lib/recap-stats.ts`): the people who came, guests included (checked in, or
  registered when check-in wasn't used), the number of companies (distinct company names, "freelance"
  and the like left out), the average feedback rating once at least 3 people rated it, and the
  speakers. Counts only, never names; a past event with figures but no photos yet still shows
  them. Past events with a recap get a "Recap" badge in the events list.
- **Blog**: posts with categories, authors, images and PDF downloads. RSS at `/rss.xml`. Authors
  are typed by hand or picked from the board (Board and speakers): picking fills the name, French
  Tech role (else job title) and LinkedIn; the post page matches the name to show their photo. Each
  post has editable SEO fields (title, meta description, keywords, social image, hide from search
  engines), pre-filled with automatic values from the post (`src/lib/seo.ts`); only overrides are
  stored. Drafts and scheduled posts have an admin-only preview at `/admin/posts/<id>/preview`
  (same `PostPage` component as `/blog/<slug>`, preview band, noindex, no-store), linked as
  "Preview the page" from the editor.
- **Event recaps written with AI** (Blog posts > **Write an event recap with AI**,
  `/admin/posts/ai-recap`): pick a past event, say what to highlight, optionally add the recording,
  and Workers AI writes a draft post. Model: DeepSeek V4.1 Flash (`@cf/deepseek-ai/deepseek-v4.1-flash-1017`,
  1M-token context, about $0.02 a post, needs Workers Paid), falling back to GPT-OSS 120B
  (`@cf/openai/gpt-oss-120b`, works on Workers Free) when it fails; names in `src/lib/ai-recap.ts`.
  The model reads the event's description, speakers, hosts and partners, its recap figures, the
  attendees **in aggregate only** (kinds of job from job titles, member profiles and sectors, how
  they heard, ratings), the themes of feedback comments and registration notes (cleaned of emails,
  phones, links and handles, never to be quoted), the text of the recap PDF slides (Workers AI
  `toMarkdown`, free for PDFs) and the transcript. It never sees names, emails or companies of
  attendees (PDPA); the answer is cleaned of contact details again. **Recordings**: the admin's
  browser decodes the video or audio file (Web Audio, 16 kHz mono), cuts it into one-minute WAV
  pieces and sends each to `/api/admin/ai-recap/transcribe` (Whisper large v3 turbo, $0.0005 a
  minute); the file itself is never uploaded, so the Worker's CPU stays small. A transcript can be
  pasted instead (YouTube, Zoom). Video links (YouTube) can't be watched by the AI. **Visuals**:
  the model places up to three recap photos (`{{photo: N}}`) and three PDF slide pages
  (`{{slide: D, page P}}`); the browser renders those pages with pdf.js, uploads them and
  `/api/admin/ai-recap/slides` puts them in the draft. An optional cover illustration is drawn by
  FLUX.1 schnell (abstract, no people); otherwise the cover is the first recap photo or the event
  cover. `/api/admin/ai-recap/draft` answers in JSON lines (progress, a keep-alive every 15 s while
  the model writes, then the post id), saves the post as a draft and links it as the event's
  write-up when the event has none (the event's recap form then lists that draft). These calls
  don't purge the edge cache. Usage counts against the account's Workers AI allowance (10,000
  neurons a day free; a recap with an hour of recording uses about 4,000).
- **Share images and social media** (Admin > Emails and social media > Social media posts): every event and blog post gets a
  1200x630 share image (official logo, red label, title, date and venue or byline, its photo),
  used as `og:image` so LinkedIn, Facebook and WhatsApp previews look right. The admin's browser
  draws it on a canvas whenever the event or post is opened in the admin and its title, date,
  venue or photo changed (`lib/share.ts`, `lib/share-image-client.ts`); public pages fall back
  to the cover while it is out of date. Each event or post has a Share page: download the image,
  copy the text, open it in WhatsApp, and schedule the announcement on a chosen date and time plus,
  for an event, a reminder the day before (09:00 by default). The cron (every 5 minutes) publishes what
  is due: on the LinkedIn and Facebook pages and the Instagram account through their APIs once
  connected (`docs/deploy.md`),
  otherwise by an email to the admin who scheduled it with the text and a one-tap WhatsApp
  button. WhatsApp has no API for groups, so WhatsApp posts are always that email. A reminder
  whose event moved to another day, or a post about a cancelled or unpublished event or post, is
  cancelled instead of posted.
  Pages without their own image (Home, About, Ecosystem, Events and Blog lists, guides) share
  `public/brand/share-default.jpg`: the official logo and "La French Tech Bangkok" on navy next to
  the Bangkok skyline, 1200x630. It replaced the French Tech Connect visual from the Wix site. To
  redo it, edit the file and give it a new name (WhatsApp, LinkedIn and Facebook cache previews by
  image URL); LinkedIn's Post Inspector and Facebook's Sharing Debugger refresh a cached preview.
  The **Connected pages** box says per network whether it is connected and which Worker value is
  missing (`networkSetup()` in `lib/social.ts`: `LINKEDIN_ORGANIZATION_ID` /
  `LINKEDIN_ACCESS_TOKEN`, `FACEBOOK_PAGE_ID` / `FACEBOOK_PAGE_TOKEN`, `INSTAGRAM_ACCOUNT_ID` /
  `FACEBOOK_PAGE_TOKEN`), with a folding **How to connect** guide per network (developer app,
  token, page ID, Cloudflare secret, `wrangler.jsonc`).
  **Instagram** posts on the Instagram business account linked to the Facebook page, with the
  same page token (it needs the `instagram_basic` and `instagram_content_publish` permissions too)
  and the account ID in `INSTAGRAM_ACCOUNT_ID`. The Graph API makes a media container from the
  image's public URL and the caption, waits until Instagram has fetched it, publishes it and reads
  back the post's permalink. Instagram needs an image and takes only JPEG between 4:5 and 1.91:1,
  so the post uses the up-to-date share image, else `brand/share-default.jpg`, never a cover of
  unknown shape (`instagramImagePath()` in `lib/share.ts`); the caption is cut at 2,200 characters
  and its links are not clickable. Instagram is ticked by default on the Schedule form once
  connected. Until then an Instagram post arrives in the same email, with the image's address to
  save and post by hand.
- **Code of conduct** at `/code-of-conduct`: how everyone is expected to behave at events, in our
  online groups (WhatsApp, LinkedIn) and on the website, and how to report a problem. Linked in
  the footer, on every event page and in the registration form. The text is edited in the admin.
- **Privacy** (Thailand's PDPA): a privacy notice at `/privacy` (what we collect, why, who sees
  it, how long we keep it, people's rights), linked in the footer and under the registration form,
  editable in the admin. Every email sent to registrants (confirmation, waitlist promotion,
  reminder, feedback request, event cancelled, "Email registrants") has a **Manage or delete my
  data** link to `/my-data?token=…` (the registration's own token, kept when someone registers
  again after cancelling, so older links keep working). That page shows what we hold about the
  person (details, events with their own answers and feedback, tags), lets them unsubscribe from
  the newsletter, and lets them delete all their data after a confirmation step (the same as
  "Delete this contact" in the admin: freed seats go to the waitlist). Deleting a contact also
  strips their details from the admin actions log (the deletion itself is logged under a short
  hash, not their email). Opening the link never deletes anything. People without an event email
  to hand use **Delete my data** in the footer (also offered on `/privacy`): `/my-data` asks for
  their email (with Turnstile and a rate limit) and, only if the site holds data for it, emails a
  link that works for 24 hours (`/my-data?code=…`, a single-use `data` code in `magic_tokens`). The
  page always answers the same way, so it doesn't reveal whether an address is known.
- Every URL of the old Wix sitemap (101 pages, events, posts, categories, sponsors, team and
  member profiles, listed in `scripts/data/wix-sitemap-urls.txt`) answers with a permanent 301
  to the same content on the new site (`src/lib/redirects.ts`). Event, post, ecosystem and
  category URLs are checked against the slugs in D1: a slug that changed on import
  (`safecomms` -> `safecoms`, `wyzauto-` -> `wyzauto`, `french-tech-connect-54-1` ->
  `french-tech-connect-54`) still lands on its page, and one that no longer exists lands on the
  listing instead of a 404. Known renames go in `LEGACY_SLUGS`. The `www` / bare twin of
  `SITE_URL` redirects to `SITE_URL` in the same hop. `sitemap.xml`, `robots.txt` and `rss.xml`
  are generated. Every absolute link (canonical URL, social image, sitemap, structured data, emails)
  uses `SITE_URL` (`src/lib/site.ts`), so the domain switch is one line. Any other host serving the
  Worker (version previews, workers.dev after the switch) sends `X-Robots-Tag: noindex`. Pages
  without their own description use a default one (Admin > Settings > Site description overrides
  it); posts, events and listings carry schema.org data (BlogPosting, Event with speakers,
  Organization) and the home page adds the WebSite name Google shows in results.

- **One registration for a series**: events whose type is Other with the same series name (e.g.
  "FT Exchange") get `/events/series/<slug of the name>` (`src/lib/event-series.ts`,
  `src/pages/events/series/[slug].astro`) as soon as two of them are coming, published, listed, not
  private and take registrations. Connect, Talk and Select never do. With fewer than two left,
  the address redirects (302, `seriesFallbackPath`) to the one event still coming, or after the
  last one to the series' latest event, so links in sent emails and posts never end on a 404. The page shows the events'
  cards and the same registration box as an event page (members by email, newcomers through the
  free membership form, past attendees through the prefilled claim link). A member is registered
  for each event still open, one by one through `registerForEvent`, so every event sends its own
  confirmation with ticket and calendar file, and later its join link, invitations and reminder;
  full events put them on that waitlist and closed ones are skipped, each said on the page. A
  newcomer's confirmation email (`member.confirm-event`) and a past attendee's claim email
  (`member.claim-event`) name all the events; their link carries `&series=<slug>`, and confirming
  registers them for the first event (`pending_event_id` / the token's event as before) and the
  other coming events of that series (`otherSeriesEvents`, only when the first event is in it).
  The member page then lists each result (`&event=a,b&reg=registered,waitlist`). Each event page in
  such a series shows "Part of the … series" with a **Register for both events** button above its
  form. No migration.
- **Event cards and buttons in posts**: a line `{{event: slug}}` in a post shows that event's card
  (the Events page design; tags on following lines sit side by side; unpublished events are left
  out) and `{{button: /events/series/ft-exchange | Register now}}` a button (site links or https
  only). `postBlocks` in `lib/markdown.ts`; `plainText` drops the tags from excerpts. The editor's
  own preview still shows them as text: **Preview the page ↗** shows the real result.

- **Tech agenda** (`/tech-agenda`, Resources menu; 26.12.19, migration 0060): tech events run by
  other organisers in Bangkok, the rest of Thailand, Singapore, the rest of ASEAN, France and
  online, named apart from our own Events (a strip under the header links to them). Filters
  Where / Topic / Price are plain links (each view cached on its own); "Big conferences coming
  up" (unfiltered view), then cards by month in the EventCard frame: picture, date block, Free or
  price tag, city, topics, venue, organiser, summary, lineup. Each event has a page
  (`/tech-agenda/<slug>`) with its description, program, lineup, price, language, map link, "Go
  to the event website" (the organiser's page: we take no registrations) and an `.ics` file. Times
  show in the event's own zone ("18:30 Paris time"). **Suggest an event** (`/tech-agenda/suggest`,
  Turnstile, 10 an hour per connection): a link, an optional email and note; it is read like any
  other and always waits in To review. Tables `agenda_sources` and `agenda_events`.
- **How events are found** (`lib/agenda.ts` pure parts, `lib/agenda-run.ts`): each cron run with
  something due reads up to two sources (next check 09:00 Bangkok daily, or Mondays) and three new
  event pages. A source page's schema.org `Event` JSON-LD (Eventbrite, Luma, Meetup…) or calendar
  feed (`.ics`) is read directly, and Workers AI keeps the tech ones (the team's "What counts as a
  tech event" text) and gives topics; a page without either is turned into Markdown (Workers AI
  `toMarkdown`) and the AI lists its events. Then each new event's own page is read (JSON-LD,
  `og:image`, the AI for summary, description, program, lineup, language, "big conference"). The
  picture is copied to R2 (`agenda/`). Same model and fallback as the AI recap (DeepSeek V4.1
  Flash, then GPT-OSS 120B). The same link twice is one event (`urlKey` drops tracking, `www.`,
  `lu.ma`); two links for one event (same day, similar title) are flagged for Merge. A known event
  whose date, venue or price changed on the source is updated (a note says so), unless the team
  saved it. Past events and regions not ticked are skipped; a page that can't be read is tried
  twice, then waits in To review with a note. An event going live by itself clears the edge cache.
  Seeded with 104 sources and 34 events from the December 2026 research
  (`/mnt/project-files/ft-bkk-rebuild/tech-agenda-research/` in the project files): organisers'
  own pages publish automatically, listing sites wait for a review. Pages built only by
  JavaScript (some Luma lists, e27) show 0 events: use their calendar feed instead. Needs the
  Workers Paid plan for the CPU of large pages, like the AI recap.
- **First full run** (migration `0061_tech_agenda_first_run.sql`, December 2026): done once by
  Claude instead of Workers AI, so the page did not start empty. Every upcoming event of the
  research, plus the ones found while checking (SGInnovate, Only Devs, FTCC…), was read on its
  own page; 76 are published with "Claude scouting run, December 2026" as where they were found,
  two with unclear dates wait in To review. Rows the team already saved are not touched. A
  published event that has a picture link but no copy yet gets its picture copied to R2 by the
  cron, four per run, three tries each (`copyPictures` in `lib/agenda-run.ts`).
- **Review with the 26.12.22 checks** (migration `0064_tech_agenda_review.sql`, 15 December 2026):
  Claude read the loaded events again on the organiser's own page. 66 rows updated (7 listing links
  replaced by the official page, kept in `listing_url`; 15 prices; 35 pictures or logos, with
  `image_kind`; dates, times and venues), with `checks` and a note "Checked by Claude…"; three
  doubtful events (not really tech, dates only from a listing, no year) back in To review. The
  dozen whose page could not be read are left to the cron's re-read. `copyPictures` keeps a
  `logo` kind.
- **Editorial rules and touchless publishing** (26.12.25, migration 0066, `lib/agenda-quality.ts`,
  review by Fable 5.2 in the project files `tech-agenda-research/fable-review-2026-12-16.md`):
  - _What is kept_ (`judge`): in Bangkok and Thailand every tech event, small meetups included.
    Elsewhere (Singapore, ASEAN, France, online) only large events: a score from the title
    (summit, expo, festival, congress… 2 points; conference, forum, world… 1), several days, a
    lineup of 12 or more, the AI's "large" answer, a list of flagship events (VivaTech, WAICF,
    Devoxx, Black Hat, GITEX, TOKEN2049, Singapore FinTech Festival…); small formats (meetup,
    talk, workshop, mingle, breakfast, webinar…) count −3. 2 points to stay, 3 in France. Always
    dropped: academic paper conferences that charge authors (IFERP, academicsworld, WASET…,
    "International Conference on…" with US$ fees) and non-tech events (defence, carbon markets,
    construction, property, jobs). "Big conference" is set by the same score (3 or more), not by
    the AI alone. Dropped events go to Not relevant with the reason; a listing whose title already
    says it is saved as Not relevant without reading its page, and the same event under another
    link (same day, similar title, any status) is not added again.
  - _Prices_ (`normalisePrice`, `ticketLines`): the page's ticket data first, then the AI's price
    only when every amount is on a ticket line of the page, then the ticket lines themselves (not
    on Meetup, Luma, Eventbrite and other platforms, whose pages show other events). Lines with
    members, attendees, prizes, funding, discounts are ignored; years, sums above a ticket's size,
    and a stray "1" or "3" next to a real pass are dropped. One way of writing: "฿3,000",
    "€499 – €1,999", "Up to $615.41". A set price changes only for the page's own ticket data.
    "Not shown"-type answers are cleared from organiser, venue and address.
  - _Touchless_: an event publishes by itself when the double check confirms its date and link
    (or it is on an event platform), its price is not in doubt and the AI says it is tech, whatever
    the source (all sources set to Publish automatically by 0066; "Review first" still works).
    To review keeps only real doubts: AI down, page not read, date unconfirmed, maybe cancelled,
    maybe not tech, visitors' suggestions. A re-read that confirms a waiting event publishes it.
    Events already on the agenda are judged once by the cron from what is stored (`judgeLoaded`,
    60 per run, `judged_at`).
  - The public page no longer repeats the three big conferences in the month list.
  - 26.12.26 (migration 0067): a city that is not in Thailand on a Bangkok source ("Turin, Italy"
    from a dev.events Bangkok list) is outside the agenda (`regionOf`, and `judge` for stored
    events); an event known only from a listing site with no organiser is dropped, and abroad such
    an event loses 2 size points; a lineup that only repeats the title is cleared. Every event is
    judged again, and waiting ones are read again at once (0066 had postponed re-reads).
- **Prices** are kept as the organiser shows them, in their own currency (never converted). Several
  ticket types show as a range from the cheapest to the dearest (`฿450 – ฿900`; a 0 next to paid prices is a
  "Get notified" option, not a ticket, so `lowPrice 0, highPrice 929.58` reads `Up to US$929.58`), from schema.org offers or the AI.
- **Checking what was found** (26.12.22, migration 0063, `lib/agenda-check.ts` pure parts):
  - _Organiser's own page._ When an event's link is a listing site (dev.events, 10times,
    allevents, fintechnews…, `AGGREGATOR_HOSTS`), the site follows the listing's "official
    website / register / tickets" links (and JSON-LD `url`/`sameAs`) to the organiser's page and
    keeps it only when it names the same event (similar title, or the same date on the page). That
    page becomes the event's link; the listing stays in `listing_url`, so the listing never makes a
    second copy. Example: FOSSASIA Summit 2027 on dev.events → eventyay.com.
  - _Prices_ come from the organiser's schema.org offers, then prices on lines that talk about
    tickets, then the AI's price only if that price is written on the page; with none, the ticket
    page linked from the event page is read once ("from ฿400 for students" → `฿400 – ฿8,000`).
  - _Pictures_: the page's photo (og:image, twitter:image, JSON-LD), then its logo or icon (96px or
    larger), then the listing's; up to 3 are tried, the bytes must be a real image.
    `image_kind` = `logo` shows it whole on a light tile instead of cropped.
  - _Double check_ (`verifyFacts`): the date, venue and price are looked for in the page text
    itself (English and French months, ranges like "7-9 March"). When the date is not found or the
    price disagrees, the fallback model reads the page a second time and must quote the line it
    used; an answer whose quote is not on the page is ignored. The result is kept in `checks`
    (`date`, `venue`, `price`, `link`: ok / unconfirmed / conflict). An event publishes by itself
    only when date and link are ok, the price is not in conflict and the page does not say
    "cancelled" or "postponed"; otherwise it waits in To review with a note.
  - _Later updates_ (`recheckEvent`): published and to-review events the team never saved are read
    again (`next_check_at`): every 14 days when more than 60 days away (7 when something is
    missing), weekly within 60 days, every 2 days within 14, daily in the last 3 days, never after
    the event. Missing fields are filled; date, venue and price change only when the page confirms
    the new value (note "Updated from the event page on …"); a photo replaces a logo; "cancelled"
    moves it back to To review. A page unchanged since the last read (`page_hash`) is skipped. Up
    to 4 pages per cron run in all (new pages first). Saving an event in the admin stops its
    re-reads.

## Admin

Private admin at `/admin` (behind Cloudflare Access). Its menu (`src/lib/admin-menu.ts`) is
grouped: **Events** (all events, registrations, check-in), **Community** (members, contacts, tags
and groups, messages), **Ecosystem** (to review, all listings, partners, renewals, blocked senders), **Website**
(blog posts, PDFs and files, page texts with one tab per public page, board and speakers, guide
pages), **Emails and social media** (email the community, social media posts, automatic emails),
**Reports** (`/admin/reports/*`), **Settings** (general, membership, weekly summary, event covers, social links:
one `/admin/settings?section=` screen each, plus email delivery and mobile app) and **History** (**Actions log**
at `/admin/actions-log`, **Change history** at `/admin/changes`). Red badges show what is waiting
(members to review, unread messages, directory queue, failed social posts) and a search box at the
top of the menu opens `/admin/search` (contacts, members, events, posts, listings by name). Every admin page uses the same header (`AdminLayout`: title, one-line `intro`, `actions` and `help`
slots, `trail` above the title), tabs (`PageTabs`, `EventTabs` for an event's or a post's screens),
figure rows (`StatRow`), empty boxes (`EmptyState`) and red `danger` buttons for deletes. Everyday
pages carry a figure each: events pace against the usual and show-up rate, "Who's coming" on
registrations, a summary line on each contact, Members > Quiet, opens and clicks per community
email (`sendFigures`), post views (`/api/admin/post-views`, Cloudflare) and listings to complete
(`listingGaps`). Old admin addresses redirect
(`src/lib/redirects.ts`). The groups fold and unfold, the current one open. Anyone who can sign in
to the admin can do everything; there are no roles. See
[admin.md](admin.md).

**Change history** (`/admin/changes`) lists every version of the site, newest first: each merged
pull request is a new version (1.0 was the first full site, then 1.1, 1.2...), with its date, a
short plain-language summary and a link to the pull request. The entries live in
`src/lib/changelog.ts` and every PR adds its own at the top. **Actions log** (`/admin/actions-log`,
formerly `/admin/history`, which redirects) is the record of who changed what in the admin: each
`audit_log` row reads as a plain sentence with links ("Approved and published the listing Accor"),
grouped by day, with an area label, who did it, the changed fields in words, filters by area and
by person, and 100 per page. The wording lives in `src/lib/actions-log.ts`; a new kind of logged
action gets its sentence there (unknown ones still read as words).

**Automatic emails** (`/admin/emails`) lists the emails the site sends on its own, grouped (Events,
Ecosystem, Membership, Community, Privacy, Admin notifications), each with who receives it, when it goes out and whether its text is the
default or edited (when, by whom). Opening one edits its subject, message and button label, with
placeholders such as `{name}`, `{event}`, `{date}` and `{venue}`. The message is Markdown
(**bold**, _italic_, `##` headings, `-` lists, links; a plain-text message looks as it always
did) and placeholders work inside it, even in bold or as a link target (`[my page]({url})`);
their values are never read as Markdown, so a name with `*` stays as typed. The HTML version is
inline-styled like Email the community (`src/lib/email-markdown.ts`), and the plain-text version
drops the marks and spells links out. There is a live preview in the real email layout with
sample values (`/api/admin/email-template-preview`), **Send me a test** and **Back to the default text**. Only the words
are editable: dates, venue, logos, the ticket, links and attachments stay in the code. Edits are
rows in the `email_templates` table; without a row (or if the table can't be read) the built-in
default from `src/lib/email-templates.ts` is used. Every automatic email is a template: the
event emails (registration confirmed, waitlist, seat freed, reminder, cancelled, feedback request),
the directory emails to listing owners (listing request, published, declined, manage link, yearly
check and last day, hidden, claim invitation, claim confirm/approved/declined, changes
published/declined, membership approved/declined), the individual membership emails (sign-up
confirmation, welcome, member page link, the link sent on a repeat sign-up, the confirmation for
a newcomer registering for an event, the claim invitation, the yearly reminder and the paused
email), the newsletter
confirmation, the "your data" link, and the notifications to the team (contact form message and
the weekly summary; new listings, claims, listing changes and company membership applications
send no email of their own since 26.12.15: they wait in Ecosystem > To review and show at the top
of the weekly summary, one line each. The weekly summary:
`src/lib/weekly-summary.ts`, every Monday at 9:00 also on a quiet week, its own cron job so a
failing directory step never holds it back. It has three groups, calls to action first: To do
(ecosystem listings to validate, each new listing, claim with its domain check, owner change and
company membership application on its own line, oldest first, with its wait against the 5-day
target, `directoryItems()`; members to review, messages to answer, failed social posts, listing
renewals, drafts; each part followed by a link to its admin page, `TODO_LINKS`; the heading counts
the things waiting among the parts switched on, or says "all clear"), This week (the key figure tiles:
new members, new registrations, messages received; then new members, event registrations, events
held, posts published, newsletters sent, messages, listings) and Coming up (events, scheduled
newsletters and social posts, and membership renewals of the next 7 days). Settings > Weekly summary switches
each part off (`weeklySummaryOff`), and shows a preview of the real email of the week; the parts fill `{summary}`, an
`outline` placeholder: lines in the marks of `src/lib/email-outline.ts` (`# heading | subtitle`, `= figure | label` tiles,
`## Label: figure`, `##!` for a to-do with something waiting, `- lead<TAB>rest` bullets, `~ note`, `> Label | https://…`
link, only http and https) laid out as email HTML
(key figure tiles, group headings, bold labels, bullet lists, empty parts gathered in one grey note per group), every value
escaped, and as plain text for the text version; **Send me this week's summary** (Emails > Weekly summary) sends the real one to the signed-in admin only. No email per new member; and the day-before email of each event, `admin.event-tomorrow` in
`src/lib/event-eve.ts`: daily job at 9:00 for published events with registration on tomorrow's
Bangkok date (or today's, not started, when it was missed), once per event through
`events.team_reminder_sent_at` (migration 0046; marked before sending, unmarked if the email
fails). It gives `{figures}` (registered people, guests and seats of the capacity, waiting list,
first time = no earlier check-in as in `lib/regulars.ts`, new members = active members whose
`memberSince` is in the last 30 days, messages left), `{notes}` (`attendeeNotes()`, name, company,
waiting list marked) and `{checkin}` (`/admin/events/<id>/checkin`, also the button). Switch:
`teamEventReminder` in Settings > General, on by default. **Send me the one for the next event**
(Emails > Event tomorrow (team)) sends the real email of the next event to the signed-in admin
only, without marking it). Team notifications go to the people of Settings > General > Admin notifications (the
contact email when empty) and Settings > Mobile app, each as they chose in Settings > My alerts (see "Team alerts" below);
**Send a test** in Settings > General sends one right away to the Admin notifications addresses and shows the service's answer.
A contact form message whose email fails gets a note saying so in Messages.
Lists built by the site (the weekly summary's `{summary}`) are placeholders (`{renewals}`)
that must stay in the message (not only the subject or button), like a rejection `{reason}` or the contact form `{message}`. Optional
parts of the welcome email are placeholders too: `{whatsapp}` (the WhatsApp sentence, empty
without a link) and `{next-events}` ("Coming up next:" in bold, "We are hosting monthly events, check and register to the next one!", then the next events, empty when none); a
placeholder left empty on its own line leaves no blank paragraph. "Email registrants" is written each time, so it is listed but not a
template.

Check-in at the door works from a phone: volunteers bookmark `/checkin`, which opens a list of
today's and upcoming events (after the Access login). Tapping one opens its check-in screen. On
that screen they can search by name, email or phone, scan the QR ticket, and add walk-in guests
who didn't register. People coming for the first time get a "First time" badge (with "Say hello
to the N newcomers" above the list) and people who came to 3 or more earlier events a "Regular"
badge, so volunteers know whom to welcome.

**Scan QR** asks the phone for the camera when tapped. If the camera was refused before (in the
browser or in the phone's settings), a website can't make the phone ask again, so the check-in
screen explains why the camera didn't start and shows the steps to turn it back on for the
volunteer's browser (Safari, Chrome, Brave or another browser on iPhone; Chrome or another
browser on Android), with **Try again** and **Reload page** buttons. **Take a photo** reads the
QR code from a photo taken with the phone's camera app, and typing the ticket code always works.

Organisers can **email an event's registrants** from the admin (venue change, slides after the
talk, last-minute reminder): pick the audience (registered, checked in, waitlist or everyone not
cancelled, with counts), write a subject and message with an optional button, send a test to
themselves, then send. Each message sent is kept in the event's email history (and in the weekly
backup); a second send of the same message within 10 minutes, even from another tab, is refused.

**Contacts** in the admin lists everyone who ever registered for an event or walked in, one line
per person (grouped by email), with no sign-up needed. For each person it shows how many events
they attended, registered for and missed, which events those were, their company, and the
ecosystem listings they manage or are the contact for. The list can be filtered (regulars, never
came, linked to the ecosystem, by event, by tag, by group, by membership: "Members" (active
individual members), "Not members" (no active individual membership) or "Invited, not joined yet",
and "Regulars not yet members": people who came to 3 or more events and haven't joined, to invite).
The filters combine (`filterContacts` in `lib/contacts.ts`, `member=yes|no|invited` in the URL;
old `show=members` links still work), a line says how many contacts match, the search also covers
job titles, and the list can be exported to CSV, and "Copy emails" copies
the filtered addresses for the Bcc field of an email. **Tags and groups** (`/admin/contacts/labels`,
`lib/contact-labels.ts`, migration 0039) turn Contacts into a small CRM: the team creates, renames
and deletes tags (short labels shown next to a name; Speaker, Sponsor, Volunteer, Board and Press to
start with, `contact_tags`) and groups (named lists with a description, `contact_groups`); a
contact card keeps its tag keys (`contacts.tags`) and group ids (`contacts.groups`), and a person
can have several of each. Both filter Contacts and Members, show on the contact page and in the
CSV exports and My data, and can be chosen as the audience of Email the community. Tick several
contacts (or members) to copy their emails, export them to CSV, add or remove a tag or group (or
put them in a new group in one go), or delete them at once. A **Member** box in a contact's Edit form (and on New contact) makes them an active
member, optionally with the welcome email; unticking ends the membership, and changing the email
moves it. **Merge…** (2 to 10 selected)
folds duplicates into one contact: you pick the main email, the other emails to keep and, field by
field, the name, phone, company, role and LinkedIn to keep; registrations, attendance and feedback
move over (same event twice: came > registered > waitlist > cancelled wins, and a freed seat goes
to the waitlist), tags and groups are combined, notes joined and the membership moves to the main email. **Possible
duplicates** (`/admin/contacts/duplicates`, `lib/contact-duplicates.ts`) lists contacts that look
like the same person (same name, phone, LinkedIn, email before the @, or first name + company),
suggests the main one and links each group to the merge page; "Not the same person" is kept in
the `notDuplicates` setting. A
contact can have **other emails** (`contacts.other_emails`, migration 0030): registrations,
sign-ups and members-only registrations made with any of them count as that person. Contacts can be added by hand,
edited (with tags, groups, team notes and LinkedIn), contacted by email, WhatsApp or phone, and deleted. The dashboard shows
the total number of contacts.

**Newsletter consent** (Thailand's PDPA: explicit, opt-in, dated). The registration form has an
unticked box "Send me the La French Tech Bangkok newsletter"; a tick is stored with its date
(`newsletter_consent`, `newsletter_consent_at`). An unticked box is not recorded, so it never
withdraws an earlier yes (people withdraw on `/my-data` or by telling the team). The walk-in dialog has the
same optional box (only a tick is recorded, and it needs an email). When someone tells the team
in person, an admin sets "Subscribed" or "Not subscribed" with the date on their contact card
(`contacts.newsletter`, `newsletter_at`). A person's consent is their most recent explicit choice;
people never asked (Wix imports) have none. Contacts can be filtered on "Agreed to the newsletter"
and the CSV has "Newsletter" and "Newsletter consent date" columns, to import into a newsletter
tool. The site doesn't send newsletters itself.

### Mobile app for the board

A phone app for iPhone and Android (`mobile/`, Expo SDK 58 with expo-router) puts the day-to-day
admin in the board's pocket. It talks to the site through `/api/app/*` (`src/lib/app-api.ts`,
one route file `src/pages/api/app/[...path].ts`), which reuses the web admin's own logic, so both
always agree:

- **Home**: greeting, "Waiting for you" (the dashboard's counts, `loadWaitingCounts` in
  `src/lib/dashboard.ts`; members, listings, messages and drafts open their app screen, the rest
  the web page),
  registrations and new members over 7 days against the 7 before, the next 3 events, latest
  activity.
- **To review**: Members (to review, or joined in the last 30 days) with "Looks good" (marks them
  reviewed, `applyMemberAction`), "Mark all as reviewed" and Suspend with a reason; Ecosystem
  listings (new listings, changes, claims, company memberships: `reviewItems`/`decide` from
  `src/lib/moderation.ts`) with Approve, or Reject with a reason that is emailed.
- **Events**, with two segments. **Our events**: coming up (drafts too) and recent ones with
  their fill; an event shows registered, checked in and waitlist (in people, guests included), a
  search by name, email, company or ticket code, a tap to check someone in (tap again to undo) and
  **Scan a ticket**, which reads the QR codes of the confirmation emails one after the other
  (`expo-camera`). Check-in goes through `toggleCheckIn` (`src/lib/checkin.ts`), shared with the
  web check-in screen. Walk-ins stay on the web check-in screen (linked). **Tech agenda**: the
  events waiting in To review (`reviewList`), then the published ones coming up (first 60,
  `publishedList`), each with its picture, date, place, organiser, price and its warnings ("Maybe
  a duplicate", "2 to check"). An event (`/agenda/[id]` in the app, `GET /api/app/agenda/:id`)
  shows the picture, summary, details, what to check and the description, with **Publish**, **Not
  relevant**, **Hide from the agenda**, **Back to review** and **Merge into the other event** when
  it may be a duplicate. The buttons call `applyEventAction` (`src/lib/agenda-admin.ts`), the same
  function as the web admin's Tech agenda buttons, with the same Actions log entry. Editing an
  event and the sources stay in the web admin (linked). Home's "Waiting for you" line for the
  Tech agenda opens this segment.
- **Blog**: drafts and published posts; a post shows its cover and its text as the blog does
  (`postPreviewHtml` in `src/lib/app-data.ts`: Markdown to safe HTML with `renderMarkdown`,
  `{{download:}}` links expanded, every `/media/…` picture and site link made absolute; event
  cards and buttons are left out) in a `react-native-webview` that grows to the text's height;
  a tapped link opens in the browser. **Publish now** (a future date becomes now) or
  **Unpublish** (`setPostStatus`, same audit entry as the web editor). Writing and editing stay in
  the web admin. Pictures in the app (covers, listing logos, agenda pictures) are sent as full
  addresses, since a phone can't resolve `/media/…`.
- **Messages**: the contact-form messages (Admin > Messages, `/admin/submissions`) in three
  folders, **Inbox**, **Answered** and **Handled**, with their counts. A message shows the whole
  text, the other fields the form sent and its history (notes and moves, `notesFor`). **Reply**
  writes an answer in the app and sends it from the site (`replyToMessage` in
  `src/lib/messages.ts`, `POST /api/app/messages/:id` with `action: reply`): subject "Re: your
  message to La French Tech Bangkok", signed with the admin's first name, the original message
  quoted, Reply-To the admin's own email so the answer lands in their mailbox. The text is saved
  as a note "Replied by email" and the message moves to Answered. An address on the do-not-email
  list is refused with a message. Also **Mark answered**, **Mark handled**, **Back to Inbox**,
  **Add a note**, **Spam** (blocks the sender's address, as the web's default) and **Delete**
  (the Deleted folder), all through `applyMessageAction`. These calls leave the edge cache alone.
  At the bottom, **Emails we sent** opens the sending figures: all emails of the last 30 days
  (sent, delivered, opened, clicked), scheduled newsletters, the last 10 newsletters and community
  emails with their figures. A "New to review" push with only messages opens Messages.
- **Settings**: who is signed in, the two notification switches, sign out.

**Sign-in** (`src/lib/app-auth.ts`): Cloudflare Access can't sit in front of a native app, so the
API is outside Access and has its own login. Settings > Mobile app (`/admin/mobile-app`) lists the
emails that may sign in (`appUsers` setting). The app asks for the email, the site emails a
6-digit code (10 minutes, 5 tries, rate-limited per email and per connection, the same answer for
unknown emails; a full code pasted or filled from the email signs in at once, and the screen
links the website admin, `/admin`), and the phone gets a random 256-bit token kept in the Keychain/Keystore
(`expo-secure-store`). Only SHA-256 hashes of codes and tokens are stored (`app_login_codes`,
`app_devices`, migration 0058). Every call checks the token and that the email is still on the
list, so taking someone off the list or **Sign out** on a phone in Settings > Mobile app stops it
at once. Sign-ins and sign-outs go to the Actions log. API answers are `private, no-store`; the
sign-in, phone settings and check-in calls don't clear the edge cache, the others do.

**Push notifications** (`src/lib/app-push.ts`) go through Expo's push service (it forwards to
Apple and Google); the app sends its Expo push token once allowed. Which ones a person gets is
their choice in "Team alerts" below (the app's Settings shows it as "My alerts", a Push and an
Email switch per alert, `GET`/`POST /api/app/alerts`). "New to review": one notification per
phone gathering the new members to review, listing requests and contact messages that arrived
since its last one; tapping opens them. Tokens Expo reports as gone are dropped. The optional
secret `EXPO_ACCESS_TOKEN` is sent when set. App builds from before the alert choices still send
their two old switches (`notifyWaiting`, `notifyEvents` on `POST /api/app/device`): they now set
the person's push choices (new member, listing, message; event today). Publishing the app to the
stores: `mobile/README.md`.

### Team alerts (Settings > My alerts)

Each admin chooses, for every team alert, a **push** notification on their phones (the board
app), an **email**, both or neither: on the website in Settings > **My alerts** (`/admin/alerts`,
the signed-in admin's own choices, plus a read-only table of the team's), or in the phone app's
Settings. Both edit the same choices (`alert_prefs`, one row per person, migration 0059; logic in
`src/lib/alerts.ts`, sending in `src/lib/alerts-send.ts`). The alerts:

| Alert                         | When                                                                          | Default push | Default email |
| ----------------------------- | ----------------------------------------------------------------------------- | ------------ | ------------- |
| New member                    | a member joins and waits for review (gathered every 5 minutes)                | on           | off           |
| Ecosystem listing to validate | new listing, claim, listing change, company membership application (gathered) | on           | off           |
| Contact form message          | at once by email (reply-to the sender); push gathered                         | on           | on            |
| Blog post published           | a post goes live, a scheduled one at its time (gathered)                      | off          | off           |
| Weekly summary                | Monday 9:00                                                                   | off          | on            |
| Event tomorrow                | 9:00 the day before an event with registration                                | off          | on            |
| Event today                   | 9:00 on the day of an event                                                   | on           | off           |

Who can get them: the addresses of Settings > General > Admin notifications and the people of
Settings > Mobile app; anyone else gets nothing. Without a saved choice the defaults apply, and
the email defaults only for the Admin notifications addresses, so nothing changes until someone
changes their choices (app-only people get no email unless they turn it on). Gathered alerts: the
5-minute cron (`alertsDue` in `src/lib/cron.ts` is one small query, false until something new
arrives after the oldest phone's or person's last alert) sends each phone one "New to review"
push and one "New blog post" push, and each person one "New on the website" email listing the
new members (name, company), listings (name, what) and posts, with links; every run moves all the
marks to now, so turning an alert on never sends what came before. The weekly summary and
day-before emails go to `alertEmails()` instead of the whole Admin notifications list (none sent
when nobody wants them); their push is a short notification (what is waiting; the event, date and
venue). "Event today" by email is a short email with the registrations and the check-in button.
The Settings > General switch for the day-before email still turns it off for everyone. Changes
go to the Actions log ("Changed the alerts of …", "in the mobile app" when made there).

## Design

The design follows the French Tech usage charter: its palette, the official La French Tech
Bangkok logo and the full name "La French Tech Bangkok".
