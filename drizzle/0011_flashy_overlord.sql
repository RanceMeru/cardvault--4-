UPDATE `staff_accounts` SET `role` = 'employee' WHERE `role` = 'staff';
ALTER TABLE `staff_accounts` MODIFY COLUMN `role` enum('employee','admin','owner') NOT NULL DEFAULT 'employee';
