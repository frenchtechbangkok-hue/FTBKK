-- 0061 read Eventbrite's "Get notified" option (price 0) as a ticket: this summit shows its paid tickets only.
UPDATE agenda_events SET price = 'Up to US$929.58', updated_at = unixepoch()
WHERE url_key = 'eventbrite.com/e/southeast-asia-ai-data-center-supply-chain-summit-2027-tickets-2004805884368'
  AND admin_edited = 0 AND price = 'US$0 – US$929.58';
