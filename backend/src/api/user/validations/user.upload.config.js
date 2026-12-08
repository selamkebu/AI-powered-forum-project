/**
 * Upload rules and middleware for the user avatar endpoint (`POST /api/users/me/avatar`),
 * built on Multer. Reads the `avatar` multipart field before the controller runs and
 * populates `req.file` on success.
 *
 * Middleware order: `authenticateUser` -> `uploadSingleAvatar` -> `controller`.
 * `authenticateUser` must run first so `req.user.id` is available for per-user storage.
 *
 * Protections:
 * 1. Storage isolation: writes to `<AVATAR_UPLOAD_ROOT>/<userId>/` using generated
 *    `<timestamp>-<randomHex>.<ext>` filenames (blocks `../` traversal, avoids collisions,
 *    and supplies the leading timestamp parsed by `buildAvatarEndpointPath`).
 * 2. Header pre-check (`fileFilter`): ensures MIME type and extension match JPG, PNG, or WEBP
 *    before writing bytes to disk.
 * 3. Size & count limits: caps uploads at 2MB (configurable via `AVATAR_MAX_UPLOAD_MB`) and 1 file.
 * 4. Magic-byte check: inspects the first 12 saved bytes to reject spoofed extensions/MIME types
 *    and deletes invalid files immediately with a 400 response.
 * 5. Error mapping: converts `MulterError` (which has no `statusCode`) into `BadRequestError` (400).
 */

import multer from "multer";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { BadRequestError } from "../../../utils/errors/index.js";

// ESM modules do not define `__dirname`, so reconstruct it from `import.meta.url`.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
// validations/ -> user/ -> api/ -> src/ -> backend/
const BACKEND_ROOT = path.resolve(__dirname, "../../../../");

// Multer enforces limits in bytes, so convert MB (default 2MB) to bytes.
const MAX_AVATAR_MB = Number(process.env.AVATAR_MAX_UPLOAD_MB) || 2;
export const MAX_AVATAR_SIZE = MAX_AVATAR_MB * 1024 * 1024;

// Exported so `user.service.js` can resolve/unlink avatars and prevent path traversal.
export const AVATAR_UPLOAD_ROOT = path.resolve(
  BACKEND_ROOT,
  process.env.AVATAR_UPLOAD_DIR || "uploads/avatars",
);

// Standard 8-byte PNG header signature (`\x89PNG\r\n\x1a\n`).
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

// Single source of truth mapping allowed MIME types to valid extensions,
// safe disk extensions, and binary magic-byte validators.
const ALLOWED_IMAGE_TYPES = {
  "image/jpeg": {
    extensions: [".jpg", ".jpeg"],
    canonicalExt: ".jpg",
    matchesMagic: (buf, bytesRead) =>
      bytesRead >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  },
  "image/png": {
    extensions: [".png"],
    canonicalExt: ".png",
    matchesMagic: (buf, bytesRead) =>
      bytesRead >= PNG_SIGNATURE.length &&
      PNG_SIGNATURE.every((byte, idx) => buf[idx] === byte),
  },
  "image/webp": {
    extensions: [".webp"],
    canonicalExt: ".webp",
    matchesMagic: (buf, bytesRead) =>
      bytesRead >= 12 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP",
  },
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (!req.user?.id) {
      return cb(
        new BadRequestError("Authenticated user is required for upload"),
      );
    }
    const dir = path.join(AVATAR_UPLOAD_ROOT, String(req.user.id));
    // Ensure `<AVATAR_UPLOAD_ROOT>/<userId>` exists without failing if already present.
    fs.mkdir(dir, { recursive: true }, (err) => cb(err, dir));
  },
  filename: (req, file, cb) => {
    // Discard `file.originalname` and keep the `<timestamp>-` prefix for `?v=` cache-busting.
    const ext = ALLOWED_IMAGE_TYPES[file.mimetype].canonicalExt;
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`);
  },
});

// First check: verify client-supplied MIME type and extension match before writing to disk.
const fileFilter = (req, file, cb) => {
  const typeConfig = ALLOWED_IMAGE_TYPES[file.mimetype];
  const ext = path.extname(file.originalname || "").toLowerCase();

  if (!typeConfig || !typeConfig.extensions.includes(ext)) {
    return cb(
      new BadRequestError("Only JPG, PNG, and WEBP image files are allowed"),
    );
  }
  cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_AVATAR_SIZE, files: 1 },
});

// Expect a single file under the multipart form field named "avatar".
const uploadSingle = upload.single("avatar");

/**
 * Second check: reads the first 12 bytes of a saved upload to confirm its
 * binary magic bytes match the claimed image MIME type.
 *
 * @param {string} filePath - Absolute path of the uploaded file on disk.
 * @param {string} mimetype - Claimed MIME type from the multipart upload.
 * @returns {Promise<boolean>}
 */
const hasValidImageSignature = async (filePath, mimetype) => {
  const typeConfig = ALLOWED_IMAGE_TYPES[mimetype];
  if (!typeConfig) return false;

  const handle = await fs.promises.open(filePath, "r");
  try {
    // Read only the header bytes instead of loading the entire image into memory.
    const { buffer, bytesRead } = await handle.read(Buffer.alloc(12), 0, 12, 0);
    return typeConfig.matchesMagic(buffer, bytesRead);
  } finally {
    await handle.close();
  }
};

/**
 * Translates Multer upload errors (size, count, unexpected field) into
 * `BadRequestError` (400) so the global error handler does not emit 500.
 *
 * @param {Error} err
 * @param {import("express").Request} req
 * @param {import("express").Response} res
 * @param {import("express").NextFunction} next
 */
export const avatarMulterErrorHandler = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const messages = {
      LIMIT_FILE_SIZE: `File too large. Maximum size is ${MAX_AVATAR_MB}MB`,
      LIMIT_FILE_COUNT: "Only one file can be uploaded",
      LIMIT_UNEXPECTED_FILE:
        'Unexpected field. Send the image in the "avatar" field',
    };
    return next(new BadRequestError(messages[err.code] || err.message));
  }
  next(err);
};

/**
 * Express middleware that parses a single `avatar` file upload, maps Multer
 * errors to 400, verifies magic-byte file signatures, and deletes invalid files.
 * Requests with no file pass through so the controller can handle missing input.
 *
 * @param {import("express").Request} req
 * @param {import("express").Response} res
 * @param {import("express").NextFunction} next
 */
export const uploadSingleAvatar = (req, res, next) => {
  uploadSingle(req, res, async (err) => {
    if (err) {
      return avatarMulterErrorHandler(err, req, res, next);
    }

    try {
      if (
        req.file &&
        !(await hasValidImageSignature(req.file.path, req.file.mimetype))
      ) {
        await fs.promises.unlink(req.file.path).catch(() => {});
        return next(
          new BadRequestError(
            "Uploaded file is not a valid JPG, PNG, or WEBP image",
          ),
        );
      }
      next();
    } catch (error) {
      if (req.file?.path) {
        await fs.promises.unlink(req.file.path).catch(() => {});
      }
      next(error);
    }
  });
};