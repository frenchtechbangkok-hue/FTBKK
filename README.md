# La French Tech Bangkok website

The website of La French Tech Bangkok, live at https://french-tech-bangkok.com since November 2026
(it replaced the old Wix site; the move is complete). It runs as one Cloudflare Worker.

## What the site does

**Public site**

- **Home**: hero, about us, key numbers, next events, a carousel of the ecosystem directory, latest
  posts, ways to join, partners.
- **Events**: upcoming and past events with built-in registration (capacity, waitlist, guests,
  members-only and private invite-link events, and a shareable preview link for drafts), one
  registration for every coming event of a series (`/events/series/<name>`), or no registration at all for walk-in events, and a "no check-in" option that keeps
  registrants out of no-show figures; at
  a venue (optionally streamed) or online with a link to join sent to registrants (it can be
  added later and emailed now or at a set time); emails to registrants sent now or scheduled, with
  an optional calendar invitation (Outlook, Gmail); QR
  tickets (none for online events: their confirmation shows the cover instead), reminders, feedback emails, speakers (from People or any contact tagged Speaker, with
  their photo),
  sponsors and recaps (with attendance, companies
  and feedback figures). The team gets an email the day before each event (key figures, what
  attendees told us, the check-in link).
- **Ecosystem**: a directory of French and Thai companies, startups and partners in Thailand. Each
  listing has a named owner (first and family name, personal email) who manages it through email
  links, no accounts. The Member badge follows the company membership. New listings, claims and
  changes wait for validation without emailing the team: the Monday weekly summary lists them at
  the top, with every other to-do and a link to act on each.
- **Blog** with RSS, and **Resources**: Thailand Tech Pulse (PDFs for members while membership is
  open), the Founder's Guide, Expanding to Thailand, Come work in France
  (French Tech Visa) and the **Tech agenda** (`/tech-agenda`): tech events run by others in
  Bangkok, Thailand, Singapore, ASEAN and France, read every morning from listing sites and
  organisers' pages with Workers AI.
- **Newsletters** at `/newsletters`: the web version of each newsletter sent from the admin.
- **About**, **Join** (free individual membership: company, job title, a sector and how they
  heard of us are required; WhatsApp, newsletter, contact form), a **Thai
  page** at `/th`, the code of conduct and the privacy notice.
- **Members** get a personal page from an email link (no passwords): their events, profile and
  yearly renewal.
