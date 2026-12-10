/**
 * Business logic for user profile retrieval, profile edits, password updates,
 * and avatar management (`/api/users/*`).
 *
 * Security & API contract notes:
 * - Wrong `currentPassword` throws `ForbiddenError` (403), NOT `UnauthenticatedError` (401),
 *   so the frontend Axios interceptor displays the inline error instead of logging the user out.
 * - Stored `avatar_url` values are relative to `AVATAR_UPLOAD_ROOT` (`<userId>/<filename>`),
 *   and `resolveSafeAvatarPath` enforces containment to block directory traversal.
 */

import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import fs from "node:fs";
import path from "node:path";
import { safeExecute } from "../../../../db/config.js";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "../../../utils/errors/index.js";
import { AVATAR_UPLOAD_ROOT } from "../validations/user.upload.config.js";
import { buildAvatarEndpointPath } from "./user.avatar.helper.js";

const getJwtConfig = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET environment variable is required");
  }
  return {
    secret,
    expiresIn: process.env.JWT_EXPIRES_IN || "1d",
  };
};

/**
 * Maps a database user row into the public API user DTO.
 *
 * @param {Object} row
 * @returns {{ id: number, firstName: string, lastName: string, email: string, role: string, avatar: string|null }}
 */
const formatUserDto = (row) => ({
  id: row.user_id,
  firstName: row.first_name,
  lastName: row.last_name,
  email: row.email,
  role: row.role,
  avatar: buildAvatarEndpointPath(row.user_id, row.avatar_url),
});

/**
 * Resolves a stored relative `avatar_url` against `AVATAR_UPLOAD_ROOT` and confirms
 * the resolved path remains strictly inside that root directory.
 *
 * @param {string|null|undefined} storedAvatarPath
 * @returns {string|null}
 */
export const resolveSafeAvatarPath = (storedAvatarPath) => {
  if (!storedAvatarPath || typeof storedAvatarPath !== "string") {
    return null;
  }

  const trimmed = storedAvatarPath.trim();
  if (
    !trimmed ||
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("/api/")
  ) {
    return null;
  }

  const normalizedRoot = path.resolve(AVATAR_UPLOAD_ROOT);
  const candidate = path.resolve(normalizedRoot, trimmed);

  // Require `<root><sep>...` so `..` segments or sibling prefix paths are rejected.
  if (!candidate.startsWith(`${normalizedRoot}${path.sep}`)) {
    return null;
  }

  return candidate;
};

/**
 * Deletes an existing avatar file from disk if it resides safely inside
 * `AVATAR_UPLOAD_ROOT`. Missing files are ignored so DB cleanup never fails.
 *
 * @param {string|null|undefined} storedAvatarPath
 * @returns {Promise<void>}
 */
const unlinkAvatarQuietly = async (storedAvatarPath) => {
  const safePath = resolveSafeAvatarPath(storedAvatarPath);
  if (!safePath) return;

  await fs.promises.unlink(safePath).catch(() => {});
};

/**
 * Fetches a user row by ID or throws `NotFoundError`.
 *
 * @param {number} userId
 * @param {boolean} [includePasswordHash=false]
 * @returns {Promise<Object>}
 */
const getUserRowOrThrow = async (userId, includePasswordHash = false) => {
  const columns = includePasswordHash
    ? "user_id, first_name, last_name, email, role, avatar_url, password_hash, created_at"
    : "user_id, first_name, last_name, email, role, avatar_url, created_at";

  const rows = await safeExecute(
    `SELECT ${columns} FROM users WHERE user_id = ? LIMIT 1`,
    [userId],
  );

  if (rows.length === 0) {
    throw new NotFoundError("User not found.");
  }

  return rows[0];
};

/**
 * Verifies the user's `currentPassword` against `users.password_hash`.
 * Throws `ForbiddenError` (403) on mismatch so the client keeps the session active.
 *
 * @param {number} userId
 * @param {string} currentPassword
 * @returns {Promise<Object>}
 */
const verifyUserPasswordOrThrow = async (userId, currentPassword) => {
  const user = await getUserRowOrThrow(userId, true);
  const isMatch = await bcrypt.compare(currentPassword, user.password_hash);

  if (!isMatch) {
    throw new ForbiddenError("Current password is incorrect.");
  }

  return user;
};

/**
 * Fetches the authenticated user's profile and activity counts (`questionsCount`, `answersCount`).
 *
 * @param {number} userId
 * @returns {Promise<Object>}
 */
export const getMyProfileService = async (userId) => {
  const sql = `
    SELECT
      u.user_id,
      u.first_name,
      u.last_name,
      u.email,
      u.role,
      u.avatar_url,
      u.created_at,
      (SELECT COUNT(*) FROM questions q WHERE q.user_id = u.user_id) AS questions_count,
      (SELECT COUNT(*) FROM answers a WHERE a.user_id = u.user_id) AS answers_count
    FROM users u
    WHERE u.user_id = ?
    LIMIT 1
  `;

  const rows = await safeExecute(sql, [userId]);
  if (rows.length === 0) {
    throw new NotFoundError("User not found.");
  }

  const row = rows[0];
  return {
    ...formatUserDto(row),
    createdAt: row.created_at,
    stats: {
      questionsCount: Number(row.questions_count) || 0,
      answersCount: Number(row.answers_count) || 0,
    },
  };
};

