import { useCallback, useEffect, useState } from "react";
import api from "../services/api";
import NotificationItem from "./NotificationItem";

const NotificationPanel = ({ open, onClose, onUnreadCountChange }) => {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const notificationsResponse = await api.get("/notifications", {
        params: { page: 1, limit: 20 },
      });
      const items = notificationsResponse.data.notifications || [];
      const count = Number.isInteger(notificationsResponse.data.unreadCount)
        ? notificationsResponse.data.unreadCount
        : items.filter((item) => !item.isRead).length;
      setNotifications(items);
      setUnreadCount(count);
      onUnreadCountChange(count);
    } catch (err) {
      setError("Unable to load notifications.");
    } finally {
      setLoading(false);
    }
  }, [onUnreadCountChange]);

  useEffect(() => {
    if (open) fetchNotifications();
  }, [open, fetchNotifications]);

  const handleMarkAllRead = async () => {
    try {
      await api.patch("/notifications/read-all");
      setUnreadCount(0);
      onUnreadCountChange(0);
      setNotifications((current) =>
        current.map((item) => ({ ...item, isRead: true }))
      );
    } catch (err) {
      setError("Unable to mark all notifications as read.");
    }
  };

  const handleNotificationRead = (notificationId) => {
    const notification = notifications.find((item) => item._id === notificationId);
    if (!notification || notification.isRead) return;
    setNotifications((current) => current.map((item) =>
      item._id === notificationId ? { ...item, isRead: true } : item
    ));
    const nextCount = Math.max(0, unreadCount - 1);
    setUnreadCount(nextCount);
    onUnreadCountChange(nextCount);
  };

  return (
    <section className="notification-panel">
      <div className="panel-header">
        <span className="section-kicker">NOTIFICATIONS</span>
        <span className="panel-count">
          {unreadCount} unread
        </span>
      </div>

      {error && <p className="inline-error" role="alert">{error}</p>}

      {loading && (
        <div className="table-state">
          <span className="loading-mark" />
          Loading notifications...
        </div>
      )}

      {!loading && !error && notifications.length === 0 && (
        <div className="notification-empty">
          <span className="notification-empty-icon">📭</span>
          <p>No notifications yet</p>
        </div>
      )}

      {!loading && notifications.length > 0 && (
        <div className="notification-list">
          {notifications.map((notification) => (
            <NotificationItem
              key={notification._id}
              notification={notification}
              onMarkedRead={handleNotificationRead}
            />
          ))}
          <div className="notification-actions">
            <button
              className="dashboard-button"
              onClick={handleMarkAllRead}
              disabled={unreadCount === 0}
            >
              Mark All as Read
            </button>
          </div>
        </div>
      )}
    </section>
  );
};

export default NotificationPanel;
