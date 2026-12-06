# Task: Question Voting

**Endpoint**: `POST /api/questions/:questionHash/vote`

> This task follows the Answer Voting task. It reuses `ForbiddenError` (added there) and the same vote logic (create, switch, remove). Complete the answer voting task first.

## 1. API Documentation

### 1.1 Cast, Switch or Remove a Vote

- **Method**: `POST`
- **URL**: `/api/questions/:questionHash/vote`
- **Access**: Protected (Requires Bearer Token)
- **Path Params**: `questionHash` (16-char hex)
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
      "questionHash": "a1b2c3d4e5f60718",
      "upvotes": 14,
      "downvotes": 2,
      "score": 12,
      "userVote": 1
    }
  }
  ```
  - `upvotes` is the number of likes (votes with value `1`) on the question.
  - `downvotes` is the number of dislikes (votes with value `-1`) on the question.
  - `score` is the sum of all votes (`upvotes - downvotes`). It is not displayed, but is kept for an optional sort-by-votes later.
  - `userVote` is `1`, `-1`, or `0` (no vote) for the current user after the action.
- **Error Responses** (all errors use the shape `{ "msg": "..." }`):
  | Status | Reason | Example `msg` |
  |--------|--------|---------------|
  | 400 | `questionHash` not a 16-char hex string or `value` not `1` / `-1` | `value must be 1 or -1` |
  | 401 | Missing or invalid token | `Authentication invalid` |
  | 403 | User tried to vote on their own question | `You cannot vote on your own question` |
  | 404 | Question not found | `Question not found` |

### 1.2 Questions Endpoints (updated)

Both the questions list endpoint and the single question endpoint must now include vote data.

- **Each question object gains**:
  ```json
  {
    "questionHash": "a1b2c3d4e5f60718",
    "title": "...",
    "upvotes": 14,
    "downvotes": 2,
    "score": 12,
    "userVote": 1
  }
  ```
  - `userVote` is `0` for guests or users who have not voted.
- **Sort order**: unchanged (newest first, `created_at DESC`). Sorting by votes can be added later with an optional query parameter.

## 2. Database

Add a new table to `schema.sql` (after the `questions` table), following the existing conventions:

```sql
-- -----------------------------------------------------------------------------
-- Question Votes Table
-- Stores one upvote (1) or downvote (-1) per user per question.
-- -----------------------------------------------------------------------------
DROP TABLE IF EXISTS `question_votes`;
CREATE TABLE `question_votes` (
    `vote_id` INT AUTO_INCREMENT PRIMARY KEY,
    `question_id` INT NOT NULL,
    `user_id` INT NOT NULL,
    `value` TINYINT NOT NULL, -- 1 = upvote, -1 = downvote
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CHECK (`value` IN (-1, 1)),

    FOREIGN KEY (`question_id`) REFERENCES `questions`(`question_id`) ON DELETE CASCADE,
    FOREIGN KEY (`user_id`) REFERENCES `users`(`user_id`) ON DELETE CASCADE,

    UNIQUE KEY `uniq_question_votes_user_question` (`user_id`, `question_id`),
    INDEX `idx_question_votes_question_id` (`question_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
```

- Votes for questions live in their own table so each one has a real foreign key. Do not reuse `answer_votes`.
- The `UNIQUE` key guarantees one vote per user per question. A duplicate insert raises `ER_DUP_ENTRY`, which `error-handler.js` already maps to a 400.
- `ON DELETE CASCADE` removes votes automatically when a question or user is deleted.
- If the table is added to an existing database, run only the `CREATE TABLE` statement (without `DROP TABLE`) to avoid losing data.

## 3. Instructions

1. Add the `question_votes` table to `schema.sql` and run it on the database (Section 2).
2. Validate `questionHash` and `value` in `question.validation.js`:
   ```js
   import { param, body } from 'express-validator';

   export const voteQuestionValidation = [
     param('questionHash')
       .isHexadecimal()
       .isLength({ min: 16, max: 16 })
       .withMessage('questionHash must be a 16-character hex string'),
     body('value').isIn([1, -1]).withMessage('value must be 1 or -1'),
   ];
   ```
3. Implement `voteOnQuestionController` in `question.controller.js`. Read the user id from `req.user.id` (set by `authenticateUser`), never from the request body.
4. In `question.service.js`, write `voteOnQuestionService`:
   - Fetch the question by `questionHash` and throw `NotFoundError` if missing.
   - Throw `ForbiddenError` if `question.user_id` equals `req.user.id`.
   - Look up the existing vote for this user and question.
   - Create, switch or remove the vote according to Section 1.1.
   - Return the `questionHash`, the new `upvotes`, `downvotes`, `score` and `userVote`.
5. Register the route in `question.routes.js`:
   ```js
   router.post(
     '/:questionHash/vote',
     authenticateUser,
     voteQuestionValidation,
     validationErrorHandler,
     voteOnQuestionController
   );
   ```
6. Update the questions list query and the single question query to return `upvotes`, `downvotes`, `score` and `userVote` (Section 1.2).
7. Frontend: add thumbs up / thumbs down buttons with like and dislike counts to the question card and the question detail page (Section 5).

> File names and paths above follow the existing task convention. Adjust them if your folders differ.
> The create / switch / remove logic is identical to answer voting. If you extracted a shared helper in that task, reuse it here.
> Errors thrown inside async controllers must reach `errorHandler`. Use `express-async-errors` or wrap the controller in `try/catch` and call `next(err)`, as the other controllers do.

## 4. Logic & Git Instructions

### Logic Steps

1. **Validate Inputs**: `questionHash` must be a 16-character hex string. `value` must be `1` or `-1`. `validationErrorHandler` throws `BadRequestError` (400) otherwise.
2. **Authenticate**: `authenticateUser` verifies the Bearer token and sets `req.user.id`. Throws `UnauthenticatedError` (401) if invalid. Never trust a user id sent in the body.
3. **Lookup Question**: Find the question by `question_hash`. Throw `NotFoundError` (404) if not found.
4. **Block Self-Vote**: If the question's author is the current user, throw `ForbiddenError` (403).
5. **Lookup Existing Vote**: Query `question_votes` by `user_id` and `question_id`.
6. **Apply Vote**:
   - No existing vote: `INSERT` a new row.
   - Existing vote with the same `value`: `DELETE` the row.
   - Existing vote with a different `value`: `UPDATE` the row to the new value.
7. **Compute Counts**: Count likes and dislikes and sum the score with one query (see *Counts* in the reference queries).
8. **Respond**: Return `questionHash`, `upvotes`, `downvotes`, `score` and the user's resulting `userVote`.

### Reference Queries

```sql
-- Question lookup (includes the author for the self-vote check)
SELECT question_id, user_id FROM questions WHERE question_hash = ?;

-- Existing vote
SELECT vote_id, value FROM question_votes WHERE user_id = ? AND question_id = ?;

-- Create
INSERT INTO question_votes (question_id, user_id, value) VALUES (?, ?, ?);

-- Switch
UPDATE question_votes SET value = ? WHERE vote_id = ?;

-- Remove
DELETE FROM question_votes WHERE vote_id = ?;

-- Counts (likes, dislikes, score)
SELECT COALESCE(SUM(value = 1), 0)  AS upvotes,
       COALESCE(SUM(value = -1), 0) AS downvotes,
       COALESCE(SUM(value), 0)      AS score
FROM question_votes WHERE question_id = ?;

-- Questions with likes, dislikes, score and the current user's vote (list and detail)
SELECT q.*,
       COALESCE((SELECT SUM(v.value = 1) FROM question_votes v
                 WHERE v.question_id = q.question_id), 0) AS upvotes,
       COALESCE((SELECT SUM(v.value = -1) FROM question_votes v
                 WHERE v.question_id = q.question_id), 0) AS downvotes,
       COALESCE((SELECT SUM(v.value) FROM question_votes v
                 WHERE v.question_id = q.question_id), 0) AS score,
       COALESCE((SELECT v.value FROM question_votes v
                 WHERE v.question_id = q.question_id AND v.user_id = ?), 0) AS userVote
FROM questions q
ORDER BY q.created_at DESC;
```

- For guests (no token), pass `0` as the user id so `userVote` is `0`.
- The counts, score and `userVote` are calculated with subqueries on purpose. If the existing list query also joins `answers` (for an answer count) or `users` (for the author name), a plain `LEFT JOIN` on votes would multiply rows and inflate the score. Subqueries avoid this.
- Keep any filters, search conditions and pagination (`WHERE`, `LIMIT`, `OFFSET`) that the existing queries already have.

### Git Workflow

```bash
git checkout main
git pull origin main
git checkout -b feature/T-YY-question-voting
# Make your changes
git add .
git commit -m "[T-YY] Implement question voting"
git push origin feature/T-YY-question-voting
```

Replace `T-YY` with the task number.

### PR Checklist (include in every PR description)
```markdown
- [ ] Code compiles with no errors (`npm run dev` starts cleanly)
- [ ] Postman tests pass for all endpoints in this task (backend tasks)
- [ ] No console errors in the browser (frontend tasks)
- [ ] All acceptance criteria from the task are met
- [ ] Files match the exact paths listed in the task
```

## 5. Frontend

- Use **thumbs up** (👍) and **thumbs down** (👎) icons instead of arrows, on each question card in the list and on the question detail page.
  - With `react-icons`: `import { FaRegThumbsUp, FaThumbsUp, FaRegThumbsDown, FaThumbsDown } from 'react-icons/fa';`
  - Show the outline icon when not selected and the filled icon when selected.
- Show the **number of likes** (`upvotes`) right next to the thumbs up, and the **number of dislikes** (`downvotes`) right next to the thumbs down. Do not display the net `score`.
  ```
  👍 10    👎 2
  ```
- Highlight the thumb matching `userVote` (`1` = thumbs up active, `-1` = thumbs down active, `0` = neither).
- On click, call `POST /api/questions/:questionHash/vote` with the Bearer token: thumbs up sends `{ "value": 1 }`, thumbs down sends `{ "value": -1 }`.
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
  - the question belongs to the current user (the counts are still shown).
- Stop click propagation on the vote buttons, so clicking a thumb on a question card does not also open the question detail page.
- Show a short error message if the request fails.

## 6. Test Cases (Postman)

| # | Scenario | Expected |
|---|----------|----------|
| 1 | Like (`value: 1`) a question written by another user | 200, `upvotes` +1, `userVote` = 1 |
| 2 | Send the same like again | 200, `upvotes` back to previous value, `userVote` = 0 |
| 3 | Dislike (`value: -1`) a question, then send `-1` again | 200, `downvotes` +1 then back, `userVote` = 0 |
| 4 | Like, then send `-1` | 200, `upvotes` -1, `downvotes` +1, `userVote` = -1, score changes by 2 |
| 5 | Two different users like the same question | `upvotes` = 2, `score` = 2 |
| 6 | One user likes, another dislikes | `upvotes` = 1, `downvotes` = 1, `score` = 0 |
| 7 | Vote on your own question | 403, `{ "msg": "You cannot vote on your own question" }` |
| 8 | Vote with a hash that does not exist (valid 16-char hex) | 404, `{ "msg": "Question not found" }` |
| 9 | `questionHash` not 16-char hex | 400, `{ "msg": "questionHash must be a 16-character hex string" }` |
| 10 | `value` = `5` or missing | 400, `{ "msg": "value must be 1 or -1" }` |
| 11 | No Authorization header | 401, `{ "msg": "Authentication invalid" }` |
| 12 | Get the questions list after voting | `upvotes`, `downvotes` and `userVote` correct per user, order still newest first |
| 13 | Question with several answers | `upvotes` / `downvotes` not inflated by the number of answers |
| 14 | Delete a question that has votes | Its `question_votes` rows are removed |

## 7. Logic Diagram

```mermaid
flowchart TD
    A["Client Request POST /api/questions/:questionHash/vote"] --> A2["authenticateUser"]
    A2 -- Invalid token --> A3["Return 401 Unauthorized"]
    A2 -- Valid --> B["Validate Inputs"]
    B -- Invalid --> C["Return 400 Bad Request"]
    B -- Valid --> D["Fetch Question by Hash"]
    D -- Not Found --> E["Return 404 Not Found"]
    D -- Found --> F{"Own question?"}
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