/**
 * Updates `firstName`, `lastName`, and `email` after verifying `currentPassword`
 * and email uniqueness, then issues a refreshed JWT carrying the updated name.
 *
 * @param {number} userId
 * @param {{ firstName: string, lastName: string, email: string, currentPassword: string }} payload
 * @returns {Promise<{ user: Object, token: string }>}
 */
export const updateMyProfileService = async (
  userId,
  { firstName, lastName, email, currentPassword },
) => {
  const existingUser = await verifyUserPasswordOrThrow(userId, currentPassword);

  const normalizedFirstName = firstName.trim();
  const normalizedLastName = lastName.trim();
  const normalizedEmail = email.trim().toLowerCase();

  const duplicateRows = await safeExecute(
    "SELECT user_id FROM users WHERE email = ? AND user_id <> ? LIMIT 1",
    [normalizedEmail, userId],
  );

  if (duplicateRows.length > 0) {
    throw new BadRequestError("Email address is already in use.");
  }

  try {
    await safeExecute(
      "UPDATE users SET first_name = ?, last_name = ?, email = ? WHERE user_id = ?",
      [normalizedFirstName, normalizedLastName, normalizedEmail, userId],
    );
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      throw new BadRequestError("Email address is already in use.");
    }
    throw error;
  }

  const { secret, expiresIn } = getJwtConfig();
  const token = jwt.sign(
    {
      id: existingUser.user_id,
      firstName: normalizedFirstName,
      lastName: normalizedLastName,
      role: existingUser.role,
    },
    secret,
    { expiresIn },
  );

  return {
    user: formatUserDto({
      ...existingUser,
      first_name: normalizedFirstName,
      last_name: normalizedLastName,
      email: normalizedEmail,
    }),
    token,
  };
};

/**
 * Persists a newly uploaded avatar file path in MySQL and deletes the previous
 * avatar file on disk. Unlinks the newly uploaded file if the DB update fails.
 *
 * @param {number} userId
 * @param {Express.Multer.File|undefined} file
 * @returns {Promise<{ user: Object }>}
 */
export const updateMyAvatarService = async (userId, file) => {
  if (!file?.path) {
    throw new BadRequestError("Please select an image file to upload.");
  }

  const relativeAvatarPath = path
    .relative(AVATAR_UPLOAD_ROOT, file.path)
    .split(path.sep)
    .join("/");

  try {
    const existingUser = await getUserRowOrThrow(userId);

    await safeExecute("UPDATE users SET avatar_url = ? WHERE user_id = ?", [
      relativeAvatarPath,
      userId,
    ]);

    if (
      existingUser.avatar_url &&
      existingUser.avatar_url !== relativeAvatarPath
    ) {
      await unlinkAvatarQuietly(existingUser.avatar_url);
    }

    return {
      user: formatUserDto({
        ...existingUser,
        avatar_url: relativeAvatarPath,
      }),
    };
  } catch (error) {
    await fs.promises.unlink(file.path).catch(() => {});
    throw error;
  }
};

/**
 * Clears `avatar_url` in MySQL and deletes the stored avatar file from disk.
 *
 * @param {number} userId
 * @returns {Promise<{ user: Object }>}
 */
export const removeMyAvatarService = async (userId) => {
  const existingUser = await getUserRowOrThrow(userId);

  await safeExecute("UPDATE users SET avatar_url = NULL WHERE user_id = ?", [
    userId,
  ]);

  if (existingUser.avatar_url) {
    await unlinkAvatarQuietly(existingUser.avatar_url);
  }

  return {
    user: formatUserDto({
      ...existingUser,
      avatar_url: null,
    }),
  };
};

/**
 * Resolves and verifies the on-disk avatar file path for `GET /api/users/:userId/avatar`.
 *
 * @param {number} userId
 * @returns {Promise<{ filePath: string }>}
 */
export const getAvatarFileService = async (userId) => {
  const rows = await safeExecute(
    "SELECT avatar_url FROM users WHERE user_id = ? LIMIT 1",
    [userId],
  );

  if (rows.length === 0 || !rows[0].avatar_url) {
    throw new NotFoundError("Avatar not found.");
  }

  const safePath = resolveSafeAvatarPath(rows[0].avatar_url);
  if (!safePath) {
    throw new NotFoundError("Avatar not found.");
  }

  try {
    await fs.promises.access(safePath, fs.constants.R_OK);
  } catch {
    throw new NotFoundError("Avatar file not found.");
  }

  return { filePath: safePath };
};

/**
 * Changes the authenticated user's password after verifying `currentPassword`
 * and ensuring the new password differs from the existing one.
 *
 * @param {number} userId
 * @param {{ currentPassword: string, newPassword: string }} payload
 * @returns {Promise<void>}
 */
export const changeMyPasswordService = async (
  userId,
  { currentPassword, newPassword },
) => {
  const user = await verifyUserPasswordOrThrow(userId, currentPassword);

  const isSameAsCurrent = await bcrypt.compare(newPassword, user.password_hash);
  if (isSameAsCurrent) {
    throw new BadRequestError(
      "New password must be different from your current password.",
    );
  }

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(newPassword, salt);

  await safeExecute("UPDATE users SET password_hash = ? WHERE user_id = ?", [
    hashedPassword,
    userId,
  ]);
};
