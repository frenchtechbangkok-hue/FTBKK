-- HTML of the Markdown texts shown on public pages (posts, events, organisations, settings texts),
-- keyed by a hash of the text: a fresh Worker reads it instead of loading the Markdown parser
-- (src/lib/markdown-cache.ts). Only adds a table; any row can be deleted, it is rendered again.
CREATE TABLE `markdown_cache` (
	`key` text PRIMARY KEY NOT NULL,
	`html` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch()) NOT NULL
);
CREATE INDEX `markdown_cache_created` ON `markdown_cache` (`created_at`);
