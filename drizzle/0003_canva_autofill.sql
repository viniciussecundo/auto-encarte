CREATE TABLE `canva_asset_links` (
	`user_email` text NOT NULL,
	`product_id` text NOT NULL,
	`local_asset_id` text NOT NULL,
	`canva_asset_id` text NOT NULL,
	`approved_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `canva_asset_links_user_product` ON `canva_asset_links` (`user_email`,`product_id`);--> statement-breakpoint
CREATE INDEX `canva_asset_links_canva_asset` ON `canva_asset_links` (`user_email`,`canva_asset_id`);--> statement-breakpoint
CREATE TABLE `canva_connections` (
	`user_email` text PRIMARY KEY NOT NULL,
	`tokens_ciphertext` text NOT NULL,
	`scopes` text NOT NULL,
	`expires_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `canva_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`user_email` text NOT NULL,
	`design_id` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `canva_jobs_user_created` ON `canva_jobs` (`user_email`,`created_at`);--> statement-breakpoint
CREATE TABLE `canva_oauth_transactions` (
	`state_hash` text PRIMARY KEY NOT NULL,
	`user_email` text NOT NULL,
	`verifier_ciphertext` text NOT NULL,
	`redirect_uri` text NOT NULL,
	`expires_at` text NOT NULL,
	`consumed_at` text
);
--> statement-breakpoint
CREATE INDEX `canva_oauth_user_expiry` ON `canva_oauth_transactions` (`user_email`,`expires_at`);