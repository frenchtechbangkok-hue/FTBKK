-- Emails to an event's registrants can be scheduled (sent by the cron at their time), can carry a
-- calendar invitation, and can be the "join link" email of an online event. Only adds columns:
-- existing rows are emails already sent.
ALTER TABLE `event_emails` ADD `kind` text DEFAULT 'message' NOT NULL;
ALTER TABLE `event_emails` ADD `status` text DEFAULT 'sent' NOT NULL;
ALTER TABLE `event_emails` ADD `send_at` integer;
ALTER TABLE `event_emails` ADD `calendar` integer DEFAULT false NOT NULL;
ALTER TABLE `event_emails` ADD `error` text;
CREATE INDEX `event_emails_due` ON `event_emails` (`status`, `send_at`);
