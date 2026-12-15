-- The board's phone app (mobile/, Settings > Mobile app): signed-in phones and their emailed
-- sign-in codes (src/lib/app-auth.ts). Only adds tables: the live version ignores them until
-- promoted.
CREATE TABLE `app_devices` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`token_hash` text NOT NULL,
	`push_token` text,
	`notify_waiting` integer DEFAULT 1 NOT NULL,
	`notify_events` integer DEFAULT 1 NOT NULL,
	`notified_until` integer,
	`last_seen_at` integer,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
CREATE UNIQUE INDEX `app_devices_token` ON `app_devices` (`token_hash`);
CREATE TABLE `app_login_codes` (
	`email` text PRIMARY KEY NOT NULL,
	`code_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL
);
