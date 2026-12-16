-- Tech agenda (26.12.26): every event the team never saved is judged again with stricter rules
-- (an event abroad filed under Bangkok by its source, a listing-site-only event outside Thailand,
-- a lineup that only repeats the title), and the events still waiting in To review are read again
-- now: 0066 had postponed every re-read by two days.
UPDATE agenda_events SET judged_at = NULL
WHERE admin_edited = 0 AND status IN ('review', 'published');
--> statement-breakpoint
UPDATE agenda_events SET next_check_at = unixepoch()
WHERE status = 'review' AND admin_edited = 0 AND starts_at > unixepoch();
