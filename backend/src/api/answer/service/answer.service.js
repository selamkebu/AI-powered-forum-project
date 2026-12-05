import { db } from "../../../../db/config.js";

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
