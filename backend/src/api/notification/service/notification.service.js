import { db } from "../../../../db/config.js";

// 1. Get the latest notifications for the logged-in user
export const getNotificationsService = async (userId) => {
  const [rows] = await db.execute(
    `SELECT
    n.notification_id AS id,
    n.notification_type AS type,
    n.message,
    n.is_read AS isRead,
    n.created_at AS createdAt,
    n.question_id AS questionId,
    n.answer_id AS answerId,
    n.sender_id AS senderId,
    u.first_name AS senderFirstName,
    u.last_name AS senderLastName,
    q.question_hash AS questionHash
FROM notifications n
LEFT JOIN users u
    ON n.sender_id = u.user_id
LEFT JOIN questions q
    ON n.question_id = q.question_id
WHERE n.recipient_id = ?
ORDER BY n.created_at DESC, n.notification_id DESC
LIMIT 50`,
    [userId],
  );

  return rows.map((row) => ({
    ...row,
    isRead: Boolean(row.isRead),
  }));
};

// 2. Get the unread notification count
export const getUnreadCountService = async (userId) => {
  const [rows] = await db.execute(
    `SELECT COUNT(*) AS unreadCount
     FROM notifications
     WHERE recipient_id = ?
       AND is_read = 0`,
    [userId],
  );

  return Number(rows[0].unreadCount);
};

// 3. Mark one notification as read
export const markNotificationAsReadService = async (notificationId, userId) => {
  const [result] = await db.execute(
    `UPDATE notifications
     SET is_read = 1
     WHERE notification_id = ?
       AND recipient_id = ?`,
    [notificationId, userId],
  );

  // If no row was updated, check whether the notification belongs to this user.
  // It might already be marked as read.
  if (result.affectedRows === 0) {
    const [rows] = await db.execute(
      `SELECT notification_id
       FROM notifications
       WHERE notification_id = ?
         AND recipient_id = ?`,
      [notificationId, userId],
    );

    if (rows.length === 0) {
      const error = new Error("Notification not found");
      error.status = 404;
      throw error;
    }
  }

  return {
    id: Number(notificationId),
    isRead: true,
  };
};

// 4. Mark all notifications as read for the logged-in user
export const markAllNotificationsAsReadService = async (userId) => {
  const [result] = await db.execute(
    `UPDATE notifications
     SET is_read = 1
     WHERE recipient_id = ?
       AND is_read = 0`,
    [userId],
  );

  return {
    updatedCount: result.affectedRows,
  };
};
