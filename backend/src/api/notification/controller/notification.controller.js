import {
  getNotificationsService,
  getUnreadCountService,
  markNotificationAsReadService,
  markAllNotificationsAsReadService,
} from "../service/notification.service.js";

// GET /api/notifications
export const getNotificationsController = async (req, res) => {
  try {
    const userId = req.user.id;

    const notifications = await getNotificationsService(userId);

    res.status(200).json({
      success: true,
      message: "Notifications fetched successfully",
      data: notifications,
    });
  } catch (error) {
    res.status(error.status || 500).json({
      success: false,
      message: error.message || "Internal server error",
    });
  }
};

// GET /api/notifications/unread-count
export const getUnreadCountController = async (req, res) => {
  try {
    const userId = req.user.id;

    const unreadCount = await getUnreadCountService(userId);

    res.status(200).json({
      success: true,
      message: "Unread count fetched successfully",
      data: {
        unreadCount,
      },
    });
  } catch (error) {
    res.status(error.status || 500).json({
      success: false,
      message: error.message || "Internal server error",
    });
  }
};

// PATCH /api/notifications/:id/read
export const markNotificationAsReadController = async (req, res) => {
  try {
    const notificationId = Number(req.params.id);
    const userId = req.user.id;

    if (!Number.isInteger(notificationId) || notificationId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID",
      });
    }

    const notification = await markNotificationAsReadService(
      notificationId,
      userId,
    );

    res.status(200).json({
      success: true,
      message: "Notification marked as read",
      data: notification,
    });
  } catch (error) {
    res.status(error.status || 500).json({
      success: false,
      message: error.message || "Internal server error",
    });
  }
};

// PATCH /api/notifications/read-all
export const markAllNotificationsAsReadController = async (req, res) => {
  try {
    const userId = req.user.id;

    const result = await markAllNotificationsAsReadService(userId);

    res.status(200).json({
      success: true,
      message: "All notifications marked as read",
      data: result,
    });
  } catch (error) {
    res.status(error.status || 500).json({
      success: false,
      message: error.message || "Internal server error",
    });
  }
};
