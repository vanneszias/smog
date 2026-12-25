CREATE TABLE `withdrawal` (
	`id` text PRIMARY KEY NOT NULL,
	`payment_id` text,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`about` text,
	`created_at` integer NOT NULL,
	`handled_at` integer,
	`refunded` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`payment_id`) REFERENCES `payment`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "withdrawal_contract" CHECK(payment_id IS NOT NULL OR about IS NOT NULL),
	CONSTRAINT "withdrawal_refunded" CHECK(refunded IN (0,1)),
	CONSTRAINT "withdrawal_handled" CHECK(refunded = 0 OR (handled_at IS NOT NULL AND payment_id IS NOT NULL))
) STRICT;
--> statement-breakpoint
CREATE INDEX `withdrawal_payment` ON `withdrawal` (`payment_id`);--> statement-breakpoint
ALTER TABLE `payment` ADD `refunded_by_hand_cents` integer DEFAULT 0 NOT NULL;