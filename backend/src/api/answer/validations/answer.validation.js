import { body, param } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";

export const createAnswerValidation = (req, res, next) => {
  const { questionId, content } = req.body;

  if (questionId === undefined || !Number.isInteger(questionId)) {
    return res
      .status(400)
      .json({ success: false, message: "questionId must be an integer" });
  }

  if (!content || content.trim().length < 20) {
    return res
      .status(400)
      .json({
        success: false,
        message: "content must be at least 20 characters long",
      });
  }

  next();
};

export const voteValidation = [
  param("answerId")
    .isInt({ min: 1 })
    .withMessage("answerId must be a positive integer")
    .toInt(),
  body("value")
    .isIn([1, -1])
    .withMessage("value must be 1 or -1")
    .toInt(),
  validationErrorHandler,
];

export const deleteAnswerValidation = [
  param("id")
    .isInt({ min: 1 })
    .withMessage("id must be a positive integer")
    .toInt(),
  validationErrorHandler,
];
