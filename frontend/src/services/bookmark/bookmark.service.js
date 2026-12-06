import { apiClient } from "../core/api.client";

// Toggle bookmark (Add or Remove)
async function toggleBookmark(questionId) {
  try {
    const response = await apiClient.post("/api/bookmarks", { questionId });
    return response.data.data; // Returns { bookmarked: true/false }
  } catch (error) {
    throw new Error(error.response?.data?.msg || "Failed to toggle bookmark");
  }
}

// Get all user bookmarks
async function getUserBookmarks() {
  try {
    const response = await apiClient.get("/api/bookmarks");
    return response.data.data; // Returns an array of questions
  } catch (error) {
    throw new Error(error.response?.data?.msg || "Failed to fetch bookmarks");
  }
}

export { toggleBookmark, getUserBookmarks };
