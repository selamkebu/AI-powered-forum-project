import express from "express";
import { getUserDetailController } from "../controller/user.controller.js";
import { userIdValidation } from "../validations/user.validation.js";
import { authenticateUser } from "../../../middleware/authentication.js";

let router = express.Router();

router.get(
  "/:userId",
  authenticateUser,
  userIdValidation,
  getUserDetailController,
);

export default router;
    