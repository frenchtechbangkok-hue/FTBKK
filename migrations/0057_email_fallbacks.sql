-- Admin > Email delivery, "Automatic fallbacks": each email sent through the other service because
-- the chosen one failed or was over its limit (src/lib/email.ts). Only adds a table: the live
-- version ignores it until promoted.
CREATE TABLE `email_fallbacks` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`campaign` text,
	`subject` text,
	`from_provider` text NOT NULL,
	`to_provider` text NOT NULL,
	`reason` text NOT NULL,
	`emails` integer DEFAULT 1 NOT NULL,
	`ok` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
CREATE INDEX `email_fallbacks_created` ON `email_fallbacks` (`created_at`);
