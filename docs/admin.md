# Admin guide

The admin lives at `/admin`. Cloudflare Access asks for your email and sends a one-time code;
only emails on the Access policy get in. Every change is saved straight to the live site (public
pages refresh within a minute) and recorded in History > Actions log.

The menu has a group per kind of work, then the figures, the switches and the records:

| Group                       | What is in it                                                                                                                                                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Events**                  | All events, Registrations, Check-in                                                                                                                                                                                                   |
| **Community**               | Members, Contacts, Tags and groups, Messages                                                                                                                                                                                          |
| **Ecosystem**               | To review, All listings, Partners, Renewals                                                                                                                                                                                           |
| **Website**                 | Blog posts, PDFs and files, Page texts (Home, About, Join, Tech Pulse, Thai page, code of conduct and privacy as tabs), Board and speakers, Guide pages                                                                               |
| **Emails and social media** | Newsletters, Email the community, Social media posts (share and schedule events and posts), Automatic emails                                                                                                                          |
| **Dashboards and insights** | Events and attendance, Membership, Website traffic, Newsletters, Emails, Cloudflare usage (tabs of the same screen, for the board)                                                                                                    |
| **Settings**                | General (site name, contact email, admin notifications, analytics), My alerts (your push and email alerts), Membership (the sign-up switches), Event covers, Social links (the footer links to our pages), Email delivery, Mobile app |
| **History**                 | Actions log (who did what in the admin), Change history (what changed in the website, version by version)                                                                                                                             |

As a rule: what visitors read is under **Website**, what we post or send is under **Emails and
social media**, switches and site-wide values are under **Settings**, and records to look things
up in are under **History**. A small red number next to Members, Messages, To review or Social
media posts shows what is waiting there (the same counts as the dashboard's "Waiting for you");
a folded group shows the total. The box at the top of the menu finds a person (contact or
member), an event, a post or an ecosystem listing by name. Click a group's
title to fold or unfold it; the group of the page you are on is always open, and the others stay
as you left them in this browser. On a phone, open it with the **Menu** button. Old addresses
(`/admin/events/stats`, `/admin/reports`, Ecosystem's History tab) redirect to the new screens.
Everyone who can sign in to the admin can do everything: there are no roles, owners or approval
steps.

The **Dashboard** greets you and says when the next event is. Then, from top to bottom:

- **Quick actions**: Create an event, Write a post, Email the community, Check in guests, Add an
  organisation and Edit the home page.
- **Waiting for you**: only what needs someone, each line with its button (listings to review in
  the directory, with the oldest one's age in red when it is late; unread messages; new members
  to review; social media posts that failed in the last 14 days; listings to renew in the next 30
  days; draft posts). When nothing waits it says _All clear_.
- **Last 7 days**: website visits, event registrations and new members, each compared with the
  7 days before, and the emails sent this month against the plan. Click a figure for its report.
  Visits come from Cloudflare and appear a second after the page. Below: the total number of
  members, contacts and listed organisations.
- **Upcoming events**: the next five, with the days to go, how full they are, a link to the
  registrations and, on the day, a **Check in** link.
- **Latest activity**: the last registrations, new members, listings and messages.
- **New on the site**: the latest line of History > Change history.

### How every admin page is laid out

- The title, one line saying what the page is for, and the page's buttons at the top right (the
  main one in red, the others outlined). Longer explanations sit under **How this works**, folded.
- Sub-pages show where they belong above the title (Contacts › Possible duplicates); click it to
  go back.
- An event has the same tabs on each of its screens: **Details**, **Registrations**, **Email
  registrants**, **Share on social media** and, once it has happened, **Feedback**, with **View on
  the site** and **Duplicate** on the right. A blog post has **Details** and **Share on social
  media**.
- Filters apply as soon as you pick in a dropdown; search boxes apply on Enter.
- Actions that delete or cancel are in red text and always ask first.
- An empty list says what goes there and offers a button to add the first one.
- Forms show **Unsaved changes** next to Save once you type, and warn before you leave the page.
- Team notes (Members, Ecosystem > All listings) show as one grey line; **Add a note** opens the
  box.

### Figures on everyday pages

- **Events**: each event's fill bar; upcoming events show **+N vs usual** (seats taken against
  the average of the same type of event at the same number of days before); past events, grouped
  by year with a search box, show the check-ins, the show-up rate and the first-timers.
- **Registrations** of an event not over yet: **Who's coming** (first-timers, people who came
  before, members, companies with several people).
- **Contact page**: one line at the top: how many of the last 10 events they came to, when they
  last came, member since, first seen.
- **Members > Quiet**: active members who came to no event in the last 6 months (oldest first),
  to invite them back.
- **Email the community > Sent**: delivered, opened and clicked for each email (from the delivery
  reports, so only for emails sent once those were set up).
- **Blog posts**: page views per post over the last 30 days (Cloudflare Web Analytics, same token
  as Reports > Website traffic; a dash when not connected).
- **Ecosystem > All listings**: published listings with no logo, no description, no website or
  no update in 12 months say **To complete**; the status filter has a **To complete** choice.

## Posts

- **New post**: title, text (Markdown), then **Save**. Leave it as _Draft_ until it is ready.
- **Preview the page ↗** (top right of the post, while it is a draft or scheduled for a later date)
  opens the post page as visitors will see it, with a yellow _Preview_ band. It shows the last
  saved version, so **Save** first. Only admins can open it, and search engines are told to skip
  it. Once the post is online the link becomes **View on the site ↗**.
- **Insert image** in the editor uploads an image and inserts it where your cursor is. Use
  **Preview** to see the result.
- **PDFs**: **Attach PDF** in the editor, or the **PDF attachments** panel on the right, uploads the
  file and adds it to the post's list. **Insert** places a download button at the cursor as a tag,
  `{{download: report.pdf | Download the full report}}`; the words after `|` are the button text.
- **Authors**: one row per author (name, role, LinkedIn link); **+ Add an author** for co-authors.
  **Pick a board member** at the top of a row fills in their name, French Tech role (or job title)
  and LinkedIn from Board and speakers, and their photo shows on the post. Leave it on **Someone
  else** to type any other author by hand; you can still edit the filled fields.
  A byline typed at the top of the text (By … / role / La French Tech Bangkok) moves to these rows
  when you open or save the post; the Posts list has a button to do it for every post at once.
- **Event cards and buttons**: a line with only `{{event: event-web-address}}` shows that event's
  card (two such lines in a row show two cards side by side), and
  `{{button: /events/series/ft-exchange | Register now}}` shows a button. The editor's preview
  shows the tags as text; **Preview the page ↗** shows the cards.
- A **publication date** in the future schedules the post. Empty means now.
- Categories: tick existing ones or type a new one.
- **Search and social previews** (the card with **Web address**): SEO title, meta description,
  keywords (tags, separated by commas) and the social image, filled in automatically from the
  title, the summary (or the start of the text), the categories and the share image. Change a field
  to override it; it then shows _Edited_ and **Use the automatic value** puts it back. Fields left
  on _Automatic_ keep following the post when you change its title, summary or categories. **Hide
  from search engines** adds noindex and leaves the post out of the sitemap; people with the link
  still see it.
- Old posts can be deleted at the bottom of the page.

### Write an event recap with AI

**Blog posts > Write an event recap with AI** drafts a recap article of a past event for you.

1. **Past event**: pick it. The list shows what its Recap tab already has (photos, slides, video
   link). Upload the slides (PDF) and photos in the event's Recap tab first: the AI reads the
   slides and can use both as pictures.
2. **What should the post say or highlight?**: a few lines, such as the points to stress, people
   to thank, what comes next. Empty gives a balanced recap.
3. **Recording** (optional): choose the video or audio file of the talk and press **Transcribe**.
   Your browser takes the sound out and the transcript appears a minute at a time (keep the page
   open). Up to about 90 minutes or 500 MB; for longer, export the sound only (m4a or mp3). You can
   also paste a transcript, for example from YouTube (… under the video > Show transcript). Correct
   names in the transcript before writing.
4. Choose the language of the post, whether to add slide pages as pictures, and whether to draw an
   AI cover illustration (abstract, no people). Then **Write the draft**: it takes one to two
   minutes, then the draft opens in the editor.

The AI sees the attendees only as totals (kinds of job, sectors, ratings) and the themes of their
feedback, never a name, email or company, and it is told never to quote an attendee: only speakers,
hosts and partners are named. It still makes mistakes: **check every fact, figure and quote**, add
the authors and categories, then publish. The draft becomes the event's **Blog write-up** if the
event had none, and shows on the event page once published.

## Files

Every uploaded PDF, with where it is used. Copy a link, upload new ones, or delete a file nothing
uses any more.

## Events

- **New event**: title, type (French Tech Connect, French Tech Talk, French Tech Select, or Other
  with a series name such as Workshop), start time (Bangkok time), venue, then publish. Connect,
  Talk and Select events without a cover show the default image from Settings > Event covers.
- **Series with one registration**: give two or more events type Other and the same series name
  (e.g. FT Exchange). Once two of them are published and coming, people can register for all of
  them at once on `/events/series/<name>` (e.g. `/events/series/ft-exchange`), and each event page
  shows a **Register for both events** button. Each registration then shows in that event's
  Registrations and gets that event's emails, exactly as if made on the event page. Nothing to
  switch on; it doesn't exist for Connect, Talk and Select.
- **At a venue or online** (Venue box, "Where does it take place?"):
  - **At a venue**: venue name, address and map link as before. If the event is also streamed,
    paste the **Link for online streaming** (YouTube, Facebook Live, Zoom…).
  - **Online**: the event is a webinar. Paste the **Link to join online** (Zoom, Google Meet,
    Teams…); there is no venue. The site and emails say "Online" where the venue usually shows.
    There is no ticket: the confirmation shows the event cover instead of a QR code.
    The link can wait: save the event without it and people who register are told the link will
    follow by email. When you add it later (or change it), the form asks **When you add or change
    the link, email it to the N people registered**: **Not now**, **Now, when I save**, or **On** a
    date and time (Bangkok). Tick **Add a calendar invitation** to put the event, with its link, in
    their Outlook or Gmail calendar. The email goes to everyone registered when it is sent (also
    people who register after you scheduled it); its words are in Automatic emails > **Link to join
    an online event**. You can also send or schedule it from **Email registrants** > Link to join.
  - Who sees the link: the people registered get it in their confirmation, seat-freed and reminder
    emails, on their ticket and in the calendar invite. The public event page only says the link
    is in the confirmation email, so it isn't posted for anyone to use. If the event has "No
    registration needed", the page shows the link to everyone. People on the waitlist get it once
    they have a seat.
