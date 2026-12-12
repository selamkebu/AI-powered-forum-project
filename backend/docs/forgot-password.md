# Forgot Password Feature

This feature allows a user to reset a forgotten forum password through a
one-time email link.

## Overview

The forgot-password flow has two public API requests:

1. Request a reset link:

   ```text
   POST /api/auth/forgot-password
   Content-Type: application/json

   {
     "email": "user@example.com"
   }
   ```

2. Use the emailed token to set a new password:

   ```text
   POST /api/auth/reset-password
   Content-Type: application/json

   {
     "token": "<64-character reset token>",
     "password": "new-password"
   }
   ```

The frontend provides:

- A **Forgot password?** option on the login form.
- A password-reset request form at `/auth`.
- A new-password form at `/reset-password?token=<token>`.

## Database setup

The feature uses the `password_reset_tokens` table. Apply the migration before
using the feature:

```text
backend/db/migrations/004_password_reset_tokens.sql
```

For example, from the backend directory:

```powershell
mysql -u <database-user> -p <database-name> < db/migrations/004_password_reset_tokens.sql
```

The table stores:

- A foreign key to `users.user_id`.
- A SHA-256 hash of the reset token.
- The token expiration date.
- The token creation date.

The raw reset token is never stored in the database.

## Backend environment variables

Configure SMTP delivery and the public frontend URL in `backend/.env`:

```env
FRONTEND_URL=http://localhost:5173

SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-user
SMTP_PASSWORD=your-smtp-password
MAIL_FROM=Evangadi Forum <no-reply@example.com>
```

Configuration rules:

- `FRONTEND_URL` must be a valid `http` or `https` URL.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, and `SMTP_PASSWORD` are required.
- `SMTP_PORT` must be a valid port number.
- `SMTP_SECURE=true` is normally used with port `465`.
- Port `587` normally uses `SMTP_SECURE=false` and STARTTLS.
- `MAIL_FROM` is optional and defaults to `SMTP_USER`.
- Never commit real SMTP credentials.

Restart the backend after changing environment variables.

## Forgot-password request flow

1. The frontend validates the email format.
2. The backend validates and normalizes the email.
3. The backend checks whether a matching account exists.
4. If no account exists, the backend returns the same generic success response
   as a valid request.
5. If an account exists, the backend:
   - Generates a random 32-byte reset token.
   - Stores only its SHA-256 hash.
   - Deletes any previous reset token for that user.
   - Inserts a token that expires after 60 minutes.
   - Builds a reset URL such as:

     ```text
     http://localhost:5173/reset-password?token=<raw-token>
     ```

   - Sends the reset link by email.

The forgot-password endpoint returns immediately after starting email delivery.
If SMTP delivery fails, the backend logs the failure and removes the stored
token so it cannot be used.

## Reset-password flow

1. The frontend reads the `token` query parameter from `/reset-password`.
2. The user enters a new password and confirmation password.
3. The frontend requires:
   - A password of at least 6 characters.
   - Matching password and confirmation values.
4. The backend validates:
   - A 64-character hexadecimal token.
   - A password of at least 6 characters.
5. The backend hashes the raw token with SHA-256.
6. A database transaction locks and checks a matching token that has not expired.
7. The user's password hash is updated.
8. All reset tokens for that user are deleted.
9. The transaction is committed.

The reset link is single-use. Reusing it after a successful reset returns an
invalid-or-expired message.

## API responses

### Forgot-password request

The response is intentionally generic for both existing and nonexistent
accounts:

```json
{
  "success": true,
  "message": "If an account exists for that email, a password reset link has been sent."
}
```

This prevents an attacker from discovering which email addresses are
registered.

### Successful password reset

```json
{
  "success": true,
  "message": "Your password has been reset successfully."
}
```

### Invalid or expired reset link

```json
{
  "success": false,
  "message": "This password reset link is invalid or expired."
}
```

## Validation and error behavior

The forgot-password endpoint requires a valid email address.

The reset-password endpoint requires:

- `token` to be a 64-character hexadecimal string.
- `password` to be a string with at least 6 characters.

Possible status codes include:

- `400` — invalid email, token, or password.
- `503` — SMTP or frontend URL configuration is missing or invalid.
- `500` — an unexpected database or server error occurred.

The frontend displays backend error messages and keeps the user on the relevant
form.

## Security behavior

- Reset tokens are random and 256 bits long.
- Only SHA-256 token hashes are stored in the database.
- Tokens expire after 60 minutes.
- A new request removes prior tokens for the same user.
- A successful reset removes all reset tokens for that user.
- The password is hashed with bcrypt before storage.
- The database update and token deletion occur in one transaction.
- The forgot-password response does not disclose account existence.
- Reset links are delivered only to the normalized account email.

## Troubleshooting

### No reset email arrives

- Confirm the backend SMTP variables are configured.
- Verify that `SMTP_USER` and `SMTP_PASSWORD` are valid.
- Check backend logs for SMTP delivery errors.
- Confirm the SMTP host and port are reachable.
- For port `587`, use `SMTP_SECURE=false`.
- For port `465`, use `SMTP_SECURE=true`.

### The reset link opens but reports invalid or expired

- Confirm the link was opened within 60 minutes.
- Confirm the token was not already used.
- Confirm a newer reset request was not made for the same account.
- Verify that `password_reset_tokens` exists and contains the token hash.

### The reset link is generated for the wrong frontend URL

Set `FRONTEND_URL` to the public frontend origin, for example:

```env
FRONTEND_URL=https://forum.example.com
```

The backend appends `/reset-password?token=<token>` to this URL.

### The backend reports password reset email is not configured

Check that all required SMTP values exist and that `FRONTEND_URL` is a valid
`http` or `https` URL. Restart the backend after updating `.env`.
