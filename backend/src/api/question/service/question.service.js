import { randomBytes } from "node:crypto";
import { safeExecute } from "../../../../db/config.js";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "../../../utils/errors/index.js";
import {
  generateEmbedding,
  parseEmbedding,
  cosineSimilarity,
  storeQuestionVector,
} from "./vector.service.js";
import { flagIfHeavilyDownvoted } from "../../moderation/service/moderation.service.js";

const ANSWERS_LIMIT = 100;

const escapeLike = (value) => value.replace(/[\\%_]/g, (ch) => `\\${ch}`);

export const getQuestionsService = async ({
  userId,
  search = "",
  mine = false,
  page = 1,
  limit = 10,
  sortBy = "recent",
}) => {
  // Calculate pagination values
  const currentPage = Number(page);
  if (!Number.isSafeInteger(currentPage) || currentPage < 1) {
    throw new BadRequestError("page must be a positive safe integer");
  }

  const pageSize = [5, 10, 20].includes(Number(limit))
    ? Number(limit)
    : 10;
  const resolvedSortBy = sortBy === "popular" ? "popular" : "recent";
  const orderBy =
    resolvedSortBy === "popular"
      ? "score DESC, q.created_at DESC, q.question_id DESC"
      : "q.created_at DESC, q.question_id DESC";

  const where = [];
  const params = [];

  if (mine) {
    where.push("q.user_id = ?");
    params.push(userId);
  }

  const keyword = search.trim();

  if (keyword) {
    const pattern = `%${escapeLike(keyword)}%`;
    where.push("(q.title LIKE ? OR q.content LIKE ?)");
    params.push(pattern, pattern);
  }

  const whereSql = where.length
    ? `WHERE ${where.join(" AND ")}`
    : "";

  // Count all matching questions
  const countRows = await safeExecute(
    `SELECT COUNT(*) AS total
     FROM questions q
     ${whereSql}`,
    params,
  );

  const total = Number(countRows[0]?.total ?? 0);
  const totalPages = Math.ceil(total / pageSize);

  if (currentPage > Math.max(totalPages, 1)) {
    throw new BadRequestError("page exceeds the available pages");
  }

  const offset = (currentPage - 1) * pageSize;
  if (!Number.isSafeInteger(offset)) {
    throw new BadRequestError("page offset is out of range");
  }

  // Fetch only the questions for the current page
  const rows = await safeExecute(
    `SELECT q.question_id, q.question_hash, q.title, q.content,
            q.created_at, q.updated_at,
            u.user_id, u.first_name, u.last_name,
            COUNT(a.answer_id) AS answer_count,
            COALESCE((SELECT SUM(v.value = 1)
                      FROM question_votes v
                      WHERE v.question_id = q.question_id), 0) AS upvotes,
            COALESCE((SELECT SUM(v.value = -1)
                      FROM question_votes v
                      WHERE v.question_id = q.question_id), 0) AS downvotes,
            COALESCE((SELECT SUM(v.value)
                      FROM question_votes v
                      WHERE v.question_id = q.question_id), 0) AS score,
            COALESCE((SELECT v.value
                      FROM question_votes v
                      WHERE v.question_id = q.question_id AND v.user_id = ?), 0) AS user_vote
     FROM questions q
     JOIN users u ON u.user_id = q.user_id
     LEFT JOIN answers a ON a.question_id = q.question_id
     ${whereSql}
     GROUP BY q.question_id, u.user_id
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`,
    [userId, ...params, pageSize, offset],
  );

  const questions = rows.map((r) => ({
    id: r.question_id,
    questionHash: r.question_hash,
    title: r.title,
    content: r.content,
    answerCount: Number(r.answer_count),
    upvotes: Number(r.upvotes),
    downvotes: Number(r.downvotes),
    score: Number(r.score),
    userVote: Number(r.user_vote),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    author: {
      id: r.user_id,
      firstName: r.first_name,
      lastName: r.last_name,
    },
  }));

  return {
    questions,
    meta: {
      page: currentPage,
      limit: pageSize,
      total,
      totalPages,
      hasNextPage: currentPage < totalPages,
      hasPreviousPage: currentPage > 1,
      sortBy: resolvedSortBy,
      sortOrder: "desc",
    },
  };
};

