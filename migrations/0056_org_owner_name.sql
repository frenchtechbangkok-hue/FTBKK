-- The named person who owns an ecosystem listing ("First Family"), asked on the Get listed form and
-- on the claim form. Only adds a column: the live version ignores it until promoted.
ALTER TABLE `organisations` ADD `owner_name` text;
