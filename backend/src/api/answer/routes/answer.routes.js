import express from "express";
import {
  createAnswerController,
  voteOnAnswerController,
} from "../controller/answer.controller.js";
import {
  createAnswerValidation,
  voteValidation,
} from "../validations/answer.validation.js";
import { updateAnswerController } from "../controller/answer.edit.controller.js";
import { updateAnswerValidation } from "../validations/answer.edit.validation.js";
import { authenticateUser } from "../../../middleware/authentication.js";

const router = express.Router();

// POST /api/answers
router.post(
  "/",
  authenticateUser,
  createAnswerValidation,
  createAnswerController,
);

// PUT /api/answers/:id
router.put(
  "/:id",
  authenticateUser,
  updateAnswerValidation,
  updateAnswerController,
);

// POST /api/answers/:answerId/vote
router.post(
  "/:answerId/vote",
  authenticateUser,
  voteValidation,
  voteOnAnswerController,
);

export default router;