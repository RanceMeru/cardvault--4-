ALTER TABLE `inventory_items` MODIFY COLUMN `condition` enum('mint','near_mint','light_played','moderately_played','heavily_played') NOT NULL DEFAULT 'near_mint';
--> statement-breakpoint
ALTER TABLE `trade_lines` MODIFY COLUMN `condition` enum('mint','near_mint','light_played','moderately_played','heavily_played') NOT NULL DEFAULT 'near_mint';