- **Preview the page ↗** (top right of the event, while it is a draft) opens the event page as
  visitors will see it, from the last saved version, with a yellow _Preview_ band. **Copy preview
  link** copies its address to share it: anyone with the link can open it, without an admin
  login, for example a speaker or a partner checking the page before you publish. Nobody can
  register from it ("Registration opens once this event is published"), and search engines never
  list it. Once you publish, the link simply shows the normal event page. Save first to see your
  latest changes.
- **Private and listing** (on the event form):
  - **Private: registration by invitation link only**. The event page shows the event with
    "Registration is by invitation only" instead of the form. Save, then copy the **Invitation
    link** shown in the same box and share it yourself (email, WhatsApp). Anyone who opens it can
    register, following the usual rules (capacity, waitlist, members only while Membership is on).
    **New link** makes a fresh one: the old link stops working, people already registered stay
    registered.
  - **List publicly** (ticked by default). Untick it to keep the event off the events page, the
    home page, the sitemap and search engines. Its page still exists for anyone with the address.
  - Both work separately: a private event can stay listed (everyone sees it, only guests can
    register), or a public event can be unlisted. The events list shows "private" and "unlisted"
    next to the status.
- **Duplicate** (on an event page) copies everything except the dates, handy for the next French
  Tech Connect.
- **Do people register?** has three choices:
  - **Registration open**: people register on the event page.
  - **Registration closed**: the page says "Registration is closed for this event."
  - **No registration needed**: for an event that is information only or walk-in. The page shows
    "No registration needed: just come along" and a "Walk-in welcome" label, with no form. The
    capacity and registration dates are hidden, since they don't apply. The events list shows "no
    registration" next to the status.
- **Capacity** empty means unlimited. When full, people join the waitlist.
- **No check-in at this event** (in the registration box): tick it when people register but
  nobody is checked in at the door. Everyone registered then counts as having come, never as a
  no-show, and the event stays out of the show-up rates in Dashboards and insights. The check-in
  screens are hidden for it (Check-in, "Check-in mode", "Check in" buttons), the day-before email
  to the team links to the registrations instead, and registrants get no ticket QR code.
- **Cancel the event** keeps it on the site with a "Cancelled" label and closes registration.
- Below the event form, **Speakers**, **Sponsors and hosts** and **Recap** each have their own
  save button and save only that section. If another section has unsaved changes, the page asks
  before saving, since those changes would be lost: save one section at a time.
- **Speakers** (below the event form, once the event is saved): pick someone already in People
  (speakers, board or institutional partners) and give an optional talk title, a role (Speaker,
  Keynote speaker, Moderator, Panelist or Host; Speaker by default) and an optional short bio
  (one or two sentences, written for this event, 400 characters max), or fill in **Or
  someone new** (name, job title, company, LinkedIn, photo) to add them to People in the
  Speakers group and link them in one go. The list also offers every contact or member tagged
  **Speaker** (Community > Tags and groups) who is not in People yet, under "Tagged Speaker in
  Contacts": picking one adds them to People in the Speakers group with the name, job title,
  company and LinkedIn of their contact card (or of their membership profile where the card is
  empty) and the photo of their contact card. They then show with People, so nobody is listed
  twice; someone already in People under the same name is reused rather than duplicated. Their
  card then follows the contact: editing the contact card (or the member editing their profile)
  updates the name, job title, company and LinkedIn on their speaker card too (a field emptied
  there is kept on the card; edit it in Board and speakers). The
  **Photo** field next to the picker uploads a photo for whoever you add (picked or new); it is
  saved on their People card and on their contact card, and left empty it keeps the photo they
  have. Each speaker already on the event also has **Add a photo** / **Replace the photo**, saved
  the same way when you save the speakers. Reorder with the arrows, edit roles, talk titles and bios, tick
  "Remove" to unlink (the person stays in People), then **Save the speakers**. They show on the
  event page in a "Who's taking the stage" section, one card each with their photo, role, title,
  company, talk title, bio and LinkedIn. Speakers are reused
  across events: next time, just pick them from the list. Everyone who spoke at a past
  published event appears in **Speakers we've hosted** on About (the 24 most recent).
- **Sponsors and hosts** (below the event form, once the event is saved): choose the role
  (**Host (venue)**, **Sponsor** or **Partner**), then pick an organisation from the ecosystem
  directory (its current name, logo and website are used, and the event page links to its
  listing when it is published) or enter a name, website and logo (PNG, JPG, WebP or SVG, 2 MB
  max) for someone not in the directory. Reorder with the arrows, change a role, edit the name or
  website of hand-entered ones, tick "Remove", then **Save the sponsors**. The event page shows
  "Hosted by" next to the venue and a logo wall ("Hosted by", "Sponsored by", "Partners"); the
  confirmation, waitlist promotion and reminder emails list them under the date and venue, with
  their logos (PNG and JPG only: most email clients don't show SVG). To change the logo of a
  hand-entered one, remove it and add it again; to change a directory organisation's logo, edit it
  in Ecosystem. Something to show sponsors: their logo on the page and in every attendee's inbox.
- **Recap** (at the bottom of an event's page, about 10 minutes after the event): add photos
  (select several at once, up to 20 per save, 5 MB each and 40 MB in all with the slides: save
  big batches in several goes), reorder them with the arrows, give them an optional caption
  (shown under the full-size photo and read to people using screen readers), or tick "Remove"
  (the file is deleted). Upload the speakers'
  slides as PDFs (the file name becomes the label, which you can edit) or paste a link to them,
  paste the video link (YouTube or Vimeo play on the page, other sites open in a new page), and
  pick the blog write-up among published posts. Click **Save the recap**. If the recap can't be
  saved (a bad link, for example), the files you picked are not kept: choose them again after
  fixing the error. It shows on the event
  page once the event has passed, and the event gets a "Recap" badge in the past events list.
  Uploaded slides also appear in **Files**, used by the event.

## Registrations

- **Once membership is open, every event is for members.** The registration box asks only for
  the email (plus the optional note and the photo notice). A member is registered straight away
  with the details of their membership. Anyone else gets the free membership form right there;
  they receive one email, and clicking it makes them a member and registers them (or puts them
  on the waitlist if the event filled up meanwhile). Someone we already know (they registered
  before, for example in the Wix guest lists, or have a contact card, under any of their emails)
  isn't asked to type everything again: the box says "Welcome back" and we email them a link to
  a form filled in with what we know; submitting it makes them a member and registers them.
- **Emails need the Resend domain.** Until the domain is verified in Resend and `EMAIL_FROM` uses
  it, emails only reach the Resend account owner, so testers and members get no confirmation.
  The Dashboard and Settings > Membership show a warning while that is the case.
- While membership is closed, people register on the event page with the full form (name, email,
  company, role, photo notice, and an optional newsletter box, unticked by default). They get a
  confirmation with a calendar invite and a cancel link, and a reminder the day before.
- The form also asks, optionally, **"Anything we should know, or something you're looking for?"**
  (up to 500 characters: dietary needs, accessibility, "looking for a CTO"...). Only the team sees
  the answer: under the person's name in **Registrations** (the search finds words in it too), in
  the **Note** column of the CSV, in small grey text on the check-in screen so door volunteers can
  spot it, and next to each event in the contact's event history. It is never repeated in emails.
- **Guests**: the form has a **"Bringing guests?"** choice (none, or 1 to 5). We don't ask for
  guests' names. Each guest takes a seat: someone with 2 guests takes 3 seats, and if the 3 seats
  aren't free the whole group joins the waitlist. Every count (Events list, dashboard,
  Registrations, check-in, Reports) counts people including guests; unique and returning attendees
  in Reports only count named people. Guests show as **+2 guests** next to the name in
  Registrations, in the **Guests** column of the CSV, on the check-in screen (checking the person
  in checks their guests in with them), on the ticket, and in the confirmation email.
- When the event is full, new people join the **waitlist**. If someone cancels, the first people
  on the waitlist are registered automatically and emailed, in order, as long as there are seats
  for them and their guests.
- **Registrations** (or the count on the Events page): counts, search, check in, register someone
  from the waitlist (this can go over capacity), cancel, and **Export CSV** for Excel.
- **Add people** (button in Registrations, or **Add registrants** on the event's page) registers
  people yourself, three ways:
  - **Pick members**: tick active members who aren't registered yet (type to find them; **Tick all
    shown** ticks every member the search shows).
  - **Type someone in**: name and email, plus company, job title, phone, guests and a note if you
    like.
  - **Import a CSV file**: one person per row; the first row names the columns, in any order. The
    columns are `name` and `email` (required), then `company`, `role`, `phone`, `guests` (0 to 5),
    `note` and `attended` (`yes` marks them as checked in, handy for an event already held).
    "first name" and "last name" columns work instead of `name`, other columns are ignored, and
    commas, semicolons or tabs all work. **Download the CSV template** gives a file to fill in.
    Rows with a problem are listed with their line number and the others are still added.

  People you add are always registered, even when the event is full, closed, members-only or
  private. They count toward capacity, and the page warns when the event goes over it. Anyone
  already registered or checked in is skipped (so importing the same file twice is safe); someone
  on the waitlist is moved to registered; a cancelled registration comes back. The email is matched
  with the contact's other emails, so the registration lands on the right contact card, and a
  new email simply becomes a new contact. **Mark as checked in** registers them as attended.
  **Send the confirmation email** (off by default) sends each new registrant the usual email with
  their ticket, at most 40 per import; nobody checked in gets one. Without it, they still get the
  reminder with their ticket the day before. The summary at the top says who was added, skipped
  or not added.

- **Check-in mode** is made for a phone at the door: type a few letters of the name and tap to
  check the person in. Tap again to undo. Door volunteers can bookmark
  `/checkin` on their phone: it opens a list of today's and upcoming events (after the admin
  login), and tapping one opens its check-in mode. They must be allowed in Cloudflare Access.
