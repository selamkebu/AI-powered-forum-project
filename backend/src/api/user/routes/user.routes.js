/**
 * Express router for `/api/users` profile, avatar, and password endpoints.
 * Keeps `/me` routes declared ahead of `/:userId/avatar` and attaches
 * `authenticateUser` before Multer on `POST /me/avatar`.
 */

import express from "express";
import { authenticateUser } from "../../../middleware/authentication.js";
import {
  changeMyPassword,
  getMyProfile,
  getUserAvatar,
  removeMyAvatar,
  updateMyProfile,
  uploadMyAvatar,
} from "../controller/user.controller.js";
import { uploadSingleAvatar } from "../validations/user.upload.config.js";
import {
  changePasswordValidation,
  updateProfileValidation,
  userIdParamValidation,
} from "../validations/user.validation.js";

const router = express.Router();

/**
 * @route GET /api/users/me
 * @desc Get authenticated user's profile and contribution stats
 * @access Private
 */
router.get("/me", authenticateUser, getMyProfile);

/**
 * @route PATCH /api/users/me
 * @desc Update authenticated user's name and email (requires currentPassword)
 * @access Private
 */
router.patch("/me", authenticateUser, updateProfileValidation, updateMyProfile);

/**
 * @route PATCH /api/users/me/password
 * @desc Change authenticated user's password
 * @access Private
 */
router.patch(
  "/me/password",
  authenticateUser,
  changePasswordValidation,
  changeMyPassword,
);

/**
 * @route POST /api/users/me/avatar
 * @desc Upload or replace authenticated user's profile picture
 * @access Private
 */
router.post("/me/avatar", authenticateUser, uploadSingleAvatar, uploadMyAvatar);

/**
 * @route DELETE /api/users/me/avatar
 * @desc Remove authenticated user's profile picture
 * @access Private
 */
router.delete("/me/avatar", authenticateUser, removeMyAvatar);

/**
 * @route GET /api/users/:userId/avatar
 * @desc Serve a user's stored avatar image
 * @access Public
 */
router.get("/:userId/avatar", userIdParamValidation, getUserAvatar);

export default router;
