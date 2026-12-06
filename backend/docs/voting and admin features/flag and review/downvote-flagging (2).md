# Task: Flag Heavily Downvoted Content for Review

**Endpoints**:
- `GET /api/admin/flags`
- `PUT /api/admin/flags/:flagId`

> This task depends on the Answer Voting and Question Voting tasks. It adds an automatic check to both vote services and a small admin moderation queue. Content is never deleted automatically: an admin decides. When an admin removes content, it is **permanently deleted** (hard delete). The existing `ON DELETE CASCADE` foreign keys clean up everything attached to it.

## 1. API Documentation

### 1.1 List Flags (Admin)

- **Method**: `GET`
- **URL**: `/api/admin/flags`
- **Access**: Protected, admin only (Requires Bearer Token and `role = 'admin'`)
- **Query Params** (all optional):
  | Param | Default | Description |
  |-------|---------|-------------|
  | `status` | `pending` | `pending` or `dismissed` |
  | `page` | `1` | Page number |
  | `limit` | `20` | Items per page (max 50) |
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Flags retrieved",
    "data": {
      "flags": [
        {
          "flagId": 14,
          "targetType": "answer",
          "targetId": 52,
          "questionHash": "a1b2c3d4e5f60718",
          "title": "How do I connect MySQL in Node?",
          "content": "Just use var db = ...",
          "authorName": "Abel Tesfaye",
          "answerCount": 0,
          "scoreAtFlag": -5,
          "currentScore": -6,
          "reason": "heavy_downvotes",
          "status": "pending",
          "createdAt": "2026-12-01T10:20:00.000Z"
        }
      ],
      "page": 1,
      "limit": 20
    }
  }
  ```
  - For `targetType: "question"`, `targetId` is the question hash, `title` is the question title and `answerCount` is the number of answers that would be deleted with it.
  - For `targetType: "answer"`, `targetId` is the `answer_id`, `questionHash` links to the parent question, `title` is the parent question title and `answerCount` is `0`.

### 1.2 Resolve a Flag (Admin)

- **Method**: `PUT`
- **URL**: `/api/admin/flags/:flagId`
- **Access**: Protected, admin only (Requires Bearer Token and `role = 'admin'`)
- **Path Params**: `flagId` (positive integer)
- **Content-Type**: `application/json`
- **Request Body**:
  ```json
  {
    "action": "dismiss"
  }
  ```
  - `action` must be `dismiss` (keep the content) or `remove` (permanently delete the content).
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Flag resolved",
    "data": {
      "flagId": 14,
      "status": "dismissed"
    }
  }
  ```
  - For `remove`, `status` is `"removed"`. The content and its flag row are deleted, so the flag no longer appears in any list.
- **What `remove` deletes**:
  - An answer: the answer, its votes, and (through `ON DELETE SET NULL`) its role as the accepted answer.
  - A question: the question, all its answers, all votes on them, its embedding in `question_vectors`, and any notifications attached to it.
- **Error Responses** (all errors use the shape `{ "msg": "..." }`):
  | Status | Reason | Example `msg` |
  |--------|--------|---------------|
  | 400 | Invalid `flagId` or `action`, or the flag is already resolved | `action must be dismiss or remove` |
  | 401 | Missing or invalid token | `Authentication invalid` |
  | 403 | Authenticated user is not an admin | `Admin access required` |
  | 404 | Flag not found | `Flag not found` |

### 1.3 Existing Endpoints

- The vote endpoints (`POST /api/answers/:answerId/vote` and `POST /api/questions/:questionHash/vote`) keep the same request and response. They additionally create a flag in the background when the threshold is reached.
- No other endpoint or query needs to change. Deleted content simply no longer exists, so lists, search, semantic search and related questions never return it, and a deleted question's hash returns 404.

## 2. Database

### 2.1 Moderation flags table

Add to `schema.sql` after the vote tables:

```sql
-- -----------------------------------------------------------------------------
-- Moderation Flags Table
-- Content queued for admin review (for example after heavy downvoting).
-- Exactly one of question_id / answer_id is set.
-- A flag is deleted automatically when its content is deleted.
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS `moderation_flags`;
CREATE TABLE `moderation_flags` (
    `flag_id` INT AUTO_INCREMENT PRIMARY KEY,
    `question_id` INT NULL,
    `answer_id` INT NULL,
    `reason` VARCHAR(30) NOT NULL DEFAULT 'heavy_downvotes',
    `score_at_flag` INT NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending, dismissed
    `reviewed_by` INT NULL,
    `reviewed_at` TIMESTAMP NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CHECK ((`question_id` IS NULL) <> (`answer_id` IS NULL)),

    FOREIGN KEY (`question_id`) REFERENCES `questions`(`question_id`) ON DELETE CASCADE,
    FOREIGN KEY (`answer_id`) REFERENCES `answers`(`answer_id`) ON DELETE CASCADE,
    FOREIGN KEY (`reviewed_by`) REFERENCES `users`(`user_id`) ON DELETE SET NULL,

    INDEX `idx_flags_status_created` (`status`, `created_at`),
    INDEX `idx_flags_question_id` (`question_id`),
    INDEX `idx_flags_answer_id` (`answer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

