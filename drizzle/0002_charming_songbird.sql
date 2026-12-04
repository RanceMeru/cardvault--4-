CREATE TABLE IF NOT EXISTS `integration_access_events` (
  `id` int AUTO_INCREMENT NOT NULL,
  `integrationClientId` int NOT NULL,
  `action` enum('created','revoked','rotated') NOT NULL,
  `actorOpenId` varchar(128) NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `integration_access_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `inventory_products` (
  `id` int AUTO_INCREMENT NOT NULL,
  `slug` varchar(180) NOT NULL,
  `name` varchar(255) NOT NULL,
  `game` varchar(96) NOT NULL,
  `itemType` enum('single','sealed','accessory','supplies','collectible') NOT NULL DEFAULT 'single',
  `description` text,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `inventory_products_id` PRIMARY KEY(`id`),
  CONSTRAINT `inventory_products_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `trade_lines` (
  `id` int AUTO_INCREMENT NOT NULL,
  `tradeId` int NOT NULL,
  `inventoryItemId` int NOT NULL,
  `direction` enum('incoming','outgoing') NOT NULL,
  `quantity` int NOT NULL,
  `condition` enum('mint','near_mint','light_played','moderately_played') NOT NULL,
  `assessedCents` int NOT NULL DEFAULT 0,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `trade_lines_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `integration_clients` DROP INDEX IF EXISTS `integration_clients_name_unique`;
--> statement-breakpoint
ALTER TABLE `inventory_events` DROP INDEX IF EXISTS `inventory_events_externalRef_unique`;
--> statement-breakpoint
ALTER TABLE `integration_clients` ADD COLUMN IF NOT EXISTS `expiresAt` timestamp;
--> statement-breakpoint
ALTER TABLE `inventory_events` ADD COLUMN IF NOT EXISTS `integrationClientId` int;
--> statement-breakpoint
ALTER TABLE `inventory_events` ADD COLUMN IF NOT EXISTS `integrityHash` varchar(64) NOT NULL;
--> statement-breakpoint
ALTER TABLE `inventory_items` ADD COLUMN IF NOT EXISTS `productId` int;
--> statement-breakpoint
ALTER TABLE `inventory_items` ADD COLUMN IF NOT EXISTS `variantName` varchar(128);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `inventory_events_client_external_ref_unique` ON `inventory_events` (`integrationClientId`,`externalRef`);
--> statement-breakpoint
ALTER TABLE `integration_access_events` ADD CONSTRAINT `iae_client_fk` FOREIGN KEY (`integrationClientId`) REFERENCES `integration_clients`(`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `trade_lines` ADD CONSTRAINT `tl_trade_fk` FOREIGN KEY (`tradeId`) REFERENCES `trades`(`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `trade_lines` ADD CONSTRAINT `tl_item_fk` FOREIGN KEY (`inventoryItemId`) REFERENCES `inventory_items`(`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `inventory_events` ADD CONSTRAINT `ie_item_fk` FOREIGN KEY (`itemId`) REFERENCES `inventory_items`(`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `inventory_events` ADD CONSTRAINT `ie_client_fk` FOREIGN KEY (`integrationClientId`) REFERENCES `integration_clients`(`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `inventory_items` ADD CONSTRAINT `ii_prod_fk` FOREIGN KEY (`productId`) REFERENCES `inventory_products`(`id`) ON DELETE restrict ON UPDATE no action;
