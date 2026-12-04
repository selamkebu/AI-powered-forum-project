import { safeExecute } from "../../../../db/config.js";
import { NotFoundError } from "../../../utils/errors/index.js";

/**
 * Toggle a bookmark for a question.
 * If it exists, remove it. If it doesn't, add it.
 */
export const toggleBookmarkService = async ({ userId, questionId }) => {
  // 1. Check if the question exists
  const questionRows = await safeExecute(
    `SELECT question_id FROM questions WHERE question_id = ? LIMIT 1`,
    [questionId],
  );

  if (questionRows.length === 0) {
    throw new NotFoundError("Question not found");
  }

  // 2. Check if bookmark already exists
  const existingBookmark = await safeExecute(
    `SELECT bookmark_id FROM bookmarks WHERE user_id = ? AND question_id = ? LIMIT 1`,
    [userId, questionId],
  );

  if (existingBookmark.length > 0) {
    // Remove it
    await safeExecute(
      `DELETE FROM bookmarks WHERE user_id = ? AND question_id = ?`,
      [userId, questionId],
    );
    return { bookmarked: false, message: "Bookmark removed" };
  } else {
    // Add it
    await safeExecute(
      `INSERT INTO bookmarks (user_id, question_id) VALUES (?, ?)`,
      [userId, questionId],
    );
    return { bookmarked: true, message: "Bookmark added" };
  }
};

/**
 * Get all bookmarked questions for a user.
 */
export const getUserBookmarksService = async (userId) => {
  const rows = await safeExecute(
    `SELECT 
       q.question_id AS id, 
       q.question_hash AS questionHash, 
       q.title, 
       q.content, 
       q.created_at AS createdAt,
       b.created_at AS bookmarkedAt,
       u.user_id AS authorId,
       u.first_name AS authorFirstName,
       u.last_name AS authorLastName
     FROM bookmarks b
     INNER JOIN questions q ON b.question_id = q.question_id
     INNER JOIN users u ON q.user_id = u.user_id
     WHERE b.user_id = ?
     ORDER BY b.created_at DESC`,
    [userId],
  );

  return rows.map((row) => ({
    id: row.id,
    questionHash: row.questionHash,
    title: row.title,
    content: row.content,
    createdAt: row.createdAt,
    bookmarkedAt: row.bookmarkedAt,
    author: {
      id: row.authorId,
      firstName: row.authorFirstName,
      lastName: row.authorLastName,
    },
  }));
};