export const getSingleQuestionService = async (
  questionHash,
  userId = 0,
  answerSort = "newest",
) => {
  const questionSql = `
    SELECT
      q.question_id AS id,
      q.question_hash AS questionHash,
      q.title,
      q.content,
      q.created_at AS createdAt,
      q.updated_at AS updatedAt,
      u.user_id AS authorId,
      u.first_name AS authorFirstName,
      u.last_name AS authorLastName,
      COALESCE((SELECT SUM(v.value = 1)
                FROM question_votes v
                WHERE v.question_id = q.question_id), 0) AS upvotes,
      COALESCE((SELECT SUM(v.value = -1)
                FROM question_votes v
                WHERE v.question_id = q.question_id), 0) AS downvotes,
      COALESCE((SELECT SUM(v.value)
                FROM question_votes v
                WHERE v.question_id = q.question_id), 0) AS score,
      COALESCE((SELECT v.value
                FROM question_votes v
                WHERE v.question_id = q.question_id AND v.user_id = ?), 0) AS userVote
    FROM questions q
    INNER JOIN users u ON q.user_id = u.user_id
    WHERE q.question_hash = ?
    LIMIT 1
  `;

  const questionRows = await safeExecute(questionSql, [userId, questionHash]);

  if (questionRows.length === 0) {
    throw new NotFoundError("Question not found");
  }

  const question = questionRows[0];
  const answerOrder =
    answerSort === "recommended"
      ? "score DESC, a.created_at DESC, a.answer_id DESC"
      : "a.created_at DESC, a.answer_id DESC";

  const answersSql = `
    SELECT
      a.answer_id AS id,
      a.content,
      a.created_at AS createdAt,
      a.updated_at AS updatedAt,
      a.is_accepted AS isAccepted,
      u.user_id AS authorId,
      u.first_name AS authorFirstName,
      u.last_name AS authorLastName,
      COALESCE((SELECT SUM(av.value = 1)
                FROM answer_votes av
                WHERE av.answer_id = a.answer_id), 0) AS upvotes,
      COALESCE((SELECT SUM(av.value = -1)
                FROM answer_votes av
                WHERE av.answer_id = a.answer_id), 0) AS downvotes,
      COALESCE((SELECT SUM(av.value)
                FROM answer_votes av
                WHERE av.answer_id = a.answer_id), 0) AS score,
      COALESCE((SELECT av.value
                FROM answer_votes av
                WHERE av.answer_id = a.answer_id AND av.user_id = ?), 0) AS userVote
    FROM answers a
    INNER JOIN users u ON a.user_id = u.user_id
    WHERE a.question_id = ?
    ORDER BY ${answerOrder}
    LIMIT ${ANSWERS_LIMIT}
  `;

  const answersRows = await safeExecute(answersSql, [userId, question.id]);

  const countSql = `
    SELECT COUNT(*) AS total
    FROM answers
    WHERE question_id = ?
  `;

  const countRows = await safeExecute(countSql, [question.id]);
  const answerCount = Number(countRows[0]?.total ?? 0);

  return {
    question: {
      id: question.id,
      questionHash: question.questionHash,
      title: question.title,
      content: question.content,
      answerCount,
      upvotes: Number(question.upvotes),
      downvotes: Number(question.downvotes),
      score: Number(question.score),
      userVote: Number(question.userVote),
      createdAt: question.createdAt,
      updatedAt: question.updatedAt,
      author: {
        id: question.authorId,
        firstName: question.authorFirstName,
        lastName: question.authorLastName,
      },
    },
    answers: answersRows.map((a) => ({
      id: a.id,
      answerId: a.id,
      content: a.content,
      upvotes: Number(a.upvotes),
      downvotes: Number(a.downvotes),
      score: Number(a.score),
      userVote: Number(a.userVote),
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
      isAccepted: Boolean(a.isAccepted),
      author: {
        id: a.authorId,
        firstName: a.authorFirstName,
        lastName: a.authorLastName,
      },
    })),
    answersMeta: {
      limit: ANSWERS_LIMIT,
      total: answerCount,
    },
  };
};

