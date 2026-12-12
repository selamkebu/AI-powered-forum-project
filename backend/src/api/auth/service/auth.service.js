import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import crypto from "crypto";
import { safeExecute } from "../../../../db/config.js";
import {
  BadRequestError,
  ServiceUnavailableError,
  UnauthenticatedError,
} from "../../../utils/errors/index.js";
import { buildAvatarEndpointPath } from "../../user/service/user.avatar.helper.js";

const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "1d";
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET environment variable is required");
}

const normalizeEmail = (email) => email.trim().toLowerCase();

// Keep password and Google login responses identical so callers can share one
// session format and JWT payload.
const buildAuthResult = (user) => {
  const payload = {
    id: user.user_id,
    firstName: user.first_name,
    lastName: user.last_name,
    role: user.role,
  };

  const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });

  return {
    user: {
      id: user.user_id,
      firstName: user.first_name,
      lastName: user.last_name,
      email: user.email,
      role: user.role,
      avatar: buildAvatarEndpointPath(user.user_id, user.avatar_url),
    },
    token,
  };
};

/**
 * Checks if a user exists by email.
 *
 * @param {string} email - The email to check.
 * @returns {Promise<boolean>} True if the user exists, false otherwise.
 */
export const checkUserExists = async (email) => {
  const normalizedEmail = normalizeEmail(email);
  const sql = "SELECT user_id FROM users WHERE email = ? LIMIT 1";
  const rows = await safeExecute(sql, [normalizedEmail]);
  return rows.length > 0;
};

/**
 * Registers a new user in the database.
 *
 * @param {Object} userData - The user data.
 * @param {string} userData.firstName - The first name.
 * @param {string} userData.lastName - The last name.
 * @param {string} userData.email - The email address.
 * @param {string} userData.password - The plain text password.
 * @returns {Promise<Object>} The created user object (without password).
 */
export const registerService = async ({
  firstName,
  lastName,
  email,
  password,
}) => {
  const normalizedEmail = normalizeEmail(email);
  const userExists = await checkUserExists(normalizedEmail);
  if (userExists) {
    throw new BadRequestError("User already exists with this email.");
  }

  // every time we call bcrypt.genSalt, it generates a new random salt string.
  const salt = await bcrypt.genSalt(10); // generates a unique random salt each call
  const hashedPassword = await bcrypt.hash(password, salt);
  const sql =
    "INSERT INTO users (first_name, last_name, email, password_hash) VALUES (?, ?, ?, ?)";
  let result;
  try {
    result = await safeExecute(sql, [
      firstName,
      lastName,
      normalizedEmail,
      hashedPassword,
    ]);
  } catch (error) {
    if (error?.code === "ER_DUP_ENTRY") {
      throw new BadRequestError("User already exists with this email.");
    }
    throw error;
  }

  return {
    id: result.insertId,
    firstName,
    lastName,
    email: normalizedEmail,
  };
};

/**
 * Authenticates a user and generates a JWT token.
 *
 * @param {Object} credentials - The login credentials.
 * @param {string} credentials.email - The user's email.
 * @param {string} credentials.password - The user's plain text password.
 * @returns {Promise<Object>} An object containing the user and token.
 * @throws {UnauthenticatedError} If authentication fails.
 */
export const loginService = async ({ email, password }) => {
  const normalizedEmail = normalizeEmail(email);

  // ADDED: role and avatar_url to the SELECT query
  const sql =
    "SELECT user_id, first_name, last_name, email, password_hash, role, avatar_url FROM users WHERE email = ? LIMIT 1";
  const rows = await safeExecute(sql, [normalizedEmail]);

  if (rows.length === 0) {
    throw new UnauthenticatedError("Invalid email or password");
  }

  const user = rows[0];
  const isMatch = await bcrypt.compare(password, user.password_hash);

  if (!isMatch) {
    throw new UnauthenticatedError("Invalid email or password");
  }

  return buildAuthResult(user);
};

/**
 * Verifies a Google ID token and creates or retrieves the matching user.
 *
 * @param {string} credential - Google Identity Services ID token.
 * @returns {Promise<Object>} An object containing the user and application JWT.
 */
export const googleLoginService = async (credential) => {
  // Google sign-in is optional, so fail with a clear server configuration

  if (!GOOGLE_CLIENT_ID) {
    throw new ServiceUnavailableError(
      "Google sign-in is not configured on the server.",
    );
  }

  // payload is the decoded content of the Google ID token. After verifyIdToken confirms the signature and audience, ticket.getPayload() returns an object

  let payload;
  try {
    // Verify the token signature and audience on the server;
    const client = new OAuth2Client(GOOGLE_CLIENT_ID);
    const ticket = await client.verifyIdToken({
      idToken: credential,
      audience: GOOGLE_CLIENT_ID,
    });
    payload = ticket.getPayload();
  } catch {
    throw new UnauthenticatedError("Google sign-in could not be verified.");
  }

  // Google says the user hasn't proven they own that email address.
  if (!payload?.email || payload.email_verified !== true) {
    throw new UnauthenticatedError(
      "Google sign-in requires a verified email address.",
    );
  }

  const normalizedEmail = normalizeEmail(payload.email);
  const selectSql =
    "SELECT user_id, first_name, last_name, email, role, avatar_url FROM users WHERE email = ? LIMIT 1";
  let rows = await safeExecute(selectSql, [normalizedEmail]);

  if (rows.length === 0) {
    // Create a forum account for a first-time Google user. The random hash
    // satisfies the existing required password column without creating a
    // usable password login.
    const nameParts = payload.name?.trim().split(/\s+/) || [];
    const firstName = (payload.given_name || nameParts[0] || "Google").slice(
      0,
      50,
    );
    const lastName = (
      payload.family_name ||
      nameParts.slice(1).join(" ") ||
      "User"
    ).slice(0, 50);
    const randomPassword = crypto.randomBytes(32).toString("hex");
    const passwordHash = await bcrypt.hash(randomPassword, 10);
    const insertSql =
      "INSERT INTO users (first_name, last_name, email, password_hash, avatar_url) VALUES (?, ?, ?, ?, ?)";

    try {
      const result = await safeExecute(insertSql, [
        firstName,
        lastName,
        normalizedEmail,
        passwordHash,
        payload.picture || null,
      ]);
      rows = [
        {
          user_id: result.insertId,
          first_name: firstName,
          last_name: lastName,
          email: normalizedEmail,
          role: "user",
          avatar_url: payload.picture || null,
        },
      ];
    } catch (error) {
      // Another request may have created the same email after the SELECT.
      // Re-read it instead of reporting a duplicate-account error.
      if (error?.code !== "ER_DUP_ENTRY") {
        throw error;
      }
      rows = await safeExecute(selectSql, [normalizedEmail]);
    }
  }

  // The race-handling query above may still return no row for an unexpected
  // database state.
  if (rows.length === 0) {
    throw new UnauthenticatedError("Google sign-in account was not found.");
  }

  return buildAuthResult(rows[0]);
};
