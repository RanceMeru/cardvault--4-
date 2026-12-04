CREATE TABLE `integration_clients` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(96) NOT NULL,
	`keyHash` varchar(128) NOT NULL,
	`active` boolean NOT NULL DEFAULT true,
	`createdByOpenId` varchar(128) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `integration_clients_id` PRIMARY KEY(`id`),
	CONSTRAINT `integration_clients_name_unique` UNIQUE(`name`),
	CONSTRAINT `integration_clients_keyHash_unique` UNIQUE(`keyHash`)
);
--> statement-breakpoint
CREATE TABLE `inventory_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`itemId` int NOT NULL,
	`eventType` enum('addition','removal','price_change','trade_in','trade_out','sync') NOT NULL,
	`quantityDelta` int NOT NULL DEFAULT 0,
	`previousPriceCents` int,
	`priceCents` int,
	`reason` varchar(255),
	`source` varchar(128) NOT NULL DEFAULT 'staff',
	`externalRef` varchar(128),
	`actorOpenId` varchar(128) NOT NULL,
	`metadata` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `inventory_events_id` PRIMARY KEY(`id`),
	CONSTRAINT `inventory_events_externalRef_unique` UNIQUE(`externalRef`)
);
--> statement-breakpoint
CREATE TABLE `inventory_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`slug` varchar(180) NOT NULL,
	`name` varchar(255) NOT NULL,
	`sku` varchar(96),
	`game` varchar(96) NOT NULL,
	`cardSet` varchar(128),
	`rarity` varchar(64),
	`condition` enum('mint','near_mint','light_played','moderately_played') NOT NULL DEFAULT 'near_mint',
	`itemType` enum('single','sealed','accessory','supplies','collectible') NOT NULL DEFAULT 'single',
	`quantity` int NOT NULL DEFAULT 0,
	`reorderPoint` int NOT NULL DEFAULT 1,
	`priceCents` int NOT NULL DEFAULT 0,
	`status` enum('in_stock','low_stock','sold_out','incoming') NOT NULL DEFAULT 'in_stock',
	`featured` boolean NOT NULL DEFAULT false,
	`description` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `inventory_items_id` PRIMARY KEY(`id`),
	CONSTRAINT `inventory_items_slug_unique` UNIQUE(`slug`),
	CONSTRAINT `inventory_items_sku_unique` UNIQUE(`sku`)
);
--> statement-breakpoint
CREATE TABLE `trades` (
	`id` int AUTO_INCREMENT NOT NULL,
	`reference` varchar(32) NOT NULL,
	`direction` enum('intake','outgoing','mixed') NOT NULL,
	`intakeValueCents` int NOT NULL DEFAULT 0,
	`outgoingValueCents` int NOT NULL DEFAULT 0,
	`cashDifferenceCents` int NOT NULL DEFAULT 0,
	`notes` text,
	`actorOpenId` varchar(128) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `trades_id` PRIMARY KEY(`id`),
	CONSTRAINT `trades_reference_unique` UNIQUE(`reference`)
);
