import { body, param, query } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";


export const getQuestionsValidation = [
  query("search")
    .optional()
    .isString()
    .withMessage("search must be a string")
    .isLength({ max: 200 })
    .withMessage("search must be at most 200 characters long"),

  query("mine")
    .optional()
    .isIn(["true", "false", "1", "0"])
    .withMessage("mine must be true or false"),

  query("sortBy")
    .optional()
    .isIn(["recent", "popular"])
    .withMessage("sortBy must be recent or popular"),

  query("page")
    .optional()
    .isInt({ min: 1 })
    .withMessage("page must be a positive integer")
    .bail()
    .custom((value) => Number.isSafeInteger(Number(value)))
    .withMessage("page must be a safe integer")
    .toInt(),

  query("limit")
    .optional()
    .isIn(["5", "10", "20"])
    .withMessage("limit must be 5, 10, or 20")
    .toInt(),

  validationErrorHandler,
];


export const singleQuestionValidation = [
  param("questionHash")
    .matches(/^[a-f0-9]{16}$/)
    .withMessage(
      "Question hash must be exactly 16 lowercase hexadecimal characters",
    ),
  query("answerSort")
    .optional()
    .isIn(["newest", "recommended"])
    .withMessage("answerSort must be newest or recommended"),

  validationErrorHandler,
];

export const voteQuestionValidation = [
  param("questionHash")
    .isHexadecimal()
    .isLength({ min: 16, max: 16 })
    .withMessage("questionHash must be a 16-character hex string"),
  body("value")
    .isIn([1, -1])
    .withMessage("value must be 1 or -1"),
  validationErrorHandler,
];

/**
 * Validate answer fit assessment request (T-18)
 */
export const assessAnswerAgainstQuestionValidation = [
  param("questionHash")
    .isString()
    .withMessage("Question hash is required")
    .matches(/^[a-f0-9]{16}$/)
    .withMessage("Question hash must be a 16-character lowercase hex string"),
  body("answerText")
    .isString()
    .withMessage("Answer text must be a string")
    .bail()
    .trim()
    .isLength({ min: 20, max: 10000 })
    .withMessage(
      "Answer text must be between 20 and 10000 characters for a meaningful fit check",
    ),

  validationErrorHandler,
];

/**
 * Validate AI question draft coach input.
 */
export const generateQuestionDraftCoachValidation = [
  body("title").optional().isString().withMessage("Title must be a string"),

  body("content")
    .isString()
    .withMessage("Question content must be a string")
    .trim()
    .notEmpty()
    .withMessage("Question content is required"),

  validationErrorHandler,
];

/**
 * Validate similar questions request.
 */
export const getSimilarQuestionsValidation = [
  param("questionHash")
    .matches(/^[a-f0-9]{16}$/)
    .withMessage(
      "Question hash must be exactly 16 lowercase hexadecimal characters",
    ),

  query("k")
    .optional()
    .isInt({ min: 1, max: 20 })
    .withMessage("k must be an integer between 1 and 20")
    .toInt(),

  query("threshold")
    .optional()
    .isFloat({ min: 0, max: 1 })
    .withMessage("threshold must be between 0 and 1")
    .toFloat(),

  validationErrorHandler,
];

/**
 * T-09: Create Question API
 * POST /api/questions
 */
export const createQuestionValidation = [
  body("title")
    .isString()
    .withMessage("Title must be a string")
    .bail()
    .trim()
    .isLength({ min: 5, max: 255 })
    .withMessage("Title must be between 5 and 255 characters"),

  body("content")
    .isString()
    .withMessage("Content must be a string")
    .bail()
    .trim()
    .isLength({ min: 10, max: 10000 })
    .withMessage("Content must be between 10 and 10000 characters"),
  //duplicate confirmation
    body("confirmDuplicate")
  .optional()
  .custom((value) => typeof value === "boolean")
  .withMessage("confirmDuplicate must be a boolean"),
  validationErrorHandler,
];

/**
 * T-11: Validate semantic search query parameters
 */
export const searchQuestionsValidation = [
  query("query")
    .notEmpty()
    .withMessage("query parameter is required")
    .isString()
    .withMessage("query must be a string")
    .trim()
    .isLength({ min: 5 })
    .withMessage("Search query must be at least 5 characters long"),
  query("k")
    .optional()
    .isInt({ min: 1, max: 20 })
    .withMessage("k must be an integer between 1 and 20"),
  query("threshold")
    .optional()
    .isFloat({ min: 0, max: 1 })
    .withMessage("threshold must be a float between 0 and 1"),

  validationErrorHandler,
];