- **Scan QR** opens the phone's camera. The first time, the phone asks "Allow camera?": tap
  **Allow**. If someone tapped **Don't allow**, or the camera is off for that browser in the
  phone's Settings, the site can't ask again: the check-in screen then shows the steps for that
  browser (for example iPhone **Settings > Apps > Brave > Camera**, or **aA > Website Settings >
  Camera** in Safari). Follow them, then tap **Try again** (or **Reload page**). Meanwhile, **Take
  a photo** reads the QR code from a photo, or type the code printed under the QR in the search box.
- **First time and Regular badges** on the check-in screen help volunteers greet people. "First
  time" (blue) means this email was never checked in at an earlier published event, and the
  banner above the list says how many newcomers are expected ("Say hello to the 3 newcomers").
  "Regular · N events" means they were checked in at 3 or more earlier events. Walk-ins added at
  the door get their badge too. People without an email get no badge (we can't tell), and the
  count only knows about events where check-in was used.
- **Walk-ins**: on the check-in screen, **+ Walk-in** (or **Add as a walk-in** when a search
  finds nobody) adds someone who didn't register and checks them in. Only the name is required.
  If the email is already registered for the event, that registration is checked in instead.
  Walk-ins are marked in Registrations and in the CSV export. Tick **They want the newsletter**
  only if the person said yes (it needs their email). This also works for someone already
  checked in: the screen says "already checked in" and records the yes.
- **Membership at the door** (once membership is open): people who aren't members have a "Not a
  member" flag on the check-in screen, so volunteers can invite them. In the walk-in form, tick
  **They want to become a member** (only if they said yes; it needs their email): they get the
  usual email to confirm.
- **Contacts** lists everyone who ever registered or walked in, one line per person (by email;
  walk-ins without an email are grouped by name). It shows how many events each person attended,
  registered for and missed (registered for a past event where check-in was used, but not
  checked in), and the ecosystem listings their email manages or is the contact for. Filter by
  "came at least once", "came 2 times or more", "registered, never came", "linked to an
  ecosystem listing", "regulars not yet members", by membership, by tag, by group or by event,
  then **Export CSV** (the export keeps the filters and has Tags and Groups columns). The filters
  combine, and a line above the list says how many contacts match (for example "42 of 380
  contacts"). The search box also looks in job titles. Click a
  name to see their full event history. Details come from their latest registration.
- **Membership filter**: **Members** (active individual membership), **Not members** (contacts
  who never joined or whose membership lapsed) or **Invited, not joined yet** (sent "Claim your
  membership" and still not a member). Combine it with the other filters, e.g. "Came at least
  once" + "Not members", then tick everyone and **Invite to join** or **Email…**.
- **Members** carry a
  **Member** badge next to their name, and their page has a Membership line linking to Members.
  In the Ecosystem column, **Member company** marks a listing with company membership.
- **Regulars not yet members**: people who came to 3 or more events and are not members yet. Copy
  their emails or export them to invite them to join on the Join page.
- **Member** (in a contact's Edit form, and on New contact): tick it to make them a member at
  once (counted as reviewed), with the details from their card; tick **Send them the
  welcome email** too to send the WhatsApp invitation and their member page link. Unticking ends
  an active membership. It needs an email. Suspended or lapsed memberships are changed in
  Members. Changing a contact's email moves their membership with it.
- **Merge duplicates**: tick 2 to 10 contacts (for example the same person with a work and a
  personal email, or a walk-in typed differently) and click **Merge…**. Pick the **main email**
  (the one we write to), tick the **other emails to keep**, and where their name, phone,
  company, role or LinkedIn differ, pick the value to keep (a detail only one of them has is
  kept). All registrations, attendance and feedback move to the main email; if two of them
  registered for the same event, the one that counts most stays (came, then registered, waitlist,
  cancelled) and a freed seat on an upcoming event goes to the waitlist. Tags and groups are combined, notes
  are put together and a membership moves to the main email. Ecosystem listings keep the emails
  they name as owners (change those on the listing). Merging can't be undone.
- **Possible duplicates** (button at the top of Contacts, with how many there are): the
  contacts that may be the same person, found in the live list. A group is flagged when they
  have the same name (in any order, accents ignored), the same phone, the same LinkedIn, the same
  email before the @ (jean.dupont@gmail.com and jean.dupont@company.com; info@, contact@ and the
  like don't count), or the same first name at the same company. The suggested main contact is
  listed first (an active member, else the one with an email who came most). **Review and merge**
  opens the merge page with it already picked, and you come back to the list afterwards; **Not
  the same person** hides the group for good. Nothing is merged without you.
- **Other emails**: a contact can have several emails, one main and up to 10 others (Edit, one
  per line). Registrations and membership sign-ups made with another email count as the same
  person: they show on the contact, a member typing another of their emails is recognised, and
  the Contacts search finds them. An email that belongs to another contact or has its own
  membership can't be added: merge the two contacts instead.
- On a contact's page: **Email**, **WhatsApp** (Thai numbers starting with 0 get +66) and
  **Call** buttons, and **Edit** for name, email, other emails, phone, company, role, tags,
  groups, LinkedIn and team notes. **Photo** uploads, replaces or removes their photo (walk-ins
  need an email first); it is shared with their People card when they speak at an event, so a
  photo changed in either place shows in both.
  Once edited, the saved details win over what the person types in later registrations. Changing
  the email moves their registrations to the new one; if that email already registered, the two
  merge. Adding an email to a walk-in groups their future registrations with it. **New contact**
  adds someone who never registered. **Delete this contact** removes them and all their
  registrations (their seats on upcoming events go to the waitlist). People can do the same
  themselves: see **Manage or delete my data** below. **Copy emails** on the list
  copies the filtered addresses for the Bcc field of an email.
- **Tags and groups** (Community > Tags and groups, or the button at the top of Contacts): use
  them to sort and segment the community. A **tag** is a short label shown as a badge next to the
  name (Speaker, Sponsor, Volunteer, Board and Press are there to start with; add your own, such as
  Investor or Fintech). A **group** is a named list of people for a purpose (Sponsor prospects
  2027, Connect volunteers…), with an optional description. A person can have several tags and be
  in several groups. On that page you create, rename and delete them and see how many people each
  has; **See people** opens Contacts showing only that group, and **Email** opens Email the
  community with the group already picked. Deleting a tag or group takes it off everyone (the
  people stay in Contacts). You put people in them by hand (nothing is automatic) and only the
  admin team sees them, except that a person's own **My data** page lists the tags and groups they
  are in, as the PDPA requires. The **Any tag** and **Any group** menus on Contacts (and the Tag
  and Group filters on All members) show only those people, combined with the other filters.
  Tagging someone or adding them to a group saves a contact card for them, as editing does. A
  walk-in without an email can't be tagged until you add an email on their page.
- **Bulk actions on Contacts**: tick the boxes in front of the names (or the box in the header to
  tick every row shown). A bar appears with **Copy emails**, **Export CSV** (only the ticked
  rows), **Add** / **Remove** (choose a tag or group in the menu first; **New group…** in that menu
  asks for a name and puts the ticked people in a new group; walk-ins without an email are
  skipped, and the message says how many), **Email…** (write one email to them, see Email the
  community), **Invite to join** (once membership is open: the "Claim your membership" email, with
  a link to a form already filled in with what we know; members and people invited in the last 30
  days are skipped, and "Invited 6 Oct" shows next to the name) and **Delete** (asks first; removes those contacts and their registrations, and freed
  seats on upcoming events go to the waitlist).
- **Newsletter consent**: the law (Thailand's PDPA) wants a clear yes, given by the person, with
  a date. The registration form asks with an unticked box; a tick is kept with its date (leaving
  the box unticked records nothing, so it never cancels an earlier yes). The
  contacts list has a **Newsletter** column ("Agreed") and an "Agreed to the newsletter" filter;
  the contact page shows their current choice, where it came from and when. If someone tells you
  in person or by message, open their contact, **Edit**, set **Newsletter** to "Subscribed" or
  "Not subscribed" and the date they told you (empty = today). The line under the menu shows the
  answer that counts now. Their latest choice always wins: a later tick on a registration form
  replaces what you set, and the other way round. The menu only shows your entry while it is the
  one that counts; a date older than their latest tick is refused, since it would change nothing.
  "As they chose when registering" removes your entry. People imported from Wix were never asked, so they count as
  not subscribed. To send a newsletter, filter on "Agreed to the newsletter" and **Export CSV**
  (columns "Newsletter" and "Newsletter consent date") into your newsletter tool. Only use **Copy
  emails** for event messages, not for the newsletter.
- **Manage or delete my data** (PDPA): every email to registrants (confirmation, waitlist
  promotion, reminder, feedback request, event cancelled and **Email registrants**) has this link
  in its footer. It opens `/my-data` for that registration, which shows the person their name,
  email, phone, company, events (registered, came, cancelled) with their own answers ("Anything
  we should know?", how they heard about us) and feedback, newsletter choice, tags, and whether
  you saved a contact card (your notes are not shown; the page tells them to ask for a copy). They can **Unsubscribe from the newsletter** (recorded on their contact
  card as "Not subscribed" with today's date) or **Delete my data** (asks to confirm, then does
  exactly what **Delete this contact** does: their card, registrations and feedback go, and freed
  seats go to the waitlist). An unsubscribe shows in History > Actions log with the actor
  `self-service:<their email>`. Deleting a contact (here or with **Delete this contact**) also
  wipes the old values of their contact entries in the history and logs the deletion under
  `deleted:<short code>` instead of their email. After a deletion the link stops working. If someone asks by email
  instead, use **Delete this contact** or edit their newsletter choice yourself.
- **Delete my data without an email to hand**: the site footer and the privacy page link to
  `/my-data`, where anyone can enter their email. If the site holds data for that address, it
  emails a link valid for 24 hours that opens the same page; otherwise nothing is sent. The page
  gives the same answer either way, so nobody can find out who is in the list. Nothing is deleted
  until the person confirms on the page.
- **Guests registered on Wix** before the move were imported once (October and November 2026): they
  show up in Registrations and Contacts like everyone else, with the date they registered on Wix.
  New guest lists come in through **Import a CSV file** in Registrations.
- Cancelling an event emails everyone registered or on the waitlist.
- **Email registrants** (on an event's page, or the button in Registrations) sends your own
  message to the people of one event: a venue change, the slides after the talk, a last-minute
  reminder. Choose who gets it (**Registered**, **Checked in**, **Waitlist** or **Everyone not
  cancelled**; each shows how many people that is), write a subject and a plain-text message
  (leave a blank line between paragraphs; single line breaks, for an address or a list, are kept;
  `{name}` becomes the person's first name), and
  optionally a button with its link (for example "Download the slides"). The email uses the
  site's usual layout and adds the event's date, venue and a link to its page. **Send me a test**
  sends it to you only. **Send** asks for confirmation with the number of people and the event's
  name. After the event, **Checked in** is preselected when check-in was used, otherwise
  **Registered**. Replies go to
  the contact address in Settings. Walk-ins without an email are skipped, and the same email
  can't go to the same people twice within 10 minutes unless you tick "Send it again". Everything
  sent is listed on that page, with who sent it and to how many people. If sending stops part way
  (the email service failing), the page lists the addresses not reached: don't send again to the
  whole audience, or the first people get it twice.
  - **When**: **Now**, or **On** a date and time (Bangkok). A scheduled email goes out within 5
    minutes of that time, to the people in the audience then. It shows under "Sent" as
    **Scheduled** with a **Call it off** button until it goes; if it can't go (the event was
    cancelled, nobody to send to) it shows **Failed** with the reason.
  - **Add a calendar invitation**: each person also gets a meeting invite. Outlook and Gmail show
    it with Yes / No / Maybe and put the event in their calendar, with your message as its text and
    the link to join for an online event. Answers go to the contact address in Settings. Sending
    a new invitation later (a new time, a new link) updates the same calendar entry. Use **Send me
    a test** to see it in your own calendar first.
  - **Link to join** (online events only, at the top): sends the "Link to join an online event"
    email now or at a set time, with or without the calendar invitation.
- **Feedback**: at 09:00 the day after a published event (not cancelled ones), everyone who
  was checked in gets an email asking "How was it?" with five one-click buttons (1 = poor to
  5 = excellent). If nobody who registered was checked in (walk-ins don't count), everyone
  still registered gets it, and walk-ins with an email too. If the email service fails that
  morning, it tries again the next morning.
  Each person gets it once; walk-ins without an email are skipped. The click records the rating
  and opens a page where they can add a comment (up to 2,000 characters) or change the rating,
  any time later, with the same link.
- **Reports > Events and attendance** includes the feedback: average rating, answer rate and
  latest comments for the period, a rating per event, and every comment of one event when you
  pick it. Names stay on the event's **Feedback** page (also linked at the top of a past event's
  page and from the Rating column). It shows the average, the share of emailed people who
  answered, how many gave each rating, and every rating and comment with the person's name. Names
  are for the team only: **Hide names (to share)** shows the comments without names, ready to show
  speakers, sponsors or the board, and **Export feedback CSV** downloads them (without names and
  emails when names are hidden).

## Ecosystem

- **To review**: new listing requests, owner changes to name, category, logo or website, claims and
  company membership applications (the Member badge in the directory; people join as individual
  members on the Join page, see Members), oldest first. Aim to answer within 5 days (the badge turns red after).
  **Approve**, or write a short reason and **Reject**. The person gets an email either way.
  For a bot or spam (like the directory-registration bot at @thereisnomoat.fyi), use the
  **Spam?** buttons at the bottom of the card instead: block **the address** or **everyone at
  @domain** (webmail domains like gmail.com can only be blocked address by address). The request
  is rejected without any email, and the sender's other open requests, including listings still
  waiting for their email confirmation, are rejected the same way.
- **Blocked senders**: one list for the whole site (the same as Messages > Spam > Blocked
  senders). A blocked address or domain still gets the usual "thank you" on the public forms, so
  bots don't learn, but nothing is saved or emailed: Get listed, claims and their email
  confirmations, manage links, Join, the newsletter and Tech agenda suggestions. Contact messages
  still arrive, in Messages > Spam. Type an address (name@example.com) or a domain
  (example.com or @example.com) and **Block**, or **Unblock** one. @thereisnomoat.fyi is blocked
  from the start.
- **All listings**: search and open any organisation to edit it, set badges (Sponsor, Board),
  change its owners or hide it. Hiding is better than deleting. The **Member** badge is not a
  checkbox: it shows by itself when **Company membership** is "Member" (and goes away when the
  membership lapses).
  Each listing has a named **Owner** (first and family name), given on the Get listed or claim
  form with the person's own email (shared addresses like info@ or contact@ are refused). It shows
  in To review, in the Owners column and on the listing's page, where you can correct it.
  The **Team notes** box (in the list and at the top of the listing's page) keeps a private note:
  who you spoke to, follow-ups, context for the board. Only the team sees it, it also shows on the
  listing's cards in To review, and the search covers it. Click **Save note** to keep it.
- **Partners**: the partners of La French Tech Bangkok, by group: Institutional partners, Corporate
  partners, Investors and VCs, Coworkings and venues, Hospitality partners, Expert partners, Schools
  and universities, Community and media partners to start with. They show in the same groups in the Partners section at the top of
  the Ecosystem page, with the logo of their listing, followed by a "Become a partner" button that
  opens the contact form on the Partnership topic. To add one, pick the listing (add the
  organisation first if it isn't in the directory, with its logo), its group, and **Add**. In each
  row you can change the group, the **Order** (smaller first; same number, by name) and **Home**
  (shows the logo in "They support La French Tech Bangkok" on Home), then **Save**. Choose "Not a
  partner" to end a partnership: the listing stays in the directory. The same three fields are in
  the "Partner of La French Tech Bangkok" box on each listing's page. A partner's group is
  independent of its directory category: a coworking can be listed under Incubators and coworkings
  and be a Corporate partner.
  **Partner groups**, at the bottom of the tab, edits the groups themselves: change a name or its
  line of text, type positions to reorder them, fill in the empty row to add one, or tick Remove
  (only for a group with no partners; move its partners first). Then **Save groups**.
- **Renewals**: owners confirm their listing once a year (reminders at 30 and 14 days before and on
  the day). Unconfirmed listings are hidden 30 days later and deleted after 12 months. Unclaimed
  listings get no reminders: on the listing's page, **Send invitation** emails someone you know
  there a link to claim it, or **Copy link** under "Or send the link yourself" to send that
  link personally (email, WhatsApp). They still verify their email and you approve the claim.

There is no email for each new listing, claim, listing change or company membership
application: they wait in **To review**, and every Monday the weekly summary lists each one at the
top, oldest first, with how long it has waited and a link to To review (see Emails > Weekly
summary below). The admin home page's "Waiting for you" shows them too.

## Members

Free individual membership. It is off until you tick **Open free individual membership** in
Settings; keep it off until the Resend domain is verified, otherwise confirmation emails only
reach the Resend account owner. Opening it also makes every event members only (see
Registrations), turns on the yearly reminders, **Invite to join** in Contacts and member
enrolment at check-in.

- People sign up on `/join`, click the link in the confirmation email and are **active** at once:
  they get a welcome email with the WhatsApp invitation (the link from Settings > Social links)
  and a link to their member page, where they edit their profile, see their events and can leave.
- The line under the Members title counts the active members and, of those, how many are still to
  review (the same number as the **To review** tab), then the sign-ups waiting for email
  confirmation (they have not clicked their link yet, so they are not members), the suspended
  members and, when there are some, the lapsed ones.
  New members are not emailed one by one: the weekly summary lists everyone who joined in the
  last 7 days, with their job, what describes them and how they heard of us.
- **Members > To review**: active members nobody has looked at yet, newest first. It never
  blocks anyone (they are members already); it just helps the board keep track of who joined.
  Add a **note** if useful, then tick them and **Mark as reviewed**. Members made from a contact's
  Edit form, and suspended members, count as reviewed. There is no email about it.
- **All members**: search by name, email or company and filter by status, profile type,
  sector of interest, when they joined (between two dates), events attended (never,
  once, 3 or 5 times or more), no-shows (always came, 25% or 50% no-shows and more) and newsletter
  (agreed or not), and by tag or group. Tags show next to the name. Tick members and choose a tag
  or group in the bar to **Add** or **Remove** it, as on Contacts. The Events column shows events attended, no-shows and the newsletter.
  **Export these members (CSV)** downloads the list with the filters applied, with their profile,
  sectors, join and renewal dates, event figures, newsletter answer and notes. No-shows count only
  events where check-in was used (never an event marked "No check-in"); event figures and the newsletter answer come from Contacts.
  Tick members and write a reason to **Suspend** them (they
  keep their page but lose the WhatsApp button; remove them from the group by hand).
  **Reactivate** undoes a suspension. **Email their member link** sends confirmed members a fresh link to their page
  (for someone who lost it; they can also ask for it themselves at `/member`). **Delete**
  removes the membership only; to delete everything about a person, delete them from Contacts.
- Confirming a membership creates the person's contact card if they don't have one, so every
  member is in Contacts and can use My data. Active members get member priority on events (when
  it is on in Settings), like owners of member companies.
- **Notes** on each row are for the team only. The Dashboard shows the number of active members
  and, under Waiting for you, how many wait in To review.
- **Every year**: 30 days and 7 days before a member's year ends, they get a one-click email to
  keep their membership. Without a click, the day after it ends they become _Lapsed_ and get a
  last email; they can renew in one click from it or from their member page, and a lapsed member
  who registers for an event fills the membership form again.
- Statuses: _Email not confirmed_ (signed up, never clicked), _Active_, _Suspended_, _Lapsed_
  (didn't confirm their year).
- **Reports > Membership**: see [Reports](#reports) below.
- **Cancelling from the member page**: members see a **Can't come? Cancel** (or **Leave the
  waitlist**) link under each upcoming registration on their page; it works like the cancel link
  in the event emails, and the freed seat goes to the waitlist.
- **Email the community** (Emails and social media menu): one email to one of these audiences:
  - **Members**: every active member.
  - **Newsletter subscribers**: contacts who agreed to the newsletter.
  - **All contacts**: everyone in Contacts with an email, one email per address. People who said
    no to emails (newsletter "no" on their card, or unsubscribed from their data page) are left
    out; people who deleted their data are no longer in Contacts. The page says how many of them
    never agreed to the newsletter: under the PDPA, write to them only about what they would
    expect from us (events like the ones they came to, their membership), not marketing.
  - **Groups and tags**: tick one or more groups and tags; everyone in at least one of them gets
    one email, and the count updates as you tick. As for All contacts, people without an email or
    who said no to emails are left out. The list of sent emails shows which groups and tags were
    picked.
  - **Imported list**: choose a CSV file and the list loads at once (or click **Load the list**).
    The first line names the columns: `email` (required) and `name`, or `first name` and
    `last name` (optional). Other columns are ignored; up to 2,000 people; a file whose first line
    is already an address also works. Repeats and rows without a valid email are left out, as are
    people who said no to emails, and the page shows the count and the list before you send. Use
    **Download a template** for the format.
  - **Selected contacts**: the contacts you ticked in Contacts (**Email…**).

  The message is written in Markdown: `**bold**`, `*italic*`, `## heading`, `- list`, and a single
  line break stays a line break. `{name}` becomes the person's first name ("there" when the list
  has no name). Above the box: **Insert link** (select words first to turn them into the link),
  **Insert image** (uploads to the site, like the blog editor), **Attach PDF**, and **Insert posts
  or events**, which lists upcoming and recent events and the latest blog posts: tick one or more
  and each becomes a line like `{{event: connect-53}}`, shown in the email as a card with its
  picture, date, short text and link. Only published posts and public events can be cards; a
  line naming nothing is flagged in the preview and blocks sending. The **Preview** on the right
  shows the exact email, updated as you type. **Send me a test** first; the same email can't go
  to the same audience twice within 10 minutes unless you tick "Send it again". When the audience
  is bigger than what the email service can still send today (Resend's free plan: 100 a day, set
  by `EMAIL_DAILY_LIMIT`), a warning says so; emails past the limit are refused and listed after
  sending, so send the rest the next day. Sent emails are listed under the form.

## Newsletters

**Emails and social media > Newsletters** builds richer emails than Email the community, from
blocks, and sends them now or at a set time. Each newsletter gets its own figures.

1. **New newsletter**: pick how to start (News and upcoming events, Event recap, or Blank). It
   opens as a draft; nothing is sent until you schedule it.
2. **Subject and audience**: the subject (`{name}` becomes the first name), an optional preview
   line (shown after the subject in most inboxes), and who gets it: Newsletter subscribers (the
   usual choice), Members, All contacts (only news they would expect from us, PDPA) or Groups and
   tags. People who said no to emails are always left out. Leave **Publish it on the website**
   ticked to give it a web page (listed on `/newsletters`) and a "View in your browser" link.
3. **Content**: **+ Add a block here** between any two blocks, or at the end. Each block has
   ↑ ↓ to move it, Duplicate, Remove, and folds when you click its name. The blocks:
   - **Header**: banner picture, a small line above the title ("Edition 1 · November 2026"),
     the title and an introduction.
   - **Text**: Markdown, as in Email the community.
   - **Picture** (with caption and link), **Picture and text** (side by side), **Photo grid** (2 or
     3 a row).
   - **Key figures** (2 to 4 big numbers: "~100 attendees") and **Percentage bars** ("Startups
     31%").
   - **People**: photo, name, role, link; two a row.
   - **Event card** (upcoming or past) and **Blog post card**.
   - **Event recap**: pick a past event and tick what to show: its figures (attendees, companies,
     feedback rating, speakers), its first photos (0 to 12), speakers, slides, video and
     write-up, and the host, sponsors and partners' logos. It links to the full recap.
   - **Video** (YouTube shows its own picture; add one for other sites), **Button**, **Logos**,
     **Divider**.

   Pictures: **Upload**, or paste an address (`/media/…` from Files, or `https://…`). In Photo
   grid, People and Logos, **Or add … from an event** copies an event's recap photos, speakers or
   partner logos in one go; change or remove any of them after. In People, **Or pick a person…**
   lists everyone in Board and speakers (board, institutional, speakers) and adds their photo,
   name, role and LinkedIn as a new card.

4. **Preview** on the right: the real email as Camille would get it, at **Computer** or **Phone**
   width, with the list of what still stops sending (a block without its picture, an event that
   was unpublished…). You can save a draft with problems; you can't schedule it.
5. **Save**, or **Save and send me a test** (to your admin address; its Unsubscribe and web links
   only work in the real one).
6. **Schedule**: pick the day and time (Bangkok) and click Schedule, or **Send now**. It goes out
   within 5 minutes of that time. Until then you can still edit it (Save keeps it scheduled) or
   **Cancel the schedule**. The list of people is read when sending starts. Big lists go out in
   batches every 5 minutes; if the email service refuses (a daily limit, an outage), it tries
   again later by itself and stops after 5 tries, with **Try again** on its page.

Once sent, the page shows: **Sent**, **Opened** and **Clicked** (of delivered), **Website visits**
(clicks that reached the site), **Delivered**, **Bounced**, **Marked as spam**, **Unsubscribed** (with
the link in this newsletter), the pages people visited from it, and the newsletter as it went out,
with a link to its web version. Opens and clicks need open and click tracking on with the email
service (Reports > Emails). The list of newsletters shows the same figures side by side.
**Duplicate** starts a new draft from any newsletter, sent or not.

Every newsletter ends with **Unsubscribe from the newsletter** (one click on our page, or the
Unsubscribe button Gmail and Apple Mail show at the top) and **Manage or delete my data**.
Unsubscribing records "no" to the newsletter on their contact card.

## Reports

**Dashboards and insights** (called Reports before 17 November 2026; the pages below still say
Reports) has six tabs, for the team and the board. Figures are live. Every tab is laid out the
same way: the four main figures on top (with the change against the period before, green when
better, and a small trend line), the other figures in a **More figures** panel, then charts and
tables.

- **Pick a period** at the top: last 30 days (the default), last 90 days, last 12 months, this year, last
  year, all time, or **Custom dates**. Every figure and chart follows it, and the key numbers say
  how they changed against the period just before (this year and last year compare with the same
  weeks a year earlier). Green is better, red is worse. The address of the page keeps the
  filters, so you can bookmark or send it. Over the last 30 days (or custom dates of a month or
  less) the charts and CSV exports go day by day; longer periods go by week, then by month or year.
- **Newsletters**: the newsletters sent in the period. Key numbers: newsletters sent (and emails
  in all), open and click rates (against delivered emails), and website visits from their links,
  each against the period before. **The newsletter list**: subscribers today, people who joined
  and who left the list in the period (and how many through a newsletter's unsubscribe link). A
  chart of each newsletter's open and click rates, a table of every newsletter and the pages people
  opened from them. Pick one in **Newsletter** (or click it in the table) for its own figures:
  emails sent, opened, clicked and website visits compared with the 5 newsletters sent before it,
  unsubscribes, bounces and spam, opens and clicks day by day after sending, and the pages visited.
- **Events and attendance**: pick an **Event type** (Connect, Talk, Select, Other) to see only
  those. Key numbers: events held, registrations, check-ins (with walk-ins and guests), show-up
  rate and no-shows, average per event, seats filled, first-timers (people at their first event of
  ours) and returning people, members among attendees, unique people, average rating and
  cancellations. Charts per event (registered and checked in, first-timers and returning, rating),
  registrations and check-ins per week, month or year, how people heard about the events, the
  feedback ratings, the latest comments (without names), each event type side by side, and a
  sortable table with one line per event. Guests count as seats; first-timers, returning people
  and members count named people only. Events where check-in wasn't used show "–" for show-up.
  Per-event charts are drawn as columns, one per event.
- **Coming up** (Events tab): the next five events with seats taken, the waitlist and how they
  compare with the usual for their type at the same number of days before (green when ahead).
  **When people register** shows how many days before the event people sign up, and More figures
  says by when half of them have registered: useful to time reminders and posts. **Most regular
  attendees** (members marked) and **Companies that come most** come from the people who came.
- **One event**: pick it in the **Event** list, or click its name in the table. You get its
  numbers next to the usual for its type (the same type's events in the 12 months before), the
  registration pace against the previous event of that type, arrivals at the door per 15
  minutes, how people heard about it, the companies represented, the ratings and every comment
  (no names). Buttons lead to the event, its registrations and its feedback with names.
- **Membership**: the **net change** (new members minus members who lapsed and did not come
  back) and the **renewal rate** (of the members whose year ended in the period, how many
  renewed); a chart of members who joined and lapsed per day, week or month; **From attendee to
  member** (people who came, came twice or more, are members today) and **Regulars who aren't
  members yet**: people who came to two events or more without being members, good people to
  invite to join (click a name to open the contact). Also: active members, new members in the period, sign-ups that never confirmed,
  lapsed members and renewals due in the next 30 days; the share of active members who came to an
  event; the share of attendees who are members (on the day of the event, and today); new members
  who had come to an event before joining; attendees who were not members and are members now;
  how members rate the events compared with non-members. Charts of members per week, month or year
  and the member share per event; active members by profile type and sector, how new members heard
  of us, the most regular members and a table of members at each event.
- **Website traffic**: visits, page views and pages per visit (with the change against the
  period before), a chart of visits and page views, the most viewed pages, where visitors come
  from (Google, LinkedIn, direct…, and **Emails from this site**), countries, devices and
  browsers. **From the site's emails** counts the visits that came through a link in one of the
  site's emails (community emails, event emails, confirmations, reminders…): how many, per day,
  which emails and which pages. Mail apps don't say where a visit comes from, so the site tags its
  own links and counts them itself (since 13 November 2026); scans by mail security filters are
  left out as far as possible. **Speed for real visitors**
  shows Google's Core Web Vitals as measured in visitors' browsers: loading (LCP), responsiveness
  (INP) and visual stability (CLS), each with Good, Needs improvement or Poor. **Server** shows
  every request the website answered (bots and the admin included) and the errors. The figures
  come from Cloudflare: they are estimates, without cookies, and Cloudflare keeps about six months
  of visits and three months of server requests, so older periods start later (the page says
  so). Visits are only counted while Settings > General > Cloudflare Web Analytics token is
  filled in, and the tab needs the Cloudflare connection once (see docs/deploy.md); until then it
  explains what to do.
- **Emails**: on top, **plan usage**: how many emails went out today and this month against
  Resend's free plan (100 a day, 3,000 a month), with what is left and when it resets; the bar
  turns orange at 80% and red at the cap, when Resend refuses further emails. Below, what happened to the emails the site sent (confirmations, reminders, community
  emails, team notifications): how many went out, the share delivered, opened and clicked, the
  share that bounced and how many people marked one as spam, with the change against the period
  before, a chart per week or month, and a table per subject, so you can compare one community
  email with another. Open rates are estimates: Apple Mail opens every email by itself and some
  apps block the tracking. Keep spam complaints under 0.1%. Addresses that bounced for good or
  complained are skipped from then on (Settings > Email delivery). The figures come
  from Resend (or Amazon SES) as each email is delivered or opened, and start on the day that
  connection was set up (docs/deploy.md); until then the tab explains what to do.
- **Cloudflare usage**: whether the website stays within its Cloudflare plan. Pick the plan at
  the top (Workers Free today; switch to Workers Paid when the account moves to it, and the limits
  follow). One card per limit: Worker requests (every page, form and admin screen answered),
  CPU time, database rows read and written, database size, stored files and file operations. Each
  bar turns orange at 80% and red at the limit. On Workers Free the daily limits show today and the
  busiest day of the last 30 days (Cloudflare refuses what goes over until 7:00 Bangkok time the
  next day); on Workers Paid the monthly ones show this month and where the month will end at the
  same pace, with the estimated bill. Charts show the last 30 days. It uses the same Cloudflare
  connection as Website traffic.
- **Export CSV** downloads what is shown: on Events, one line per event (or, with one event
  picked, its figures and comments); on Membership, the growth table (joined, lapsed, total) or
  the members at each event; on Website traffic, visits per day, week or month or the most viewed
  pages; on Emails, the emails per day, week or month or the table per email.

## Tech agenda (Website > Tech agenda)

The public **Tech agenda** page lists tech events run by other organisers (Bangkok, Thailand,
Singapore, ASEAN, France, online). Nothing to type by hand: every morning at 09:00 the site reads
each source and Workers AI picks out the tech events, then reads each new event's own page for the
date, venue, price, picture, program and lineup. The menu shows a red number when events wait.

- **To review**: each event with what was read, warnings (price or venue not found, "maybe the
  same event as…") and buttons: **Publish**, **Edit first**, **Merge** (adds what this one knows to
  the other and drops it), **Not relevant** (it never comes back). Tick "Also add … as a source"
  to read that organiser's own page from now on. An event without a date can't be published until
  you add one in Edit.
- **Published**: upcoming, past, and hidden or not relevant events. **Hide** takes one off the
  site; **Back to review** brings a hidden one back. Click a title to edit it. Saving an event
  keeps your values: later checks no longer change it.
- **Edit an event**: title, website, start and end (in the event's own time zone, shown at the
  top), region, city, venue, address, price, free or paid, language, up to 3 topics, summary (on
  the card), description, program (one line each, "09:00 Opening keynote"), lineup (one per line),
  picture, **Big conference** (shown at the top of the page) and On the site (Published, To
  review, Hidden). **Delete** removes it for good, but it can come back from its source: prefer
  Not relevant.
- **What the agenda keeps**: in Bangkok and Thailand every tech event; elsewhere (Singapore,
  ASEAN, France, online) only large events (conferences, summits, expos, festivals). Academic paper
  conferences and non-tech events are dropped. Dropped events are under Published > not relevant,
  with the reason; **Back to review** brings one back. Events publish by themselves once their
  date and link are confirmed: To review only holds what the site could not settle.
- **Checks**: before an event goes live by itself, the site looks for its date, venue and price on
  the organiser's own page. When the link was a listing site (dev.events, 10times…), it follows it
  to the organiser's page and uses that link. Notes you may see: "Date differs: the listing says
  …, the page says …", "Link is a listing site: the organiser's page was not found", "Price not
  found as such on the page", "The page may say the event is cancelled or postponed". Events you never saved are read
  again until they take place (weekly, then daily in the last days): new details fill in, and
  changes show as "Updated from the event page on …". Once you save an event, it is never read
  again.
- **Sources**: **Add a source** (any page that lists events: Luma, Meetup, Eventbrite, dev.events,
  an organiser's events page, or a calendar feed `.ics`), with its region, Every day or Every
  Monday, and **Review first** or **Publish automatically**. It is read at once and the result
  shows at the top. Each row: kind, last reading, events seen, **Read now**, **Edit** (and Remove),
  **Pause**. A source that failed 3 times in a row shows in red with the error; "0 events seen"
  often means the page is built by JavaScript: add its calendar feed or the organiser's own page.
- **What the AI looks for**: what counts as a tech event (empty = the default shown in grey) and
  the regions kept. **Suggested sources** lists organisers whose events keep coming from listing
  sites: **Add as source**.
- **Look for new events now** (top right) makes every source due again: they are read two by two,
  every 5 minutes, and new events appear in To review as they come.
- Visitors can **Suggest an event** on the public page: it shows in To review with "Suggested by
  a visitor" (and their email if they gave one).

## Board and speakers, Messages, Website, Settings

- **Board and speakers** (formerly People): board and institutional partners on the About page, with their job title and
  company. Board members also have a **French Tech responsibility** (President, Commission
  lead...): their About card shows it under the name in place of the company, and shows no
  company when it is empty. Use ↑ ↓ to reorder. The **Speakers** group holds people who only spoke at events
  (added here or from an event's Speakers section; a photo changed here also goes on the contact
  card they were made from); edit their photo, title or company here and
  every event page updates. Each person shows how many events they spoke at; removing a person
  also removes them from those events.
- **Messages**: contact form messages, filed in folders: Inbox, Answered, Handled, Spam and
  Deleted. Nothing is ever removed, so every folder keeps a record; "Back to inbox" undoes any
  move. **Reply** opens your mail app with the message quoted; mark it answered afterwards.
  **Spam…** blocks the sender's address (or their whole company domain; webmail domains like
  gmail.com can only be blocked address by address). Later messages from a blocked sender land
  in Spam silently, with no email to the team. Manage the list under Spam > Blocked senders (the
  same list as Ecosystem > Blocked senders, which also keeps them out of the other public forms).
  Tick several messages to move them at once; search covers every field and the team notes.
  **Add a note** records what was done (who answered, what was said, why it is spam) with your
  name and the time; "Save and mark answered" files the message in the same click. Every move
  between folders is logged under the message too. New messages are emailed to the people who
  chose "Contact form message" by email in Settings > My alerts (by default the addresses in
  Settings > General > Admin notifications, or the contact email when empty); if that email fails,
  the message gets a note saying why. Messages from the Join page carry its topics (Join the
  WhatsApp group, Volunteer, Host an event, Partnership, Speak at an event…): for "Join the
  WhatsApp group", reply with the invite link (the link itself is in Settings and never shown
  on the site).
- **Settings**, one screen per section, each with its own Save button:
  - **General**: site name and description, contact email, **Admin notifications** (who can get
    the team's emails: contact form messages, the weekly summary, the day-before email of each
    event and the other alerts, each person choosing which in My alerts; **Send a test** emails
    them now and shows whether the email service accepted it), the **Email the team the day before
    each event** switch (on by default, for everyone) and the analytics token.
  - **My alerts**: your own choice, for each team alert (new member, ecosystem listing to
    validate, contact form message, blog post published, weekly summary, event tomorrow, event
    today), of a **Push** notification on your phone (the board app), an **Email**, both or none.
    Tick the boxes and **Save my alerts**. The phone app's Settings shows the same choices, so a
    change in one shows in the other. Until you change anything you get what the team got before:
    emails for messages, the weekly summary and the day-before email (if your address is in Admin
    notifications), and push for new members, listings, messages and the event of the day.
    New members, listings and posts by email come in one "New on the website" email at most every
    5 minutes. Below, a table shows what everyone on the team gets.
  - **Weekly summary**: which parts the Monday email to the team shows, with a preview of this
    week's email (see Emails > Weekly summary).
  - **Membership**: the switches for individual sign-up on the Join page, company membership
    applications and member priority on events.
  - **Event covers**: the cover shown for French Tech Connect, French Tech Talk and
    French Tech Select events that have none of their own (built-in images for Connect and Talk
    until you upload others; Select has none until you upload one).
  - **Social links**: the links to our LinkedIn, Instagram, Facebook and YouTube pages shown in
    the footer, and the WhatsApp invite link (kept here for the team and the welcome email to
    members, never shown publicly). Posting on social media is under Emails and social media >
    Social media posts.
  - **Guide pages**: one "online" switch each for the Founder's Guide, Expanding to Thailand and Come
    work in France,
    off until the board has checked the content. While a guide is off, visitors get "page not
    found" and its links disappear from the Resources menu, the footer, the sitemap and the other
    guide. Admins still see the page, with a yellow "Preview, not online" bar on top (use the
    Preview link here; if you get "page not found", open the admin first so your Access login is
    fresh). Tick the box and Save to publish.
  - **Change history**: what changed on the website, version by version, newest first. Every
    update of the site (one merged pull request on GitHub) is a new version, 1.0 being the first
    full site; each comes with its date, a short summary in plain words and a link to the details
    on GitHub. Nothing to fill in: the entry ships with the update itself.
  - **Actions log**: everything done in the admin, plus what the site did on its own (expired
    listings, lapsed memberships) and what people did from their own links (confirming a
    membership, updating their listing), newest first and grouped by day. Each line is a plain
    sentence such as "Checked in Tom Martin at Connect #52", with a link to the event, listing,
    post or contact, who did it and an area label. **Details** opens what changed (old value
    crossed out, new value after it). Filter by area (Events, Community, Ecosystem, Blog and files,
    Emails and social media, Settings) or by person with **Who**; **Older actions** loads the next 100. It was called Change history before November 2026; the old address still works.
- **Home page** (Website > Page texts > Home): every photo has its own slot: **Main header** (the big
  photo at the top, also faint in the red closing band; its description is the small caption;
  default: the Bangkok skyline), **About us** (the arched photo; default: a photo from the latest
  event recap) and **Community photo 1, 2, 3** (left, middle and right of the community block;
  default: the three community photos). Upload a file to replace a photo, tick "Go back to the
  default" to undo. **About us items** are the four lines next to the photo (Connect talent,
  Support entrepreneurs, Accelerate collaborations, Shine internationally); their icons follow
  the order (people, rocket, chart, document). The partners logos ("They support La French Tech
  Bangkok") are the partners ticked **Home** in Ecosystem > Partners. In the main heading, put a word between stars (\*Bangkok\*) to show it in
  red. The **Numbers** band (up to four, each a figure typed as it should appear, such as 300+,
  and a label) starts with the board mockup's numbers, which also come back if you empty it.
  The community block's heading and text and the closing band's heading fall back to a default
  text when empty. The home directory carousel picks 15 organisations at random (for All and
  each category) on every refresh.
- **Page texts** (Website > Page texts, formerly Website pages and Site texts; one tab per page): the home page, "You can join us" cards, the Join the community page (why join,
  and the membership block; empty = a default text), the About page, the Tech Pulse page's
  introduction, the Thai page, the code of conduct and the privacy notice. The **Tech Pulse page**
  lists by itself every published post in the **Tech Pulse** blog category: to add an edition,
  publish a post, tick the Tech Pulse category, title it like "Thailand Tech Pulse Q4 2026: …"
  (the quarter shows as a badge) and attach the report PDF to it. A post with "Tech Pulse" in its
  title but not in the category is an ordinary blog post. While Settings > Membership is ticked, that PDF is members only: visitors
  give their email, members download, newcomers join (free) first. Other files attached to the
  post stay public. The **Thai page** text is written in Thai; the part before the first
  `## ` heading is the introduction and each `## ` heading starts a numbered section. Long texts ("Who we are", "Official French Tech Community", the
  mission) keep the line breaks you type: leave an empty line between paragraphs. They accept
  Markdown (`**bold**`, `[link](https://…)`, `- list`, `## heading`). "You can join us" cards
  appear on Home (as links under the community block) and About, one per line as
  `Title | text | link`, where the link is optional; up to six (the default four are An
  individual, A startup, A business partner and An enterprise).
- **Code of conduct**: the text of the public `/code-of-conduct` page, in Markdown. It starts with
  a default text (our commitment, expected and unacceptable behaviour, consequences, how to
  report). Write `{contactEmail}` where the contact email should appear; it becomes a mail link.
  Emptying the field brings the default text back. The page is linked in the footer, on event
  pages and under the registration form ("By registering you agree to our code of conduct").
- **Privacy notice**: the text of the public `/privacy` page (Thailand's PDPA), in Markdown, edited
  the same way. The default says who we are, what we collect, why, who sees it, how long we keep
  it, people's rights and how to use them. Keep it true to what the team actually does (for
  example if you start sharing attendee lists with a sponsor, it must say so and ask first).
  `{contactEmail}` becomes a mail link; emptying the field brings the default back. It is linked
  in the footer and under every registration form.

## Social media posts

Every event and blog post has a **share image** (1200x630): the logo, a red label (French Tech
Connect, French Tech Talk, French Tech Select, the series, or Blog), the title, the date and venue or the author, and
the cover photo. It is what LinkedIn, Facebook and WhatsApp show when someone shares the link, and
the picture of the Instagram post. You
don't have to do anything: when you open an event or post in the admin and its title, date, venue
or photo changed, the image is redrawn in your browser. **Emails and social media > Social media posts** has a button to
make the missing ones for upcoming events and recent posts at once.

**Share on social media** (link at the top of an event or post, or from Admin > Social media):

- **Share image**: preview, Download, Redraw.
- **Share now**: the ready text, Copy, Open in WhatsApp (pick the group), Share on LinkedIn or
  Facebook (your own profile).
- **Schedule**: tick LinkedIn, Facebook, Instagram, WhatsApp, then the announcement (date and time, text) and,
  for an event, the reminder the day before (09:00 by default, text). Times are Bangkok time;
  posts go out at that time (within 5 minutes).

**Connected pages** (top of Social media posts) shows, for LinkedIn, Facebook and Instagram, **connected** or
**not connected** with what is still missing in Cloudflare (the page ID, the token, or both). Under
each network, **How to connect** opens the steps: create the app on the network's developer site,
get the page token and the page ID, add the token in Cloudflare (Workers & Pages > ft-bkk-site >
Settings > Variables and Secrets > Add > Secret) and set the page ID in `wrangler.jsonc`. The
LinkedIn token lasts 60 days and has to be renewed the same way.

**Instagram** uses the Facebook connection: connect Facebook first. Then make the Instagram
account a Professional account, link it to the Facebook page (page Settings > Linked accounts),
add the Instagram product to the Facebook app, make the page token again with the two Instagram
permissions (`instagram_basic`, `instagram_content_publish`) and put it in place of the
`FACEBOOK_PAGE_TOKEN` secret, and set the Instagram account ID in `wrangler.jsonc`
(`INSTAGRAM_ACCOUNT_ID`; **How to connect Instagram** says how to find it). Each Instagram post
is the share image with the text below it; links in Instagram captions cannot be clicked, so the
text keeps the address for people to copy. Until Instagram is connected it is not ticked by
default; if you tick it, the email gives you the image to save and post yourself.

When a post is due, LinkedIn, Facebook and Instagram are posted on automatically once connected
(`docs/deploy.md`, section 7). Otherwise, and always for WhatsApp, you get an email with the text,
the link and, for WhatsApp, a button that opens WhatsApp with the text ready. If an automatic post
fails (for example an expired LinkedIn token), you get the same email with the reason. A post about
a cancelled or unpublished event or post is cancelled, and so is a reminder whose event moved to
another day. **Post now** sends a scheduled post at once; **Cancel** stops it. Admin > Social media
lists what is scheduled and what went out, with links to the published posts.

## Emails

**Emails > Automatic emails** lists every email the site sends by itself, grouped, with who gets each one
and when:

- **Events**: registration confirmed, waitlist, seat freed, the reminder the day before, event
  cancelled, the feedback request.
- **Ecosystem** (to the people who list or manage an organisation): listing request to confirm,
  listing published or declined, the link to manage a listing, the yearly check (and its last
  day), listing hidden, invitation to claim, claim to confirm, claim approved or declined, changes
  published or declined, membership approved or declined.
- **Membership** (the free individual membership): the sign-up confirmation, the welcome email,
  the link to the member page (asked for, or sent by an admin), the link sent when a member
  signs up again, the confirmation for a newcomer registering for an event, the confirmation for a newcomer downloading Tech Pulse, the "Claim your
  membership" invitation, the yearly reminder and the "membership paused" email.
- **Community**: the newsletter confirmation (Email the community is written each time).
  **Privacy**: the "your data" link.
- **Admin notifications** (to the team, as each person chose in Settings > My alerts; by default
  the addresses in Settings > General > Admin notifications): a contact form message, the weekly
  summary and the day-before email of each event. Listings,
  claims, listing changes and membership applications to review have no email of their own: they
  are at the top of the weekly summary.

### Event tomorrow (team)

At 9:00 (Bangkok) the day before each published event with registration, the team gets one
email (everyone who chose "Event tomorrow" by email in Settings > My alerts), once per event:

- a **reminder**: the event, its date, time and venue;
- the **key figures**: how many are registered (with guests, and seats of the capacity), the
  waiting list, how many come for the first time (never checked in at one of our earlier events,
  the same rule as the "First time" badge at check-in), how many became members in the last 30
  days, and how many left a message;
- **what attendees told us**: everyone who answered "Anything we should know, or something you're
  looking for?" when registering, with their name and company (the waiting list last, marked);
- the **link to the check-in page** of the event (the button, and in the text), to open on your
  phone on the day.

An event published after that morning's run gets it on the morning of the event instead (if it
has not started). Switch it off with **Email the team the day before each event** in Settings >
General > Admin notifications. The words are edited here like any other email (`{figures}` and
`{notes}` must stay in the text); **Send me the one for the next event** emails only you the real
email of the next upcoming event, with today's figures, without marking it as sent.

### Weekly summary

Every Monday at 9:00 (Bangkok), also on a quiet week, the team gets one email at the Admin
notifications addresses, in three groups, what waits for you first:

- **To do**, at the top: every ecosystem listing to validate on its own line (a new listing with
  who asked, a claim with who claims it and whether their email domain matches the website, an
  owner change with the fields changed, a company membership application with its contact), oldest
  first, with how long it has waited (flagged past the 5-day target); then members to review,
  messages to answer, failed social media posts, listing renewals due this month and blog posts in
  draft. Each part ends with a link to the admin page where you act on it, and the heading says how
  many things wait (or "all clear").
- **This week** (the last 7 days): new members (job, company, what describes them, how they heard
  of us), event registrations per upcoming event, events held with how many came, blog posts
  published, newsletters sent, contact messages received, ecosystem listings added or published.
- **Coming up** (the next 7 days): events with registered and waiting list, scheduled newsletters
  and social media posts, membership renewals due.

This week opens with three key figures (new members, new registrations, messages received). The
subject starts with the number of things to do. Each group has
its heading, each part its name and figure in bold with one bullet per member, event or post,
to-do items with something waiting are marked in red, and the parts with nothing to report are
gathered in one short grey line at the end of their group ("Nothing this week: events held,
newsletters sent").

**Settings > Weekly summary** has one switch per part: untick what you don't want (a group with
nothing left disappears). Below the switches, a preview shows the email as it would go out now,
with this week's real figures. The words around it (subject, opening sentence, button) are edited here
in Emails like any other email; `{summary}` is where the parts go and must stay in the text.
**Send me this week's summary** on that page emails only you the real summary, with today's
figures and the words in the form (saved or not), to check it before Monday.

A **Default** badge means the text the site came with; **Edited** shows when and by whom.

Open an email to change its **subject**, **message** and **button label**. The message is
written in Markdown: `**bold**`, `*italic*`, `## Heading`, a line starting with `- ` for a
list, `[link text](https://…)` (or **Insert link**), and an empty line between paragraphs. A
message without any of these looks exactly as before, so plain text still works. Placeholders
can go anywhere, even in bold (`**{name}**`) or as a link (`[your page]({url})`). The preview on
the right follows your typing. Placeholders in braces are replaced in each email: `{name}`
(the person's name), `{event}` (the event title), `{date}` (day and time), `{venue}` (venue and
address), `{org}` (the organisation), `{reason}` (what the moderator typed when declining), and
others per email. The list under the form shows which ones that email knows; click one to insert
it. A placeholder the email doesn't know is sent as typed, and the page warns you. Some must stay
in the message (marked "must stay"; not only in the subject or the button, where a long value
doesn't fit): the reason of a refusal, the contact form message, the membership motivation, the
domain check of a claim, and the list the site builds (`{renewals}` in the directory summary). In the
welcome email, `{whatsapp}` is the invitation to the WhatsApp community (empty when Settings has
no WhatsApp link) and `{next-events}` is "Coming up next:" (in bold), the line "We are hosting monthly events, check and register to the next one!" and the next three events (empty when
none is planned); when one is empty, its paragraph is simply left out. Put a list on a line of its own to get one paragraph per
item. After Preview or a test, the page says "Not saved yet" and warns you before you leave.

- **Preview** shows the email in its real layout with sample values, without saving (the preview
  also updates by itself as you type).
- **Send me a test** emails that preview to you, subject starting with "[Test]".
- **Save** applies it to every email sent from then on.
- **Back to the default text** drops your changes (it asks first).

The date and venue rows, logos, the ticket, the calendar invite, the links and the "Manage or
delete my data" footer are added by the site and can't be edited here. "Email registrants" (on an
event's page) is written each time, so it is only listed. Every save and reset is in the history.

## Email delivery

**Settings > Email delivery** shows which service sends the site's emails (Resend
or Amazon SES) and whether each one has its key, and is where both are set up.

- **Sending service**: pick Resend or Amazon SES for each kind of email and press **Save the
  services**: **Automatic emails** (emails to one person: registrations, tickets, confirmations,
  member emails, notifications to the team), **Bulk automatic emails** (the same email to many
  people at once: the reminder the day before an event, the feedback request the day after, the
  notice when an event is cancelled and Contacts > Invite to join), **Community emails** (Email
  the community and the emails written to an event's attendees) and **Newsletters** (everything
  sent from Newsletters, tests included). Bulk automatic emails, community emails and newsletters
  can also follow automatic emails ("The same service as automatic emails", the default). Keep the
  bulk ones on Amazon SES if automatic emails ever go back to Resend: Resend's free plan stops at
  100 emails a day, which one event's reminders can use up. It applies at once and can be changed back the same way; each change is
  in the Actions log. Only a service whose key is set is offered.
  Amazon SES sends the site's emails since 9 November 2026 (production access in Sydney: no
  practical cap). It costs about US$0.10 per 1,000 emails, billed each month by AWS. Resend's
  daily cap (100) stops counting while SES sends.

- **Automatic fallback** (on by default): when the chosen service refuses an email (it is down,
  its key stopped working, a rate limit or a quota such as Resend's free plan), the site sends it
  through the other service instead. A batch (reminders, a community email, a newsletter) goes on
  through the other service from the first email that failed, so nobody gets it twice. While
  Resend's daily cap is set, a send bigger than what Resend has left today goes all through Amazon
  SES. There is no fallback for a bad address (the other service would refuse it too), for a test
  send, or when the other service has no key (the page then says so). Untick the box and press
  **Save** to turn it off. The table under it lists the latest 30 fallbacks: when, which email
  and how many, the service used instead and what the chosen one said. A fallback now and then is
  normal; many in a row mean the chosen service needs a look (its key, its quota or AWS). The
  email reports count each email under the service that really sent it.
- **Send a test** emails any address through the service you pick, so either one can be checked,
  even the one not in use. A test never falls back.
- **Addresses no longer emailed**: addresses Amazon SES reported as non-existent (bounced) or
  whose owner marked an email as spam. Every email the site sends skips them, including Email the
  community and Email registrants, which then say how many people were skipped. **Remove** one
  only when you know the address works again.
- **Setup** has one fold per part, each with its own **Save** button:
  - **Sender**: the name and address every email comes from (`EMAIL_FROM`).
  - **Resend**: the webhook address to paste in Resend > Webhooks (with a Copy button), the API
    key, the webhook signing secret (`whsec_…`; a wrong one makes Resend show "401 Bad
    signature" and Reports > Emails stays empty), and the plan's daily and monthly caps.
  - **Amazon SES**: the SNS subscription address (Copy button) and **Generate a notifications
    key** to make or replace the key in it, the access key ID and secret access key, the region
    (ap-southeast-2), emails per second, the configuration set that feeds Reports > Emails, and
    optionally the SNS topic ARN.

  A value saved here wins over the one in Cloudflare (Worker variables and secrets); each box
  says where the value in use comes from. Secrets are never shown again, only their last four
  characters: type a new one to replace it, or tick **Remove the value saved here** to go back
  to Cloudflare's. Each save is in the Actions log (which settings changed, never their
  values). Generating a new notifications key changes the SNS address: add the new subscription
  in AWS and delete the old one.

## For developers

- Every `/admin` page and `/api/admin` endpoint goes through `requireAdmin()` in
  `src/middleware.ts`, which verifies the Cloudflare Access JWT (`src/lib/auth.ts`). Locally,
  with `ACCESS_AUD` empty, `DEV_ADMIN_EMAIL` from `.dev.vars` is used, on localhost only.
- Pages are plain server-rendered forms that redirect with `?saved=1`. The only scripts are the
  Markdown editor (`src/components/admin/MarkdownEditor.astro`), the confirm prompt on destructive
  forms and the saved toast.
- `POST /api/admin/upload` (multipart `file`, `kind=image|file`) returns `{ key, url }`.
  `POST /api/admin/preview` (`{ md }`) returns `{ html }`.

## Mobile app (board members' phones)

The board has a phone app for iPhone and Android with the essentials of the admin:

- **Home**: what is waiting (members and listings to review, messages, drafts...), the last 7
  days, the next events and the latest activity. Pull down to refresh.
- **To review**: new **Members** ("Looks good" marks them as seen, or Suspend with a reason for
  the team) and **Ecosystem listings** (new listings, changes, claims, company memberships:
  Approve, or Reject with a reason that is emailed to the person).
- **Events**: two tabs at the top. **Our events**: each event's registrations, with a tap to
  check someone in (tap again to undo), a search, and **Scan a ticket** to read the QR codes at
  the door one after the other. Walk-ins are added from the web check-in screen (the event links
  to it). **Tech agenda**: the events found by the agenda's checks that wait for a decision, then
  the published ones coming up. Tap one to see its picture and details, what to check (a possible
  duplicate, a price not found...) and decide: **Publish**, **Not relevant**, **Hide from the
  agenda**, **Back to review**, or **Merge into the other event** for a duplicate. It works
  exactly like the buttons of Admin > Tech agenda. To change an event's details, use **Edit on
  the web admin**.
- **Blog**: read a post as it looks on the blog, pictures included, then **Publish now**, or
  take a published post back to draft. Writing and editing stay on the website.
- **Messages**: what people sent through the contact form, in **Inbox**, **Answered** and
  **Handled**. Open one to read it and tap **Reply**: write your answer and **Send**. It goes
  from the website, signed with your first name and "La French Tech Bangkok", with their message
  quoted; when they answer, it comes to your own email. Your reply is kept in the message's
  history and the message moves to Answered, so the team sees it was done. You can also mark it
  answered or handled, add a note for the team, move it to Spam (their next messages go straight
  to Spam) or delete it. **Emails we sent**, at the bottom of Messages, shows what was sent in
  the last 30 days, scheduled newsletters, and each newsletter and community email with how many
  were delivered, opened and clicked.
- **My alerts** (the app's Settings, the gear at the top): for each team alert a **Push** and an
  **Email** switch, the same choices as Settings > My alerts on the website. Push "New to review"
  gathers new members, listing requests and messages in one notification; "Event today", at 9:00
  on the day of an event, opens the event's check-in; "New blog post" opens the post.

**Who can use it**: Settings > **Mobile app**. Write the email addresses of the board members
who may sign in, one per line, and Save. In the app they type their email and receive a 6-digit
code by email (valid 10 minutes). The same page lists every phone signed in, with its
notifications and when it was last used: **Sign out** a lost phone there. Taking someone off the
list signs all their phones out. Everything done in the app is in History > Actions log under
the person's email, like the web admin.

Everything else (creating events, writing posts, newsletters, contacts, settings) stays in the
web admin; the app's Settings has a link to it.
