-- Tech agenda (26.12.26): 0066 postponed every re-read by two days, so the version running before
-- the promotion could not write prices with its old rules. The new version is live: the events still
-- waiting in To review are read again now (four pages every 5 minutes), and publish by themselves
-- when the double check confirms them.
UPDATE agenda_events SET next_check_at = unixepoch()
WHERE status = 'review' AND admin_edited = 0 AND starts_at > unixepoch();
