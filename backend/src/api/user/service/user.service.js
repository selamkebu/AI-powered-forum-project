import { safeExecute } from "../../../../db/config.js";
import { NotFoundError } from "../../../utils/errors/index.js";

export let getUserDetailService = async (userId) => {
  let rows = await safeExecute(
    `SELECT user_id, first_name,last_name,created_at FROM users Where user_id = ?`,
    [userId],
  );
  if (rows.length === 0) {
    throw new NotFoundError("User not found.");
  }
  let user = rows[0];

  let [
    questionRows,
    answerRows,
    recievedRows,
    latestActivity,
    latestQuestionRows,
    latestAnswersRows,
  ] = await Promise.all([
    safeExecute(`SELECT COUNT(*) AS total FROM questions WHERE user_id = ?`, [
      userId,
    ]),
    safeExecute(`SELECT COUNT(*) AS total FROM answers WHERE user_id = ?`, [
      userId,
    ]),
    safeExecute(
      `SELECT COUNT(*) AS total
       FROM answers a
       JOIN questions q ON q.question_id = a.question_id
       WHERE q.user_id = ?`,
      [userId],
    ),
    safeExecute(
      `SELECT MAX(created_at) AS last_active
       FROM (
         SELECT created_at FROM questions WHERE user_id = ?
         UNION ALL
         SELECT created_at FROM answers WHERE user_id = ?
       ) AS activity`,
      [userId, userId],
    ),
    safeExecute(
      `SELECT question_id, question_hash, title, created_at
       FROM questions
       WHERE user_id = ?
       ORDER BY created_at DESC, question_id DESC
       LIMIT 5`,
      [userId],
    ),
    safeExecute(
      `SELECT a.answer_id, LEFT(a.content, 300) AS preview, a.created_at,
              q.question_hash, q.title
       FROM answers a
       JOIN questions q ON q.question_id = a.question_id
       WHERE a.user_id = ?
       ORDER BY a.created_at DESC, a.answer_id DESC
       LIMIT 5`,
      [userId],
    ),
  ]);
  return {
    user: {
      id: user.user_id,
      firstName: user.first_name,
      lastName: user.last_name,
      joinedAt: user.created_at,
    },
    stats: {
      questionCount: questionRows[0].total,
      answerCount: answerRows[0].total,
      answersReceived: recievedRows[0].total,
      lastActiveAt: latestActivity[0].last_active,
    },
    recentQuestions: latestQuestionRows.map((question) => ({
      id: question.question_id,
      questionHash: question.question_hash,
      title: question.title,
      createdAt: question.created_at,
    })),
    recentAnswers: latestAnswersRows.map((answer) => ({
      id: answer.answer_id,
      content: answer.preview,
      createdAt: answer.created_at,
      question: {
        questionHash: answer.question_hash,
        title: answer.title,
      },
    })),
  };
};
