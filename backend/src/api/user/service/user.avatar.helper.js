/**
 * Shared avatar URL formatting helper used by both `auth.service.js` (login response)
 * and `user.service.js` (profile & avatar endpoints) so user DTOs always stay consistent.
 *
 * Storing a relative path like `<userId>/<timestamp>-<hex>.<ext>` in MySQL `users.avatar_url`
 * rather than a hardcoded host URL ensures uploaded avatars work across both localhost
 * and production environments.
 */

/**
 * Converts a database `avatar_url` value into a public avatar API path with a
 * timestamp query parameter (`?v=<timestamp>`) for browser cache-busting.
 *
 * @param {number|string} userId - Owner's `user_id` used to build `/api/users/:userId/avatar`.
 * @param {string|null|undefined} storedAvatarPath - Stored DB path (e.g. `"1/1765000000000-abc.png"`),
 *   an external `http(s)://` URL, or `null` when the user has no custom avatar.
 * @returns {string|null} Public avatar endpoint path (or external URL), or `null` if unset.
 */
export const buildAvatarEndpointPath = (userId, storedAvatarPath) => {
  // Treat missing userId, null, or whitespace-only DB values as "no avatar" so UI falls back to initials.
  if (!storedAvatarPath || !userId) {
    return null;
  }

  const trimmed = String(storedAvatarPath).trim();
  if (!trimmed) {
    return null;
  }

  // Pass through full URLs (e.g. OAuth/seed avatars) or already-formatted API paths unchanged.
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("/api/")
  ) {
    return trimmed;
  }

  // Extract the leading `<timestamp>-` written by `user.upload.config.js` so each new
  // upload produces a distinct `?v=` URL and bypasses stale browser image caches.
  const fileName = trimmed.split("/").pop() || "";
  const match = /^(\d+)-/.exec(fileName);
  return match
    ? `/api/users/${userId}/avatar?v=${match[1]}`
    : `/api/users/${userId}/avatar`;
};
