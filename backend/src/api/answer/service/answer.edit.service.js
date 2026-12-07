import { safeExecute } from "../../../../db/config.js";
import {
  ForbiddenError,
  NotFoundError,
} from "../../../utils/errors/index.js";
import { StatusCodes } from "http-status-codes";

export const updateAnswerService = async ({
  answerId,
  userId,
  userRole,
  content,
}) => {
  // 1. Find the answer to check ownership
  const answerRows = await safeExecute(
    `SELECT user_id FROM answers WHERE answer_id = ? LIMIT 1`,
    [answerId],
  );

  if (answerRows.length === 0) {
    throw new NotFoundError("Answer not found");
  }

  const answerOwnerId = answerRows[0].user_id;

  // 2. Permission Check: Must be the owner OR an admin
  const isOwner = Number(answerOwnerId) === Number(userId);
  const isAdmin = userRole && userRole.trim().toLowerCase() === "admin";

  if (!isOwner && !isAdmin) {
    const error = new Error("You are not authorized to edit this answer");
    error.statusCode = StatusCodes.FORBIDDEN;
    throw error;
  }

  // 3. Update the database (using updated_at = CURRENT_TIMESTAMP)
  await safeExecute(
    `UPDATE answers SET content = ?, updated_at = CURRENT_TIMESTAMP WHERE answer_id = ?`,
    [content, answerId],
  );

  // 4. Fetch the updated answer to return
  const updatedRows = await safeExecute(
    `SELECT
       a.answer_id AS id,
       a.question_id AS questionId,
       a.content,
       a.created_at AS createdAt,
       a.updated_at AS updatedAt,
       u.user_id AS authorId,
       u.first_name AS authorFirstName,
       u.last_name AS authorLastName
     FROM answers a
     INNER JOIN users u ON a.user_id = u.user_id
     WHERE a.answer_id = ?
     LIMIT 1`,
    [answerId],
  );

  const answer = updatedRows[0];

  return {
    id: answer.id,
    questionId: answer.questionId,
    content: answer.content,
    createdAt: answer.createdAt,
    updatedAt: answer.updatedAt,
    author: {
      id: answer.authorId,
      firstName: answer.authorFirstName,
      lastName: answer.authorLastName,
    },
  };
};

export const deleteAnswerService = async ({
  answerId,
  userId,
  userRole,
}) => {
  const answerRows = await safeExecute(
    `SELECT user_id
     FROM answers
     WHERE answer_id = ?
     LIMIT 1`,
    [answerId],
  );

  if (answerRows.length === 0) {
    throw new NotFoundError("Answer not found");
  }

  const isOwner = Number(answerRows[0].user_id) === Number(userId);
  const isAdmin = String(userRole || "").trim().toLowerCase() === "admin";

  if (!isOwner && !isAdmin) {
    throw new ForbiddenError("You are not authorized to delete this answer");
  }

  await safeExecute("DELETE FROM answers WHERE answer_id = ?", [answerId]);

  return { id: Number(answerId) };
};
