CREATE TABLE `staff_accounts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`username` varchar(96) NOT NULL,
	`passwordHash` varchar(256) NOT NULL,
	`displayName` varchar(128) NOT NULL,
	`role` enum('admin') NOT NULL DEFAULT 'admin',
	`active` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `staff_accounts_id` PRIMARY KEY(`id`),
	CONSTRAINT `staff_accounts_username_unique` UNIQUE(`username`)
);
--> statement-breakpoint
CREATE TABLE `staff_sessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`staffAccountId` int NOT NULL,
	`tokenHash` varchar(128) NOT NULL,
	`expiresAt` timestamp NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `staff_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `staff_sessions_tokenHash_unique` UNIQUE(`tokenHash`)
);
--> statement-breakpoint
ALTER TABLE `inventory_items` ADD `imageUrl` varchar(512);--> statement-breakpoint
ALTER TABLE `staff_sessions` ADD CONSTRAINT `ss_account_fk` FOREIGN KEY (`staffAccountId`) REFERENCES `staff_accounts`(`id`) ON DELETE cascade ON UPDATE no action;