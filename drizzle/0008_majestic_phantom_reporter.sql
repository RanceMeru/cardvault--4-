CREATE TABLE `scan_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`barcode` varchar(160) NOT NULL,
	`productId` int,
	`productName` varchar(255),
	`mode` enum('lookup','stock_in','stock_out','count') NOT NULL,
	`quantityChange` int NOT NULL DEFAULT 0,
	`stockBefore` int,
	`stockAfter` int,
	`status` enum('success','not_found','error','duplicate_ignored') NOT NULL,
	`userOpenId` varchar(128) NOT NULL,
	`station` varchar(128),
	`notes` text,
	`metadata` text,
	CONSTRAINT `scan_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `scan_logs` ADD CONSTRAINT `sl_item_fk` FOREIGN KEY (`productId`) REFERENCES `inventory_items`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `scan_logs_created_at_idx` ON `scan_logs` (`createdAt`);--> statement-breakpoint
CREATE INDEX `scan_logs_barcode_idx` ON `scan_logs` (`barcode`);--> statement-breakpoint
CREATE INDEX `scan_logs_product_id_idx` ON `scan_logs` (`productId`);--> statement-breakpoint
CREATE INDEX `scan_logs_status_idx` ON `scan_logs` (`status`);--> statement-breakpoint
CREATE INDEX `scan_logs_user_idx` ON `scan_logs` (`userOpenId`);