import { body, param, query } from "express-validator";

export const listFlagsValidation = [
  query("status")
    .optional()
    .isIn(["pending", "dismissed"])
    .withMessage("status must be pending or dismissed"),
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
    .isInt({ min: 1, max: 50 })
    .withMessage("limit must be between 1 and 50")
    .toInt(),
];

export const resolveFlagValidation = [
  param("flagId")
    .isInt({ min: 1 })
    .withMessage("flagId must be a positive integer")
    .bail()
    .custom((value) => Number.isSafeInteger(Number(value)))
    .withMessage("flagId must be a safe integer")
    .toInt(),
  body("action")
    .isIn(["dismiss", "remove"])
    .withMessage("action must be dismiss or remove"),
];
