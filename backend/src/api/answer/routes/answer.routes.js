import express from "express";
import {
  createAnswerController,
  voteOnAnswerController,
} from "../controller/answer.controller.js";
import {
  createAnswerValidation,
  voteValidation,
} from "../validations/answer.validation.js";
import { authenticateUser } from "../../../middleware/authentication.js";

const router = express.Router();

// POST /api/answers
router.post(
  "/",
  authenticateUser,
  createAnswerValidation,
  createAnswerController,
);

router.post(
  "/:answerId/vote",
  authenticateUser,
  voteValidation,
  voteOnAnswerController,
);

export default router;
