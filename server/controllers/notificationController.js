const notificationService = require("../services/notificationService");

// Get notifications for the authenticated user
const getNotifications = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const result = await notificationService.getNotifications(req.user._id, page, limit);

    return res.status(200).json({
      success: true,
      notifications: result.notifications,
      unreadCount: await notificationService.getUnreadCount(req.user._id),
      total: result.total,
      page: result.page,
      pages: Math.ceil(result.total / result.limit),
    });
  } catch (error) {
    console.error("Get notifications error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch notifications.",
    });
  }
};

// Get unread notification count
const getUnreadCount = async (req, res) => {
  try {
    const count = await notificationService.getUnreadCount(req.user._id);
    return res.status(200).json({ success: true, count });
  } catch (error) {
    console.error("Get unread count error:", error.message);
    return res.status(500).json({
      success: false,
      message: "Unable to fetch unread count.",
    });
  }
};

// Mark a single notification as read
const markAsRead = async (req, res) => {
  try {
    const { id } = req.params;
    if (!/^[0-9a-fA-F]{24}$/.test(id)) {
      return res.status(400).json({ success: false, message: "Invalid notification ID." });
    }

    const notification = await notificationService.markAsRead(id, req.user._id);

    if (!notification) {
      return res.status(404).json({ success: false, message: "Notification not found." });
    }

    return res.status(200).json({ success: true, message: "Notification marked as read.", notification });
  } catch (error) {
    console.error("Mark as read error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to mark notification as read." });
  }
};

// Mark all notifications as read
const markAllAsRead = async (req, res) => {
  try {
    const result = await notificationService.markAllAsRead(req.user._id);
    return res.status(200).json({ success: true, message: "All notifications marked as read.", modifiedCount: result.modifiedCount });
  } catch (error) {
    console.error("Mark all as read error:", error.message);
    return res.status(500).json({ success: false, message: "Unable to mark all notifications as read." });
  }
};

module.exports = {
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
};