- **Privacy** (Thailand's PDPA): anyone can see or delete their data at `/my-data`.
- Every old Wix URL redirects to its new page.
- **Link previews**: events and posts share their own image; every other page shares a general La
  French Tech Bangkok image (logo and Bangkok skyline).

**Admin** at `/admin`, behind Cloudflare Access. Anyone who can sign in can do everything; there
are no roles. The menu:

| Group                       | What is in it                                                                                                                                                                      |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Dashboard**               | What is waiting for the team, the last 7 days, upcoming events, latest activity                                                                                                    |
| **Events**                  | Events, registrations, check-in at the door from a phone                                                                                                                           |
| **Community**               | Members, contacts (filters, tags, groups, merge duplicates), messages                                                                                                              |
| **Ecosystem**               | Listings to review, all listings, partners, renewals, blocked senders                                                                                                              |
| **Website**                 | Blog posts (event recaps drafted by AI), files, page texts, board and speakers, guide pages, Tech agenda                                                                           |
| **Emails and social media** | Newsletters (block builder, scheduled, own figures), Email the community, scheduled social media posts on LinkedIn, Facebook and Instagram (how to connect them), automatic emails |
| **Dashboards and insights** | Events and attendance, membership, website traffic (Cloudflare, plus visits from the site's emails), newsletters, emails sent (Resend and SES), Cloudflare usage                   |
| **Settings**                | General, my alerts (push and email), membership switches, weekly summary, event covers, social links, email delivery, mobile app (who can sign in, phones)                         |
| **History**                 | Actions log (who did what in the admin), Change history (each version of the site)                                                                                                 |

Emails go through Resend or Amazon SES, chosen in Settings > Email delivery for each kind of email (automatic, bulk automatic such as event reminders and feedback requests, community, newsletters), where both services' keys,
secrets and webhook addresses are also set up, with a do-not-email list for bounces and spam complaints. If the chosen service fails or is over its limit, the other one sends automatically.
Reports open on the last 30 days, charted day by day (longer periods by week, month or year).

**Mobile app** for the board (iPhone and Android, Expo, in `mobile/`): what is waiting, members and
ecosystem listings to approve, events with QR check-in at the door, the Tech agenda to review and
publish, post previews with their pictures and publishing drafts, contact-form messages answered
by email from the app, the emails and newsletters sent with their figures, and push notifications
(new things to review, event of the day). Board members sign in with an emailed code; Settings > Mobile app lists who can.
Each admin picks their own alerts (push, email, both or none) in Settings > My alerts or in the app.

Full detail: [docs/features.md](docs/features.md) (every feature, with the files behind it) and
[docs/admin.md](docs/admin.md) (how to use the admin).

## Stack

- [Astro 7](https://astro.build) with `@astrojs/cloudflare` (server output), TypeScript, Tailwind
  CSS v4.
- Cloudflare Worker `ft-bkk-site` (entry `src/worker.ts`) with a cron every 5 minutes: newsletters
  and social media posts at their time, daily jobs (reminders, the team's day-before email, renewals, feedback, weekly backup)
  at 09:00 Bangkok time.
- D1 database `ftbkk` through Drizzle (`src/db/schema.ts`, migrations in `migrations/`).
- R2 bucket `ftbkk-media` for images and files, served at `/media/*`.
- Cloudflare Access on `/admin` and `/api/admin`, Turnstile on public forms, Resend or Amazon SES
  for email.

## Run it locally

```sh
cp .dev.vars.example .dev.vars   # first time only
npm install
npm run db:migrate:local         # create or upgrade the local D1 database
npm run dev                      # http://localhost:4321
```

Locally the admin needs no login (it uses `DEV_ADMIN_EMAIL` from `.dev.vars`) and emails are
printed to the console. The local database starts empty: add content in the admin.

```sh
npm run check                     # astro check + eslint + prettier
npm test                          # unit tests (Vitest)
npm run build && npx wrangler dev # production build served by wrangler
npm run db:generate               # new migration after editing src/db/schema.ts
npm run types                     # regenerate binding types after editing wrangler.jsonc
npm run check:redirects -- <url>  # every old Wix URL must end on a 200
```

## Deploy

The repo is connected to Cloudflare Workers Builds: every merge to `main` applies D1 migrations
and uploads a new Worker version, testable at `https://dev-ft-bkk-site.frenchtechbangkok.workers.dev`. It
goes live only when it is promoted in Cloudflare > ft-bkk-site > Deployments (rollback is there
too). Migrations must only add tables and columns. Other branches get a preview URL. Cloudflare setup (R2, build
settings, Access, Turnstile, email, social media, traffic report, edge cache, backups, domain)
is in [docs/deploy.md](docs/deploy.md). Public pages are kept an hour at Cloudflare's edge
(`"cache": { "enabled": true }` in `wrangler.jsonc`) and cleared whenever something is saved;
bot probes (`.php`, `.env`…) get a tiny 404 before Astro; admin, member pages, forms and API answers
never are (`src/lib/edge-cache.ts`). Old Wix links get a 301 that the edge keeps a day. Pages the Worker builds are kept
light for the Workers Free plan's 10 ms (shared date formatters, Markdown stored as HTML in D1,
email and cron code loaded only when used): see docs/deploy.md section 10, "CPU time".

## Contributing

Every pull request:

- updates this README or [docs/features.md](docs/features.md) for a new feature (and
  [docs/admin.md](docs/admin.md) for admin features);
- adds its entry at the top of `src/lib/changelog.ts` (Change history);
- passes `npm run check`, `npm test` and `npm run build`.

Conventions for working on the code with Claude Code are in [CLAUDE.md](CLAUDE.md).

## Project layout

```text
src/pages/        public pages, /admin and /api/admin
src/components/   Astro components (admin/ for the admin UI)
src/lib/          server logic: auth, registrations, directory, email, reports, cron jobs
src/db/           Drizzle schema and client
migrations/       D1 migrations
scripts/          deploy helper (upload:ci) and the old Wix links checker, with the Wix sitemap
docs/             features, admin guide, deploy guide, plan, design tokens
test/             unit tests
mobile/           the board's phone app (Expo, iPhone and Android), see mobile/README.md
```

## Docs

- [docs/features.md](docs/features.md): every feature in detail.
- [docs/admin.md](docs/admin.md): how to use the admin.
- [docs/deploy.md](docs/deploy.md): Cloudflare setup and deploys.
- [docs/plan.md](docs/plan.md): the rebuild plan and decisions.
- [docs/design-tokens.md](docs/design-tokens.md): colours, fonts and spacing.
