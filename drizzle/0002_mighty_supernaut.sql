CREATE TABLE `ai_usage` (
	`bucket` text PRIMARY KEY NOT NULL,
	`period` text NOT NULL,
	`request_count` integer NOT NULL,
	`cap` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ai_usage_period` ON `ai_usage` (`period`);