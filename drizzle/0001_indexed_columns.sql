ALTER TABLE `records` ADD `search` text;--> statement-breakpoint
ALTER TABLE `records` ADD `sort_name` text;--> statement-breakpoint
ALTER TABLE `records` ADD `archived` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `records` ADD `deleted` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `records` ADD `ready` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE INDEX `records_kind_deleted_updated` ON `records` (`kind`,`deleted`,`updated`);--> statement-breakpoint
UPDATE `records` SET
	`archived` = CASE WHEN json_extract(`data`, '$.archived') THEN 1 ELSE 0 END,
	`deleted` = CASE WHEN json_extract(`data`, '$.deletedAt') IS NOT NULL THEN 1 ELSE 0 END,
	`ready` = CASE WHEN json_array_length(`data`, '$.assets') > 0 THEN 1 ELSE 0 END
WHERE json_valid(`data`);
