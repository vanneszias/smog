CREATE TABLE `log` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`action` text NOT NULL,
	`target_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
) STRICT;
--> statement-breakpoint
CREATE INDEX `log_newest` ON `log` (`created_at`);--> statement-breakpoint
CREATE INDEX `log_user` ON `log` (`user_id`);--> statement-breakpoint
CREATE TABLE `teacher_note` (
	`gesture_id` text PRIMARY KEY NOT NULL,
	`handshape` text DEFAULT '' NOT NULL,
	`place` text DEFAULT '' NOT NULL,
	`orientation` text DEFAULT '' NOT NULL,
	`movement` text DEFAULT '' NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`drawing_1` text,
	`drawing_2` text,
	`drawing_credit` text DEFAULT '' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`gesture_id`) REFERENCES `gesture`(`id`) ON UPDATE no action ON DELETE cascade
) STRICT;
