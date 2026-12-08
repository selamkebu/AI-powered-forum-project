/**
 * HTTP controllers for `/api/users/*` profile and account settings endpoints.
 * Delegates business logic to `user.service.js` and forwards errors to Express's
 * global `errorHandler`.
 */

import { StatusCodes } from "http-status-codes";
import {
  changeMyPasswordService,
  getAvatarFileService,
  getMyProfileService,
  removeMyAvatarService,
  updateMyAvatarService,
  updateMyProfileService,
} from "../service/user.service.js";

/**
 * Fetches the authenticated user's profile and activity stats (`GET /api/users/me`).
 */
export const getMyProfile = async (req, res, next) => {
  try {
    const profile = await getMyProfileService(req.user.id);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Profile fetched successfully.",
      data: profile,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Updates first name, last name, and email (`PATCH /api/users/me`).
 */
export const updateMyProfile = async (req, res, next) => {
  try {
    const { firstName, lastName, email, currentPassword } = req.body;
    const result = await updateMyProfileService(req.user.id, {
      firstName,
      lastName,
      email,
      currentPassword,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Profile updated successfully.",
      user: result.user,
      token: result.token,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Uploads or replaces the authenticated user's avatar (`POST /api/users/me/avatar`).
 */
export const uploadMyAvatar = async (req, res, next) => {
  try {
    const result = await updateMyAvatarService(req.user.id, req.file);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Profile picture updated successfully.",
      user: result.user,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Removes the authenticated user's avatar (`DELETE /api/users/me/avatar`).
 */
export const removeMyAvatar = async (req, res, next) => {
  try {
    const result = await removeMyAvatarService(req.user.id);
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Profile picture removed successfully.",
      user: result.user,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Streams a user's avatar image (`GET /api/users/:userId/avatar`) with `nosniff`
 * protection and cache headers (versioned by `?v=` timestamp query parameter).
 */
export const getUserAvatar = async (req, res, next) => {
  try {
    const { filePath } = await getAvatarFileService(req.params.userId);
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=3600",
    });

    res.sendFile(filePath, (err) => {
      if (err && !res.headersSent) {
        next(err);
      }
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Changes the authenticated user's password (`PATCH /api/users/me/password`).
 */
export const changeMyPassword = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body;
    await changeMyPasswordService(req.user.id, {
      currentPassword,
      newPassword,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Password updated successfully.",
    });
  } catch (error) {
    next(error);
  }
};
