import { apiClient } from "../core/api.client.js";

function toModerationError(error) {
  const moderationError = new Error(
    error.response?.data?.msg ||
      error.response?.data?.message ||
      "Moderation request failed. Please try again.",
  );
  moderationError.status = error.response?.status;
  return moderationError;
}

async function getFlags({ status = "pending", page = 1, limit = 20 } = {}) {
  try {
    const response = await apiClient.get("/api/admin/flags", {
      params: { status, page, limit },
    });
    return response.data.data;
  } catch (error) {
    throw toModerationError(error);
  }
}

async function resolveFlag(flagId, action) {
  try {
    const response = await apiClient.put(`/api/admin/flags/${flagId}`, {
      action,
    });
    return response.data.data;
  } catch (error) {
    throw toModerationError(error);
  }
}

export const moderationService = {
  getFlags,
  resolveFlag,
};
