import { apiClient } from "../core/api.client.js";

/**
 * Extracts a user-friendly error message from Axios responses matching
 * the backend `{ msg }` error contract.
 *
 * @param {unknown} error
 * @param {string} fallbackMessage
 * @returns {Error}
 */
function buildUserServiceError(error, fallbackMessage) {
  if (!error?.response) {
    if (error?.code === "ECONNABORTED") {
      return new Error("Request timed out. Please try again.");
    }
    return new Error(
      "Unable to connect to server. Please check your internet connection.",
    );
  }

  const backendMessage =
    error.response.data?.msg || error.response.data?.message;
  return new Error(backendMessage || fallbackMessage);
}

/**
 * Fetches the authenticated user's profile and activity stats.
 */
async function getMyProfile() {
  try {
    const response = await apiClient.get("/api/users/me");
    return response.data.data;
  } catch (error) {
    throw buildUserServiceError(error, "Failed to load profile.");
  }
}

/**
 * Updates firstName, lastName, and email (verified by currentPassword).
 */
async function updateProfile(payload) {
  try {
    const response = await apiClient.patch("/api/users/me", payload);
    return {
      user: response.data.user,
      token: response.data.token,
      message: response.data.message,
    };
  } catch (error) {
    throw buildUserServiceError(error, "Failed to update profile.");
  }
}

/**
 * Uploads or replaces the authenticated user's profile picture.
 */
async function uploadAvatar(file) {
  try {
    const formData = new FormData();
    formData.append("avatar", file);

    // Clear apiClient's default JSON Content-Type so Axios lets the browser set the multipart boundary.
    const response = await apiClient.post("/api/users/me/avatar", formData, {
      headers: {
        "Content-Type": undefined,
      },
    });

    return {
      user: response.data.user,
      message: response.data.message,
    };
  } catch (error) {
    throw buildUserServiceError(error, "Failed to upload profile picture.");
  }
}

/**
 * Removes the authenticated user's profile picture.
 */
async function removeAvatar() {
  try {
    const response = await apiClient.delete("/api/users/me/avatar");
    return {
      user: response.data.user,
      message: response.data.message,
    };
  } catch (error) {
    throw buildUserServiceError(error, "Failed to remove profile picture.");
  }
}

/**
 * Changes the authenticated user's password.
 */
async function changePassword(payload) {
  try {
    const response = await apiClient.patch("/api/users/me/password", payload);
    return {
      message: response.data.message,
    };
  } catch (error) {
    throw buildUserServiceError(error, "Failed to update password.");
  }
}

export const userService = {
  getMyProfile,
  updateProfile,
  uploadAvatar,
  removeAvatar,
  changePassword,
};