export const voteOnQuestionService = async ({
  questionHash,
  value,
  userId,
}) => {
  if (value !== 1 && value !== -1) {
    throw new BadRequestError("value must be 1 or -1");
  }

  const questionRows = await safeExecute(
    `SELECT question_id, user_id
     FROM questions
     WHERE question_hash = ?`,
    [questionHash],
  );

  if (questionRows.length === 0) {
    throw new NotFoundError("Question not found");
  }

  const question = questionRows[0];
  if (Number(question.user_id) === Number(userId)) {
    throw new ForbiddenError("You cannot vote on your own question");
  }

  const existingRows = await safeExecute(
    `SELECT vote_id, value
     FROM question_votes
     WHERE user_id = ? AND question_id = ?`,
    [userId, question.question_id],
  );

  if (existingRows.length === 0) {
    await safeExecute(
      `INSERT INTO question_votes (question_id, user_id, value)
       VALUES (?, ?, ?)`,
      [question.question_id, userId, value],
    );
  } else {
    const existing = existingRows[0];
    if (Number(existing.value) === value) {
      await safeExecute(
        `DELETE FROM question_votes WHERE vote_id = ?`,
        [existing.vote_id],
      );
    } else {
      await safeExecute(
        `UPDATE question_votes SET value = ? WHERE vote_id = ?`,
        [value, existing.vote_id],
      );
    }
  }

  const countRows = await safeExecute(
    `SELECT
       COALESCE(SUM(value = 1), 0) AS upvotes,
       COALESCE(SUM(value = -1), 0) AS downvotes,
       COALESCE(SUM(value), 0) AS score
     FROM question_votes
     WHERE question_id = ?`,
    [question.question_id],
  );

  const counts = countRows[0];
  let userVote = 0;
  if (existingRows.length > 0) {
    const existingValue = Number(existingRows[0].value);
    if (existingValue !== value) userVote = value;
  } else {
    userVote = value;
  }

  if (existingRows.length > 0 && Number(existingRows[0].value) === value) {
    userVote = 0;
  }

  try {
    await flagIfHeavilyDownvoted(
      "question",
      question.question_id,
      Number(counts.score),
    );
  } catch (error) {
    console.error("Failed to flag heavily downvoted question:", error);
  }

  return {
    questionHash,
    upvotes: Number(counts.upvotes),
    downvotes: Number(counts.downvotes),
    score: Number(counts.score),
    userVote,
  };
};

/**
 * Helper to clamp and validate k: default 5, min 1, max 20
 */
const resolveK = (val) => {
  const parsed = Number(val);
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 20) {
    return parsed;
  }
  const envVal = Number(process.env.RECOMMEND_K);
  if (Number.isInteger(envVal) && envVal >= 1 && envVal <= 20) {
    return envVal;
  }
  return 5;
};

/**
 * Helper to validate threshold: default 0.75, range 0-1
 * Prevents empty RECOMMEND_THRESHOLD= from evaluating to 0
 */
const resolveThreshold = (val) => {
  if (val !== undefined && val !== null && val !== "") {
    const parsed = Number(val);
    if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 1) {
      return parsed;
    }
  }
  const envRaw = process.env.RECOMMEND_THRESHOLD;
  if (envRaw !== undefined && envRaw !== null && String(envRaw).trim() !== "") {
    const envParsed = Number(envRaw);
    if (!Number.isNaN(envParsed) && envParsed >= 0 && envParsed <= 1) {
      return envParsed;
    }
  }
  return 0.75;
};

