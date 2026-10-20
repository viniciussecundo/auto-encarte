CREATE TABLE `canva_usage` (
	`id` text PRIMARY KEY NOT NULL,
	`user_email` text NOT NULL,
	`period` text NOT NULL,
	`scope` text NOT NULL,
	`operation` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `canva_usage_period_scope_op_user` ON `canva_usage` (`period`,`scope`,`operation`,`user_email`);