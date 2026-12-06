# Bookmark / Save for Later Feature

## What the Feature Does
Allows authenticated users to save (bookmark) questions for later viewing. Users can toggle the bookmark on/off from the Question Detail page and view all their saved questions on a dedicated "Saved" page.

## Database Changes
A new `bookmarks` table was added to `backend/db/schema.sql`:

```sql
CREATE TABLE `bookmarks` (
    `bookmark_id` INT AUTO_INCREMENT PRIMARY KEY,
    `user_id` INT NOT NULL,
    `question_id` INT NOT NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE CASCADE,
    FOREIGN KEY (`question_id`) REFERENCES `questions`(`question_id`) ON DELETE CASCADE,
    UNIQUE KEY `unique_user_question_bookmark` (`user_id`, `question_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;