-- -----------------------------------------------------------------------------
-- 4. User Profile Avatar Column (ADDED)
-- Adds nullable `avatar_url` to `users` right after `role` for custom avatars.
-- Note: `backend/db/schema.sql` already includes this column for fresh setups;
-- run this migration on existing databases.
-- -----------------------------------------------------------------------------
ALTER TABLE `users`
    ADD COLUMN `avatar_url` VARCHAR(512) NULL AFTER `role`;
