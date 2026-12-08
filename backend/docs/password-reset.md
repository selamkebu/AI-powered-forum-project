# Password reset

The public auth endpoints support requesting a reset link and setting a new password:

- `POST /api/auth/forgot-password` with `{ "email": "..." }`
- `POST /api/auth/reset-password` with `{ "token": "...", "password": "..." }`

Apply `db/migrations/004_password_reset_tokens.sql` to an existing database before enabling the flow. Fresh databases created from `db/schema.sql` already include the token table.

Configure SMTP and the public frontend origin in the backend environment:

```env
FRONTEND_URL=https://your-forum.example
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-smtp-user
SMTP_PASSWORD=your-smtp-password
MAIL_FROM=Evangadi Forum <no-reply@your-forum.example>
```

Use `SMTP_SECURE=true` with port `465`; port `587` normally uses `false` and STARTTLS. `MAIL_FROM` is optional and defaults to `SMTP_USER`. Never commit real SMTP credentials.

Reset tokens are random, stored only as SHA-256 hashes, expire after one hour, and are invalidated after use. A new reset request replaces any earlier tokens for that account. The request endpoint returns the same message whether or not an account exists, to avoid disclosing registered email addresses. If delivery fails, the server logs the failure and removes the undelivered token.
