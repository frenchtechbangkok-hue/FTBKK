-- Blocks the directory-registration bot that sends every listing and claim from @thereisnomoat.fyi
-- (Admin > Ecosystem > Blocked senders, where it can be unblocked), and rejects its open requests
-- without emailing it. Only adds and updates data: no table or column changes.
INSERT OR IGNORE INTO `blocked_senders` (`pattern`, `created_by`) VALUES ('@thereisnomoat.fyi', 'seed');
UPDATE `organisations`
SET `status` = 'rejected', `rejection_reason` = 'Sender blocked as spam.', `updated_at` = unixepoch()
WHERE `status` IN ('unverified', 'pending')
  AND EXISTS (SELECT 1 FROM json_each(`organisations`.`owner_emails`) WHERE lower(value) LIKE '%@thereisnomoat.fyi');
UPDATE `claims`
SET `status` = 'rejected', `reason` = 'Sender blocked as spam.', `decided_at` = unixepoch()
WHERE `status` IN ('unverified', 'pending') AND lower(`email`) LIKE '%@thereisnomoat.fyi';
