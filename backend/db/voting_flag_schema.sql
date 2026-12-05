-- -----------------------------------------------------------------------------
-- 3. Question Votes Table
-- Stores one upvote (1) or downvote (-1) per user per question.
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS `question_votes`;
CREATE TABLE `question_votes` (
    `vote_id` INT AUTO_INCREMENT PRIMARY KEY,
    `question_id` INT NOT NULL,
    `user_id` INT NOT NULL,
    `value` TINYINT NOT NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CHECK (`value` IN (-1, 1)),

    FOREIGN KEY (`question_id`) REFERENCES `questions`(`question_id`) ON DELETE CASCADE,
    FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE CASCADE,

    UNIQUE KEY `uniq_question_votes_user_question` (`user_id`, `question_id`),
    INDEX `idx_question_votes_question_id` (`question_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 5. Answer Votes Table
-- Stores one upvote (1) or downvote (-1) per user per answer.
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS `answer_votes`;
CREATE TABLE `answer_votes` (
    `vote_id` INT AUTO_INCREMENT PRIMARY KEY,
    `answer_id` INT NOT NULL,
    `user_id` INT NOT NULL,
    `value` TINYINT NOT NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CHECK (`value` IN (-1, 1)),

    FOREIGN KEY (`answer_id`) REFERENCES `answers`(`answer_id`) ON DELETE CASCADE,
    FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE CASCADE,

    UNIQUE KEY `uniq_answer_votes_user_answer` (`user_id`, `answer_id`),
    INDEX `idx_answer_votes_answer_id` (`answer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- -----------------------------------------------------------------------------
-- 6. Moderation Flags Table
-- Content queued for admin review after heavy downvoting.
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS `moderation_flags`;
CREATE TABLE `moderation_flags` (
    `flag_id` INT AUTO_INCREMENT PRIMARY KEY,
    `question_id` INT NULL,
    `answer_id` INT NULL,
    `reason` VARCHAR(30) NOT NULL DEFAULT 'heavy_downvotes',
    `score_at_flag` INT NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'pending',
    `reviewed_by` INT NULL,
    `reviewed_at` TIMESTAMP NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CHECK ((`question_id` IS NULL) <> (`answer_id` IS NULL)),

    FOREIGN KEY (`question_id`) REFERENCES `questions`(`question_id`) ON DELETE CASCADE,
    FOREIGN KEY (`answer_id`) REFERENCES `answers`(`answer_id`) ON DELETE CASCADE,
    FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`user_id`) ON DELETE SET NULL,

    INDEX `idx_flags_status_created` (`status`, `created_at`),
    INDEX `idx_flags_question_id` (`question_id`),
    INDEX `idx_flags_answer_id` (`answer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;