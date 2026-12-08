import test, { after, afterEach, describe, mock } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import multer from "multer";
import { Readable } from "node:stream";

// Isolate upload root and JWT secret before dynamically importing backend modules.
const tempUploadRoot = fs.mkdtempSync(path.join(os.tmpdir(), "evangadi-avatar-test-"));
process.env.AVATAR_UPLOAD_DIR = tempUploadRoot;
process.env.JWT_SECRET = process.env.JWT_SECRET || "unit-test-jwt-secret";

const { db } = await import("../../../db/config.js");
const { buildAvatarEndpointPath } = await import("./service/user.avatar.helper.js");
const {
  AVATAR_UPLOAD_ROOT,
  avatarMulterErrorHandler,
  uploadSingleAvatar,
} = await import("./validations/user.upload.config.js");
const {
  changeMyPasswordService,
  getAvatarFileService,
  getMyProfileService,
  removeMyAvatarService,
  resolveSafeAvatarPath,
  updateMyAvatarService,
  updateMyProfileService,
} = await import("./service/user.service.js");
const { loginService } = await import("../auth/service/auth.service.js");
const {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} = await import("../../utils/errors/index.js");

afterEach(() => {
  mock.restoreAll();
});

after(async () => {
  await fs.promises.rm(tempUploadRoot, { recursive: true, force: true });
  await db.end().catch(() => {});
});

/**
 * Helper that builds a fake multipart/form-data request for `uploadSingleAvatar`.
 */
const runAvatarUploadMiddleware = (filename, contentType, buffer, userId = 1) =>
  new Promise((resolve) => {
    const boundary = "----TestBoundary12345";
    const header = Buffer.from(
      `--${boundary}\r\n` +
        `Content-Disposition: form-data; name="avatar"; filename="${filename}"\r\n` +
        `Content-Type: ${contentType}\r\n\r\n`,
    );
    const footer = Buffer.from(`\r\n--${boundary}--\r\n`);
    const body = Buffer.concat([header, buffer, footer]);

    const req = new Readable({
      read() {
        this.push(body);
        this.push(null);
      },
    });
    req.headers = {
      "content-type": `multipart/form-data; boundary=${boundary}`,
      "content-length": String(body.length),
    };
    req.user = { id: userId };

    uploadSingleAvatar(req, {}, (err) => {
      resolve({ err, file: req.file });
    });
  });

describe("user.avatar.helper", () => {
  test("formats stored relative path with ?v= timestamp and handles nullish/URLs", () => {
    assert.equal(buildAvatarEndpointPath(5, null), null);
    assert.equal(buildAvatarEndpointPath(5, "   "), null);
    assert.equal(
      buildAvatarEndpointPath(5, "https://cdn.example.com/a.png"),
      "https://cdn.example.com/a.png",
    );
    assert.equal(
      buildAvatarEndpointPath(5, "5/1765000000123-abcdef.png"),
      "/api/users/5/avatar?v=1765000000123",
    );
    assert.equal(
      buildAvatarEndpointPath(5, "5/custom-name.png"),
      "/api/users/5/avatar",
    );
  });
});

describe("user.upload.config", () => {
  test("accepts genuine PNG magic bytes and writes under <root>/<userId>/", async () => {
    const pngBytes = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const { err, file } = await runAvatarUploadMiddleware(
      "avatar.png",
      "image/png",
      pngBytes,
      42,
    );

    assert.equal(err, undefined);
    assert.ok(file?.path.startsWith(path.join(AVATAR_UPLOAD_ROOT, "42")));
    assert.equal(fs.existsSync(file.path), true);
  });

  test("rejects spoofed PNG (invalid magic bytes) and deletes file from disk", async () => {
    const fakeBytes = Buffer.from("not actually a png file at all");
    const { err, file } = await runAvatarUploadMiddleware(
      "evil.png",
      "image/png",
      fakeBytes,
      43,
    );

    assert.ok(err instanceof BadRequestError);
    assert.match(err.message, /not a valid/i);
    assert.equal(fs.existsSync(file.path), false);
  });

  test("maps MulterError LIMIT_FILE_SIZE to BadRequestError", () => {
    let forwardedError = null;
    avatarMulterErrorHandler(
      new multer.MulterError("LIMIT_FILE_SIZE"),
      {},
      {},
      (err) => {
        forwardedError = err;
      },
    );
    assert.ok(forwardedError instanceof BadRequestError);
    assert.match(forwardedError.message, /2MB/);
  });
});

