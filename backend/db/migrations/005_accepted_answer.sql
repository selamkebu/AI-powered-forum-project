-- Add accepted-answer status to answers.
-- 0 = not accepted, 1 = accepted.
ALTER TABLE `answers`
ADD COLUMN `is_accepted` TINYINT(1) NOT NULL DEFAULT 0;
