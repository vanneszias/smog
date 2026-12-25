CREATE TABLE `payment` (
	`id` text PRIMARY KEY NOT NULL,
	`mollie_id` text,
	`status` text DEFAULT 'open' NOT NULL,
	`amount_cents` integer NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`company` text,
	`invoice_name` text,
	`invoice_email` text,
	`vat_number` text,
	`locale` text NOT NULL,
	`owed_cents` integer DEFAULT 0 NOT NULL,
	`refunded_cents` integer DEFAULT 0 NOT NULL,
	`charged_back_cents` integer DEFAULT 0 NOT NULL,
	`refund_cents` integer GENERATED ALWAYS AS (max(0, owed_cents - refunded_cents - charged_back_cents)) VIRTUAL NOT NULL,
	`created_at` integer NOT NULL,
	`paid_at` integer,
	`marked_paid_at` integer,
	CONSTRAINT "payment_status_known" CHECK(status IN ('open','paid','failed','refund_needed','refunded')),
	CONSTRAINT "payment_amount" CHECK(amount_cents > 0),
	CONSTRAINT "payment_locale" CHECK(locale IN ('nl','en','fr')),
	CONSTRAINT "payment_refund" CHECK(owed_cents >= 0 AND refunded_cents >= 0 AND charged_back_cents >= 0),
	CONSTRAINT "payment_refund_needed" CHECK(status <> 'refund_needed' OR refund_cents > 0),
	CONSTRAINT "payment_paid" CHECK(status NOT IN ('paid','refund_needed','refunded') OR paid_at IS NOT NULL),
	CONSTRAINT "payment_invoice" CHECK((invoice_name IS NULL) = (vat_number IS NULL) AND (invoice_email IS NULL) = (vat_number IS NULL))
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX `payment_mollie_id_unique` ON `payment` (`mollie_id`);--> statement-breakpoint
CREATE INDEX `payment_status` ON `payment` (`status`,`created_at`);--> statement-breakpoint
CREATE TABLE `sponsorship` (
	`id` text PRIMARY KEY NOT NULL,
	`payment_id` text,
	`gesture_id` text NOT NULL,
	`display_name` text NOT NULL,
	`logo` text,
	`status` text DEFAULT 'unpaid' NOT NULL,
	`end_reason` text,
	`slot` text DEFAULT 'current' NOT NULL,
	`starts_at` integer,
	`ends_at` integer,
	`reminded_at` integer,
	FOREIGN KEY (`payment_id`) REFERENCES `payment`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`gesture_id`) REFERENCES `gesture`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "sponsorship_name" CHECK(length(display_name) BETWEEN 1 AND 35),
	CONSTRAINT "sponsorship_status" CHECK(status IN ('unpaid','review','approved','ended')),
	CONSTRAINT "sponsorship_end_reason" CHECK(end_reason IN ('expired','unpaid','rejected','cancelled')),
	CONSTRAINT "sponsorship_slot" CHECK(slot IN ('current','next')),
	CONSTRAINT "sponsorship_ended" CHECK((status = 'ended') = (end_reason IS NOT NULL)),
	CONSTRAINT "sponsorship_approved" CHECK(status <> 'approved' OR (starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at > starts_at))
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX `sponsorship_one_per_slot` ON `sponsorship` (`gesture_id`,`slot`) WHERE status <> 'ended';--> statement-breakpoint
CREATE INDEX `sponsorship_gesture` ON `sponsorship` (`gesture_id`);--> statement-breakpoint
CREATE INDEX `sponsorship_payment` ON `sponsorship` (`payment_id`);--> statement-breakpoint
CREATE INDEX `sponsorship_due` ON `sponsorship` (`status`,`ends_at`);