- The `CHECK` guarantees a flag points to exactly one target.
- The `reason` column lets the same queue hold other kinds of flags later (user reports, AI checks).
- If the table is added to an existing database, run only the `CREATE TABLE` statement (without `DROP TABLE`).

### 2.2 Configuration

Add to `.env` (and document it in `.env.example`):

```
FLAG_SCORE_THRESHOLD=-5
```

The threshold is read once at startup. A content item is flagged when its score is less than or equal to this value.

### 2.3 Optional: removal log

Because a removed item and its flag are deleted, nothing records that a removal happened. If you want a history, add this small table and insert one row before each delete:

```sql
DROP TABLE IF EXISTS `moderation_log`;
CREATE TABLE `moderation_log` (
    `log_id` INT AUTO_INCREMENT PRIMARY KEY,
    `admin_id` INT NULL,
    `target_type` VARCHAR(20) NOT NULL,   -- question or answer
    `target_title` VARCHAR(255) NULL,     -- text copy of the question title
    `target_author_id` INT NULL,
    `reason` VARCHAR(30) NOT NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (`admin_id`) REFERENCES `users`(`user_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

Skip this table if you do not need a history. Nothing else in this task depends on it.

## 3. Instructions

1. Add the `moderation_flags` table (Section 2.1) and the env variable (Section 2.2). Add the optional log (Section 2.3) if you want it.
2. Add `requireAdmin` in `middleware/requireAdmin.js`. `authenticateUser` only puts `id`, `firstName` and `lastName` on `req.user`, so read the role from the database:
   ```js
   import db from '../config/db.js';
   import { ForbiddenError } from '../utils/errors/index.js';

   export const requireAdmin = async (req, res, next) => {
     const [rows] = await db.query('SELECT role FROM users WHERE user_id = ?', [req.user.id]);
     if (!rows.length || rows[0].role !== 'admin') {
       throw new ForbiddenError('Admin access required');
     }
     next();
   };
   ```
   Do not trust a role sent by the client. Add `ForbiddenError` to `utils/errors/index.js` if it does not exist yet (it is also added by the voting and accepted answer tasks).
3. In `moderation.service.js`, write `flagIfHeavilyDownvoted(targetType, targetId, currentScore)`:
   - Return immediately if `currentScore > FLAG_SCORE_THRESHOLD`.
   - Find the latest flag for this target.
   - If it is `pending`, do nothing.
   - If it is `dismissed`, flag again only when `currentScore <= latest.score_at_flag + FLAG_SCORE_THRESHOLD` (one more threshold step lower).
   - Otherwise insert a flag with `reason = 'heavy_downvotes'` and `score_at_flag = currentScore`.
4. Call `flagIfHeavilyDownvoted` at the end of `voteOnAnswerService` and `voteOnQuestionService`, after the new score is computed. A failure here must not fail the vote: wrap it in `try/catch` and log the error.
5. Validate params in `moderation.validation.js` (`express-validator`):
   ```js
   import { param, body, query } from 'express-validator';

   export const listFlagsValidation = [
     query('status').optional().isIn(['pending', 'dismissed'])
       .withMessage('status must be pending or dismissed'),
     query('page').optional().isInt({ min: 1 }).withMessage('page must be a positive integer'),
     query('limit').optional().isInt({ min: 1, max: 50 }).withMessage('limit must be between 1 and 50'),
   ];

   export const resolveFlagValidation = [
     param('flagId').isInt({ min: 1 }).withMessage('flagId must be a positive integer'),
     body('action').isIn(['dismiss', 'remove']).withMessage('action must be dismiss or remove'),
   ];
   ```
6. Implement `listFlagsController` and `resolveFlagController` in `moderation.controller.js`, and `listFlagsService` and `resolveFlagService` in `moderation.service.js`.
7. Register the routes in `moderation.routes.js`:
   ```js
   router.get('/flags', authenticateUser, requireAdmin, listFlagsValidation, validationErrorHandler, listFlagsController);
   router.put('/flags/:flagId', authenticateUser, requireAdmin, resolveFlagValidation, validationErrorHandler, resolveFlagController);
   ```
   Mount the router at `/api/admin`.
