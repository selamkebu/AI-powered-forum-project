import { param } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";

export let userIdValidation = [
  param("userId")
    .isInt({ min: 1 })
    .withMessage("User id must be a positive integer")
    .bail()
    .toInt(),
  validationErrorHandler,
];
