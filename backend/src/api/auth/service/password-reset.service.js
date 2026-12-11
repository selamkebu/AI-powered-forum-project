import { createHash, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import { db, safeExecute } from "../../../../db/config.js";
import {
  BadRequestError,
  ServiceUnavailableError,
} from "../../../utils/errors/index.js";

const RESET_TOKEN_TTL_MINUTES = 60;

function hashResetToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function getPasswordResetConfiguration() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD } = process.env;
  const port = Number(SMTP_PORT);

  if (
    !SMTP_HOST ||
    !SMTP_USER ||
    !SMTP_PASSWORD ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    throw new ServiceUnavailableError(
      "Password reset email is not configured on the server.",
    );
  }

  let frontendUrl;
  try {
    frontendUrl = new URL(process.env.FRONTEND_URL || "http://localhost:5173");
  } catch {
    throw new ServiceUnavailableError(
      "Password reset email is not configured on the server.",
    );
  }

  if (!["http:", "https:"].includes(frontendUrl.protocol)) {
    throw new ServiceUnavailableError(
      "Password reset email is not configured on the server.",
    );
  }

  return {
    transporter: nodemailer.createTransport({
      host: SMTP_HOST,
      port,
      secure: process.env.SMTP_SECURE === "true" || port === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    }),
    from: process.env.MAIL_FROM || SMTP_USER,
    frontendUrl,
  };
}

export async function requestPasswordResetService(email) {
  const { transporter, from, frontendUrl } = getPasswordResetConfiguration();
  const normalizedEmail = email.trim().toLowerCase();
  const users = await safeExecute(
    "SELECT user_id FROM users WHERE email = ? LIMIT 1",
    [normalizedEmail],
  );

  if (users.length === 0) return;

  const userId = users[0].user_id;
  const token = randomBytes(32).toString("hex");
  const tokenHash = hashResetToken(token);
  const resetUrl = new URL("/reset-password", frontendUrl);
  resetUrl.searchParams.set("token", token);

  await safeExecute(
    "DELETE FROM password_reset_tokens WHERE user_id = ?",
    [userId],
  );
  await safeExecute(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
     VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ${RESET_TOKEN_TTL_MINUTES} MINUTE))`,
    [userId, tokenHash],
  );

  transporter
    .sendMail({
      from,
      to: normalizedEmail,
      subject: "Reset your Evangadi Forum password",
      text: `Use this link to reset your password. It expires in ${RESET_TOKEN_TTL_MINUTES} minutes:\n\n${resetUrl.toString()}`,
      html: `<p>Use the link below to reset your Evangadi Forum password. It expires in ${RESET_TOKEN_TTL_MINUTES} minutes.</p><p><a href="${resetUrl.toString()}">Reset your password</a></p>`,
    })
    .catch(async (error) => {
      try {
        await safeExecute(
          "DELETE FROM password_reset_tokens WHERE token_hash = ?",
          [tokenHash],
        );
      } catch (cleanupError) {
        console.error("Could not remove an undelivered password reset token:", {
          message: cleanupError.message,
        });
      }

      console.error("Password reset email delivery failed:", {
        code: error.code,
        message: error.message,
      });
    });
}

export async function resetPasswordService({ token, password }) {
  const tokenHash = hashResetToken(token);
  const passwordHash = await bcrypt.hash(password, 10);
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();
    const [resetTokens] = await connection.execute(
      `SELECT user_id
       FROM password_reset_tokens
       WHERE token_hash = ? AND expires_at > NOW()
       LIMIT 1
       FOR UPDATE`,
      [tokenHash],
    );

    if (resetTokens.length === 0) {
      throw new BadRequestError("This password reset link is invalid or expired.");
    }

    const userId = resetTokens[0].user_id;
    await connection.execute(
      "UPDATE users SET password_hash = ? WHERE user_id = ?",
      [passwordHash, userId],
    );
    await connection.execute(
      "DELETE FROM password_reset_tokens WHERE user_id = ?",
      [userId],
    );
    await connection.commit();
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error("Could not roll back password reset transaction:", {
        message: rollbackError.message,
      });
    }
    throw error;
  } finally {
    connection.release();
  }
}
