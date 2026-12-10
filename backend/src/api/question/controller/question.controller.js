import { StatusCodes } from "http-status-codes";

import {
  getQuestionsService,
  getSingleQuestionService,
  getSimilarQuestionsService,
  searchQuestionsSemanticService,
  createQuestionWithVectorService,
  voteOnQuestionService,
} from "../service/question.service.js";
import {
  generateQuestionDraftCoachService,
  assessAnswerAgainstQuestionService,
} from "../service/geminiTextCoach.service.js";

/**
 * GET /api/questions
 * Query: search, mine
 */
export const getQuestionsController = async (req, res, next) => {
  try {
    const { search, mine, page = 1, limit = 10, sortBy = "recent" } = req.query;

    const { questions, meta } = await getQuestionsService({
  userId: req.user.id,
  search: search || "",
  mine: mine === "true" || mine === "1",
  page,
  limit,
  sortBy,
});
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Questions fetched successfully.",
      data: questions,
      meta,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/questions/:questionHash
 */
export const getSingleQuestionController = async (req, res, next) => {
  try {
    const { questionHash } = req.params;

    const result = await getSingleQuestionService(
      questionHash,
      req.user.id,
      req.query.answerSort,
    );

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Question fetched successfully",
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/questions/:questionHash/answer-fit
 * Handles AI relevance assessment of an answer draft against a question.
 */
export const assessAnswerAgainstQuestionController = async (
  req,
  res,
  next,
) => {
  try {
    const { questionHash } = req.params;
    const { answerText } = req.body;

    const { question } = await getSingleQuestionService(questionHash);

    const data = await assessAnswerAgainstQuestionService({
      questionTitle: question.title,
      questionContent: question.content,
      answerText,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Answer fit assessed",
      data,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * POST /api/questions/draft-coach
 * Generate AI suggestions for a question draft.
 */
export const generateQuestionDraftCoachController = async (
  req,
  res,
  next,
) => {
  try {
    const { title, content } = req.body;

    const result = await generateQuestionDraftCoachService({
      title,
      content,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Draft suggestions generated",
      data: {
        tips: result.tips,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/questions/:questionHash/similar
 * Query: k, threshold
 */
export const getSimilarQuestionsController = async (req, res, next) => {
  try {
    const { questionHash } = req.params;
    const { k, threshold } = req.query;

    const result = await getSimilarQuestionsService({
      questionHash,
      k,
      threshold,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Similar questions fetched successfully",
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * GET /api/questions/search
 * Query params: query (required), k (optional), threshold (optional)
 */
export const searchQuestionsSemanticController = async (req, res, next) => {
  try {
    const { query, k, threshold } = req.query;

    const result = await searchQuestionsSemanticService({
      query,
      k,
      threshold,
      userId: req.user.id,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Semantic search completed successfully",
      ...result,
    });
  } catch (error) {
    next(error);
  }
};

export const createQuestionController = async (req, res, next) => {
  try {
    const {
      title,
      content,
      confirmDuplicate = false,
    } = req.body;

    const userId = req.user.id;

    const result = await createQuestionWithVectorService({
      userId,
      title,
      content,
      confirmDuplicate,
    });

    // Return potential duplicates for user review
    if (result.duplicateFound) {
      return res.status(StatusCodes.OK).json({
        success: true,
        duplicateFound: true,
        message:
          "Similar questions already exist. Please review them before submitting.",
        data: result.data,
      });
    }

    // Question was successfully created
    return res.status(StatusCodes.CREATED).json({
      success: true,
      duplicateFound: false,
      message: "Question posted successfully.",
      data: result.data,
    });
  } catch (error) {
    next(error);
  }
};

export const voteOnQuestionController = async (req, res, next) => {
  try {
    const { questionHash } = req.params;
    const { value } = req.body;
    const data = await voteOnQuestionService({
      questionHash,
      value: Number(value),
      userId: req.user.id,
    });

    return res.status(StatusCodes.OK).json({
      success: true,
      message: "Vote recorded",
      data,
    });
  } catch (error) {
    next(error);
  }
};
