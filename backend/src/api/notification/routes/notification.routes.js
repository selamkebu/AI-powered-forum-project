import express from "express";

import {
  getNotificationsController,
  getUnreadCountController,
  markNotificationAsReadController,
  markAllNotificationsAsReadController,
} from "../controller/notification.controller.js";

import { authenticateUser } from "../../../middleware/authentication.js";

const router = express.Router();

// GET /api/notifications
router.get("/", authenticateUser, getNotificationsController);

// GET /api/notifications/unread-count
router.get("/unread-count", authenticateUser, getUnreadCountController);

// PATCH /api/notifications/read-all
router.patch(
  "/read-all",
  authenticateUser,
  markAllNotificationsAsReadController,
);

// PATCH /api/notifications/:id/read
router.patch("/:id/read", authenticateUser, markNotificationAsReadController);

export default router;
