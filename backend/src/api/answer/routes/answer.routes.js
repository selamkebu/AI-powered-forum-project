import express from "express";
import {
  createAnswerController,
  voteOnAnswerController,
  acceptAnswerController,
} from "../controller/answer.controller.js";
import {
  createAnswerValidation,
  deleteAnswerValidation,
  voteValidation,
} from "../validations/answer.validation.js";
import {
  deleteAnswerController,
  updateAnswerController,
} from "../controller/answer.edit.controller.js";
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

router.delete(
  "/:id",
  authenticateUser,
  deleteAnswerValidation,
  deleteAnswerController,
);

// POST /api/answers/:answerId/vote
router.post(
  "/:answerId/vote",
  authenticateUser,
  voteValidation,
  voteOnAnswerController,
);

// POST /api/answers/:answerId/accept
router.post(
  "/:answerId/accept",
  authenticateUser,
  acceptAnswerController,
);

export default router;