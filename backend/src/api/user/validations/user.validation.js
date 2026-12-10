/**
 * Express-validator rule chains for the JSON and route-parameter endpoints
 * under `/api/users` (`PATCH /me`, `PATCH /me/password`, and `GET /:userId/avatar`).
 *
 * Each exported array ends with `validationErrorHandler`, which converts any
 * recorded validation failures into a `400 BadRequestError` (`{ msg }`) before
 * the controller or service touches MySQL or runs `bcrypt`.
 */

import { body, param } from "express-validator";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";

/**
 * Builds a validation chain for trimmed profile name fields (`firstName`, `lastName`).
 * Checks string type before trimming so non-string JSON payloads fail safely instead of throwing.
 *
 * @param {string} fieldName - Request body key to validate.
 * @param {string} label - Human-readable label for error messages.
 * @returns {import("express-validator").ValidationChain}
 */
const requiredNameField = (fieldName, label) =>
  body(fieldName)
    .exists({ checkNull: true })
    .withMessage(`${label} is required`)
    .bail()
    .isString()
    .withMessage(`${label} must be a string`)
    .bail()
    .trim()
    .notEmpty()
    .withMessage(`${label} is required`)
    .bail()
    .isLength({ min: 3, max: 50 })
    .withMessage(`${label} must be between 3 and 50 characters`);

/**
 * Builds a validation chain for required password inputs without trimming,
 * preserving intentional leading/trailing spaces entered by the user.
 *
 * @param {string} fieldName - Request body key to validate.
 * @param {string} label - Human-readable label for error messages.
 * @returns {import("express-validator").ValidationChain}
 */
const requiredPasswordField = (fieldName, label) =>
  body(fieldName)
    .exists({ checkNull: true })
    .withMessage(`${label} is required`)
    .bail()
    .isString()
    .withMessage(`${label} must be a string`)
    .bail()
    .notEmpty()
    .withMessage(`${label} is required`);

/**
 * Validation chain for `PATCH /api/users/me` (name & email updates).
 * Requires `currentPassword` to authorize account detail changes, and normalizes
 * email with `.trim().toLowerCase()` rather than `.normalizeEmail()` so Gmail dots
 * remain intact (matching `auth.service.js`).
 */
export const updateProfileValidation = [
  requiredNameField("firstName", "First name"),
  requiredNameField("lastName", "Last name"),

  body("email")
    .exists({ checkNull: true })
    .withMessage("Email is required")
    .bail()
    .isString()
    .withMessage("Email must be a string")
    .bail()
    .trim()
    .notEmpty()
    .withMessage("Email is required")
    .bail()
    .isLength({ max: 320 })
    .withMessage("Email must not exceed 320 characters")
    .bail()
    .isEmail()
    .withMessage("A valid email address is required")
    .customSanitizer((value) => value.toLowerCase()),

  requiredPasswordField("currentPassword", "Current password"),

  validationErrorHandler,
];

/**
 * Validation chain for `PATCH /api/users/me/password`.
 * Caps `newPassword` at 128 characters to protect `bcrypt` from multi-MB inputs
 * and verifies `confirmPassword` matches before querying the database.
 */
export const changePasswordValidation = [
  requiredPasswordField("currentPassword", "Current password"),

  requiredPasswordField("newPassword", "New password")
    .bail()
    .isLength({ min: 6, max: 128 })
    .withMessage("New password must be between 6 and 128 characters"),

  requiredPasswordField("confirmPassword", "Confirm password")
    .bail()
    .custom((value, { req }) => value === req.body.newPassword)
    .withMessage("Confirm password must match new password"),

  validationErrorHandler,
];

/**
 * Validation chain for `GET /api/users/:userId/avatar`.
 * Rejects non-integer, negative, or unsafe-integer route params before DB/disk lookup.
 */
export const userIdParamValidation = [
  param("userId")
    .isInt({ min: 1 })
    .withMessage("User ID must be a positive integer")
    .bail()
    .custom((value) => Number.isSafeInteger(Number(value)))
    .withMessage("User ID must be a safe integer")
    .toInt(),

  validationErrorHandler,
];
