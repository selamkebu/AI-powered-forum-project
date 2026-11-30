import { body, param } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";

export const updateAnswerValidation = [
  param("id")
    .isInt({ min: 1 })
    .withMessage("Answer ID must be a valid integer"),

  body("content")
    .isString()
    .withMessage("Content must be a string")
    .bail()
    .trim()
    .isLength({ min: 20, max: 10000 })
    .withMessage("Content must be between 20 and 10000 characters"),

  validationErrorHandler,
];
