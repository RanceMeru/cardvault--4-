CREATE TABLE `reference_inventory` (
	`id` int AUTO_INCREMENT NOT NULL,
	`referenceKey` varchar(512) NOT NULL,
	`category` enum('card','video_game','sealed','toy','anime_figure','accessory','other') NOT NULL,
	`name` varchar(255) NOT NULL,
	`game` varchar(96),
	`setName` varchar(160),
	`setCode` varchar(64),
	`collectorNumber` varchar(64),
	`printing` varchar(128),
	`condition` varchar(96),
	`quantity` int NOT NULL DEFAULT 0,
	`sku` varchar(96),
	`imageUrl` varchar(512),
	`previewUrl` varchar(512),
	`notes` text,
	`source` varchar(128) NOT NULL DEFAULT 'csv-import',
	`importedByOpenId` varchar(128) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `reference_inventory_id` PRIMARY KEY(`id`),
	CONSTRAINT `reference_inventory_referenceKey_unique` UNIQUE(`referenceKey`)
);
--> statement-breakpoint
CREATE INDEX `reference_inventory_category_idx` ON `reference_inventory` (`category`);--> statement-breakpoint
CREATE INDEX `reference_inventory_name_idx` ON `reference_inventory` (`name`);--> statement-breakpoint
CREATE INDEX `reference_inventory_set_idx` ON `reference_inventory` (`setName`);