import { db } from '../../../../db/config.js';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from '../../../utils/errors/index.js';
import { flagIfHeavilyDownvoted } from '../../moderation/service/moderation.service.js';

export const createAnswerService = async (questionId, userId, content) => {
  // 1. Check if question exists
  const [questionRows] = await db.query(
    'SELECT user_id FROM questions WHERE question_id = ?',
    [questionId]
  );

  if (questionRows.length === 0) {
    const error = new Error('Question not found');
    error.status = 404;
    throw error;
  }

  // 2. Check ownership (Cannot answer own question)
  if (questionRows[0].user_id === userId) {
    const error = new Error('You cannot answer your own question');
    error.status = 400;
    throw error;
  }

  // 3. Insert Answer
  const [insertResult] = await db.query(
    'INSERT INTO answers (question_id, user_id, content) VALUES (?, ?, ?)',
    [questionId, userId, content]
  );

  // 4. Fetch the new answer to return formatted data
  const [newAnswerRows] = await db.query(
    `SELECT
       a.answer_id AS id,
       a.question_id AS questionId,
       a.content,
       a.created_at AS createdAt,
       a.updated_at AS updatedAt,
       u.user_id AS authorId,
       u.first_name AS firstName,
       u.last_name AS lastName
     FROM answers a
     JOIN users u ON a.user_id = u.user_id
     WHERE a.answer_id = ?`,
    [insertResult.insertId]
  );

  const row = newAnswerRows[0];

  return {
    id: row.id,
    questionId: row.questionId,
    content: row.content,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    author: {
      id: row.authorId,
      firstName: row.firstName,
      lastName: row.lastName
    }
  };
};

export const voteOnAnswerService = async ({ answerId, userId, value }) => {
    if (!Number.isSafeInteger(answerId) || answerId < 1) {
      throw new BadRequestError("answerId must be a positive integer");
    }
    if (value !== 1 && value !== -1) {
      throw new BadRequestError("value must be 1 or -1");
    }

    const [answerRows] = await db.query(
      'SELECT answer_id, user_id FROM answers WHERE answer_id = ?',
      [answerId],
    );
    if (answerRows.length === 0) {
      throw new NotFoundError("Answer not found");
    }
    if (Number(answerRows[0].user_id) === Number(userId)) {
      throw new ForbiddenError("You cannot vote on your own answer");
    }

    const [existingRows] = await db.query(
      'SELECT vote_id, value FROM answer_votes WHERE user_id = ? AND answer_id = ?',
      [userId, answerId],
    );

    if (existingRows.length === 0) {
      await db.query(
        'INSERT INTO answer_votes (answer_id, user_id, value) VALUES (?, ?, ?)',
        [answerId, userId, value],
      );
    } else if (Number(existingRows[0].value) === value) {
      await db.query(
        'DELETE FROM answer_votes WHERE vote_id = ?',
        [existingRows[0].vote_id],
      );
    } else {
      await db.query(
        'UPDATE answer_votes SET value = ? WHERE vote_id = ?',
        [value, existingRows[0].vote_id],
      );
    }

    const [countRows] = await db.query(
      `SELECT
         COALESCE(SUM(value = 1), 0) AS upvotes,
         COALESCE(SUM(value = -1), 0) AS downvotes,
         COALESCE(SUM(value), 0) AS score
       FROM answer_votes
       WHERE answer_id = ?`,
      [answerId],
    );

    const previousVote = existingRows[0]?.value;
    const userVote =
      previousVote === undefined || Number(previousVote) !== value ? value : 0;
    const counts = countRows[0];

    try {
      await flagIfHeavilyDownvoted("answer", answerId, Number(counts.score));
    } catch (error) {
      console.error("Failed to flag heavily downvoted answer:", error);
    }

    return {
      answerId,
      upvotes: Number(counts.upvotes),
      downvotes: Number(counts.downvotes),
      score: Number(counts.score),
      userVote,
  };
};