# Task: Answer Voting

**Endpoint**: `POST /api/answers/:answerId/vote`

## 1. API Documentation

### 1.1 Cast, Switch or Remove a Vote

- **Method**: `POST`
- **URL**: `/api/answers/:answerId/vote`
- **Access**: Protected (Requires Bearer Token)
- **Path Params**: `answerId` (positive integer)
- **Content-Type**: `application/json`
- **Request Body**:
  ```json
  {
    "value": 1
  }
  ```
  - `value` must be `1` (upvote) or `-1` (downvote).
- **Behavior**:
  - No previous vote from this user: the vote is created.
  - Previous vote has the **same** value: the vote is removed (toggle off). Tapping the same thumb a second time cancels the first tap: a like adds `+1`, and tapping 👍 again takes that `+1` back off, so the user's vote returns to neutral (`0`). The same applies to 👎 with `-1`.
  - Previous vote has the **opposite** value: the vote is switched (a like becomes a dislike, or the reverse).
- **Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Vote recorded",
    "data": {
      "answerId": 52,
      "upvotes": 10,
      "downvotes": 2,
      "score": 8,
      "userVote": 1
    }
  }
  ```
  - `upvotes` is the number of likes (votes with value `1`) on the answer.
  - `downvotes` is the number of dislikes (votes with value `-1`) on the answer.
  - `score` is the sum of all votes (`upvotes - downvotes`). It is not displayed, but is kept for sorting.
  - `userVote` is `1`, `-1`, or `0` (no vote) for the current user after the action.
- **Error Responses** (all errors use the shape `{ "msg": "..." }`):
  | Status | Reason | Example `msg` |
  |--------|--------|---------------|
  | 400 | `answerId` invalid or `value` not `1` / `-1` | `value must be 1 or -1` |
  | 401 | Missing or invalid token | `Authentication invalid` |
  | 403 | User tried to vote on their own answer | `You cannot vote on your own answer` |
  | 404 | Answer not found | `Answer not found` |

### 1.2 Answers List (updated)

The existing endpoint that returns the answers of a question must now include vote data and sort by score.

- **Each answer object gains**:
  ```json
  {
    "answerId": 52,
    "content": "...",
    "upvotes": 10,
    "downvotes": 2,
    "score": 8,
    "userVote": 1
  }
  ```
  - `userVote` is `0` for guests or users who have not voted.
- **Sort order**: `score DESC`, then `created_at ASC`.

## 2. Database

Add a new table to `schema.sql` (after the `answers` table), following the existing conventions:

```sql
-- -----------------------------------------------------------------------------
-- Answer Votes Table
-- Stores one upvote (1) or downvote (-1) per user per answer.
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS `answer_votes`;
CREATE TABLE `answer_votes` (
    `vote_id` INT AUTO_INCREMENT PRIMARY KEY,
    `answer_id` INT NOT NULL,
    `user_id` INT NOT NULL,
    `value` TINYINT NOT NULL, -- 1 = upvote, -1 = downvote
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CHECK (`value` IN (-1, 1)),

    FOREIGN KEY (`answer_id`) REFERENCES `answers`(`answer_id`) ON DELETE CASCADE,
    FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE CASCADE,

    UNIQUE KEY `uniq_answer_votes_user_answer` (`user_id`, `answer_id`),
    INDEX `idx_answer_votes_answer_id` (`answer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

- The `UNIQUE` key guarantees one vote per user per answer. A duplicate insert raises `ER_DUP_ENTRY`, which `error-handler.js` already maps to a 400.
- `ON DELETE CASCADE` removes votes automatically when an answer or user is deleted.
- `CHECK` constraints are enforced on MySQL 8.0.16 and later (the schema already relies on them).
- Answers are identified by the integer `answer_id` (they have no hash like `question_hash`), so the route uses `:answerId`.
- If the table is added to an existing database, run only the `CREATE TABLE` statement (without `DROP TABLE`) to avoid losing data.

## 3. Instructions

1. Add the `answer_votes` table to `schema.sql` and run it on the database (Section 2).
2. Add `ForbiddenError` (403) to `utils/errors/index.js`:
   ```js
   export class ForbiddenError extends CustomAPIError {
     constructor(message) {
       super(message);
       this.statusCode = StatusCodes.FORBIDDEN; // 403
     }
   }
   ```
   No change is needed in `error-handler.js`; it already reads `err.statusCode`.
3. Validate `answerId` and `value` in `answer.validation.js` using `express-validator`:
   ```js
   import { param, body } from 'express-validator';

   export const voteValidation = [
     param('answerId').isInt({ min: 1 }).withMessage('answerId must be a positive integer'),
     body('value').isIn([1, -1]).withMessage('value must be 1 or -1'),
   ];
   ```
4. Implement `voteOnAnswerController` in `answer.controller.js`. Read the user id from `req.user.id` (set by `authenticateUser`), never from the request body.
5. In `answer.service.js`, write `voteOnAnswerService`:
   - Fetch the answer by `answerId` and throw `NotFoundError` if missing.
   - Throw `ForbiddenError` if `answer.user_id` equals `req.user.id`.
   - Look up the existing vote for this user and answer.
   - Create, switch or remove the vote according to Section 1.1.
   - Return the new `upvotes`, `downvotes`, `score` and `userVote`.
6. Register the route in `answer.routes.js`:
   ```js
   router.post(
     '/:answerId/vote',
     authenticateUser,
     voteValidation,
     validationErrorHandler,
     voteOnAnswerController
   );
   ```
7. Update the existing get-answers query to return `upvotes`, `downvotes`, `score` and `userVote` and sort by score (Section 1.2).
8. Frontend: add thumbs up / thumbs down buttons with like and dislike counts to the answer component (Section 5).

> Errors thrown inside async controllers must reach `errorHandler`. Use `express-async-errors` or wrap the controller in `try/catch` and call `next(err)`, as the other controllers do.

> File names and paths above follow the existing task convention. Adjust them if your folders differ.

## 4. Logic & Git Instructions

### Logic Steps

1. **Validate Inputs**: `answerId` must be a positive integer. `value` must be `1` or `-1`. `validationErrorHandler` throws `BadRequestError` (400) otherwise.
2. **Authenticate**: `authenticateUser` verifies the Bearer token and sets `req.user.id`. Throws `UnauthenticatedError` (401) if invalid. Never trust a user id sent in the body.
3. **Lookup Answer**: Fetch the answer. Throw `NotFoundError` (404) if not found.
4. **Block Self-Vote**: If the answer's author is the current user, throw `ForbiddenError` (403).
5. **Lookup Existing Vote**: Query `answer_votes` by `user_id` and `answer_id`.
6. **Apply Vote**:
   - No existing vote: `INSERT` a new row.
   - Existing vote with the same `value`: `DELETE` the row.
   - Existing vote with a different `value`: `UPDATE` the row to the new value.
7. **Compute Counts**: Count likes and dislikes and sum the score with one query (see *Counts* in the reference queries).
8. **Respond**: Return `answerId`, `upvotes`, `downvotes`, `score` and the user's resulting `userVote`.

### Reference Queries

```sql
-- Answer lookup (includes the author for the self-vote check)
SELECT answer_id, user_id FROM answers WHERE answer_id = ?;

-- Existing vote
SELECT vote_id, value FROM answer_votes WHERE user_id = ? AND answer_id = ?;

-- Create
INSERT INTO answer_votes (answer_id, user_id, value) VALUES (?, ?, ?);

-- Switch
UPDATE answer_votes SET value = ? WHERE vote_id = ?;

-- Remove
DELETE FROM answer_votes WHERE vote_id = ?;

-- Counts (likes, dislikes, score)
SELECT COALESCE(SUM(value = 1), 0)  AS upvotes,
       COALESCE(SUM(value = -1), 0) AS downvotes,
       COALESCE(SUM(value), 0)      AS score
FROM answer_votes WHERE answer_id = ?;

-- Answers of a question with likes, dislikes, score and the current user's vote, sorted
SELECT a.*,
       COALESCE(SUM(v.value = 1), 0)  AS upvotes,
       COALESCE(SUM(v.value = -1), 0) AS downvotes,
       COALESCE(SUM(v.value), 0) AS score,
       COALESCE(MAX(CASE WHEN v.user_id = ? THEN v.value END), 0) AS userVote
FROM answers a
LEFT JOIN answer_votes v ON v.answer_id = a.answer_id
WHERE a.question_id = ?
GROUP BY a.answer_id
ORDER BY score DESC, a.created_at ASC;
```

For guests (no token), pass `0` as the user id so `userVote` is `0`. Keep any extra joins your existing answers query already has (for example `users` for the author name).

### Git Workflow

```bash
git checkout main
git pull origin main
git checkout -b feature/T-XX-answer-voting
# Make your changes
git add .
git commit -m "[T-XX] Implement answer voting"
git push origin feature/T-XX-answer-voting
```

Replace `T-XX` with the task number.

### PR Checklist (include in every PR description)
```markdown
- [ ] Code compiles with no errors (`npm run dev` starts cleanly)
- [ ] Postman tests pass for all endpoints in this task (backend tasks)
- [ ] No console errors in the browser (frontend tasks)
- [ ] All acceptance criteria from the task are met
- [ ] Files match the exact paths listed in the task
```

## 5. Frontend

- Use **thumbs up** (👍) and **thumbs down** (👎) icons instead of arrows, on each answer.
  - With `react-icons`: `import { FaRegThumbsUp, FaThumbsUp, FaRegThumbsDown, FaThumbsDown } from 'react-icons/fa';`
  - Show the outline icon when not selected and the filled icon when selected.
- Show the **number of likes** (`upvotes`) right next to the thumbs up, and the **number of dislikes** (`downvotes`) right next to the thumbs down. Do not display the net `score`.
  ```
  👍 10    👎 2
  ```
- Highlight the thumb matching `userVote` (`1` = thumbs up active, `-1` = thumbs down active, `0` = neither).
- On click, call `POST /api/answers/:answerId/vote` with the Bearer token: thumbs up sends `{ "value": 1 }`, thumbs down sends `{ "value": -1 }`.
- **Toggle behaviour** (handled by the backend, no extra request needed):
  | Current `userVote` | User taps | Result |
  |---|---|---|
  | `0` | 👍 | like added: `upvotes` +1, `userVote` = 1 |
  | `1` | 👍 again | like removed: `upvotes` -1, `userVote` = 0 (neutral) |
  | `0` | 👎 | dislike added: `downvotes` +1, `userVote` = -1 |
  | `-1` | 👎 again | dislike removed: `downvotes` -1, `userVote` = 0 (neutral) |
  | `1` | 👎 | switched: `upvotes` -1, `downvotes` +1, `userVote` = -1 |
  | `-1` | 👍 | switched: `downvotes` -1, `upvotes` +1, `userVote` = 1 |
- Update the displayed `upvotes`, `downvotes` and `userVote` from the response. Do not recalculate locally.
- Disable the buttons while a request is in progress so a double tap does not send two votes.
- Hide or disable the buttons when:
  - the user is not logged in (clicking prompts login), or
  - the answer belongs to the current user (the counts are still shown).
- Show a short error message if the request fails.

## 6. Test Cases (Postman)

| # | Scenario | Expected |
|---|----------|----------|
| 1 | Like (`value: 1`) an answer written by another user | 200, `upvotes` +1, `userVote` = 1 |
| 2 | Send the same like again | 200, `upvotes` back to previous value, `userVote` = 0 |
| 3 | Dislike (`value: -1`) an answer, then send `-1` again | 200, `downvotes` +1 then back, `userVote` = 0 |
| 4 | Like, then send `-1` | 200, `upvotes` -1, `downvotes` +1, `userVote` = -1, score changes by 2 |
| 5 | Two different users like the same answer | `upvotes` = 2, `score` = 2 |
| 6 | One user likes, another dislikes | `upvotes` = 1, `downvotes` = 1, `score` = 0 |
| 7 | Vote on your own answer | 403, `{ "msg": "You cannot vote on your own answer" }` |
| 8 | Vote on a non-existent answer | 404, `{ "msg": "Answer not found" }` |
| 9 | `value` = `5` or missing | 400, `{ "msg": "value must be 1 or -1" }` |
| 10 | No Authorization header | 401, `{ "msg": "Authentication invalid" }` |
| 11 | Get answers after voting | Each answer has correct `upvotes`, `downvotes`, `userVote`; sorted by `score` descending |

## 7. Logic Diagram

```mermaid
flowchart TD
    A["Client Request POST /api/answers/:answerId/vote"] --> A2["authenticateUser"]
    A2 -- Invalid token --> A3["Return 401 Unauthorized"]
    A2 -- Valid --> B["Validate Inputs"]
    B -- Invalid --> C["Return 400 Bad Request"]
    B -- Valid --> D["Fetch Answer from DB"]
    D -- Not Found --> E["Return 404 Not Found"]
    D -- Found --> F{"Own answer?"}
    F -- Yes --> G["Return 403 Forbidden"]
    F -- No --> H["Lookup Existing Vote"]
    H -- None --> I["Insert Vote"]
    H -- Same value --> J["Delete Vote"]
    H -- Different value --> K["Update Vote"]
    I --> L["Compute Likes, Dislikes and Score"]
    J --> L
    K --> L
    L --> M["Return 200 OK with upvotes, downvotes, score and userVote"]
```
