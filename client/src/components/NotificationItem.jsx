import { useState } from "react";
import api from "../services/api";

const NotificationItem = ({ notification, onMarkedRead }) => {
  const isRead = notification.isRead;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleMarkAsRead = async () => {
    if (isRead) return;
    setLoading(true);
    setError("");
    try {
      await api.patch(`/notifications/${notification._id}/read`);
      onMarkedRead(notification._id);
    } catch (error) {
      setError("Unable to mark this notification as read.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <article className="notification-item" key={notification._id}>
      <div className="notification-header">
        <div className="notification-type" title={notification.type}>
          <span className="notification-icon">{notification.type === "shipment_created" ? "📦" : 
            notification.type === "shipment_approved" ? "✅" :
            notification.type === "shipment_rejected" ? "❌" :
            notification.type === "shipment_delivered" ? "✅" :
            notification.type === "shipment_status_updated" ? "🔄" :
            notification.type === "shipment_assigned" ? "👤" :
            "📦"})</span>
          <span className="notification-type-label">{notification.type.replaceAll("_", " ")}</span>
        </div>
        <div className="notification-date">
          {new Date(notification.createdAt).toLocaleString()}
        </div>
      </div>
      <div className="notification-content">
        <h3 className="notification-title">{notification.title}</h3>
        <p className="notification-message">{notification.message}</p>
      </div>
      <div className="notification-footer">
        <span className={`status-tag status-${isRead ? "read" : "unread"}`}>
          {isRead ? "Read" : "Unread"}
        </span>
        {loading ? (
          <span className="status-tag">Saving...</span>
        ) : (
          !isRead && (
            <button className="dashboard-button danger-text" onClick={handleMarkAsRead}>
              Mark as Read
            </button>
          )
        )}
      </div>
      {error && <p className="inline-error" role="alert">{error}</p>}
    </article>
  );
};

export default NotificationItem;
