-- The Member badge now comes only from the company membership (member_status), not from the
-- Badges checkboxes, so it can never show twice. A listing that had "Member" ticked by hand but no
-- membership becomes a member company (it keeps its badge); then "member" is removed from every
-- badges list. Only updates data: no table or column changes.
UPDATE `organisations` SET `member_status` = 'member'
WHERE `member_status` = 'none'
  AND EXISTS (SELECT 1 FROM json_each(`organisations`.`badges`) WHERE value = 'member');
UPDATE `organisations`
SET `badges` = (SELECT json_group_array(value) FROM json_each(`organisations`.`badges`) WHERE value <> 'member')
WHERE EXISTS (SELECT 1 FROM json_each(`organisations`.`badges`) WHERE value = 'member');