8. Frontend: admin moderation page with a confirmation step before removing (Section 5).

> File names and paths above follow the existing task convention. Adjust them if your folders differ.
> Errors thrown inside async controllers and middleware must reach `errorHandler`. Use `express-async-errors` or wrap them in `try/catch` and call `next(err)`.

## 4. Logic & Git Instructions

### Logic Steps: Automatic Flagging

1. **Vote Applied**: A vote is created, switched or removed (existing voting logic).
2. **Compute Score**: The service computes the new score of the question or answer.
3. **Threshold Check**: If the score is greater than `FLAG_SCORE_THRESHOLD`, stop.
4. **Existing Flag Check**: Look up the latest flag for the target.
   - `pending`: stop.
   - `dismissed`: continue only if the score dropped one more threshold step below `score_at_flag`.
   - none: continue.
5. **Create Flag**: Insert a `pending` flag with `reason = 'heavy_downvotes'` and the current score.
6. **Never Block the Vote**: If flag creation fails, log the error and still return the vote response.

### Logic Steps: Admin Resolve

1. **Authenticate and Authorize**: `authenticateUser`, then `requireAdmin` (401 or 403).
2. **Validate Inputs**: `flagId` and `action` (400).
3. **Lookup Flag**: Throw `NotFoundError` (404) if it does not exist.
4. **Check Status**: If the flag is not `pending`, throw `BadRequestError` (400, `Flag already resolved`).
5. **Apply Action**:
   - `dismiss`: set `status = 'dismissed'`, `reviewed_by` and `reviewed_at`. The content stays.
   - `remove`: in one transaction, optionally insert a `moderation_log` row (Section 2.3), then delete the question or answer the flag points to. The flag row is deleted by the cascade.
6. **Respond**: Return `flagId` and the resulting `status` (`dismissed` or `removed`).

### Reference Queries

```sql
-- Latest flag for a target
SELECT flag_id, status, score_at_flag
FROM moderation_flags
WHERE answer_id = ?            -- or question_id = ?
ORDER BY created_at DESC, flag_id DESC
LIMIT 1;

-- Create a flag
INSERT INTO moderation_flags (question_id, answer_id, score_at_flag)
VALUES (?, ?, ?);              -- one of the two ids is NULL

-- Flag queue (answers and questions)
SELECT f.flag_id, f.reason, f.score_at_flag, f.status, f.created_at,
       CASE WHEN f.answer_id IS NULL THEN 'question' ELSE 'answer' END AS target_type,
       q.question_hash, q.title,
       COALESCE(a.content, q.content) AS content,
       CONCAT(u.first_name, ' ', u.last_name) AS author_name,
       CASE WHEN f.answer_id IS NULL
            THEN (SELECT COUNT(*) FROM answers x WHERE x.question_id = q.question_id)
            ELSE 0 END AS answer_count
FROM moderation_flags f
LEFT JOIN answers a ON a.answer_id = f.answer_id
JOIN questions q ON q.question_id = COALESCE(f.question_id, a.question_id)
JOIN users u ON u.user_id = COALESCE(a.user_id, q.user_id)
WHERE f.status = ?
ORDER BY f.created_at DESC
LIMIT ? OFFSET ?;

-- Dismiss
UPDATE moderation_flags
SET status = 'dismissed', reviewed_by = ?, reviewed_at = NOW()
WHERE flag_id = ?;

-- Remove: delete the content (inside a transaction). The flag is deleted by ON DELETE CASCADE.
DELETE FROM answers WHERE answer_id = ?;       -- or:
DELETE FROM questions WHERE question_id = ?;
```

- `currentScore` in the list response can be computed with a subquery on `answer_votes` or `question_votes`, or added in the service after the main query.
- Deleting a question cascades to its answers, their votes, its votes, its `question_vectors` row and its flags. Deleting an answer cascades to its votes and flags, and sets `questions.accepted_answer_id` to `NULL` if it was the accepted answer (when the Accepted Answer task is implemented).

### Git Workflow

```bash
git checkout main
git pull origin main
git checkout -b feature/T-ZZ-downvote-flagging
# Make your changes
git add .
git commit -m "[T-ZZ] Flag heavily downvoted content for admin review"
git push origin feature/T-ZZ-downvote-flagging
```

Replace `T-ZZ` with the task number.

### PR Checklist (include in every PR description)
```markdown
- [ ] Code compiles with no errors (`npm run dev` starts cleanly)
- [ ] Postman tests pass for all endpoints in this task (backend tasks)
- [ ] No console errors in the browser (frontend tasks)
- [ ] All acceptance criteria from the task are met
- [ ] Files match the exact paths listed in the task
```

