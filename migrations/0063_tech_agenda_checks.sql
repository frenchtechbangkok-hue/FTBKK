-- Tech agenda: organiser's link instead of a listing site's, double check, re-reading events.
ALTER TABLE `agenda_events` ADD `listing_url` text;
--> statement-breakpoint
ALTER TABLE `agenda_events` ADD `listing_url_key` text;
--> statement-breakpoint
ALTER TABLE `agenda_events` ADD `next_check_at` integer;
--> statement-breakpoint
ALTER TABLE `agenda_events` ADD `checked_at` integer;
--> statement-breakpoint
ALTER TABLE `agenda_events` ADD `page_hash` text;
--> statement-breakpoint
ALTER TABLE `agenda_events` ADD `checks` text DEFAULT '{}' NOT NULL;
--> statement-breakpoint
ALTER TABLE `agenda_events` ADD `image_kind` text;
--> statement-breakpoint
ALTER TABLE `agenda_events` ADD `image_attempts` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE INDEX `agenda_events_listing_url_key` ON `agenda_events` (`listing_url_key`);
--> statement-breakpoint
CREATE INDEX `agenda_events_next_check` ON `agenda_events` (`next_check_at`);
--> statement-breakpoint
-- Every coming event the team has not saved is read again soon, a few per cron run.
UPDATE `agenda_events` SET `next_check_at` = unixepoch()
WHERE `status` IN ('review', 'published') AND `admin_edited` = 0
  AND coalesce(`ends_at`, `starts_at`, unixepoch()) >= unixepoch();
