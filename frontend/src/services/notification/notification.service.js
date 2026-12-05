import { apiClient } from "../core/api.client.js";

// Fetch notifications for the logged-in user.
export const getNotifications = async () => {
  const response = await apiClient.get("/api/notifications");
  return response.data.data;
};

// Fetch the unread notification count.
export const getUnreadCount = async () => {
  const response = await apiClient.get("/api/notifications/unread-count");
  return response.data.data;
};

// Mark one notification as read.
export const markNotificationAsRead = async (notificationId) => {
  const response = await apiClient.patch(
    `/api/notifications/${notificationId}/read`,
  );

  return response.data;
};

// Mark all notifications as read.
export const markAllNotificationsAsRead = async () => {
  const response = await apiClient.patch("/api/notifications/read-all");
  return response.data;
};