describe("resolveSafeAvatarPath", () => {
  test("blocks path traversal and sibling directory escape attempts", () => {
    assert.equal(resolveSafeAvatarPath("../../etc/passwd"), null);
    assert.equal(resolveSafeAvatarPath("../avatars-other/1.png"), null);
    assert.equal(resolveSafeAvatarPath("https://example.com/a.png"), null);

    const valid = resolveSafeAvatarPath("7/1765000000000-abc123.png");
    assert.equal(
      valid,
      path.join(AVATAR_UPLOAD_ROOT, "7", "1765000000000-abc123.png"),
    );
  });
});

describe("user.service", () => {
  test("getMyProfileService returns formatted profile and activity stats", async () => {
    mock.method(db, "execute", async () => [
      [
        {
          user_id: 7,
          first_name: "Karim",
          last_name: "Dev",
          email: "karim@example.com",
          role: "user",
          avatar_url: "7/1765000000000-abc123.png",
          created_at: "2026-11-22T18:42:34.000Z",
          questions_count: 3,
          answers_count: 5,
        },
      ],
    ]);

    const profile = await getMyProfileService(7);
    assert.deepEqual(profile, {
      id: 7,
      firstName: "Karim",
      lastName: "Dev",
      email: "karim@example.com",
      role: "user",
      avatar: "/api/users/7/avatar?v=1765000000000",
      createdAt: "2026-11-22T18:42:34.000Z",
      stats: { questionsCount: 3, answersCount: 5 },
    });
  });

  test("updateMyProfileService throws 403 ForbiddenError on wrong currentPassword", async () => {
    const hash = await bcrypt.hash("correct-pass", 4);
    mock.method(db, "execute", async () => [
      [
        {
          user_id: 7,
          first_name: "Karim",
          last_name: "Dev",
          email: "karim@example.com",
          role: "user",
          avatar_url: null,
          password_hash: hash,
        },
      ],
    ]);

    await assert.rejects(
      () =>
        updateMyProfileService(7, {
          firstName: "New",
          lastName: "Name",
          email: "karim@example.com",
          currentPassword: "wrong-password",
        }),
      (err) => err instanceof ForbiddenError && err.statusCode === 403,
    );
  });

  test("updateMyProfileService rejects duplicate email with BadRequestError", async () => {
    const hash = await bcrypt.hash("correct-pass", 4);
    let callCount = 0;
    mock.method(db, "execute", async () => {
      callCount += 1;
      if (callCount === 1) {
        return [
          [
            {
              user_id: 7,
              first_name: "Karim",
              last_name: "Dev",
              email: "karim@example.com",
              role: "user",
              avatar_url: null,
              password_hash: hash,
            },
          ],
        ];
      }
      return [[{ user_id: 99 }]];
    });

    await assert.rejects(
      () =>
        updateMyProfileService(7, {
          firstName: "Karim",
          lastName: "Dev",
          email: "taken@example.com",
          currentPassword: "correct-pass",
        }),
      (err) => err instanceof BadRequestError,
    );
  });

  test("updateMyProfileService updates DB and issues refreshed JWT", async () => {
    const hash = await bcrypt.hash("correct-pass", 4);
    let callCount = 0;
    mock.method(db, "execute", async () => {
      callCount += 1;
      if (callCount === 1) {
        return [
          [
            {
              user_id: 7,
              first_name: "Karim",
              last_name: "Dev",
              email: "karim@example.com",
              role: "user",
              avatar_url: "7/1765000000000-abc.png",
              password_hash: hash,
            },
          ],
        ];
      }
      if (callCount === 2) return [[]];
      return [{ affectedRows: 1 }];
    });

    const result = await updateMyProfileService(7, {
      firstName: "Abdulkerim",
      lastName: "Seid",
      email: "Karim.New@Example.com",
      currentPassword: "correct-pass",
    });

    assert.equal(result.user.firstName, "Abdulkerim");
    assert.equal(result.user.email, "karim.new@example.com");
    assert.equal(result.user.avatar, "/api/users/7/avatar?v=1765000000000");

    const decoded = jwt.verify(result.token, process.env.JWT_SECRET);
    assert.equal(decoded.id, 7);
    assert.equal(decoded.firstName, "Abdulkerim");
    assert.equal(decoded.lastName, "Seid");
  });

  test("updateMyAvatarService & removeMyAvatarService manage files cleanly", async () => {
    const userDir = path.join(AVATAR_UPLOAD_ROOT, "8");
    await fs.promises.mkdir(userDir, { recursive: true });
    const oldFile = path.join(userDir, "1765000000000-old.png");
    const newFile = path.join(userDir, "1765000000999-new.png");
    await fs.promises.writeFile(oldFile, "old");
    await fs.promises.writeFile(newFile, "new");

    let call = 0;
    mock.method(db, "execute", async () => {
      call += 1;
      if (call === 1) {
        return [
          [
            {
              user_id: 8,
              first_name: "Test",
              last_name: "User",
              email: "test@example.com",
              role: "user",
              avatar_url: "8/1765000000000-old.png",
            },
          ],
        ];
      }
      return [{ affectedRows: 1 }];
    });

    const updated = await updateMyAvatarService(8, { path: newFile });
    assert.equal(updated.user.avatar, "/api/users/8/avatar?v=1765000000999");
    assert.equal(fs.existsSync(oldFile), false);
    assert.equal(fs.existsSync(newFile), true);

    const fileResult = await (async () => {
      mock.restoreAll();
      mock.method(db, "execute", async () => [
        [{ avatar_url: "8/1765000000999-new.png" }],
      ]);
      return getAvatarFileService(8);
    })();
    assert.equal(fileResult.filePath, newFile);

    mock.restoreAll();
    let rmCall = 0;
    mock.method(db, "execute", async () => {
      rmCall += 1;
      if (rmCall === 1) {
        return [
          [
            {
              user_id: 8,
              first_name: "Test",
              last_name: "User",
              email: "test@example.com",
              role: "user",
              avatar_url: "8/1765000000999-new.png",
            },
          ],
        ];
      }
      return [{ affectedRows: 1 }];
    });

    const removed = await removeMyAvatarService(8);
    assert.equal(removed.user.avatar, null);
    assert.equal(fs.existsSync(newFile), false);
  });

  test("getAvatarFileService throws NotFoundError when missing", async () => {
    mock.method(db, "execute", async () => [[{ avatar_url: null }]]);
    await assert.rejects(
      () => getAvatarFileService(8),
      (err) => err instanceof NotFoundError,
    );
  });

  test("changeMyPasswordService validates currentPassword and rejects reuse", async () => {
    const hash = await bcrypt.hash("old-password", 4);
    mock.method(db, "execute", async () => [
      [
        {
          user_id: 9,
          first_name: "Test",
          last_name: "User",
          email: "t@example.com",
          role: "user",
          avatar_url: null,
          password_hash: hash,
        },
      ],
    ]);

    await assert.rejects(
      () =>
        changeMyPasswordService(9, {
          currentPassword: "wrong",
          newPassword: "new-password",
        }),
      (err) => err instanceof ForbiddenError && err.statusCode === 403,
    );

    await assert.rejects(
      () =>
        changeMyPasswordService(9, {
          currentPassword: "old-password",
          newPassword: "old-password",
        }),
      (err) => err instanceof BadRequestError,
    );

    let updatedHash = null;
    mock.restoreAll();
    let step = 0;
    mock.method(db, "execute", async (sql, params) => {
      step += 1;
      if (step === 1) {
        return [
          [
            {
              user_id: 9,
              first_name: "Test",
              last_name: "User",
              email: "t@example.com",
              role: "user",
              avatar_url: null,
              password_hash: hash,
            },
          ],
        ];
      }
      updatedHash = params[0];
      return [{ affectedRows: 1 }];
    });

    await changeMyPasswordService(9, {
      currentPassword: "old-password",
      newPassword: "new-strong-password",
    });
    assert.ok(updatedHash);
    assert.equal(await bcrypt.compare("new-strong-password", updatedHash), true);
  });

  test("loginService returns formatted avatar endpoint path", async () => {
    const hash = await bcrypt.hash("secret123", 4);
    mock.method(db, "execute", async () => [
      [
        {
          user_id: 12,
          first_name: "Karim",
          last_name: "Dev",
          email: "karim@example.com",
          password_hash: hash,
          role: "user",
          avatar_url: "12/1765000001111-xyz.webp",
        },
      ],
    ]);

    const res = await loginService({
      email: "karim@example.com",
      password: "secret123",
    });
    assert.equal(res.user.avatar, "/api/users/12/avatar?v=1765000001111");
  });
});
