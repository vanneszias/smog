-- Written by hand. Drizzle wants to drop and remake the table, and then ON DELETE CASCADE
-- empties every table that points to a gesture. A new name also changes the CHECK.
ALTER TABLE `gesture` RENAME COLUMN `video_playback_id` TO `video`;--> statement-breakpoint
ALTER TABLE `gesture` DROP COLUMN `video_asset_id`;--> statement-breakpoint
UPDATE `gesture` SET `video` = 'videos/' || `video` || '.mp4' WHERE `video` IS NOT NULL;
