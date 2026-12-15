import { db } from '../../../../db/config.js';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from '../../../utils/errors/index.js';
import { flagIfHeavilyDownvoted } from '../../moderation/service/moderation.service.js';

export const createAnswerService = async (questionId, userId, content) => {
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    // 1. Check whether the question exists.
    const [questionRows] = await connection.execute(
      `SELECT user_id, title
       FROM questions
       WHERE question_id = ?`,
      [questionId],
    );

    if (questionRows.length === 0) {
      const error = new Error("Question not found");
      error.status = 404;
      throw error;
    }

    const question = questionRows[0];

    // 2. Prevent users from answering their own questions.
    if (Number(question.user_id) === Number(userId)) {
      const error = new Error("You cannot answer your own question");
      error.status = 400;
      throw error;
    }

    // 3. Insert the answer.
    const [insertResult] = await connection.execute(
      `INSERT INTO answers (question_id, user_id, content)
       VALUES (?, ?, ?)`,
      [questionId, userId, content],
    );

    // 4. Retrieve the newly created answer.
    const [newAnswerRows] = await connection.execute(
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
      [insertResult.insertId],
    );

    const row = newAnswerRows[0];

    // 5. Create a notification for the question owner.
    const message =
      `${row.firstName} ${row.lastName} answered your question: ` +
      `"${question.title}"`;

    await connection.execute(
      `INSERT INTO notifications
       (
         recipient_id,
         sender_id,
         question_id,
         answer_id,
         notification_type,
         message
       )
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        question.user_id,
        userId,
        questionId,
        insertResult.insertId,
        "new_answer",
        message.slice(0, 255),
      ],
    );

    // 6. Commit both operations.
    await connection.commit();

    // 7. Preserve the original answer response structure.
    return {
      id: row.id,
      questionId: row.questionId,
      content: row.content,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      author: {
        id: row.authorId,
        firstName: row.firstName,
        lastName: row.lastName,
      },
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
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
export const acceptAnswerService = async ({ answerId, userId }) => {
  if (!Number.isSafeInteger(answerId) || answerId < 1) {
    throw new BadRequestError("Invalid answer ID");
  }

  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    const [answerRows] = await connection.execute(
      `SELECT answer_id, question_id
       FROM answers
       WHERE answer_id = ?`,
      [answerId],
    );

    if (answerRows.length === 0) {
      throw new NotFoundError("Answer not found");
    }

    const questionId = answerRows[0].question_id;

    const [questionRows] = await connection.execute(
      `SELECT question_id, user_id
       FROM questions
       WHERE question_id = ?
       FOR UPDATE`,
      [questionId],
    );

    if (questionRows.length === 0) {
      throw new NotFoundError("Question not found");
    }

    if (Number(questionRows[0].user_id) !== Number(userId)) {
      throw new ForbiddenError(
        "Only the question owner can accept an answer",
      );
    }

    await connection.execute(
      `UPDATE answers
       SET is_accepted = 0
       WHERE question_id = ?`,
      [questionId],
    );

    await connection.execute(
      `UPDATE answers
       SET is_accepted = 1
       WHERE answer_id = ? AND question_id = ?`,
      [answerId, questionId],
    );

    await connection.commit();

    return {
      answerId: Number(answerId),
      questionId: Number(questionId),
      isAccepted: true,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};
