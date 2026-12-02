-- "No check-in" events: people register, but nobody is checked in at the door, so registrants are
-- never counted as no-shows. Only adds a column.
ALTER TABLE `events` ADD `no_check_in` integer DEFAULT false NOT NULL;
