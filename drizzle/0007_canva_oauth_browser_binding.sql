ALTER TABLE `canva_oauth_transactions` ADD `user_id` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `canva_oauth_transactions` ADD `browser_binding_hash` text DEFAULT '' NOT NULL;