// T-11: Find Similar Questions
export const getSimilarQuestionsService = async ({
  questionHash,
  k,
  threshold,
}) => {
  const effectiveK = resolveK(k);
  const effectiveThreshold = resolveThreshold(threshold);

  const sourceRows = await safeExecute(
    `SELECT q.question_id, qv.embedding
     FROM questions q
     INNER JOIN question_vectors qv
       ON q.question_id = qv.question_id
     WHERE q.question_hash = ? AND qv.status = 'ready'
     LIMIT 1`,
    [questionHash],
  );

  if (sourceRows.length === 0) {
    throw new NotFoundError("Question or its ready embedding was not found");
  }

  const sourceEmbedding = parseEmbedding(sourceRows[0].embedding);

  if (!sourceEmbedding) {
    throw new NotFoundError("Question embedding is invalid");
  }

  const vectorRows = await safeExecute(
    `SELECT question_id, embedding
     FROM question_vectors
     WHERE question_id != ? AND status = 'ready'`,
    [sourceRows[0].question_id],
  );

  const similarQuestions = vectorRows
    .map((row) => {
      const embedding = parseEmbedding(row.embedding);
      if (!embedding) return null;

      return {
        id: row.question_id,
        score: cosineSimilarity(sourceEmbedding, embedding),
      };
    })
    .filter(
      (question) => question !== null && question.score >= effectiveThreshold,
    )
    .sort((a, b) => b.score - a.score)
    .slice(0, effectiveK);

  if (similarQuestions.length === 0) {
    return {
      data: [],
      meta: {
        total: 0,
        k: effectiveK,
        threshold: effectiveThreshold,
        query: null,
        questionHash,
      },
    };
  }

  const questionIds = similarQuestions.map((question) => question.id);
  const placeholders = questionIds.map(() => "?").join(", ");

  const detailRows = await safeExecute(
    `SELECT
       q.question_id AS id,
       q.question_hash AS questionHash,
       q.title,
       q.content,
       q.created_at AS createdAt,
       q.updated_at AS updatedAt,
       u.user_id AS authorId,
       u.first_name AS firstName,
       u.last_name AS lastName,
       (SELECT COUNT(*)
        FROM answers a
        WHERE a.question_id = q.question_id) AS answerCount
     FROM questions q
     INNER JOIN users u ON q.user_id = u.user_id
     WHERE q.question_id IN (${placeholders})`,
    questionIds,
  );

  const detailsMap = new Map(detailRows.map((row) => [row.id, row]));

  const data = similarQuestions
    .map((similarQuestion) => {
      const question = detailsMap.get(similarQuestion.id);
      if (!question) return null;

      return {
        id: question.id,
        questionHash: question.questionHash,
        title: question.title,
        content: question.content,
        answerCount: Number(question.answerCount),
        createdAt: question.createdAt,
        updatedAt: question.updatedAt,
        author: {
          id: question.authorId,
          firstName: question.firstName,
          lastName: question.lastName,
        },
        score: similarQuestion.score,
      };
    })
    .filter(Boolean);

  return {
    data,
    meta: {
      total: data.length,
      k: effectiveK,
      threshold: effectiveThreshold,
      query: null,
      questionHash,
    },
  };
};

/**
 * T-11: Semantic Search Questions (GET /api/questions/search)
 */
export const searchQuestionsSemanticService = async ({
  query,
  k,
  threshold,
  userId = 0,
}) => {
  const effectiveK = resolveK(k);
  const effectiveThreshold = resolveThreshold(threshold);

  // 1. Generate query embedding via Gemini (explicit taskType: 'RETRIEVAL_QUERY')
  const queryVector = await generateEmbedding(query, "RETRIEVAL_QUERY");

  // 2. Fetch all ready question embeddings from DB
  const vectorRows = await safeExecute(
    `SELECT question_id, embedding FROM question_vectors WHERE status = 'ready'`,
    [],
  );

  if (!vectorRows || vectorRows.length === 0) {
    return {
      data: [],
      meta: {
        total: 0,
        k: effectiveK,
        threshold: effectiveThreshold,
        query,
        questionHash: null,
      },
    };
  }

  // 3. Compute cosine similarity
  const scored = [];
  for (const row of vectorRows) {
    const vector = parseEmbedding(row.embedding);
    if (!vector) continue;

    const score = cosineSimilarity(queryVector, vector);
    if (score >= effectiveThreshold) {
      scored.push({
        questionId: row.question_id,
        score: Number(score.toFixed(6)),
      });
    }
  }

  // 4. Sort descending and limit to top K
  scored.sort((a, b) => b.score - a.score);
  const topMatches = scored.slice(0, effectiveK);

  if (topMatches.length === 0) {
    return {
      data: [],
      meta: {
        total: 0,
        k: effectiveK,
        threshold: effectiveThreshold,
        query,
        questionHash: null,
      },
    };
  }

  // 5. Fetch question details for matching IDs
  const questionIds = topMatches.map((m) => m.questionId);
  const placeholders = questionIds.map(() => "?").join(", ");

  const detailRows = await safeExecute(
    `SELECT
       q.question_id AS id,
       q.question_hash AS questionHash,
       q.title,
       q.content,
       q.created_at AS createdAt,
       q.updated_at AS updatedAt,
       u.user_id AS authorId,
       u.first_name AS firstName,
       u.last_name AS lastName,
       (SELECT COUNT(*)
        FROM answers a
        WHERE a.question_id = q.question_id) AS answerCount,
       COALESCE((SELECT SUM(v.value = 1)
                 FROM question_votes v
                 WHERE v.question_id = q.question_id), 0) AS upvotes,
       COALESCE((SELECT SUM(v.value = -1)
                 FROM question_votes v
                 WHERE v.question_id = q.question_id), 0) AS downvotes,
       COALESCE((SELECT SUM(v.value)
                 FROM question_votes v
                 WHERE v.question_id = q.question_id), 0) AS score,
       COALESCE((SELECT v.value
                 FROM question_votes v
                 WHERE v.question_id = q.question_id AND v.user_id = ?), 0) AS userVote
     FROM questions q
     INNER JOIN users u ON q.user_id = u.user_id
     WHERE q.question_id IN (${placeholders})`,
    [userId, ...questionIds],
  );

  const detailsMap = new Map(detailRows.map((row) => [row.id, row]));

  const data = topMatches
    .map((match) => {
      const q = detailsMap.get(match.questionId);
      if (!q) return null;

      return {
        id: q.id,
        questionHash: q.questionHash,
        title: q.title,
        content: q.content,
        answerCount: Number(q.answerCount),
        upvotes: Number(q.upvotes),
        downvotes: Number(q.downvotes),
        score: Number(q.score),
        userVote: Number(q.userVote),
        createdAt: q.createdAt,
        updatedAt: q.updatedAt,
        author: {
          id: q.authorId,
          firstName: q.firstName,
          lastName: q.lastName,
        },
        score: match.score,
      };
    })
    .filter(Boolean);

  return {
    data,
    meta: {
      total: data.length,
      k: effectiveK,
      threshold: effectiveThreshold,
      query,
      questionHash: null,
    },
  };
};



