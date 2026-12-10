/**
 * Avatar URL and initials helpers for Profile, Sidebar, and Navbar components.
 */

const getApiBaseUrl = () =>
  (import.meta.env.VITE_API_BASE_URL || "http://localhost:3777").replace(
    /\/+$/,
    "",
  );

/**
 * Resolves a stored/API avatar path (such as `/api/users/1/avatar?v=123`) into a
 * full URL targeting the configured backend origin, preserving absolute/data URLs.
 *
 * @param {string|null|undefined} avatarPath
 * @returns {string|null}
 */
export function resolveAvatarUrl(avatarPath) {
  if (!avatarPath || typeof avatarPath !== "string") {
    return null;
  }

  const trimmed = avatarPath.trim();
  if (!trimmed) {
    return null;
  }

  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }

  const baseUrl = getApiBaseUrl();
  const normalizedPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${baseUrl}${normalizedPath}`;
}

/**
 * Computes 1-2 uppercase initials for a user when no profile image is set.
 *
 * @param {{ firstName?: string, lastName?: string, email?: string }|null|undefined} user
 * @returns {string}
 */
export function getUserInitials(user) {
  const first = user?.firstName?.trim()?.[0] || "";
  const last = user?.lastName?.trim()?.[0] || "";
  const combined = `${first}${last}`.toUpperCase();

  if (combined) {
    return combined;
  }

  const emailInitial = user?.email?.trim()?.[0]?.toUpperCase();
  return emailInitial || "U";
}
