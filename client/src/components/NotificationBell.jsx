import { useCallback, useEffect, useState } from "react";
import api from "../services/api";
import NotificationPanel from "./NotificationPanel";

const NotificationBell = () => {
  const [open, setOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const fetchUnreadCount = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get("/notifications/unread-count");
      if (Number.isInteger(response.data.count) && response.data.count >= 0) {
        setUnreadCount(response.data.count);
      }
    } catch (error) {
      // Keep the last known count when the API is temporarily unavailable.
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUnreadCount();
  }, [fetchUnreadCount]);

  const togglePanel = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (!nextOpen) fetchUnreadCount();
  };

  return (
    <div className="notification-bell-container">
      <button
        className="notification-bell"
        onClick={togglePanel}
        aria-label={unreadCount ? `${unreadCount} unread notifications` : "Notifications"}
        aria-expanded={open}
        aria-busy={loading}
      >
        <span className="bell-icon">🔔</span>
        {unreadCount > 0 && (
          <span className="notification-badge">{unreadCount}</span>
        )}
      </button>
      <NotificationPanel
        open={open}
        onClose={() => setOpen(false)}
        onUnreadCountChange={setUnreadCount}
      />
    </div>
  );
};

export default NotificationBell;