## 5. Frontend

- **Admin page** at `/admin/moderation`:
  - A table or card list of pending flags (title, content preview, author, score, date).
  - A **Dismiss** and a **Remove** button on each row, calling `PUT /api/admin/flags/:flagId`.
  - Remove the row from the list after a successful response.
  - A status filter (Pending, Dismissed) that sets the `status` query param.
- **Confirmation before removing**: removal cannot be undone, so show a confirm dialog first.
  - For an answer: "This will permanently delete this answer and its votes."
  - For a question: "This will permanently delete this question and its N answers." Use `answerCount` from the list response.
- **Access**: only show the admin link when the logged-in user is an admin. The login response must include the role for this. The backend check (`requireAdmin`) is the real protection. Hiding the link is only for convenience.
- **Non-admin users** who open the page directly receive 403, so show a "You do not have access" message.
- **Optional label**: show a small "Heavily downvoted" badge on content with a very low score.

## 6. Test Cases (Postman)

| # | Scenario | Expected |
|---|----------|----------|
| 1 | Downvote an answer until its score reaches `-5` | A `pending` flag is created with `score_at_flag = -5` |
| 2 | Downvote the same answer again (score `-6`) while the flag is pending | No second flag |
| 3 | Downvote a question to the threshold | A `pending` flag is created for the question |
| 4 | Score stays above the threshold (for example `-4`) | No flag |
| 5 | `GET /api/admin/flags` as admin | 200, list of pending flags |
| 6 | `GET /api/admin/flags` as a normal user | 403, `{ "msg": "Admin access required" }` |
| 7 | `GET /api/admin/flags` with no token | 401, `{ "msg": "Authentication invalid" }` |
| 8 | `PUT` with `action = "dismiss"` | 200, `status = "dismissed"`, content still visible |
| 9 | After dismissal, score drops from `-5` to `-6` | No new flag |
| 10 | After dismissal, score drops to `-10` | A new `pending` flag |
| 11 | `PUT` with `action = "remove"` on an answer | 200, `status = "removed"`, the answer no longer exists, its flag and votes are gone |
| 12 | `PUT` with `action = "remove"` on a question with answers | 200, the question, its answers, votes and `question_vectors` row are gone |
| 13 | Open a removed question by hash | 404 |
| 14 | Remove the accepted answer of a question | The question returns `acceptedAnswerId: null` and `isAnswered: false` |
| 15 | Semantic search and related questions after removing a question | The removed question is not returned |
| 16 | `PUT` on an already resolved (dismissed) flag | 400, `{ "msg": "Flag already resolved" }` |
| 17 | `PUT` with `action = "delete"` | 400, `{ "msg": "action must be dismiss or remove" }` |
| 18 | `PUT` with a non-existent `flagId` (including a flag whose content was removed) | 404, `{ "msg": "Flag not found" }` |
| 19 | Flag creation fails (for example the table is missing) | The vote request still returns 200 |

## 7. Logic Diagrams

### Automatic flagging

```mermaid
flowchart TD
    A["Vote applied (answer or question)"] --> B["Compute new score"]
    B --> C{"Score <= FLAG_SCORE_THRESHOLD?"}
    C -- No --> Z["Done"]
    C -- Yes --> D["Find latest flag for target"]
    D -- "pending" --> Z
    D -- "dismissed" --> E{"Score dropped one more step below score_at_flag?"}
    E -- No --> Z
    E -- Yes --> F["Insert pending flag"]
    D -- "none" --> F
    F --> Z
```

### Admin resolve

```mermaid
flowchart TD
    A["Client Request PUT /api/admin/flags/:flagId"] --> B["authenticateUser"]
    B -- Invalid token --> C["Return 401 Unauthorized"]
    B -- Valid --> D["requireAdmin"]
    D -- Not admin --> E["Return 403 Forbidden"]
    D -- Admin --> F["Validate Inputs"]
    F -- Invalid --> G["Return 400 Bad Request"]
    F -- Valid --> H["Fetch Flag from DB"]
    H -- Not Found --> I["Return 404 Not Found"]
    H -- Found --> J{"Status is pending?"}
    J -- No --> G
    J -- Yes --> K{"Action"}
    K -- dismiss --> L["Set status dismissed, save reviewer and time"]
    K -- remove --> M["Optional log row, then DELETE the question or answer"]
    M --> M2["Cascade removes votes, answers, vectors and the flag"]
    L --> O["Return 200 OK with flagId and status"]
    M2 --> O
```
