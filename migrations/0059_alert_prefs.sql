-- Each admin's alert choices (Settings > My alerts and the phone app's Settings): push and/or email
-- per alert (src/lib/alerts.ts). Only adds a table: the live version ignores it until promoted.
CREATE TABLE `alert_prefs` (
	`email` text PRIMARY KEY NOT NULL,
	`prefs` text DEFAULT '{}' NOT NULL,
	`emailed_until` integer,
	`updated_at` integer DEFAULT (unixepoch()) NOT NULL
);
