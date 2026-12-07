import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, CheckCheck, Clock } from "lucide-react";

import {
  getNotifications,
  getUnreadCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
} from "../../services/notification/notification.service.js";

import styles from "./Notifications.module.css";

export default function Notifications() {
  const navigate = useNavigate();
  const dropdownRef = useRef(null);

  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Fetch unread notification count.
  const fetchUnreadCount = async () => {
    try {
      const result = await getUnreadCount();

      const count =
        typeof result === "number" ? result : Number(result?.unreadCount ?? 0);

      setUnreadCount(count);
    } catch (err) {
      console.error("Unable to fetch unread count:", err);
    }
  };

  // Fetch notifications.
  const fetchNotifications = async () => {
    setLoading(true);
    setError("");

    try {
      const data = await getNotifications();
      setNotifications(data);
      await fetchUnreadCount();
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load notifications. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  };

  // Load unread count and refresh it every 30 seconds.
  useEffect(() => {
    fetchUnreadCount();

    const interval = setInterval(fetchUnreadCount, 30000);

    return () => clearInterval(interval);
  }, []);

  // Load notifications when dropdown opens.
  useEffect(() => {
    if (isOpen) {
      fetchNotifications();
    }
  }, [isOpen]);

  // Close dropdown when clicking outside.
  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  // Mark one notification as read.
  const handleNotificationClick = async (notification) => {
    try {
      if (!notification.isRead) {
        await markNotificationAsRead(notification.id);

        setNotifications((previous) =>
          previous.map((item) =>
            item.id === notification.id ? { ...item, isRead: true } : item,
          ),
        );

        setUnreadCount((previous) => Math.max(0, previous - 1));
      }

      setIsOpen(false);

      if (notification.questionHash) {
        const answerAnchor = notification.answerId
          ? `#answer-${notification.answerId}`
          : "";
        navigate(`/question/${notification.questionHash}${answerAnchor}`);
      }
    } catch (err) {
      console.error("Unable to open notification:", err);
      setError("Unable to update this notification.");
    }
  };

  // Mark every notification as read.
  const handleMarkAllAsRead = async () => {
    try {
      await markAllNotificationsAsRead();

      setNotifications((previous) =>
        previous.map((item) => ({ ...item, isRead: true })),
      );

      setUnreadCount(0);
    } catch (err) {
      console.error("Unable to mark all as read:", err);
      setError("Unable to update notifications.");
    }
  };

  const formatDate = (date) => {
    return new Date(date).toLocaleString();
  };

  return (
    <div className={styles.container} ref={dropdownRef}>
      <button
        type="button"
        className={styles.bellButton}
        onClick={() => setIsOpen((previous) => !previous)}
        aria-label="Notifications"
        aria-expanded={isOpen}
      >
        <Bell size={21} />

        {unreadCount > 0 && (
          <span className={styles.badge}>
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className={styles.dropdown}>
          <div className={styles.header}>
            <div>
              <h3>Notifications</h3>
              <span>{unreadCount} unread</span>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                className={styles.markAllButton}
                onClick={handleMarkAllAsRead}
              >
                <CheckCheck size={16} />
                Mark all read
              </button>
            )}
          </div>

          {loading ? (
            <div className={styles.message}>Loading notifications...</div>
          ) : error ? (
            <div className={styles.message}>
              {error}
              <button onClick={fetchNotifications}>Try again</button>
            </div>
          ) : notifications.length === 0 ? (
            <div className={styles.empty}>
              <Bell size={28} />
              <p>No notifications yet</p>
            </div>
          ) : (
            <div className={styles.list}>
              {notifications.map((notification) => (
                <button
                  type="button"
                  key={notification.id}
                  className={`${styles.notification} ${
                    !notification.isRead ? styles.unread : ""
                  }`}
                  onClick={() => handleNotificationClick(notification)}
                >
                  <span className={styles.statusDot} />

                  <span className={styles.content}>
                    <span className={styles.notificationText}>
                      {notification.message}
                    </span>

                    <span className={styles.date}>
                      <Clock size={13} />
                      {formatDate(notification.createdAt)}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
