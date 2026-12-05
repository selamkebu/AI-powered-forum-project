import express from "express";
import { authenticateUser } from "../../../middleware/authentication.js";
import { requireAdmin } from "../../../middleware/requireAdmin.js";
import { validationErrorHandler } from "../../../middleware/validation-handler.js";
import {
  listFlagsController,
  resolveFlagController,
} from "../controller/moderation.controller.js";
import {
  listFlagsValidation,
  resolveFlagValidation,
} from "../validations/moderation.validation.js";

const router = express.Router();

router.get(
  "/flags",
  authenticateUser,
  requireAdmin,
  listFlagsValidation,
  validationErrorHandler,
  listFlagsController,
);

router.put(
  "/flags/:flagId",
  authenticateUser,
  requireAdmin,
  resolveFlagValidation,
  validationErrorHandler,
  resolveFlagController,
);

export default router;
