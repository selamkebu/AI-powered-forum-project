import { db, safeExecute } from "../../../../db/config.js";
import {
  BadRequestError,
  NotFoundError,
} from "../../../utils/errors/index.js";

const configuredThreshold = process.env.FLAG_SCORE_THRESHOLD?.trim();
const parsedThreshold = Number(configuredThreshold);
const FLAG_SCORE_THRESHOLD =
  configuredThreshold && Number.isFinite(parsedThreshold)
    ? parsedThreshold
    : -5;

export const flagIfHeavilyDownvoted = async (
  targetType,
  targetId,
  currentScore,
) => {
  if (currentScore > FLAG_SCORE_THRESHOLD) return;

  const targetColumn =
    targetType === "question"
      ? "question_id"
      : targetType === "answer"
        ? "answer_id"
        : null;
  if (!targetColumn) {
    throw new BadRequestError("Invalid moderation target type");
  }

  const latestRows = await safeExecute(
    `SELECT flag_id, status, score_at_flag
     FROM moderation_flags
     WHERE ${targetColumn} = ?
     ORDER BY created_at DESC, flag_id DESC
     LIMIT 1`,
    [targetId],
  );
  const latest = latestRows[0];

  if (latest?.status === "pending") return;
  if (
    latest?.status === "dismissed" &&
    currentScore > Number(latest.score_at_flag) + FLAG_SCORE_THRESHOLD
  ) {
    return;
  }

  await safeExecute(
    `INSERT INTO moderation_flags (${targetColumn}, score_at_flag)
     VALUES (?, ?)`,
    [targetId, currentScore],
  );
};

export const listFlagsService = async ({
  status = "pending",
  page = 1,
  limit = 20,
}) => {
  const currentPage = Number(page);
  const pageSize = Number(limit);
  if (!Number.isSafeInteger(currentPage) || currentPage < 1) {
    throw new BadRequestError("page must be a positive integer");
  }
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50) {
    throw new BadRequestError("limit must be between 1 and 50");
  }

  const offset = (currentPage - 1) * pageSize;
  if (!Number.isSafeInteger(offset)) {
    throw new BadRequestError("page offset is out of range");
  }

  const countRows = await safeExecute(
    "SELECT COUNT(*) AS total FROM moderation_flags WHERE status = ?",
    [status],
  );
  const total = Number(countRows[0]?.total ?? 0);

  const rows = await safeExecute(
    `SELECT
       f.flag_id AS flagId,
       CASE WHEN f.answer_id IS NULL THEN 'question' ELSE 'answer' END AS targetType,
       CASE WHEN f.answer_id IS NULL THEN q.question_hash ELSE f.answer_id END AS targetId,
       q.question_hash AS questionHash,
       q.title,
       CASE WHEN f.answer_id IS NULL THEN q.content ELSE a.content END AS content,
       CONCAT(u.first_name, ' ', u.last_name) AS authorName,
       CASE WHEN f.answer_id IS NULL THEN
         (SELECT COUNT(*) FROM answers child WHERE child.question_id = q.question_id)
       ELSE 0 END AS answerCount,
       f.score_at_flag AS scoreAtFlag,
       CASE WHEN f.answer_id IS NULL THEN
         (SELECT COALESCE(SUM(v.value), 0)
          FROM question_votes v WHERE v.question_id = q.question_id)
       ELSE
         (SELECT COALESCE(SUM(v.value), 0)
          FROM answer_votes v WHERE v.answer_id = a.answer_id)
       END AS currentScore,
       f.reason,
       f.status,
       f.created_at AS createdAt
     FROM moderation_flags f
     LEFT JOIN answers a ON a.answer_id = f.answer_id
     JOIN questions q ON q.question_id = COALESCE(f.question_id, a.question_id)
     JOIN users u ON u.user_id = COALESCE(a.user_id, q.user_id)
     WHERE f.status = ?
     ORDER BY f.created_at DESC, f.flag_id DESC
     LIMIT ? OFFSET ?`,
    [status, pageSize, offset],
  );

  return {
    flags: rows.map((row) => ({
      ...row,
      targetId:
        row.targetType === "question" ? row.targetId : Number(row.targetId),
      answerCount: Number(row.answerCount),
      scoreAtFlag: Number(row.scoreAtFlag),
      currentScore: Number(row.currentScore),
    })),
    page: currentPage,
    limit: pageSize,
    total,
    hasNextPage: offset + rows.length < total,
    hasPreviousPage: currentPage > 1,
  };
};

export const resolveFlagService = async ({ flagId, action, adminId }) => {
  if (!Number.isSafeInteger(flagId) || flagId < 1) {
    throw new BadRequestError("flagId must be a positive integer");
  }
  if (action !== "dismiss" && action !== "remove") {
    throw new BadRequestError("action must be dismiss or remove");
  }

  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [flagRows] = await connection.query(
      `SELECT flag_id, question_id, answer_id, status
       FROM moderation_flags
       WHERE flag_id = ?
       FOR UPDATE`,
      [flagId],
    );
    if (!flagRows.length) {
      throw new NotFoundError("Flag not found");
    }
    const flag = flagRows[0];
    if (flag.status !== "pending") {
      throw new BadRequestError("Flag already resolved");
    }

    if (action === "dismiss") {
      await connection.query(
        `UPDATE moderation_flags
         SET status = 'dismissed', reviewed_by = ?, reviewed_at = NOW()
         WHERE flag_id = ?`,
        [adminId, flagId],
      );
      await connection.commit();
      return { flagId, status: "dismissed" };
    }

    if (flag.answer_id !== null) {
      await connection.query(
        "DELETE FROM answers WHERE answer_id = ?",
        [flag.answer_id],
      );
    } else {
      await connection.query(
        "DELETE FROM questions WHERE question_id = ?",
        [flag.question_id],
      );
    }
    await connection.commit();
    return { flagId, status: "removed" };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};