/**
 * T-09: Detect potential duplicate questions.
 * Returns up to 5 questions with cosine similarity >= 0.90.
 */
 
export const checkQuestionDuplicationServicer = async ({
  embedding,
}) => {
  if (!embedding) {
    return [];
  }

  // Retrieve existing questions with ready embeddings
  const vectorRows = await safeExecute(
    `SELECT
       q.question_id AS id,
       q.question_hash AS questionHash,
       q.title,
       q.content,
       qv.embedding
     FROM questions q
     INNER JOIN question_vectors qv
       ON q.question_id = qv.question_id
     WHERE qv.status = 'ready'`,
    [],
  );

  // Compare the submitted question with existing questions
  const similarQuestions = vectorRows
    .map((row) => {
      const existingEmbedding = parseEmbedding(row.embedding);

      if (!existingEmbedding) return null;

      if (existingEmbedding.length !== embedding.length) {
        return null;
      }

      const similarity = cosineSimilarity(
        embedding,
        existingEmbedding,
      );

      return {
        id: row.id,
        questionHash: row.questionHash,
        title: row.title,
        content: row.content,
        similarity,
      };
    })
    .filter(
      (question) =>
        question !== null && question.similarity >= 0.90,
    )
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, 5);

  return similarQuestions;
};



/**
 * T-09: Create Question API
 *
 * Creates a question and generates its Gemini embedding.
 * If Gemini fails, the question is still created.
 */

export const createQuestionWithVectorService = async ({
  userId,
  title,
  content,
  confirmDuplicate = false,
}) => {

  // Generate the embedding before checking for duplicates
let embedding = [];
let status = "failed";

try {
  const generatedEmbedding = await generateEmbedding(
    title,
    "RETRIEVAL_DOCUMENT",
  );

  if (!generatedEmbedding.length) {
    throw new Error("Generated embedding is empty");
  }

  embedding = generatedEmbedding;
  status = "ready";
} catch (error) {
  console.error(
    "Failed to generate question embedding:",
    error.message,
  );
}

// Check for potential duplicate questions
if (status === "ready" && !confirmDuplicate) {
  const similarQuestions =
    await checkQuestionDuplicationServicer({
      embedding,
    });

  if (similarQuestions.length > 0) {
    return {
      duplicateFound: true,
      data: similarQuestions,
    };
  }
}
  // Step 1: Generate a random 16-character hash
  const questionHash = randomBytes(8).toString("hex");

  // Step 2: Insert the new question
  const sql = `
    INSERT INTO questions
      (question_hash, user_id, title, content)
    VALUES (?, ?, ?, ?)
  `;

  const result = await safeExecute(sql, [
    questionHash,
    userId,
    title,
    content,
  ]);

  // Step 3: Retrieve the new question ID
  const questionId = result.insertId;

  // Step 4: Generate and save the embedding
// Store the previously generated embedding
try {
  await storeQuestionVector(
    questionId,
    title,
    embedding,
    status,
  );
} catch (error) {
  console.error(
    `Failed to persist vector for question ${questionId}:`,
    error,
  );
}
  // Step 5: Return the created question
return {
  duplicateFound: false,
  data: {
    id: questionId,
    questionHash,
    title,
    content,
    userId,
  },
  };
}