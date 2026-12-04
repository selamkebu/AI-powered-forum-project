import express from "express";
import { authenticateUser } from "../../../middleware/authentication.js";
import {
  toggleBookmarkController,
  getUserBookmarksController,
} from "../controller/bookmark.controller.js";

const router = express.Router();

// POST /api/bookmarks (Toggle add/remove)
router.post("/", authenticateUser, toggleBookmarkController);

// GET /api/bookmarks (Get all user bookmarks)
router.get("/", authenticateUser, getUserBookmarksController);

export default router;
