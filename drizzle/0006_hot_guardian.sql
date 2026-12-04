CREATE TABLE `card_printings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`catalogKey` varchar(512) NOT NULL,
	`game` varchar(96) NOT NULL,
	`name` varchar(255) NOT NULL,
	`setName` varchar(160),
	`setCode` varchar(64),
	`collectorNumber` varchar(64),
	`rarity` varchar(96),
	`variant` varchar(128),
	`language` varchar(64),
	`imageUrl` varchar(512),
	`source` varchar(128) NOT NULL DEFAULT 'staff-import',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `card_printings_id` PRIMARY KEY(`id`),
	CONSTRAINT `card_printings_catalogKey_unique` UNIQUE(`catalogKey`),
	CONSTRAINT `card_printings_search_key` UNIQUE(`game`,`name`,`setName`,`collectorNumber`)
);
