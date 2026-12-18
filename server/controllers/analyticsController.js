
const Shipment = require("../models/Shipment");

const getShipmentAnalytics = async (req, res) => {
  try {
    const [result] = await Shipment.aggregate([
      {
        $group: {
          _id: null,

          total: { $sum: 1 },

          pending: {
            $sum: { $cond: [{ $eq: ["$bookingStatus", "pending"] }, 1, 0] }
          },

          approved: {
            $sum: { $cond: [{ $eq: ["$bookingStatus", "approved"] }, 1, 0] }
          },

          rejected: {
            $sum: { $cond: [{ $eq: ["$bookingStatus", "rejected"] }, 1, 0] }
          },

          assigned: {
            $sum: { $cond: [{ $ne: ["$assignedDriver", null] }, 1, 0] }
          },

          pickedUp: {
            $sum: { $cond: [{ $eq: ["$shipmentStatus", "picked_up"] }, 1, 0] }
          },

          inTransit: {
            $sum: { $cond: [{ $eq: ["$shipmentStatus", "in_transit"] }, 1, 0] }
          },

          outForDelivery: {
            $sum: { $cond: [{ $eq: ["$shipmentStatus", "out_for_delivery"] }, 1, 0] }
          },

          delivered: {
            $sum: { $cond: [{ $eq: ["$shipmentStatus", "delivered"] }, 1, 0] }
          }
        }
      }
    ]);

    const analytics = result || {
      total: 0,
      pending: 0,
      approved: 0,
      rejected: 0,
      assigned: 0,
      pickedUp: 0,
      inTransit: 0,
      outForDelivery: 0,
      delivered: 0
    };

    const eligibleShipments = analytics.total - analytics.rejected;

    analytics.deliveryCompletionRate = eligibleShipments > 0
      ? Number(((analytics.delivered / eligibleShipments) * 100).toFixed(2))
      : 0;

    delete analytics._id;

    return res.status(200).json({
      success: true,
      analytics
    });

  } catch (error) {
    console.error("Shipment analytics error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve shipment analytics."
    });
  }
};

module.exports = { getShipmentAnalytics };
