const Notification = require("../models/Notification");

class NotificationService {
  // Create a notification for a single recipient
  async createNotification(recipientId, type, title, message, relatedShipmentId = null) {
    const notification = new Notification({
      recipient: recipientId,
      type,
      title,
      message,
      relatedShipment: relatedShipmentId,
      isRead: false,
    });
    return await notification.save();
  }

  // Create notifications for multiple recipients (e.g., shipment approved)
  async createNotificationsForMultiple(recipients, type, title, message, relatedShipmentId = null) {
    const notificationDocs = recipients.map((recipientId) => ({
      recipient: recipientId,
      type,
      title,
      message,
      relatedShipment: relatedShipmentId,
      isRead: false,
    }));
    return await Notification.insertMany(notificationDocs);
  }

  // Get notifications for a user
  async getNotifications(userId, page = 1, limit = 20) {
    const parsedPage = Number.parseInt(page, 10);
    const parsedLimit = Number.parseInt(limit, 10);
    const pageNum = Number.isFinite(parsedPage) ? Math.max(1, parsedPage) : 1;
    const limitNum = Number.isFinite(parsedLimit) ? Math.min(50, Math.max(1, parsedLimit)) : 20;
    const skip = (pageNum - 1) * limitNum;

    const [notifications, total] = await Promise.all([
      Notification.find({ recipient: userId })
        .populate("relatedShipment")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum),
      Notification.countDocuments({ recipient: userId }),
    ]);

    return { notifications, total, page: pageNum, limit: limitNum };
  }

  // Get unread notification count
  async getUnreadCount(userId) {
    return await Notification.countDocuments({ recipient: userId, isRead: false });
  }

  // Mark a single notification as read
  async markAsRead(notificationId, userId) {
    const notification = await Notification.findOne({ _id: notificationId, recipient: userId });
    if (!notification) return null;
    notification.isRead = true;
    return await notification.save();
  }

  // Mark all notifications as read
  async markAllAsRead(userId) {
    return await Notification.updateMany(
      { recipient: userId, isRead: false },
      { isRead: true }
    );
  }

  // Create notifications for shipment creation (customer)
  async createShipmentNotification(shipment) {
    await this.createNotification(
      shipment.customer,
      "shipment_created",
      "New Shipment Created",
      `Your shipment ${shipment.trackingId} has been created successfully.`,
      shipment._id
    );

    if (shipment.assignedDriver) {
      await this.createNotification(
        shipment.assignedDriver,
        "shipment_assigned",
        "Shipment Assigned",
        `You have been assigned to shipment ${shipment.trackingId}.`,
        shipment._id
      );
    }
  }

  // Create notifications for shipment approval (manager)
  async createShipmentApprovalNotification(shipment, approver) {
    await this.createNotification(
      shipment.customer,
      "shipment_approved",
      "Shipment Approved",
      `Your shipment ${shipment.trackingId} has been approved by ${approver.name}.`,
      shipment._id
    );

  }

  // Create notification for shipment rejection (manager)
  async createShipmentRejectionNotification(shipment, approver, reason) {
    await this.createNotification(
      shipment.customer,
      "shipment_rejected",
      "Shipment Rejected",
      `Your shipment ${shipment.trackingId} has been rejected. Reason: ${reason}`,
      shipment._id
    );

  }

  // Create notification for shipment delivery (driver)
  async createShipmentDeliveredNotification(shipment, driver) {
    // Customer gets a notification
    await this.createNotification(
      shipment.customer,
      "shipment_delivered",
      "Shipment Delivered",
      `Shipment ${shipment.trackingId} has been delivered.`,
      shipment._id
    );

    // Driver gets a notification
    await this.createNotification(
      driver,
      "shipment_delivered",
      "Shipment Delivered",
      `Shipment ${shipment.trackingId} has been delivered.`,
      shipment._id
    );
  }

  // Create notification when shipment status is updated
  async createShipmentStatusUpdateNotification(shipment, user) {
    await this.createNotification(
      shipment.customer,
      "shipment_status_updated",
      "Shipment Status Updated",
      `Shipment ${shipment.trackingId} status updated to ${shipment.shipmentStatus}`,
      shipment._id
    );
  }

  // Create notification when driver is assigned (manager)
  async createShipmentDriverAssignmentNotification(shipment, driver, previousDriver = null) {
    const reassigned = Boolean(previousDriver);
    if (previousDriver) {
      await this.createNotification(
        previousDriver._id || previousDriver,
        "shipment_reassigned",
        "Shipment Reassigned",
        `Shipment ${shipment.trackingId} has been reassigned to another driver.`,
        shipment._id
      );
    }
    await this.createNotification(
      driver._id || driver,
      reassigned ? "shipment_reassigned" : "shipment_assigned",
      reassigned ? "Shipment Reassigned" : "Shipment Assigned",
      `You have been ${reassigned ? "reassigned to" : "assigned to"} shipment ${shipment.trackingId}.`,
      shipment._id
    );
    await this.createNotification(
      shipment.customer,
      reassigned ? "shipment_reassigned" : "shipment_assigned",
      reassigned ? "Driver Reassigned" : "Driver Assigned",
      `Driver ${driver.name} has been ${reassigned ? "reassigned to" : "assigned to"} shipment ${shipment.trackingId}.`,
      shipment._id
    );
  }
}

module.exports = new NotificationService();
