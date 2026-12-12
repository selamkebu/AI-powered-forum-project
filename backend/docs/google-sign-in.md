# Sign in with Google

This feature allows users to authenticate through Google Identity Services and
receive the forum's normal application JWT.

## Overview

The login page displays Google's official sign-in button when
`VITE_GOOGLE_CLIENT_ID` is configured. Google returns a signed ID token to the
browser, which the frontend sends to the backend:

```text
POST /api/auth/google
Content-Type: application/json

{
  "credential": "<Google ID token>"
}
```

The backend verifies the token with Google's OAuth library, checks that the
audience matches the configured client ID, and requires a verified email
address. It then:

1. Finds an existing forum user by normalized email address.
2. Creates a forum user when no matching account exists.
3. Generates the forum's application JWT.
4. Returns the same user and token shape used by password login.

The frontend stores the returned token and user in `localStorage`, updates the
authentication context, and redirects to the originally requested page or to
`/dashboard`.

## Google Cloud setup

1. Create or select a project in Google Cloud Console.
2. Configure the OAuth consent screen.
3. Create an **OAuth 2.0 Client ID** with application type **Web application**.
4. Add each frontend origin to **Authorized JavaScript origins**, for example:

   ```text
   http://localhost:5173
   https://forum.example.com
   ```

5. Copy the generated client ID into both frontend and backend environment
   files. The values must be identical.

Do not add a backend callback URL. This implementation uses Google Identity
Services' ID-token flow, so the browser sends the credential directly to the
forum backend.

## Environment configuration

Frontend:

```env
VITE_API_BASE_URL=http://localhost:3777
VITE_GOOGLE_CLIENT_ID=<your-google-web-client-id>
```

Backend:

```env
GOOGLE_CLIENT_ID=<your-google-web-client-id>
JWT_SECRET=<your-existing-jwt-secret>
JWT_EXPIRES_IN=1d
```

Use `frontend/.env.example` and `backend/.env.example` as templates. Never
commit real credentials or client secrets. This flow requires only the OAuth
web client ID; it does not require a Google client secret.

Restart both development servers after changing environment variables.

## Account behavior

- Email addresses are trimmed and converted to lowercase.
- A matching existing account is authenticated by email.
- A new account receives the Google profile name and profile picture.
- New Google users receive an unusable random password hash because the
  existing `users.password_hash` column is required.
- Google-authenticated users can continue using the forum with the application
  JWT.
- Existing password users are not automatically assigned a Google provider
  identifier. They are linked by the verified Google email address.

No database migration is required. The feature uses the existing `users`
table and stores Google profile pictures in the existing `avatar_url` column.

## API response

Successful response:

```json
{
  "success": true,
  "message": "Google sign-in successful.",
  "user": {
    "id": 42,
    "firstName": "Ada",
    "lastName": "Lovelace",
    "email": "ada@example.com",
    "role": "user",
    "avatar": "https://example.com/profile.jpg"
  },
  "token": "<forum JWT>"
}
```

The frontend uses `user` and `token` exactly like the password login response.

## Error behavior

- `400` — the request does not contain a string credential.
- `401` — the Google token is invalid, its audience does not match, or the
  Google email is not verified.
- `503` — `GOOGLE_CLIENT_ID` is missing on the backend.
- Other database or server errors pass through the normal backend error
  handler.

Google sign-in failures are displayed in the authentication form and do not
clear a previously authenticated session.

## Security notes

- The backend verifies every Google ID token. The frontend does not authorize
  users by itself.
- Verification checks the configured OAuth audience.
- Only Google accounts with `email_verified === true` are accepted.
- The backend issues a forum JWT after verification.
- The browser-facing client ID is not a secret.
- The implementation does not accept Google access tokens as credentials.

## Troubleshooting

### Google button does not appear

- Confirm `VITE_GOOGLE_CLIENT_ID` is set in `frontend/.env`.
- Restart the Vite development server after changing `.env`.
- Check the browser console for a failure to load
  `https://accounts.google.com/gsi/client`.

### Google sign-in returns `503`

- Confirm `GOOGLE_CLIENT_ID` is set in `backend/.env`.
- Restart the backend server after changing `.env`.
- Ensure the backend and frontend client IDs are identical.

### Google sign-in returns `401`

- Confirm the frontend origin is listed in Authorized JavaScript origins.
- Verify that the OAuth client is a Web application client.
- Ensure the request is using the current Google ID token and not an access
  token.

### Existing account is not linked

The account lookup is email-based. The Google email must match the existing
forum email after trimming and lowercasing. Google must also report that email
as verified.
