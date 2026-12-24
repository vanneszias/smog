CREATE TABLE `gesture` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`legacy_id` text,
	`video_asset_id` text,
	`video_playback_id` text,
	`published` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "gesture_published" CHECK(published IN (0,1)),
	CONSTRAINT "gesture_published_has_video" CHECK(published = 0 OR video_playback_id IS NOT NULL)
) STRICT;
--> statement-breakpoint
CREATE UNIQUE INDEX `gesture_slug_unique` ON `gesture` (`slug`);--> statement-breakpoint
CREATE UNIQUE INDEX `gesture_legacy_id_unique` ON `gesture` (`legacy_id`);--> statement-breakpoint
CREATE TABLE `gesture_text` (
	`gesture_id` text NOT NULL,
	`locale` text NOT NULL,
	`name` text NOT NULL,
	`sort_name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`keywords` text DEFAULT '' NOT NULL,
	PRIMARY KEY(`gesture_id`, `locale`),
	FOREIGN KEY (`gesture_id`) REFERENCES `gesture`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "gesture_text_locale" CHECK(locale IN ('nl','en','fr')),
	CONSTRAINT "gesture_text_name" CHECK(length(name) BETWEEN 1 AND 120)
) STRICT;
--> statement-breakpoint
CREATE INDEX `gesture_text_browse` ON `gesture_text` (`locale`,`sort_name`,`gesture_id`);