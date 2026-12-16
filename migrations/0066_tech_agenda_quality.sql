-- Tech agenda quality (26.12.25): a column for the editorial rules (lib/agenda-quality.ts), which
-- the cron applies to every event not yet judged, from what is stored. Then data fixes that only
-- this migration can make (the production database is changed through migrations only). Only rows
-- the team never saved (admin_edited = 0) are touched.
ALTER TABLE `agenda_events` ADD `judged_at` integer;
--> statement-breakpoint
-- Free Meetup events showed a number read elsewhere on the Meetup page ("$150"): these groups' events are free.
UPDATE agenda_events SET price = 'Free', is_free = 1, checks = json_set(checks, '$.price', 'ok')
WHERE admin_edited = 0 AND (url_key LIKE 'meetup.com/only_devs_bangkok/%' OR url_key LIKE 'meetup.com/bkkhack/%' OR url_key LIKE 'meetup.com/labhaus-studio-art-tech-builders/%');
--> statement-breakpoint
-- Any other price read from a Meetup or Luma page's text is not trusted: cleared, read again with the new rules.
UPDATE agenda_events SET price = NULL, is_free = NULL, checks = json_set(checks, '$.price', 'unconfirmed')
WHERE admin_edited = 0 AND (url_key LIKE 'meetup.com/%' OR url_key LIKE 'luma.com/%') AND price IS NOT NULL AND price NOT LIKE 'Free%';
--> statement-breakpoint
-- Ranges that start with a stray 1 or 3 next to a real pass price ("€3 – €2,195", "฿1 – ฿200").
UPDATE agenda_events SET price = NULL, is_free = NULL, checks = json_set(checks, '$.price', 'unconfirmed')
WHERE admin_edited = 0 AND (price GLOB '[฿€$]1 –*' OR price GLOB '[฿€$]3 –*' OR price GLOB 'US$1 –*' OR price GLOB 'S$1 –*');
--> statement-breakpoint
-- The prices checked by hand on 15 December, overwritten since by a re-read.
UPDATE agenda_events SET price = '€395 – €2,495', is_free = 0 WHERE url_key = 'waicf.com' AND admin_edited = 0;
--> statement-breakpoint
UPDATE agenda_events SET price = 'US$1,795 – US$1,995 (free passes for CFOs and senior finance staff)', is_free = 0
WHERE url_key = 'cxociety.com/events/5th-annual-futurecfo-conference-thailand' AND admin_edited = 0;
--> statement-breakpoint
-- Every source decides by itself now (the engine publishes what its checks confirm).
UPDATE agenda_sources SET publish = 'auto' WHERE publish = 'review';
--> statement-breakpoint
-- The version running until this one is promoted re-reads pages with the old price rules: re-reads
-- wait two days, and everything is judged again once the new version runs.
UPDATE agenda_events SET next_check_at = unixepoch() + 2 * 86400
WHERE admin_edited = 0 AND status IN ('review', 'published') AND next_check_at IS NOT NULL AND next_check_at < unixepoch() + 2 * 86400;
--> statement-breakpoint
-- A carbon-market and climate-policy summit, not a tech event (moved to review on 15 December).
UPDATE agenda_events SET status = 'rejected', next_check_at = NULL, notes = json_insert(notes, '$[#]', 'Not a tech event (carbon markets and climate policy).')
WHERE url_key LIKE 'climatefuturesapac.com%' AND admin_edited = 0;
