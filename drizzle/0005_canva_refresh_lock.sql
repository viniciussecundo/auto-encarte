ALTER TABLE `canva_connections` ADD `refresh_lock` text;--> statement-breakpoint
ALTER TABLE `canva_connections` ADD `refresh_lock_until` integer;